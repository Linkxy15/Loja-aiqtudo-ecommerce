// Cria a cobrança de um pedido no Mercado Pago e devolve o endereço da página de pagamento.
// Segredo necessário (Supabase > Edge Functions > Secrets): MP_ACCESS_TOKEN
const SITE = 'https://aiqtudo.pages.dev/';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
// P0001 = mensagem que o site pode mostrar para a pessoa (veja SB._fetch em js/db.js)
const aviso = (message: string, status = 400) => json({ code: 'P0001', message }, status);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const mp = Deno.env.get('MP_ACCESS_TOKEN');
  if (!mp) return aviso('O pagamento online ainda não foi configurado. Fale com a loja.', 503);
  const auth = req.headers.get('Authorization');
  if (!auth) return aviso('Entre na sua conta para pagar.', 401);

  const id = Number((await req.json().catch(() => null))?.pedido);
  if (!Number.isSafeInteger(id) || id < 1) return aviso('Pedido inválido.');
  const base = Deno.env.get('SUPABASE_URL');
  // Lê o pedido com a sessão da própria pessoa: as regras do banco só mostram os pedidos dela
  const r = await fetch(`${base}/rest/v1/orders?id=eq.${id}&select=id,total,status,payment_confirmed,expira_em`, {
    headers: { Authorization: auth, apikey: req.headers.get('apikey') ?? '' },
  });
  if (!r.ok) return aviso('Entre na sua conta para pagar.', 401);
  const [pedido] = await r.json();
  if (!pedido) return aviso('Pedido não encontrado.', 404);
  if (pedido.payment_confirmed) return aviso('Este pedido já está pago.');
  if (pedido.status !== 'Aguardando pagamento' || new Date(pedido.expira_em) <= new Date())
    return aviso('O prazo deste pedido terminou. Faça um novo pedido.');

  const volta = `${SITE}?pedido=${id}`;
  const p = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: { Authorization: `Bearer ${mp}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ id: String(id), title: `Pedido #${id} - AiqTudo Modas`, quantity: 1, currency_id: 'BRL', unit_price: Number(pedido.total) }],
      external_reference: String(id),
      statement_descriptor: 'AIQTUDO',
      back_urls: { success: volta, pending: volta, failure: volta },
      auto_return: 'approved',
      notification_url: `${base}/functions/v1/mp-aviso?source_news=webhooks`,
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }] }, // boleto demora dias
      expires: true,
      expiration_date_to: new Date(pedido.expira_em).toISOString(),
    }),
  });
  const pref = await p.json().catch(() => null);
  if (!p.ok || !pref?.init_point) {
    console.error('Mercado Pago', p.status, JSON.stringify(pref));
    return aviso('Não foi possível abrir o pagamento agora. Tente de novo.', 502);
  }
  return json({ url: pref.init_point });
});
