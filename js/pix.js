// ================================================================
//  AIQTUDO — PIX "Copia e Cola" (BR Code estático, padrão EMV do Banco Central)
//  Gera o payload que qualquer app de banco entende (QR Code ou colar o código).
//  Configuração da chave: js/config.js PIX_CONFIG
// ================================================================
const PIX = {
  // Remove acentos e caracteres fora do padrão aceito pelo BR Code
  _txt(s, max) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9 .\-]/g, '')
      .trim()
      .toUpperCase()
      .slice(0, max);
  },

  // Campo EMV: ID (2) + tamanho (2) + valor
  _f(id, val) {
    const v = String(val);
    return id + String(v.length).padStart(2, '0') + v;
  },

  // CRC16-CCITT (poly 0x1021, init 0xFFFF) — obrigatório no fim do payload
  crc16(str) {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let b = 0; b < 8; b++) {
        crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  },

  // Normaliza a chave conforme o tipo
  chave(tipo, valor) {
    const v = String(valor || '').trim();
    if (tipo === 'cpf' || tipo === 'cnpj') return v.replace(/\D/g, '');
    if (tipo === 'telefone') {
      const d = v.replace(/\D/g, '');
      return v.startsWith('+') ? '+' + d : '+55' + d.replace(/^55(?=\d{10,11}$)/, '');
    }
    return v; // email / aleatória (EVP) vão como estão
  },

  // Monta o payload. cfg = PIX_CONFIG; valor em reais; cidade da loja; txid opcional (A-Z, 0-9, até 25)
  payload(cfg, valor, cidade, txid) {
    const chave = this.chave(cfg.tipo, cfg.chave);
    if (!chave) throw new Error('Chave PIX não configurada');
    const conta = this._f('00', 'br.gov.bcb.pix') + this._f('01', chave);
    const id = (txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    let p =
      this._f('00', '01') +
      this._f('01', '11') + // 11 = QR estático reutilizável
      this._f('26', conta) +
      this._f('52', '0000') + // categoria do comerciante
      this._f('53', '986'); // moeda: BRL
    const v = Number(valor);
    if (v > 0) p += this._f('54', v.toFixed(2));
    p +=
      this._f('58', 'BR') +
      this._f('59', this._txt(cfg.nome, 25) || 'LOJA') +
      this._f('60', this._txt(cidade, 15) || 'BRASIL') +
      this._f('62', this._f('05', id)) +
      '6304';
    return p + this.crc16(p);
  },
};

// Desenha o QR Code aqui mesmo (js/vendor/qrcode.js), sem depender de outro site
PIX.qrSVG = function (codigo) {
  const q = qrcode(0, 'M');
  q.addData(codigo);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: 'QR Code PIX' });
};

if (typeof module !== 'undefined') module.exports = PIX; // permite testar em Node
