const test = require('node:test');
const assert = require('node:assert');
const Calc = require('../../js/calc.js');

const prod = (id, o = {}) => ({
  id,
  name: 'P' + id,
  category: 'Vestidos',
  priceRetail: 100,
  priceWholesale: 80,
  stock: 10,
  active: true,
  ...o,
});
const CUPONS = {
  PCT10: { tipo: 'pct', val: 10 },
  FIXO20: { tipo: 'fixo', val: 20 },
  FRETE0: { tipo: 'frete', val: 0 },
};

test('arred arredonda para centavos', () => {
  assert.strictEqual(Calc.arred(267.594), 267.59);
  assert.strictEqual(Calc.arred(1.005), 1.01);
  assert.strictEqual(Calc.arred(0.1 + 0.2), 0.3);
});

test('carrinho: varejo abaixo do mínimo, atacado a partir dele', () => {
  const um = [{ product: prod(1), qty: 2 }];
  assert.deepStrictEqual(Calc.carrinho(um, 3), { n: 2, isW: false, sub: 200 });
  const tres = [
    { product: prod(1), qty: 2 },
    { product: prod(2), qty: 1 },
  ];
  assert.deepStrictEqual(Calc.carrinho(tres, 3), { n: 3, isW: true, sub: 240 });
});

test('desconto: percentual, fixo (limitado ao subtotal), frete e cupom inexistente', () => {
  assert.strictEqual(Calc.desconto(200, 'PCT10', CUPONS), 20);
  assert.strictEqual(Calc.desconto(200, 'FIXO20', CUPONS), 20);
  assert.strictEqual(Calc.desconto(15, 'FIXO20', CUPONS), 15);
  assert.strictEqual(Calc.desconto(200, 'FRETE0', CUPONS), 0);
  assert.strictEqual(Calc.desconto(200, 'NAOEXISTE', CUPONS), 0);
  assert.strictEqual(Calc.desconto(200, null, CUPONS), 0);
});

test('cupomDeFrete só é verdadeiro para cupom do tipo frete', () => {
  assert.strictEqual(Calc.cupomDeFrete('FRETE0', CUPONS), true);
  assert.strictEqual(Calc.cupomDeFrete('PCT10', CUPONS), false);
  assert.strictEqual(Calc.cupomDeFrete(null, CUPONS), false);
});

test('taxaPagamento: débito 3%, crédito 5%, PIX zero', () => {
  const t = { debitoTaxa: 0.03, creditoTaxa: 0.05 };
  assert.strictEqual(Calc.taxaPagamento(129.9, 'debito', t), 3.9);
  assert.strictEqual(Calc.taxaPagamento(129.9, 'credito', t), 6.5);
  assert.strictEqual(Calc.taxaPagamento(129.9, 'pix', t), 0);
});

test('frete por distância usa a tabela e o último valor como teto', () => {
  const tab = [
    { atekm: 5, valor: 0 },
    { atekm: 15, valor: 8 },
    { atekm: 999, valor: 40 },
  ];
  assert.strictEqual(Calc.fretePorKm(5, tab), 0);
  assert.strictEqual(Calc.fretePorKm(6, tab), 8);
  assert.strictEqual(Calc.fretePorKm(5000, tab), 40);
  assert.strictEqual(
    Calc.estimarKm({ localidade: 'Manaus', uf: 'AM' }, { localidade: 'manaus', uf: 'AM' }),
    5,
  );
  assert.strictEqual(
    Calc.estimarKm({ localidade: 'Manaus', uf: 'AM' }, { localidade: 'Parintins', uf: 'AM' }),
    40,
  );
  assert.strictEqual(
    Calc.estimarKm({ localidade: 'Manaus', uf: 'AM' }, { localidade: 'São Paulo', uf: 'SP' }),
    200,
  );
});

test('total soma frete e taxa e subtrai o desconto, sem erro de ponto flutuante', () => {
  assert.strictEqual(Calc.total({ sub: 259.8, desc: 25.98, frete: 8, taxa: 7.79 }), 249.61);
});

test('ajustarEstoque remove esgotados/pausados, reduz quantidades e não altera a entrada', () => {
  const cart = [
    { product: prod(1, { stock: 5 }), qty: 3 },
    { product: prod(2, { stock: 5 }), qty: 4 },
    { product: prod(3, { stock: 5 }), qty: 1 },
    { product: prod(4, { stock: 5 }), qty: 1 },
  ];
  const copia = JSON.stringify(cart);
  const produtos = [
    prod(1, { stock: 5, priceRetail: 110 }),
    prod(2, { stock: 2 }),
    prod(3, { stock: 0 }),
    prod(4, { stock: 9, active: false }),
  ];
  const r = Calc.ajustarEstoque(cart, produtos);
  assert.deepStrictEqual(
    r.cart.map((i) => [i.product.id, i.qty]),
    [
      [1, 3],
      [2, 2],
    ],
  );
  assert.strictEqual(r.cart[0].product.priceRetail, 110);
  assert.strictEqual(r.avisos.length, 3);
  assert.strictEqual(JSON.stringify(cart), copia);
});

test('itemDePedido guarda só o necessário e descarta a imagem', () => {
  const item = {
    qty: 2,
    product: prod(7, {
      imageData: 'data:image/png;base64,AAAA',
      imageUrl: 'x',
      description: 'longa',
      stock: 3,
    }),
  };
  const r = Calc.itemDePedido(item);
  assert.deepStrictEqual(Object.keys(r.product).sort(), [
    'category',
    'id',
    'name',
    'priceRetail',
    'priceWholesale',
  ]);
  assert.strictEqual(r.qty, 2);
});

