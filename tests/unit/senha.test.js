const test = require('node:test');
const assert = require('node:assert');
const Senha = require('../../js/senha.js');

test('hash gera formato pbkdf2 com salt diferente a cada vez', async () => {
  const a = await Senha.hash('abc12345');
  const b = await Senha.hash('abc12345');
  assert.match(a, /^pbkdf2\$150000\$/);
  assert.notStrictEqual(a, b);
  assert.ok(!a.includes('abc12345'));
});
test('verificar aceita a senha certa e recusa a errada', async () => {
  const h = await Senha.hash('abc12345');
  assert.deepStrictEqual(await Senha.verificar('abc12345', h), { ok: true, atualizar: false });
  assert.strictEqual((await Senha.verificar('abc12346', h)).ok, false);
});
test('conta antiga em btoa entra e pede atualização', async () => {
  const r = await Senha.verificar('diretor123', btoa('diretor123'));
  assert.deepStrictEqual(r, { ok: true, atualizar: true });
  assert.strictEqual((await Senha.verificar('x', btoa('diretor123'))).ok, false);
});
test('valores vazios nunca autenticam', async () => {
  assert.strictEqual((await Senha.verificar('x', '')).ok, false);
  assert.strictEqual((await Senha.verificar('x', null)).ok, false);
});
test('força mínima da senha', () => {
  assert.ok(Senha.forca('abc123'));
  assert.ok(Senha.forca('abcdefgh'));
  assert.ok(Senha.forca('12345678'));
  assert.strictEqual(Senha.forca('abcdef12'), '');
});
