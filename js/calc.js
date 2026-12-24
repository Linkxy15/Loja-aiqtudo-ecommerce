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

  // Produto com estoque separado por tamanho? (p.sizeStock = { P: 3, M: 2, G: 0 })
  porTamanho(p) {
    return !!(p && p.sizeStock && typeof p.sizeStock === 'object' && Object.keys(p.sizeStock).length);
  },
  somaEstoque(sizeStock) {
    return Object.values(sizeStock || {}).reduce((s, n) => s + (parseInt(n) || 0), 0);
  },
  // Estoque disponível: do tamanho, quando há estoque por tamanho; senão, o total do produto
  estoqueDe(p, size) {
    if (!p) return 0;
    if (this.porTamanho(p)) return size ? parseInt(p.sizeStock[size]) || 0 : this.somaEstoque(p.sizeStock);
    return parseInt(p.stock) || 0;
  },
  // Quanto desse produto (e tamanho, se o estoque for por tamanho) já está no carrinho
  qtdNoCarrinho(cart, p, size) {
    const porTam = this.porTamanho(p);
    return cart
      .filter((i) => i.product.id === p.id && (!porTam || (i.size || '') === (size || '')))
      .reduce((s, i) => s + i.qty, 0);
  },
  // Aplica uma baixa (qty > 0) ou devolução (qty < 0) e devolve { stock, sizeStock }
  baixaEstoque(p, size, qty) {
    if (this.porTamanho(p) && size) {
      const sizeStock = { ...p.sizeStock, [size]: Math.max(0, (parseInt(p.sizeStock[size]) || 0) - qty) };
      return { stock: this.somaEstoque(sizeStock), sizeStock };
    }
    return { stock: Math.max(0, (parseInt(p.stock) || 0) - qty), sizeStock: p.sizeStock || {} };
  },

  // Telefone com DDD, só os números. Devolve '' se não for um telefone brasileiro válido.
  telefone(texto) {
    let d = String(texto || '').replace(/\D/g, '');
    if (d.length > 11 && d.startsWith('55')) d = d.slice(2); // +55
    if (d.length > 10 && d.startsWith('0')) d = d.slice(1); // 0 antes do DDD
    return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(d) ? d : '';
  },
  // Formata enquanto a pessoa digita: (92) 98888-7777 ou (92) 3333-4444
  mascaraTelefone(texto) {
    let d = String(texto || '').replace(/\D/g, '');
    if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    d = d.slice(0, 11);
    if (d.length <= 2) return d;
    const meio = d.length > 10 ? 7 : 6;
    return `(${d.slice(0, 2)}) ${d.slice(2, meio)}${d.length > meio ? '-' + d.slice(meio) : ''}`;
  },

  // Chave de uma linha do carrinho: o mesmo produto em tamanhos diferentes são linhas diferentes
  chave(item) {
    return `${item.product.id}|${item.size || ''}`;
  },

  // Confere o carrinho com o estoque atual. Não altera os argumentos.
  // Estoque por tamanho (ou do produto, se não houver). Remove itens esgotados/pausados,
  // reduz quantidades e atualiza os dados do produto.
  ajustarEstoque(cart, produtos) {
    const avisos = [];
    const novo = [];
    const usado = {};
    for (const item of cart) {
      const atual = produtos.find((p) => p.id === item.product.id);
      const ativo = atual && atual.active !== false;
      const porTam = ativo && this.porTamanho(atual);
      const k = porTam ? this.chave(item) : String(item.product.id);
      const total = ativo ? this.estoqueDe(atual, porTam ? item.size || '' : '') : 0;
      const disp = total - (usado[k] || 0);
      const nome = item.size ? `${item.product.name} (${item.size})` : item.product.name;
      if (disp <= 0) {
        avisos.push(`"${nome}" esgotou e saiu do carrinho.`);
        continue;
      }
      let qty = item.qty;
      if (qty > disp) {
        qty = disp;
        avisos.push(`"${nome}": só restam ${total} unidade(s); ajustamos a quantidade.`);
      }
      usado[k] = (usado[k] || 0) + qty;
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

  // Números por dia dos últimos `n` dias (modo local; na nuvem é painel_sistema no banco)
  porDia(pedidos, usuarios, n = 14, hoje = new Date()) {
    const chave = (d) => {
      const x = new Date(d);
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    };
    const dias = Array.from({ length: n }, (_, i) => ({
      dia: chave(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (n - 1 - i))),
      vendas: 0,
      pedidos: 0,
      vencidos: 0,
      cadastros: 0,
      erros: 0,
    }));
    const doDia = (d) => dias.find((x) => x.dia === chave(d));
    const status = {};
    for (const o of pedidos) {
      status[o.status] = (status[o.status] || 0) + 1;
      const x = doDia(o.date);
      if (!x) continue;
      x.pedidos++;
      if (o.canceladoPorPrazo) x.vencidos++;
      if (o.paymentConfirmed && o.status !== 'Cancelado') x.vendas = this.arred(x.vendas + (o.total || 0));
    }
    for (const u of usuarios) {
      const x = u.createdAt && doDia(u.createdAt);
      if (x) x.cadastros++;
    }
    return { dias, status };
  },
};

if (typeof module !== 'undefined') module.exports = Calc; // permite testar em Node
