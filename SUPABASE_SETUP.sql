-- ================================================================
--  AIQTUDO — Banco de dados (Supabase / PostgreSQL)
--  Execute UMA vez, em um projeto Supabase vazio: SQL Editor > New query.
--  Já aplicado no projeto "aiqtudo" (São Paulo) pela migration schema_seguro_aiqtudo.
--
--  Para criar o primeiro Admin: cadastre-se pelo site e depois rode aqui
--    update public.profiles set role = 'admin' where email = 'SEU_EMAIL';
-- ================================================================

-- 1. TABELAS
create table public.profiles (
  id bigint generated always as identity primary key,
  auth_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  email text not null,
  phone text not null default '' check (char_length(phone) <= 30),
  role text not null default 'cliente' check (role in ('cliente','funcionario','diretor','admin')),
  avatar_color text not null default '#7A1D3A' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now()
);

create table public.products (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 200),
  category text not null default '',
  description text not null default '',
  price_retail numeric(10,2) not null check (price_retail >= 0),
  price_wholesale numeric(10,2) not null check (price_wholesale >= 0),
  stock int not null default 0 check (stock >= 0),
  size_stock jsonb not null default '{}' check (jsonb_typeof(size_stock) = 'object'),
  sizes text not null default '',
  image_url text not null default '',
  image_data text not null default '',
  active boolean not null default true,
  sales_count int not null default 0,
  created_at timestamptz not null default now()
);

create table public.orders (
  id bigint generated always as identity primary key,
  user_id bigint references public.profiles(id) on delete set null,
  user_name text not null,
  items jsonb not null,
  subtotal numeric(10,2) not null,
  desconto numeric(10,2) not null default 0,
  cupom text not null default '',
  frete numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  is_wholesale boolean not null default false,
  total_items int not null,
  pagamento text not null default 'pix' check (pagamento in ('pix','credito','debito','mercadopago')),
  mp_pagamento text, -- pagamento do Mercado Pago que quitou o pedido
  entrega text not null check (entrega in ('entrega','retirada')),
  endereco jsonb not null default '{}',
  status text not null default 'Aguardando pagamento'
    check (status in ('Aguardando pagamento','Confirmado','Em separação','Enviado','Entregue','Cancelado')),
  payment_confirmed boolean not null default false,
  expira_em timestamptz not null default (now() + interval '10 minutes'), -- limite para confirmar o PIX
  cancelado_por_prazo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.orders (user_id);

create table public.messages (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  type text not null default 'user' check (type in ('user','system')),
  from_id bigint references public.profiles(id) on delete set null,
  from_name text not null,
  from_role text not null default 'cliente',
  text text not null check (char_length(text) between 1 and 2000),
  read_by jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index on public.messages (order_id);
create index on public.messages (from_id);

create table public.coupons (
  code text primary key check (code = upper(code)),
  descricao text not null,
  tipo text not null check (tipo in ('pct','fixo','frete')),
  val numeric(10,2) not null default 0 check (val >= 0),
  active boolean not null default true
);
-- Este repositório é público: crie os cupons de verdade só no banco, nunca aqui. Exemplo:
--   insert into public.coupons (code, descricao, tipo, val) values ('CODIGO','10% de desconto','pct',10);

-- Uma única linha com as regras de preço
create table public.store_rules (
  id int primary key default 1 check (id = 1),
  min_atacado int not null default 3,
  frete_gratis_min numeric(10,2) not null default 200,
  frete_manaus numeric(10,2) not null default 0,
  frete_amazonas numeric(10,2) not null default 18,
  frete_brasil numeric(10,2) not null default 40,
  frete_sem_cep numeric(10,2) not null default 25
);
insert into public.store_rules default values;

-- 2. FUNÇÕES INTERNAS (schema private não é exposto pela API)
create schema private;
grant usage on schema private to anon, authenticated;

create function private.meu_id() returns bigint language sql stable security definer set search_path = '' as
$$ select id from public.profiles where auth_id = (select auth.uid()) $$;
create function private.meu_papel() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where auth_id = (select auth.uid()) $$;
create function private.eh_equipe() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(private.meu_papel() in ('funcionario','diretor','admin'), false) $$;
create function private.eh_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(private.meu_papel() = 'admin', false) $$;

-- Toda conta nova nasce como cliente, não importa o que o navegador envie
create function private.novo_usuario() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (auth_id, name, email)
  values (new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)), 80),
    new.email);
  return new;
