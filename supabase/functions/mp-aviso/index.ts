// Recebe os avisos de pagamento do Mercado Pago.
// O aviso só traz o número do pagamento e não é digno de confiança: situação, valor e pedido são
// sempre consultados na API do Mercado Pago com a chave da loja. Por isso um aviso falso não
// confirma nada, e repetir um aviso não muda nada.
const API = 'https://api.mercadopago.com/v1/payments/';
const TIPOS: Record<string, string> = { bank_transfer: 'pix', credit_card: 'credito', debit_card: 'debito' };
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
};
const fim = (texto: string, status = 200) =>
  new Response(JSON.stringify({ resultado: texto }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const mp = Deno.env.get('MP_ACCESS_TOKEN');
  if (!mp) return fim('sem configuração', 503);
  const q = new URL(req.url).searchParams;
  const corpo = await req.json().catch(() => null);
  if ((q.get('type') ?? corpo?.type) !== 'payment') return fim('ignorado');
  const id = String(q.get('data.id') ?? corpo?.data?.id ?? '');
  if (!/^\d{1,20}$/.test(id)) return fim('ignorado');

  const r = await fetch(API + id, { headers: { Authorization: `Bearer ${mp}` } });
  if (r.status === 404) return fim('ignorado');
  if (!r.ok) {
    console.error('Mercado Pago', r.status);
    return fim('consulta falhou', 502); // o Mercado Pago avisa de novo mais tarde
  }
  const pg = await r.json();
  if (!/^\d{1,15}$/.test(pg.external_reference ?? '') || pg.currency_id !== 'BRL') return fim('ignorado');

  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const b = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/registrar_pagamento`, {
    method: 'POST',
    headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_id: id,
      p_pedido: Number(pg.external_reference),
      p_situacao: pg.status,
      p_tipo: TIPOS[pg.payment_type_id] ?? 'mercadopago',
      p_valor: pg.transaction_amount,
      p_aprovado: pg.date_approved,
    }),
  });
  if (!b.ok) {
    console.error('Banco', b.status, await b.text());
    return fim('banco falhou', 500);
  }
  const resultado = await b.json();
  if (resultado === 'devolver') {
    // Pago depois do cancelamento, ou pela segunda vez. A chave de idempotência evita devolver em dobro.
    const d = await fetch(`${API}${id}/refunds`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mp}`, 'Content-Type': 'application/json', 'X-Idempotency-Key': `devolucao-${id}` },
      body: '{}',
    });
    if (!d.ok) {
      console.error('Devolução', id, d.status, await d.text());
      return fim('devolução falhou', 502);
    }
  }
  return fim(resultado);
});
