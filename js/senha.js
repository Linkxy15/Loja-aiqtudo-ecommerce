// ================================================================
//  SENHA — hash com PBKDF2-SHA256 (WebCrypto) e salt aleatório
//  Formato salvo: pbkdf2$<iterações>$<salt b64>$<hash b64>
//  Contas antigas (btoa) continuam entrando e são convertidas no login.
// ================================================================
const Senha = {
  ITER: 150000,
  MIN: 8,
  _b64(buf) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
  },
  _unb64(s) {
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  },
  async _derivar(senha, salt, iter) {
    const c = globalThis.crypto.subtle;
    const chave = await c.importKey('raw', new TextEncoder().encode(String(senha)), 'PBKDF2', false, [
      'deriveBits',
    ]);
    return c.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, chave, 256);
  },
  async hash(senha) {
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const h = await this._derivar(senha, salt, this.ITER);
    return `pbkdf2$${this.ITER}$${this._b64(salt)}$${this._b64(h)}`;
  },
  // Retorna { ok, atualizar }: atualizar = true quando o formato salvo é o antigo (btoa)
  async verificar(senha, salvo) {
    if (typeof salvo !== 'string' || !salvo) return { ok: false, atualizar: false };
    if (salvo.startsWith('pbkdf2$')) {
      const [, iter, salt, esperado] = salvo.split('$');
      const h = new Uint8Array(await this._derivar(senha, this._unb64(salt), Number(iter)));
      const e = this._unb64(esperado);
      let dif = h.length ^ e.length;
      for (let i = 0; i < h.length; i++) dif |= h[i] ^ e[i];
      return { ok: dif === 0, atualizar: dif === 0 && Number(iter) < this.ITER };
    }
    let ok = false;
    try {
      ok = salvo === btoa(String(senha));
    } catch (_) {}
    return { ok, atualizar: ok };
  },
  // Regra de força mínima: tamanho e ao menos uma letra e um número
  forca(senha) {
    const s = String(senha || '');
    if (s.length < this.MIN) return `A senha precisa ter pelo menos ${this.MIN} caracteres.`;
    if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
    return '';
  },
};
if (typeof module !== 'undefined') module.exports = Senha;