end $$;
create trigger aiq_novo_usuario after insert on auth.users
  for each row execute function private.novo_usuario();

create function private.email_alterado() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where auth_id = new.id;
  return new;
end $$;
create trigger aiq_email_alterado after update of email on auth.users
  for each row execute function private.email_alterado();

-- Calcula o pedido somente com dados do banco
create function private.calcular(p_itens jsonb, p_cupom text, p_entrega text, p_cep text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.store_rules; c public.coupons; i record;
  v_itens jsonb := '[]'; v_n int := 0; v_var numeric := 0; v_ata numeric := 0;
  v_sub numeric; v_desc numeric := 0; v_frete numeric; v_cep text; v_ataque boolean;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 100 then
    raise exception 'Carrinho vazio ou inválido.';
  end if;
  if p_entrega is null or p_entrega not in ('entrega','retirada') then
    raise exception 'Forma de entrega inválida.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_itens) e
             where coalesce(e->>'qty','') !~ '^[1-9][0-9]{0,2}$' or coalesce(e->>'id','') !~ '^[0-9]{1,15}$') then
    raise exception 'Quantidade inválida no carrinho.';
  end if;
  select * into r from public.store_rules where id = 1;

  for i in
    select x.pid, x.size, x.qty, p.name, p.category, p.price_retail, p.price_wholesale, p.active
    from (select (e->>'id')::bigint pid, left(upper(trim(coalesce(e->>'size',''))), 20) size, sum((e->>'qty')::int)::int qty
          from jsonb_array_elements(p_itens) e group by 1, 2) x
    left join public.products p on p.id = x.pid
    order by x.pid, x.size
  loop
    if i.active is not true then
      raise exception 'Um produto do carrinho não está mais disponível.';
    end if;
    v_n := v_n + i.qty;
    v_var := v_var + i.price_retail * i.qty;
    v_ata := v_ata + i.price_wholesale * i.qty;
    v_itens := v_itens || jsonb_build_object('qty', i.qty, 'size', i.size, 'product', jsonb_build_object(
      'id', i.pid, 'name', i.name, 'category', i.category,
      'priceRetail', i.price_retail, 'priceWholesale', i.price_wholesale));
  end loop;

  v_ataque := v_n >= r.min_atacado;
  v_sub := case when v_ataque then v_ata else v_var end;

  if coalesce(trim(p_cupom), '') <> '' then
    select * into c from public.coupons where code = upper(trim(p_cupom)) and active;
    if not found then raise exception 'Cupom inválido ou expirado.'; end if;
    v_desc := case c.tipo when 'pct' then least(round(v_sub * c.val / 100, 2), v_sub)
                          when 'fixo' then least(c.val, v_sub) else 0 end;
  end if;

  -- Frete pela faixa do CEP: 690xx = Manaus; 692xx e 694xx a 698xx = interior do Amazonas
  v_cep := regexp_replace(coalesce(p_cep, ''), '\D', '', 'g');
  v_frete := case
    when p_entrega = 'retirada' or c.tipo = 'frete' or v_sub >= r.frete_gratis_min then 0
    when length(v_cep) <> 8 then r.frete_sem_cep
    when v_cep like '690%' then r.frete_manaus
    when left(v_cep, 3) in ('691','692','694','695','696','697','698') then r.frete_amazonas
    else r.frete_brasil end;

  return jsonb_build_object('n', v_n, 'isW', v_ataque, 'sub', v_sub, 'desc', v_desc, 'frete', v_frete,
    'taxa', 0, 'total', v_sub - v_desc + v_frete, 'cupom', coalesce(c.code, ''), 'itens', v_itens);
end $$;

-- p_sinal 1 = venda (tira do estoque); -1 = cancelamento (devolve)
create function private.mover_estoque(p_itens jsonb, p_sinal int)
returns void language plpgsql security definer set search_path = '' as $$
declare i record; p public.products; v_atual int; v_novo jsonb; v_total int;
begin
  for i in select (e->'product'->>'id')::bigint pid, e->>'size' size, (e->>'qty')::int qty
           from jsonb_array_elements(p_itens) e order by 1, 2
  loop
    select * into p from public.products where id = i.pid for update;
    if not found then continue; end if;
    if p.size_stock <> '{}'::jsonb then
      if p_sinal = 1 and not (p.size_stock ? i.size) then
        raise exception 'Escolha um tamanho disponível para "%".', p.name;
      end if;
      v_atual := coalesce((p.size_stock->>i.size)::int, 0);
      v_novo := jsonb_set(p.size_stock, array[i.size], to_jsonb(v_atual - p_sinal * i.qty));
      select sum(value::int) into v_total from jsonb_each_text(v_novo);
    else
      v_atual := p.stock; v_novo := p.size_stock; v_total := p.stock - p_sinal * i.qty;
    end if;
    if p_sinal = 1 and v_atual < i.qty then
      raise exception 'Estoque insuficiente de "%": restam %.', p.name, v_atual;
    end if;
    update public.products set stock = v_total, size_stock = v_novo,
      sales_count = greatest(0, sales_count + p_sinal * i.qty) where id = p.id;
  end loop;
