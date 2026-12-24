// ================================================================
//  AIQTUDO — Banco de Dados v5
//  Backend: Supabase (PostgreSQL na nuvem) + IndexedDB (fallback)
// ================================================================

const DB_NAME = 'aiqtudo_v5',
  DB_VER = 1;

// Erro com mensagem que pode ser mostrada para a pessoa (veja o aviso global em core.js)
function erroLoja(msg, codigo = '') {
  return Object.assign(new Error(msg), { aiq: true, codigo });
}

// Comunicação com o Supabase. Quem decide o que cada pessoa pode ler ou gravar é o banco
// (regras RLS em SUPABASE_SETUP.sql); este código só envia os pedidos.
const SB = {
  ok() {
    return !!(typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL && SUPABASE_ANON);
  },
  async _fetch(caminho, metodo, corpo, token) {
    const headers = { apikey: SUPABASE_ANON };
    // Sem corpo não vai Content-Type: o Storage recusa JSON vazio
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    if (caminho.startsWith('/rest/')) headers.Prefer = 'return=representation';
    const arquivo = corpo instanceof Blob;
    if (arquivo) {
      headers['Content-Type'] = corpo.type;
      headers['Cache-Control'] = 'max-age=31536000'; // cada foto tem nome único: pode ficar guardada
    }
    let r;
    try {
      r = await fetch(SUPABASE_URL + caminho, {
        method: metodo,
        headers,
        body: corpo === undefined || arquivo ? corpo : JSON.stringify(corpo),
      });
    } catch (e) {
      throw erroLoja('Sem conexão com a loja. Verifique a internet e tente de novo.', 'rede');
    }
    const txt = await r.text();
    let j = null;
    try {
      j = txt ? JSON.parse(txt) : null;
    } catch (e) {}
    if (r.ok) return j;
    console.error('Supabase', r.status, caminho.split('?')[0], j);
    // P0001 = mensagens escritas por nós nas funções do banco
    const msg = j?.code === 'P0001' ? j.message : 'Não foi possível concluir. Tente de novo.';
    throw erroLoja(msg, j?.error_code || j?.code || String(r.status));
  },

  // ---- Sessão (login) ----
  sessao() {
    try {
      return JSON.parse(sessionStorage.getItem('aiq_s'));
    } catch (e) {
      return null;
    }
  },
  guardarSessao(s) {
    if (!s) return sessionStorage.removeItem('aiq_s');
    sessionStorage.setItem(
      'aiq_s',
      JSON.stringify({
        access_token: s.access_token,
        refresh_token: s.refresh_token,
        expires_at: Number(s.expires_at) || Math.floor(Date.now() / 1000) + Number(s.expires_in || 3600),
        // Diferença entre o relógio deste aparelho e o do servidor, para o prazo do PIX
        atraso:
          s.expires_at && s.expires_in
            ? Date.now() - (Number(s.expires_at) - Number(s.expires_in)) * 1000
            : 0,
      }),
    );
  },
  agora() {
    return Date.now() - (this.sessao()?.atraso || 0);
  },
  _renovando: null,
  // Token válido da pessoa logada; renova quando está para vencer. Visitante: null
  async token() {
    const s = this.sessao();
    if (!s) return null;
    if (s.expires_at * 1000 > Date.now() + 60000) return s.access_token;
    this._renovando ??= this._fetch('/auth/v1/token?grant_type=refresh_token', 'POST', {
      refresh_token: s.refresh_token,
    })
      .then((n) => {
        this.guardarSessao(n);
        return n.access_token;
      })
      .catch((e) => {
        if (e.codigo === 'rede') throw e;
        this.guardarSessao(null);
        throw erroLoja('Sua sessão expirou. Entre de novo.', 'sessao');
      })
      .finally(() => (this._renovando = null));
    return this._renovando;
  },

  // ---- Tabelas e funções do banco ----
  async sel(t, q) {
    return this._fetch(`/rest/v1/${t}?${q}`, 'GET', undefined, await this.token());
  },
  async ins(t, d) {
    return (await this._fetch(`/rest/v1/${t}`, 'POST', d, await this.token()))[0];
  },
  async upd(t, id, d) {
    const r = await this._fetch(`/rest/v1/${t}?id=eq.${id}`, 'PATCH', d, await this.token());
    // Sem permissão, o banco não dá erro: simplesmente não altera nenhuma linha
    if (!r?.length) throw erroLoja('Você não tem permissão para fazer isso.');
    return true;
  },
  async rpc(nome, args) {
    return this._fetch(`/rest/v1/rpc/${nome}`, 'POST', args, await this.token());
  },

  // ---- Fotos dos produtos (Storage, bucket "produtos") ----
  _fotos: '/storage/v1/object/public/produtos/',
  async enviarFoto(blob) {
    const nome = `${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
    await this._fetch(`/storage/v1/object/produtos/${nome}`, 'POST', blob, await this.token());
    return SUPABASE_URL + this._fotos + nome;
  },
  // Só apaga fotos do nosso bucket; endereços de outros sites são ignorados
  async apagarFoto(url) {
    const base = SUPABASE_URL + this._fotos;
    if (!url?.startsWith(base)) return;
    await this._fetch(`/storage/v1/object/produtos/${url.slice(base.length)}`, 'DELETE', undefined, await this.token());
  },
};

const DB = {
  _db: null,
  produtosEm: 0, // quando os produtos foram lidos do banco pela última vez

  async init() {
    // Sempre abre IndexedDB para cart (local)
    await this._openIDB();
    await this._seed();
  },

  isCloud() {
    return SB.ok();
  },
  // PIX e cartão pela página do Mercado Pago
  pagaOnline() {
    return SB.ok() && !!STORE_CONFIG.pagamento.online;
  },
  // Endereço da página de pagamento do pedido
  async linkPagamento(id) {
    const r = await SB._fetch('/functions/v1/pagar', 'POST', { pedido: id }, await SB.token());
    return r.url;
  },
  // Pede ao servidor para conferir o pagamento já, sem esperar o aviso do Mercado Pago
  async conferirPagamento(idPagamento) {
    await SB._fetch(`/functions/v1/mp-aviso?type=payment&data.id=${encodeURIComponent(idPagamento)}`, 'POST', {});
  },

  // ---- IDB ----
  async _openIDB() {
    return new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        const mk = (n, kp, auto, idx = []) => {
          const os = db.createObjectStore(n, { keyPath: kp, autoIncrement: auto });
          idx.forEach(([a, b, c]) => os.createIndex(a, b, { unique: !!c }));
        };
        if (!db.objectStoreNames.contains('users')) mk('users', 'id', true, [['email', 'email', 1]]);
        if (!db.objectStoreNames.contains('products')) mk('products', 'id', true, []);
        if (!db.objectStoreNames.contains('orders')) mk('orders', 'id', true, [['userId', 'userId', 0]]);
        if (!db.objectStoreNames.contains('messages'))
          mk('messages', 'id', true, [['orderId', 'orderId', 0]]);
        if (!db.objectStoreNames.contains('cart')) mk('cart', 'sessionKey', false, []);
        if (!db.objectStoreNames.contains('settings')) mk('settings', 'key', false, []);
      };
      req.onsuccess = (e) => {
        this._db = e.target.result;
        res();
      };
      req.onerror = (e) => rej(e.target.error);
    });
  },

  _q(s, m, fn) {
    return new Promise((res, rej) => {
      const tx = this._db.transaction(s, m),
        req = fn(tx.objectStore(s));
      req.onsuccess = () => res(req.result ?? null);
      req.onerror = () => rej(req.error);
    });
  },
  _all(s) {
    return this._q(s, 'readonly', (o) => o.getAll());
  },
  _get(s, k) {
    return this._q(s, 'readonly', (o) => o.get(k));
  },
  _add(s, d) {
    return this._q(s, 'readwrite', (o) => o.add(d));
  },
  _put(s, d) {
    return this._q(s, 'readwrite', (o) => o.put(d));
  },
  _del(s, k) {
    return this._q(s, 'readwrite', (o) => o.delete(k));
  },
  _clr(s) {
    return this._q(s, 'readwrite', (o) => o.clear());
  },
  _idx(s, i, v) {
    return new Promise((res, rej) => {
      const tx = this._db.transaction(s, 'readonly'),
        req = tx.objectStore(s).index(i).getAll(v);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  },

  // Contas de demonstração só existem no modo local (navegador). Com o Supabase ligado NÃO se
  // criam contas com senha conhecida: veja o início de SUPABASE_SETUP.sql.
  async _seed() {
    if (SB.ok()) return;
    const us = await this._all('users');
    const demo = [
      ['Admin AiqTudo', 'admin@aiqtudo.com', 'admin123', 'admin'],
      ['Diretor AiqTudo', 'diretor@aiqtudo.com', 'diretor123', 'diretor'],
      ['Funcionário AiqTudo', 'funcionario@aiqtudo.com', 'funcionario123', 'funcionario'],
      ['Cliente Teste', 'cliente@aiqtudo.com', 'cliente123', 'cliente'],
    ];
    for (const [name, email, senha, role] of demo) {
      if (us.some((u) => u.email === email)) continue;
      await this._add('users', {
        name,
        email,
        password: await Senha.hash(senha),
        role,
        isDefault: true,
        createdAt: new Date().toISOString(),
      });
    }
  },
  // Modo nuvem: recupera quem está logado ao abrir a página (ou ao voltar do link do e-mail)
  async restaurarSessao() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('access_token')) {
      SB.guardarSessao(Object.fromEntries(h));
      history.replaceState(null, '', location.pathname);
      G.novaSenha = h.get('type') === 'recovery'; // voltou do link "Esqueci minha senha"
    } else if (h.get('error')) {
      history.replaceState(null, '', location.pathname);
      toast('Este link expirou ou já foi usado. Peça um novo.', 'warn', 6000);
    }
    return this.eu();
  },
  async eu() {
    if (!SB.sessao()) return null;
    const { sub } = JSON.parse(atob((await SB.token()).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const r = await SB.sel('profiles', `auth_id=eq.${sub}`);
    return r.length ? this.nu(r[0]) : null;
  },
  async sair() {
    if (!SB.ok() || !SB.sessao()) return;
    try {
      await SB._fetch('/auth/v1/logout?scope=local', 'POST', undefined, await SB.token());
    } catch (e) {
      // sai deste navegador mesmo se o servidor não responder
    }
    SB.guardarSessao(null);
  },

  // ---- Normalização Supabase camelCase ----
  nu(u) {
    if (!u) return null;
    const r = {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      avatarColor: u.avatar_color || '#7A1D3A',
      phone: u.phone || '',
      createdAt: u.created_at,
    };
    return r;
  },
  np(p) {
    if (!p) return null;
    return {
      id: p.id,
      name: p.name,
      category: p.category || '',
      description: p.description || '',
      priceRetail: parseFloat(p.price_retail) || 0,
      priceWholesale: parseFloat(p.price_wholesale) || 0,
      stock: parseInt(p.stock) || 0,
      sizeStock: p.size_stock && typeof p.size_stock === 'object' ? p.size_stock : {},
      sizes: p.sizes || '',
      imageUrl: p.image_url || '',
      imageData: p.image_data || '',
      active: p.active !== false,
      salesCount: parseInt(p.sales_count) || 0,
      createdAt: p.created_at,
    };
  },
  no(o) {
    if (!o) return null;
    return {
      id: o.id,
      userId: o.user_id,
      userName: o.user_name,
      items: typeof o.items === 'string' ? JSON.parse(o.items) : o.items || [],
      subtotal: parseFloat(o.subtotal) || 0,
      desconto: parseFloat(o.desconto) || 0,
      cupom: o.cupom || '',
      frete: parseFloat(o.frete) || 0,
      total: parseFloat(o.total) || 0,
      isWholesale: o.is_wholesale,
      totalItems: parseInt(o.total_items) || 0,
      pagamento: o.pagamento || '',
      entrega: o.entrega || '',
      endereco: typeof o.endereco === 'string' ? JSON.parse(o.endereco) : o.endereco || {},
      status: o.status || 'Confirmado',
      paymentConfirmed: o.payment_confirmed || false,
      expiraEm: o.expira_em || '',
      canceladoPorPrazo: !!o.cancelado_por_prazo,
      date: o.created_at,
    };
  },
  nm(m) {
    if (!m) return null;
    return {
      id: m.id,
      orderId: m.order_id,
      type: m.type || 'user',
      fromId: m.from_id,
      from: m.from_name,
      fromRole: m.from_role || 'cliente',
      text: m.text,
      readBy: typeof m.read_by === 'string' ? JSON.parse(m.read_by) : m.read_by || [],
      date: m.created_at,
    };
  },

  // ================================================================
  //  USERS
  // ================================================================
  async getAllUsers() {
    if (SB.ok()) {
      const r = await SB.sel('profiles', 'order=created_at.asc');
      return r.map((u) => this.nu(u));
    }
    return (await this._all('users')).map((u) => {
      const { password: _, ...s } = u;
      return s;
    });
  },
  async findUserByEmail(email) {
    email = String(email || '')
      .trim()
      .toLowerCase();
    if (SB.ok()) {
      const r = await SB.sel('profiles', `email=eq.${encodeURIComponent(email)}&limit=1`);
      return r.length ? this.nu(r[0]) : null;
    }
    return new Promise((res, rej) => {
      const tx = this._db.transaction('users', 'readonly'),
        req = tx.objectStore('users').index('email').get(email);
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => rej(req.error);
    });
  },
  async authenticate(email, password) {
    if (SB.ok()) {
      try {
        const s = await SB._fetch('/auth/v1/token?grant_type=password', 'POST', { email, password });
        SB.guardarSessao(s);
      } catch (e) {
        if (e.codigo === 'invalid_credentials' || e.codigo === 'validation_failed') return null;
        if (e.codigo === 'email_not_confirmed')
          throw erroLoja('Confirme seu e-mail pelo link que enviamos antes de entrar.');
        throw e;
      }
      return this.eu();
    }
    const u = await this.findUserByEmail(email);
    if (!u) return null;
    const v = await Senha.verificar(password, u.password);
    if (!v.ok) return null;
    // Conta antiga (btoa): troca para o hash novo agora que a senha foi confirmada
    if (v.atualizar) await this.updateUser(u.id, { password });
    const { password: _, ...safe } = u;
    return safe;
  },
  // Modo nuvem: cria a conta. Toda conta nasce como cliente (regra do banco).
  // Devolve { user } já logado, ou { confirmar: true } se falta clicar no link do e-mail.
  async _signup(d) {
    const volta = encodeURIComponent(location.origin + location.pathname);
    try {
      return await SB._fetch(`/auth/v1/signup?redirect_to=${volta}`, 'POST', {
        email: d.email,
        password: d.password,
        data: { name: d.name },
      });
    } catch (e) {
      const msgs = {
        user_already_exists: 'E-mail já cadastrado.',
        email_exists: 'E-mail já cadastrado.',
        weak_password: 'Senha muito fraca. Escolha outra.',
        email_address_invalid: 'E-mail inválido.',
        validation_failed: 'E-mail inválido.',
        email_address_not_authorized: 'O envio de e-mails da loja ainda não foi configurado.',
        over_email_send_rate_limit: 'Muitos cadastros em pouco tempo. Tente de novo mais tarde.',
      };
      throw msgs[e.codigo] ? erroLoja(msgs[e.codigo]) : e;
    }
  },
  async pedirNovaSenha(email) {
    const volta = encodeURIComponent(location.origin + location.pathname);
    try {
      await SB._fetch(`/auth/v1/recover?redirect_to=${volta}`, 'POST', { email });
    } catch (e) {
      const msgs = {
        over_email_send_rate_limit: 'Muitos pedidos em pouco tempo. Tente de novo mais tarde.',
        email_address_not_authorized: 'O envio de e-mails da loja ainda não foi configurado.',
        validation_failed: 'E-mail inválido.',
      };
      throw msgs[e.codigo] ? erroLoja(msgs[e.codigo]) : e;
    }
  },
  async cadastrar(d) {
    const s = await this._signup(d);
    if (!s.access_token) return { confirmar: true };
    SB.guardarSessao(s);
    return { user: await this.eu() };
  },
  async createUser(d) {
    d = {
      ...d,
      email: String(d.email || '')
        .trim()
        .toLowerCase(),
    };
    // Modo nuvem: só o Admin chega aqui (painel). A sessão dele não muda.
    if (SB.ok()) {
      const s = await this._signup(d);
      const r = await SB.sel('profiles', `auth_id=eq.${(s.user || s).id}`);
      if (!r.length) throw erroLoja('E-mail já cadastrado.');
      if (d.role && d.role !== 'cliente')
        await SB.rpc('definir_papel', { p_usuario: r[0].id, p_papel: d.role });
      return r[0].id;
    }
    const hash = await Senha.hash(d.password);
    return this._add('users', { ...d, password: hash, createdAt: new Date().toISOString() });
  },
  async updateUser(id, d) {
    if (SB.ok()) {
      // A senha só pode ser trocada pela própria pessoa logada
      if (d.password)
        await SB._fetch('/auth/v1/user', 'PUT', { password: d.password }, await SB.token());
      const p = {};
      if (d.name !== undefined) p.name = d.name;
      if (d.phone !== undefined) p.phone = d.phone;
      if (d.avatarColor !== undefined) p.avatar_color = d.avatarColor;
      if (Object.keys(p).length) await SB.upd('profiles', id, p);
      if (d.role !== undefined) await SB.rpc('definir_papel', { p_usuario: id, p_papel: d.role });
      return true;
    }
    const ex = await this._get('users', id);
    if (!ex) return false;
    const upd = { ...ex, ...d };
    if (d.password) upd.password = await Senha.hash(d.password);
    await this._put('users', upd);
    return true;
  },
  async deleteUser(id) {
    if (SB.ok()) return SB.rpc('remover_usuario', { p_usuario: id });
    return this._del('users', id);
  },
  async get(table, id) {
    if (SB.ok()) {
      const map = { products: this.np, orders: this.no, messages: this.nm };
      const rows = await SB.sel(table, `id=eq.${id}&limit=1`);
      return rows.length ? (map[table] ? map[table].call(this, rows[0]) : rows[0]) : null;
    }
    return this._get(table, id);
  },
  async put(table, data) {
    return this._put(table, data);
  },

  // ================================================================
  //  PRODUCTS
  // ================================================================
  async getAllProducts() {
    if (SB.ok()) {
      const r = await SB.sel('products', 'order=created_at.desc');
      this.produtosEm = Date.now();
      return r.map((p) => this.np(p));
    }
    return this._all('products');
  },
  async saveProduct(d) {
    if (SB.ok()) {
      const p = {
        name: d.name,
        category: d.category || '',
        description: d.description || '',
        price_retail: d.priceRetail,
        price_wholesale: d.priceWholesale,
        stock: d.stock || 0,
        size_stock: d.sizeStock || {},
        sizes: d.sizes || '',
        image_url: d.imageUrl || '',
        image_data: d.imageData || '',
        active: d.active !== false,
      };
      if (d.id) {
        await SB.upd('products', d.id, p);
        return d.id;
      }
      const r = await SB.ins('products', p);
      return r?.id;
    }
    if (d.id) {
      const ex = await this._get('products', d.id);
      await this._put('products', { ...ex, ...d });
      return d.id;
    }
    return this._add('products', { ...d, active: true, salesCount: 0, createdAt: new Date().toISOString() });
  },

  // ================================================================
  //  CART (sempre local)
  // ================================================================
  _ckey() {
    let k = sessionStorage.getItem('aiq_c');
    if (!k) {
      k = 'c' + Date.now();
      sessionStorage.setItem('aiq_c', k);
    }
    return k;
  },
  async getCart() {
    const r = await this._get('cart', this._ckey());
    return r ? r.items : [];
  },
  async saveCart(items) {
    return this._put('cart', { sessionKey: this._ckey(), items });
  },
  async clearCart() {
    return this._del('cart', this._ckey());
  },

  // ================================================================
  //  ORDERS
  // ================================================================
  // Itens do carrinho no formato que o banco espera: ele mesmo busca nome, preço e estoque
  _itens(cart) {
    return cart.map((i) => ({ id: i.product.id, qty: i.qty, size: i.size || '' }));
  },
  // Modo nuvem: totais calculados pelo banco
  async cotarPedido(cart, { cupom, tipo, cep }) {
    return SB.rpc('cotar_pedido', {
      p_itens: this._itens(cart),
      p_cupom: cupom || '',
      p_entrega: tipo,
      p_cep: cep || '',
    });
  },
  // Modo nuvem: confere tudo, baixa o estoque e grava o pedido de uma vez. O total vai só para
  // o banco recusar se for diferente do que a pessoa viu na tela.
  async criarPedido(cart, { cupom, tipo, endereco, total }) {
    return SB.rpc('criar_pedido', {
      p_itens: this._itens(cart),
      p_cupom: cupom || '',
      p_entrega: tipo,
      p_endereco: tipo === 'entrega' ? endereco : {},
      p_total: total,
    });
  },
  async buscarCupom(codigo) {
    if (SB.ok()) return SB.rpc('validar_cupom', { p_codigo: codigo });
    return CUPONS[codigo] ? { code: codigo, ...CUPONS[codigo] } : null;
  },
  // Só no modo local (na nuvem é criarPedido)
  async createOrder(d) {
    return this._add('orders', {
      ...d,
      date: new Date().toISOString(),
      // cartão aprovado nasce confirmado; PIX nasce aguardando até a loja conferir o pagamento
      paymentConfirmed: !!d.paymentConfirmed,
      status: d.paymentConfirmed ? 'Confirmado' : 'Aguardando pagamento',
    });
  },
  async updateOrderStatus(id, status) {
    // Na nuvem, o banco também devolve ou baixa o estoque e avisa no chat
    if (SB.ok()) return SB.rpc('mudar_status', { p_pedido: id, p_status: status });
    const o = await this._get('orders', id);
    if (o) {
      o.status = status;
      await this._put('orders', o);
    }
  },
  async confirmPayment(id) {
    if (SB.ok()) return SB.rpc('confirmar_pagamento', { p_pedido: id });
    const o = await this._get('orders', id);
    if (o) {
      o.paymentConfirmed = true;
      o.status = 'Confirmado';
      await this._put('orders', o);
    }
  },
  // Só no modo local. qty > 0 baixa o estoque (venda); qty < 0 devolve (cancelamento). size: tamanho, se houver.
  async updateProductStock(id, qty, size = '') {
    const p = await this._get('products', id);
    if (p) {
      const b = Calc.baixaEstoque(p, size, qty);
      p.stock = b.stock;
      p.sizeStock = b.sizeStock;
      p.salesCount = Math.max(0, (p.salesCount || 0) + qty);
      await this._put('products', p);
    }
  },
  async getAllOrders() {
    if (SB.ok()) {
      const r = await SB.sel('orders', 'order=created_at.desc');
      return r.map((o) => this.no(o));
    }
    return (await this._all('orders')).sort((a, b) => new Date(b.date) - new Date(a.date));
  },
  async getOrdersByUser(uid) {
    if (SB.ok()) {
      const r = await SB.sel('orders', `user_id=eq.${uid}&order=created_at.desc`);
      return r.map((o) => this.no(o));
    }
    const all = await this._idx('orders', 'userId', uid);
    return all.sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  // ================================================================
  //  MESSAGES
  // ================================================================
  async addMessage(d) {
    if (SB.ok()) {
      // Mensagens do sistema são criadas pelo próprio banco
      if (d.type === 'system') return null;
      return SB.rpc('enviar_mensagem', { p_pedido: d.orderId, p_texto: d.text });
    }
    return this._add('messages', { ...d, date: new Date().toISOString(), readBy: d.readBy || [] });
  },
  async getMessagesByOrder(oid) {
    if (SB.ok()) {
      const r = await SB.sel('messages', `order_id=eq.${oid}&order=created_at.asc`);
      return r.map((m) => this.nm(m));
    }
    const msgs = await this._idx('messages', 'orderId', oid);
    return msgs.sort((a, b) => new Date(a.date) - new Date(b.date));
  },
  async getAllMessages() {
    if (SB.ok()) {
      const r = await SB.sel('messages', 'order=created_at.desc');
      return r.map((m) => this.nm(m));
    }
    return (await this._all('messages')).sort((a, b) => new Date(b.date) - new Date(a.date));
  },
  // Modo nuvem: marca a conversa inteira como lida
  async marcarLidas(orderId) {
    return SB.rpc('marcar_lidas', { p_pedido: orderId });
  },
  async markReadByUser(msgId, userId) {
    const m = await this._get('messages', msgId);
    if (m) {
      if (!m.readBy) m.readBy = [];
      if (!m.readBy.includes(userId)) m.readBy.push(userId);
      await this._put('messages', m);
    }
  },

  // ================================================================
  //  SISTEMA (painel do Admin)
  // ================================================================
  async painelSistema() {
    if (SB.ok()) return SB.rpc('painel_sistema', {});
    const [pedidos, usuarios] = await Promise.all([this.getAllOrders(), this.getAllUsers()]);
    return { ...Calc.porDia(pedidos, usuarios), usuarios: usuarios.length, ultimosErros: [] };
  },
  // Guarda um erro do site para o Admin ver. Nunca atrapalha quem está comprando
  _erros: 0,
  async registrarErro(texto) {
    if (!SB.ok() || this._erros++ >= 5) return;
    try {
      await SB.rpc('registrar_erro', { p_texto: String(texto), p_tela: G.view || '' });
    } catch (e) {
      // sem conexão: não há o que fazer
    }
  },

  // ================================================================
  //  EXPORT / IMPORT
  // ================================================================
  async exportData() {
    const [u, p, o, m] = await Promise.all([
      this.getAllUsers(),
      this.getAllProducts(),
      this.getAllOrders(),
      this.getAllMessages(),
    ]);
    return JSON.stringify(
      { users: u, products: p, orders: o, messages: m, exportedAt: new Date().toISOString() },
      null,
      2,
    );
  },
  async importData(js) {
    // Importar gravaria só no navegador e ignoraria o banco na nuvem: bloqueia nesse modo
    if (SB.ok()) throw new Error('Importação indisponível com o banco na nuvem ativo.');
    const d = JSON.parse(js);
    if (d.products) {
      await this._clr('products');
      for (const p of d.products) await this._put('products', p);
    }
    if (d.orders) {
      await this._clr('orders');
      for (const o of d.orders) await this._put('orders', o);
    }
    if (d.messages) {
      await this._clr('messages');
      for (const m of d.messages) await this._put('messages', m);
    }
  },
};