test('tamanhos: separa, padroniza e remove repetidos', () => {
  assert.deepStrictEqual(Calc.tamanhos({ sizes: 'p, M ; g/GG, m' }).join('|'), 'P|M|G|GG');
  assert.strictEqual(Calc.tamanhos({ sizes: '' }).length, 0);
  assert.strictEqual(Calc.tamanhos({}).length, 0);
});
test('chave: tamanhos diferentes são linhas diferentes', () => {
  const p = { id: 7 };
  assert.notStrictEqual(Calc.chave({ product: p, size: 'P' }), Calc.chave({ product: p, size: 'M' }));
});
test('ajustarEstoque soma os tamanhos do mesmo produto', () => {
  const p = { id: 1, name: 'V', stock: 3, active: true };
  const r = Calc.ajustarEstoque(
    [
      { product: p, qty: 2, size: 'P' },
      { product: p, qty: 2, size: 'M' },
    ],
    [p],
  );
  assert.strictEqual(
    r.cart.reduce((s, i) => s + i.qty, 0),
    3,
  );
  assert.strictEqual(r.avisos.length, 1);
});
test('itemDePedido guarda o tamanho', () => {
  assert.strictEqual(Calc.itemDePedido({ qty: 1, size: 'G', product: { id: 1, name: 'x' } }).size, 'G');
});

test('estoque por tamanho: disponível, baixa e devolução', () => {
  const p = { id: 1, stock: 5, sizeStock: { P: 3, M: 2, G: 0 } };
  assert.strictEqual(Calc.porTamanho(p), true);
  assert.strictEqual(Calc.estoqueDe(p, 'P'), 3);
  assert.strictEqual(Calc.estoqueDe(p, 'G'), 0);
  assert.strictEqual(Calc.estoqueDe(p, ''), 5);
  const b = Calc.baixaEstoque(p, 'P', 2);
  assert.deepStrictEqual(b, { stock: 3, sizeStock: { P: 1, M: 2, G: 0 } });
  const d = Calc.baixaEstoque({ ...p, ...b }, 'P', -2);
  assert.strictEqual(d.sizeStock.P, 3);
  assert.strictEqual(Calc.baixaEstoque({ id: 2, stock: 4 }, '', 1).stock, 3);
});
test('ajustarEstoque respeita o estoque de cada tamanho', () => {
  const p = { id: 1, name: 'V', stock: 4, active: true, sizeStock: { P: 1, M: 3 } };
  const cart = [
    { product: p, qty: 2, size: 'P' },
    { product: p, qty: 2, size: 'M' },
  ];
  const r = Calc.ajustarEstoque(cart, [p]);
  assert.deepStrictEqual(
    r.cart.map((i) => i.qty),
    [1, 2],
  );
  assert.strictEqual(r.avisos.length, 1);
  const sem = Calc.ajustarEstoque([{ product: p, qty: 1, size: 'G' }], [p]);
  assert.strictEqual(sem.cart.length, 0);
});
test('qtdNoCarrinho conta só o tamanho quando o estoque é por tamanho', () => {
  const p = { id: 1, sizeStock: { P: 1, M: 1 } };
  const cart = [
    { product: p, qty: 2, size: 'P' },
    { product: p, qty: 1, size: 'M' },
  ];
  assert.strictEqual(Calc.qtdNoCarrinho(cart, p, 'P'), 2);
  assert.strictEqual(Calc.qtdNoCarrinho(cart, { id: 1 }, 'P'), 3);
});
test('telefone aceita celular e fixo com DDD e recusa o resto', () => {
  for (const t of ['(92) 98888-7777', '92988887777', '+55 92 98888-7777', '092 98888-7777'])
    assert.strictEqual(Calc.telefone(t), '92988887777', t);
  assert.strictEqual(Calc.telefone('(92) 3333-4444'), '9233334444');
  for (const t of ['', null, '98888-7777', '(92) 88888-7777', '(02) 98888-7777', '123', '9298888777766'])
    assert.strictEqual(Calc.telefone(t), '', String(t));
});
test('mascaraTelefone formata enquanto a pessoa digita', () => {
  assert.strictEqual(Calc.mascaraTelefone('9'), '9');
  assert.strictEqual(Calc.mascaraTelefone('92988'), '(92) 988');
  assert.strictEqual(Calc.mascaraTelefone('9233334444'), '(92) 3333-4444');
  assert.strictEqual(Calc.mascaraTelefone('+55 92 98888-7777'), '(92) 98888-7777');
});

test('porDia agrupa por dia e não conta cancelado nem não pago como venda', () => {
  const hoje = new Date(2026, 11, 23, 12);
  const p = (dia, extra) => ({ date: new Date(2026, 11, dia, 10), total: 10.1, status: 'Entregue', paymentConfirmed: true, ...extra });
  const r = Calc.porDia(
    [p(23), p(23), p(23, { status: 'Cancelado', canceladoPorPrazo: true, paymentConfirmed: false }), p(22, { paymentConfirmed: false }), p(1)],
    [{ createdAt: new Date(2026, 11, 10, 9) }, {}],
    14,
    hoje,
  );
  assert.equal(r.dias.length, 14);
  assert.equal(r.dias[0].dia, '2026-12-10');
  assert.deepEqual(r.dias[13], { dia: '2026-12-23', vendas: 20.2, pedidos: 3, vencidos: 1, cadastros: 0, erros: 0 });
  assert.equal(r.dias[12].vendas, 0);
  assert.equal(r.dias[0].cadastros, 1);
  assert.deepEqual(r.status, { Entregue: 4, Cancelado: 1 });
});