end $$;

create function private.msg_sistema(p_pedido bigint, p_texto text) returns void
language sql security definer set search_path = '' as
$$ insert into public.messages (order_id, type, from_name, from_role, text)
   values (p_pedido, 'system', 'Sistema', 'sistema', p_texto) $$;

-- Cancela os pedidos que passaram do prazo sem pagamento confirmado e devolve as peças
create function private.cancelar_vencidos() returns int language plpgsql security definer set search_path = '' as $$
declare v_ids bigint[]; o public.orders; n int := 0;
begin
  select array_agg(id) into v_ids from (select id from public.orders
    where status = 'Aguardando pagamento' and not payment_confirmed and expira_em <= now()
    order by id for update skip locked) x;
  if v_ids is null then return 0; end if;
  -- Trava os produtos sempre na mesma ordem para não travar junto com uma compra
  perform 1 from public.products where id in (
    select (e->'product'->>'id')::bigint from public.orders p, jsonb_array_elements(p.items) e where p.id = any(v_ids))
    order by id for update;
  for o in select * from public.orders where id = any(v_ids) order by id loop
    perform private.mover_estoque(o.items, -1);
    update public.orders set status = 'Cancelado', cancelado_por_prazo = true where id = o.id;
    perform private.msg_sistema(o.id, 'Pedido cancelado: o pagamento não foi confirmado em 10 minutos. As peças voltaram ao estoque.');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Erros que aconteceram no navegador das pessoas (aparecem no painel do Admin)
create table private.erros (
  id bigint generated always as identity primary key,
  texto text not null,
  tela text not null default '',
  created_at timestamptz not null default now()
);
create index on private.erros (created_at);

-- 3. FUNÇÕES QUE O SITE CHAMA
create function public.cotar_pedido(p_itens jsonb, p_cupom text, p_entrega text, p_cep text)
returns jsonb language sql stable security definer set search_path = '' as
$$ select private.calcular(p_itens, p_cupom, p_entrega, p_cep) - 'itens' $$;

