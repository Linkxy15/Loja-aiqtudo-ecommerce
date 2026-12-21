// ================================================================
//  AIQTUDO — Cálculos do carrinho (funções puras, sem DOM nem banco)
//  Ficam isolados aqui para serem testados em Node (npm test).
// ================================================================
const Calc = {
  // Arredonda para centavos (evita 267.5940000001 em totais e taxas)
  arred(v) {
    return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
  },

  // Quantidade de peças, se vale preço de atacado e subtotal
  carrinho(cart, minAtacado) {
    const n = cart.reduce((s, i) => s + i.qty, 0);
    const isW = n >= minAtacado;
    const sub = this.arred(
      cart.reduce((s, i) => s + (isW ? i.product.priceWholesale : i.product.priceRetail) * i.qty, 0),
    );
    return { n, isW, sub };
  },

  // Desconto do cupom em reais ('pct' e 'fixo'; o cupom 'frete' não tem desconto em reais)
  desconto(sub, codigo, cupons) {
    const c = codigo && cupons[codigo];
    if (!c) return 0;
    if (c.tipo === 'pct') return this.arred(sub * (c.val / 100));
    if (c.tipo === 'fixo') return this.arred(Math.min(c.val, sub));
    return 0;
  },

  // O cupom aplicado zera o frete?
  cupomDeFrete(codigo, cupons) {
    return !!(codigo && cupons[codigo] && cupons[codigo].tipo === 'frete');
  },

  // Taxa do cartão sobre o subtotal. PIX não tem taxa.
  taxaPagamento(sub, tipo, taxas) {
    if (tipo === 'debito') return this.arred(sub * taxas.debitoTaxa);
    if (tipo === 'credito') return this.arred(sub * taxas.creditoTaxa);
    return 0;
  },

  // Distância estimada (km) a partir dos dados do ViaCEP da loja e do cliente
  estimarKm(dLoja, dCli) {
    const up = (s) => String(s || '').toUpperCase();
    if (up(dLoja.localidade) === up(dCli.localidade)) return 5;
    if (up(dLoja.uf) === up(dCli.uf)) return 40;
    return 200;
  },

  // Valor da tabela de frete para uma distância
  fretePorKm(km, tabela) {
    for (const row of tabela) if (km <= row.atekm) return row.valor;
    return tabela[tabela.length - 1].valor;
  },

  total({ sub, desc, frete, taxa }) {
    return this.arred(sub + frete + taxa - desc);
  },

  // Lista de tamanhos de um produto a partir do texto "P, M, G" (aceita vírgula, ponto e vírgula, barra)
  tamanhos(produto) {
    return String((produto && produto.sizes) || '')
      .split(/[,;/]+/)
      .map((t) => t.trim().toUpperCase())
      .filter((t, i, a) => t && a.indexOf(t) === i);
  },

  // Chave de uma linha do carrinho: o mesmo produto em tamanhos diferentes são linhas diferentes
  chave(item) {
    return `${item.product.id}|${item.size || ''}`;
  },

  // Confere o carrinho com o estoque atual. Não altera os argumentos.
  // O estoque é do produto (soma de todos os tamanhos). Remove itens esgotados/pausados,
  // reduz quantidades e atualiza os dados do produto.
  ajustarEstoque(cart, produtos) {
    const avisos = [];
    const novo = [];
    const usado = {};
    for (const item of cart) {
      const atual = produtos.find((p) => p.id === item.product.id);
      const total = atual && atual.active !== false ? atual.stock || 0 : 0;
      const disp = total - (usado[item.product.id] || 0);
      if (disp <= 0) {
        avisos.push(`"${item.product.name}" esgotou e saiu do carrinho.`);
        continue;
      }
      let qty = item.qty;
      if (qty > disp) {
        qty = disp;
        avisos.push(`"${item.product.name}": só restam ${total} unidade(s); ajustamos a quantidade.`);
      }
      usado[item.product.id] = (usado[item.product.id] || 0) + qty;
      novo.push({ ...item, qty, product: atual });
    }
    return { cart: novo, avisos };
  },

  // Dados mínimos do produto guardados no pedido (sem a imagem em base64, que pesava muito)
  itemDePedido(item) {
    const p = item.product;
    return {
      qty: item.qty,
      size: item.size || '',
      product: {
        id: p.id,
        name: p.name,
        category: p.category || '',
        priceRetail: p.priceRetail,
        priceWholesale: p.priceWholesale,
      },
    };
  },
};

if (typeof module !== 'undefined') module.exports = Calc; // permite testar em Node
