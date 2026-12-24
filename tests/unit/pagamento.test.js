// Funções do Supabase (supabase/functions) com o Mercado Pago e o banco simulados
const test = require('node:test');
const assert = require('node:assert');
const env = { SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'srv', MP_ACCESS_TOKEN: 'tok' };
let funcao;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (f) => (funcao = f) };
require('../../supabase/functions/pagar/index.ts');
const pagar = funcao;
require('../../supabase/functions/mp-aviso/index.ts');
const aviso = funcao;

const daqui = (min) => new Date(Date.now() + min * 60000).toISOString();
// respostas: [trecho do endereço, corpo, status]
function rede(respostas) {
  const chamadas = [];
  globalThis.fetch = async (url, op = {}) => {
    chamadas.push({ url, ...op, corpo: op.body && JSON.parse(op.body) });
    const [, corpo, status = 200] = respostas.find(([t]) => url.includes(t)) ?? assert.fail(`rede inesperada: ${url}`);
    return new Response(JSON.stringify(corpo), { status });
  };
  return chamadas;
}
const pedir = (corpo, auth = 'Bearer ana') =>
  pagar(new Request('http://f/pagar', { method: 'POST', headers: auth ? { Authorization: auth, apikey: 'pub' } : {}, body: JSON.stringify(corpo) }));
const pedido = { id: 7, total: 0.5, status: 'Aguardando pagamento', payment_confirmed: false, expira_em: daqui(10) };

test('pagar usa o valor do banco e a sessão da pessoa', async () => {
  const c = rede([['/orders', [pedido]], ['preferences', { init_point: 'https://mp/x' }]]);
  const r = await pedir({ pedido: 7, total: 0.01 });
  assert.deepEqual(await r.json(), { url: 'https://mp/x' });
  assert.equal(c[0].headers.Authorization, 'Bearer ana');
  assert.equal(c[1].corpo.items[0].unit_price, 0.5);
  assert.equal(c[1].corpo.external_reference, '7');
  assert.equal(c[1].corpo.expiration_date_to, pedido.expira_em);
});
test('pagar recusa visitante, pedido alheio, pago, vencido e id inválido', async () => {
  for (const [linhas, corpo, auth, status] of [
    [[pedido], { pedido: 7 }, null, 401],
    [[], { pedido: 7 }, 'Bearer ana', 404],
    [[{ ...pedido, payment_confirmed: true }], { pedido: 7 }, 'Bearer ana', 400],
    [[{ ...pedido, expira_em: daqui(-1) }], { pedido: 7 }, 'Bearer ana', 400],
    [[pedido], { pedido: '7&select=*' }, 'Bearer ana', 400],
  ]) {
    const c = rede([['/orders', linhas]]);
    assert.equal((await pedir(corpo, auth)).status, status);
    assert.ok(!c.some((x) => x.url.includes('mercadopago')));
  }
});
const pg = { status: 'approved', external_reference: '7', currency_id: 'BRL', transaction_amount: 0.5, payment_type_id: 'bank_transfer', date_approved: daqui(0) };
const avisar = (id = '123', tipo = 'payment') =>
  aviso(new Request(`http://f/mp-aviso?type=${tipo}&data.id=${id}`, { method: 'POST', body: JSON.stringify({ data: { id }, status: 'approved' }) }));

test('aviso consulta o Mercado Pago e grava o que ele respondeu', async () => {
  const c = rede([['payments/123', { ...pg, status: 'pending' }], ['registrar_pagamento', 'aguardando']]);
  assert.equal((await avisar()).status, 200);
  assert.equal(c[1].corpo.p_situacao, 'pending'); // o "approved" do corpo do aviso é ignorado
  assert.equal(c[1].corpo.p_tipo, 'pix');
  assert.equal(c.length, 2);
});
test('aviso falso ou de outro assunto não chega ao banco', async () => {
  let c = rede([['payments/', {}, 404]]);
  assert.equal((await avisar('999')).status, 200);
  assert.equal(c.length, 1);
  c = rede([]);
  await avisar('123', 'merchant_order');
  await avisar('../x');
  assert.equal(c.length, 0);
});
test('pagamento fora do prazo é devolvido uma vez só; falha pede novo aviso', async () => {
  let c = rede([['/refunds', {}, 201], ['payments/123', pg], ['registrar_pagamento', 'devolver']]);
  assert.equal((await avisar()).status, 200);
  assert.equal(c[2].headers['X-Idempotency-Key'], 'devolucao-123');
  c = rede([['/refunds', {}, 500], ['payments/123', pg], ['registrar_pagamento', 'devolver']]);
  assert.equal((await avisar()).status, 502);
  rede([['payments/123', {}, 500]]);
  assert.equal((await avisar()).status, 502);
});