create function public.validar_cupom(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('code', code, 'desc', descricao, 'tipo', tipo, 'val', val)
   from public.coupons where code = upper(trim(p_codigo)) and active $$;

create function public.criar_pedido(p_itens jsonb, p_cupom text, p_entrega text, p_endereco jsonb, p_total numeric)
returns bigint language plpgsql security definer set search_path = '' as $$
declare u public.profiles; v jsonb; v_end jsonb := '{}'; v_id bigint;
begin
  -- A trava no perfil impede que envios simultâneos furem o limite de pedidos
  select * into u from public.profiles where auth_id = auth.uid() for update;
  if not found then raise exception 'Entre na sua conta para comprar.'; end if;
  if (select count(*) from public.orders where user_id = u.id and status = 'Aguardando pagamento') >= 5 then
    raise exception 'Você já tem 5 pedidos aguardando pagamento. Conclua um deles antes de fazer outro.';
  end if;
  if p_entrega = 'entrega' then
    if regexp_replace(coalesce(p_endereco->>'cep',''), '\D', '', 'g') !~ '^[0-9]{8}$'
       or coalesce(trim(p_endereco->>'numero'),'') = '' then
      raise exception 'Informe o CEP e o número do endereço.';
    end if;
    if regexp_replace(coalesce(p_endereco->>'telefone',''), '\D', '', 'g') !~ '^[1-9]{2}(9[0-9]{8}|[2-5][0-9]{7})$' then
      raise exception 'Informe um telefone com DDD para a entrega.';
    end if;
    select jsonb_object_agg(k, left(coalesce(p_endereco->>k,''), 150)) into v_end
    from unnest(array['cep','numero','rua','bairro','cidade','estado','complemento']) k;
    v_end := v_end || jsonb_build_object('telefone', regexp_replace(p_endereco->>'telefone', '\D', '', 'g'));
  end if;

  v := private.calcular(p_itens, p_cupom, p_entrega, p_endereco->>'cep');
  perform private.mover_estoque(v->'itens', 1);
  -- Refaz a conta com os produtos já travados: o preço não muda mais daqui em diante
  v := private.calcular(p_itens, p_cupom, p_entrega, p_endereco->>'cep');
  if p_total is distinct from (v->>'total')::numeric then
    raise exception 'Os valores do pedido mudaram. Confira o carrinho e tente de novo.';
  end if;

  insert into public.orders (user_id, user_name, items, subtotal, desconto, cupom, frete, total,
                             is_wholesale, total_items, entrega, endereco)
  values (u.id, u.name, v->'itens', (v->>'sub')::numeric, (v->>'desc')::numeric, v->>'cupom',
          (v->>'frete')::numeric, (v->>'total')::numeric, (v->>'isW')::boolean, (v->>'n')::int, p_entrega, v_end)
  returning id into v_id;
  perform private.msg_sistema(v_id, 'Pedido recebido! Aguardando o pagamento.');
  return v_id;
end $$;

create function public.mudar_status(p_pedido bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not private.eh_equipe() then raise exception 'Sem permissão.'; end if;
  select * into o from public.orders where id = p_pedido for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if o.status = p_status then return; end if;
  if p_status = 'Cancelado' then
    perform private.mover_estoque(o.items, -1);
    perform private.msg_sistema(o.id, 'Pedido cancelado. As peças voltaram ao estoque.');
  elsif o.status = 'Cancelado' then
    perform private.mover_estoque(o.items, 1);
  end if;
  -- Voltar para "Aguardando pagamento" dá um novo prazo de 10 minutos
  update public.orders set status = p_status, cancelado_por_prazo = false,
    expira_em = case when p_status = 'Aguardando pagamento' then now() + interval '10 minutes' else expira_em end
  where id = o.id;
end $$;

create function public.confirmar_pagamento(p_pedido bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not private.eh_equipe() then raise exception 'Sem permissão.'; end if;
  select * into o from public.orders where id = p_pedido for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if o.status = 'Cancelado' then raise exception 'Este pedido está cancelado.'; end if;
  if o.payment_confirmed then return; end if;
  update public.orders set payment_confirmed = true,
    status = case when status = 'Aguardando pagamento' then 'Confirmado' else status end where id = o.id;
  perform private.msg_sistema(o.id, 'Pagamento confirmado pela loja. Pedido confirmado!');
end $$;

create function public.enviar_mensagem(p_pedido bigint, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.profiles; o public.orders;
begin
  select * into u from public.profiles where auth_id = auth.uid();
  select * into o from public.orders where id = p_pedido;
  if u.id is null or o.id is null or (o.user_id is distinct from u.id and u.role = 'cliente') then
    raise exception 'Sem permissão.';
  end if;
  if o.status in ('Entregue','Cancelado') then raise exception 'Este pedido foi encerrado.'; end if;
  if char_length(trim(coalesce(p_texto,''))) not between 1 and 2000 then
    raise exception 'A mensagem deve ter de 1 a 2000 caracteres.';
  end if;
  insert into public.messages (order_id, from_id, from_name, from_role, text, read_by)
  values (o.id, u.id, u.name, u.role, trim(p_texto), jsonb_build_array(u.id));
end $$;

create function public.marcar_lidas(p_pedido bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id bigint := private.meu_id();
begin
  if v_id is null or not (private.eh_equipe()
     or exists (select 1 from public.orders where id = p_pedido and user_id = v_id)) then
    raise exception 'Sem permissão.';
  end if;
  update public.messages set read_by = read_by || to_jsonb(v_id)
  where order_id = p_pedido and type = 'user' and not read_by @> to_jsonb(v_id);
end $$;

create function public.definir_papel(p_usuario bigint, p_papel text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Trava os Admins para que duas trocas simultâneas não deixem a loja sem nenhum
  perform 1 from public.profiles where role = 'admin' order by id for update;
  if not private.eh_admin() then raise exception 'Sem permissão.'; end if;
  if p_papel <> 'admin' and not exists (select 1 from public.profiles where role = 'admin' and id <> p_usuario) then
    raise exception 'A loja precisa de pelo menos um Admin.';
  end if;
  update public.profiles set role = p_papel where id = p_usuario;
  if not found then raise exception 'Usuário não encontrado.'; end if;
end $$;

create function public.remover_usuario(p_usuario bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.eh_admin() then raise exception 'Sem permissão.'; end if;
  if p_usuario = private.meu_id() then raise exception 'Você não pode remover a própria conta.'; end if;
  delete from auth.users where id = (select auth_id from public.profiles where id = p_usuario);
end $$;

-- Limitado a 100 por hora para ninguém encher o banco
create function public.registrar_erro(p_texto text, p_tela text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(p_texto), '') = '' then return; end if;
  if (select count(*) from private.erros where created_at > now() - interval '1 hour') >= 100 then return; end if;
  insert into private.erros (texto, tela) values (left(p_texto, 300), left(coalesce(p_tela, ''), 40));
end $$;

-- Números dos gráficos do painel do Admin (últimos 14 dias, horário de Manaus)
create function public.painel_sistema() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_hoje date := (now() at time zone 'America/Manaus')::date; v jsonb;
begin
  if not private.eh_admin() then raise exception 'Sem permissão.'; end if;
  select jsonb_build_object(
    'dias', (select jsonb_agg(jsonb_build_object(
        'dia', d::date,
        'vendas', (select coalesce(sum(total), 0) from public.orders where payment_confirmed and status <> 'Cancelado'
                   and (created_at at time zone 'America/Manaus')::date = d::date),
        'pedidos', (select count(*) from public.orders where (created_at at time zone 'America/Manaus')::date = d::date),
        'vencidos', (select count(*) from public.orders where cancelado_por_prazo
                     and (created_at at time zone 'America/Manaus')::date = d::date),
        'cadastros', (select count(*) from public.profiles where (created_at at time zone 'America/Manaus')::date = d::date),
        'erros', (select count(*) from private.erros where (created_at at time zone 'America/Manaus')::date = d::date)
      ) order by d) from generate_series(v_hoje - 13, v_hoje, interval '1 day') d),
    'status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.orders group by 1) x),
    'bancoBytes', pg_database_size(current_database()),
    'usuarios', (select count(*) from public.profiles),
    'acessosHoje', (select count(*) from auth.users where (last_sign_in_at at time zone 'America/Manaus')::date = v_hoje),
    'rotinaEm', (select max(start_time) from cron.job_run_details r join cron.job j using (jobid)
                 where j.jobname = 'aiq-cancelar-vencidos' and r.status = 'succeeded'),
    'ultimosErros', (select coalesce(jsonb_agg(jsonb_build_object('texto', texto, 'tela', tela, 'em', created_at) order by created_at desc), '[]')
                     from (select * from private.erros order by created_at desc limit 5) e)
  ) into v;
  return v;
end $$;

-- 4. PERMISSÕES: tudo fechado; abre só o necessário
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.messages enable row level security;
alter table public.coupons enable row level security;
alter table public.store_rules enable row level security;

alter table private.erros enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant select on public.products to anon, authenticated;
grant insert, update on public.products to authenticated;
grant select on public.profiles, public.orders, public.messages to authenticated;
grant update (name, phone, avatar_color) on public.profiles to authenticated;
grant execute on function private.eh_equipe() to anon, authenticated;
grant execute on function private.eh_admin(), private.meu_id() to authenticated;
grant execute on function
  public.cotar_pedido(jsonb,text,text,text), public.validar_cupom(text),
  public.criar_pedido(jsonb,text,text,jsonb,numeric), public.mudar_status(bigint,text),
  public.confirmar_pagamento(bigint), public.enviar_mensagem(bigint,text), public.marcar_lidas(bigint),
  public.definir_papel(bigint,text), public.remover_usuario(bigint), public.painel_sistema() to authenticated;
grant execute on function public.registrar_erro(text,text) to anon, authenticated;

create policy "ver produtos" on public.products for select to anon, authenticated
  using (active or (select private.eh_equipe()));
create policy "equipe cria produtos" on public.products for insert to authenticated
  with check ((select private.eh_equipe()));
create policy "equipe edita produtos" on public.products for update to authenticated
  using ((select private.eh_equipe())) with check ((select private.eh_equipe()));
create policy "ver perfil" on public.profiles for select to authenticated
  using (auth_id = (select auth.uid()) or (select private.eh_admin()));
create policy "editar perfil" on public.profiles for update to authenticated
  using (auth_id = (select auth.uid()) or (select private.eh_admin()))
  with check (auth_id = (select auth.uid()) or (select private.eh_admin()));
create policy "ver pedidos" on public.orders for select to authenticated
  using (user_id = (select private.meu_id()) or (select private.eh_equipe()));
create policy "ver mensagens" on public.messages for select to authenticated
  using ((select private.eh_equipe()) or order_id in
    (select id from public.orders where user_id = (select private.meu_id())));

-- Fotos dos produtos: qualquer pessoa vê pelo endereço; só a equipe envia, lista e apaga
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 1048576, array['image/webp','image/jpeg']);
create policy "equipe ve fotos" on storage.objects for select to authenticated
  using (bucket_id = 'produtos' and (select private.eh_equipe()));
create policy "equipe envia fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'produtos' and (select private.eh_equipe()));
create policy "equipe apaga fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'produtos' and (select private.eh_equipe()));

-- Pagamento online (Mercado Pago): só a função mp-aviso chama, com a chave secreta do servidor
create table private.pagamentos (
  id text primary key,
  pedido bigint not null references public.orders(id) on delete cascade,
  situacao text not null,
  tipo text not null,
  valor numeric(10,2) not null,
  devolver boolean not null default false,
  atualizado_em timestamptz not null default now()
);
create index on private.pagamentos (pedido);
alter table private.pagamentos enable row level security;
revoke all on private.pagamentos from public, anon, authenticated;

create function public.registrar_pagamento(p_id text, p_pedido bigint, p_situacao text, p_tipo text,
                                           p_valor numeric, p_aprovado timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; v_devolver boolean := false; v_ja boolean;
begin
  select * into o from public.orders where id = p_pedido for update;
  if not found then return 'ignorado'; end if;
  select devolver into v_ja from private.pagamentos where id = p_id;
  insert into private.pagamentos (id, pedido, situacao, tipo, valor) values (p_id, p_pedido, p_situacao, p_tipo, p_valor)
  on conflict (id) do update set situacao = excluded.situacao, atualizado_em = now();

  if p_situacao in ('refunded','charged_back') then
    if o.mp_pagamento = p_id and o.payment_confirmed then
      update public.orders set payment_confirmed = false where id = o.id;
      perform private.msg_sistema(o.id, 'O pagamento deste pedido foi devolvido ou contestado.');
    end if;
    return 'devolvido';
  elsif p_situacao <> 'approved' then
    return 'aguardando';
  end if;

  if o.mp_pagamento = p_id then return 'confirmado'; end if;
  if v_ja then return 'devolver'; end if; -- a devolução anterior falhou: tenta de novo

  if o.mp_pagamento is not null or p_valor < o.total then
    v_devolver := true; -- pago duas vezes, ou valor menor que o do pedido
  elsif o.status = 'Cancelado' then
    -- Pago dentro do prazo, mas o aviso chegou depois do cancelamento: reabre se ainda houver estoque
    if o.cancelado_por_prazo and p_aprovado <= o.expira_em then
      begin
        perform private.mover_estoque(o.items, 1);
      exception when others then
        v_devolver := true;
      end;
    else
      v_devolver := true;
    end if;
  end if;

  if v_devolver then
    update private.pagamentos set devolver = true where id = p_id;
    perform private.msg_sistema(o.id, case when o.mp_pagamento is not null
      then 'Recebemos um segundo pagamento deste pedido. O valor repetido será devolvido.'
      else 'O pagamento chegou depois do cancelamento do pedido ou com valor diferente. O valor será devolvido.' end);
    return 'devolver';
  end if;

  update public.orders set payment_confirmed = true, mp_pagamento = p_id, pagamento = p_tipo, cancelado_por_prazo = false,
    status = case when status in ('Aguardando pagamento','Cancelado') then 'Confirmado' else status end where id = o.id;
  perform private.msg_sistema(o.id, 'Pagamento aprovado. Pedido confirmado!');
  return 'confirmado';
end $$;
revoke all on function public.registrar_pagamento(text,bigint,text,text,numeric,timestamptz) from public, anon, authenticated;
grant execute on function public.registrar_pagamento(text,bigint,text,text,numeric,timestamptz) to service_role;

-- 5. ROTINAS AUTOMÁTICAS
create extension if not exists pg_cron;
select cron.schedule('aiq-cancelar-vencidos', '30 seconds', 'select private.cancelar_vencidos()');
select cron.schedule('aiq-limpeza', '0 8 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '1 day';
    delete from private.erros where created_at < now() - interval '30 days'$$);
