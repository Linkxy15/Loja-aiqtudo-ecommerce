const test = require('node:test');
const assert = require('node:assert');
const PIX = require('../../js/pix.js');

// Lê os campos TLV (ID de 2 dígitos + tamanho de 2 dígitos + valor)
function tlv(s) {
  const out = [];
  for (let i = 0; i < s.length; ) {
    const len = Number(s.slice(i + 2, i + 4));
    out.push([s.slice(i, i + 2), s.slice(i + 4, i + 4 + len)]);
    i += 4 + len;
  }
  return out;
}
const cfg = { tipo: 'email', chave: 'loja@exemplo.com', nome: 'AiqTudo Moda' };

test('CRC16-CCITT bate com o vetor de referência', () => {
  assert.strictEqual(PIX.crc16('123456789'), '29B1');
});

test('payload tem os campos na ordem certa e CRC válido', () => {
  const p = PIX.payload(cfg, 123.4, 'Manaus');
  assert.deepStrictEqual(
    tlv(p).map((x) => x[0]),
    ['00', '01', '26', '52', '53', '54', '58', '59', '60', '62', '63'],
  );
  assert.strictEqual(PIX.crc16(p.slice(0, -4)), p.slice(-4));
  const d = Object.fromEntries(tlv(p));
  assert.strictEqual(d['54'], '123.40');
  assert.strictEqual(d['53'], '986');
  assert.strictEqual(d['59'], 'AIQTUDO MODA');
  assert.strictEqual(d['60'], 'MANAUS');
  assert.deepStrictEqual(tlv(d['26']), [
    ['00', 'br.gov.bcb.pix'],
    ['01', 'loja@exemplo.com'],
  ]);
});

test('nome e cidade perdem acentos e respeitam os limites do BR Code', () => {
  const d = Object.fromEntries(
    tlv(PIX.payload({ ...cfg, nome: 'Açaí & Cia da Moda Feminina Ltda' }, 10, 'São José dos Pinhais')),
  );
  assert.ok(d['59'].length <= 25 && /^[A-Z0-9 .\-]+$/.test(d['59']));
  assert.ok(d['60'].length <= 15);
});

test('chave de telefone, CPF e CNPJ são normalizadas', () => {
  assert.strictEqual(PIX.chave('telefone', '(92) 99999-9999'), '+5592999999999');
  assert.strictEqual(PIX.chave('telefone', '+5592999999999'), '+5592999999999');
  assert.strictEqual(PIX.chave('cpf', '123.456.789-09'), '12345678909');
  assert.strictEqual(PIX.chave('cnpj', '12.345.678/0001-95'), '12345678000195');
});

test('sem chave dá erro; sem valor não inclui o campo 54', () => {
  assert.throws(() => PIX.payload({ ...cfg, chave: '' }, 10, 'Manaus'));
  assert.ok(!tlv(PIX.payload(cfg, 0, 'Manaus')).some((x) => x[0] === '54'));
});
