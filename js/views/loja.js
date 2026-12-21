// ================================================================
//  VIEW: LOJA — vitrine de produtos
// ================================================================

// Produtos ativos que passam pelo filtro de categoria e pela busca atual
function produtosVisiveis() {
  const active = G.products.filter((p) => p.active !== false);
  let list = G.lojaFilter === 'Todos' ? active : active.filter((p) => p.category === G.lojaFilter);
  const q = G.lojaSearch.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q),
    );
  }
  return { active, list };
}

function gradeHTML(active, list) {
  if (list.length > 0) return list.map((p) => prodCard(p)).join('');
  return `<div class="empty-grid">${
    active.length === 0
      ? '<div class="empty-icon"><svg class=ic><use href=#i-shirt></use></svg></div><h3>Loja em preparação</h3><p class="text-muted">Em breve novos produtos!</p>'
      : '<div class="empty-icon"><svg class=ic><use href=#i-search></use></svg></div><p class="text-muted">Nenhum produto encontrado.</p>'
  }</div>`;
}

function heroProgressoHTML() {
  const n = G.cart.reduce((s, i) => s + i.qty, 0);
  const WS = STORE_CONFIG.wholesaleMinItems;
  const pct = Math.min(100, (n / WS) * 100);
  const isW = n >= WS;
  return `<div class="ws-bar-label">${isW ? `<span class="ws-active-label"><svg class=ic><use href=#i-check></use></svg> Preço de atacado ativo!</span>` : `<span><svg class=ic><use href=#i-bag></use></svg> Faltam <strong>${WS - n}</strong> peça(s) para atacado</span>`}<span class="ws-counter">${n}/${WS}</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>`;
}

async function renderLoja() {
  G.products = await DB.getAllProducts();
  const { active, list } = produtosVisiveis();
  const cats = ['Todos', ...new Set(active.map((p) => p.category).filter(Boolean))];
  const WS = STORE_CONFIG.wholesaleMinItems;

  document.getElementById('app').innerHTML = `<div class="view">

  <!-- Abertura da vitrine -->
  <section class="loja-hero">
    <div class="hero-content">
      <p class="hero-pre">Atacado e varejo</p>
      <h1 class="hero-title">Moda feminina com <em>assinatura</em> própria</h1>
      <p class="hero-sub">A partir de <strong>${WS} peças</strong> você garante o preço de atacado em toda a compra.</p>
      ${active.length > 0 ? `<div class="hero-progress" id="hero-progress">${heroProgressoHTML()}</div>` : ''}
    </div>
    <div class="hero-art" aria-hidden="true">
      <span class="sw sw1"></span><span class="sw sw2"></span><span class="sw sw3"></span><span class="sw sw4"></span><span class="sw sw5"></span>
      <span class="hero-tag">Manaus, AM</span>
    </div>
  </section>

  <!-- Filtros e busca -->
  <div class="loja-toolbar">
    <div class="filter-row" id="filter-row">${cats.map((c) => `<button class="chip${c === G.lojaFilter ? ' active' : ''}" data-cat="${esc(c)}" onclick="lojaFilter(this.dataset.cat)">${esc(c)}</button>`).join('')}</div>
    <label class="search-box"><svg class=ic><use href=#i-search></use></svg><input id="loja-busca" type="text" value="${esc(G.lojaSearch)}" placeholder="Buscar produto…" oninput="buscarLoja(this.value)" autocomplete="off"/></label>
  </div>

  <!-- Grid de produtos -->
  <div class="products-grid" id="products-grid">${gradeHTML(active, list)}</div>
  </div>`;

  renderFooter();
}

// Atualiza só a grade de produtos (a caixa de busca continua com o foco)
function atualizarGrade() {
  const grid = document.getElementById('products-grid');
  if (!grid) return;
  const { active, list } = produtosVisiveis();
  grid.innerHTML = gradeHTML(active, list);
}
function buscarLoja(texto) {
  G.lojaSearch = texto;
  atualizarGrade();
}
function lojaFilter(cat) {
  G.lojaFilter = cat;
  $$('#filter-row .chip').forEach((b) => b.classList.toggle('active', b.dataset.cat === cat));
  atualizarGrade();
}

function prodCard(p) {
  const img = p.imageData || p.imageUrl;
  const semEstoque = (p.stock || 0) === 0;
  return `<article class="product-card" onclick="openProductDetail(${p.id})">
    <div class="product-img-wrap">
      ${img ? `<img class="product-img" src="${esc(img)}" alt="${esc(p.name)}" loading="lazy"/>` : `<div class="product-img product-img-ph"><svg class=ic><use href=#i-shirt></use></svg></div>`}
      <span class="product-cat-badge">${esc(p.category || '')}</span>
      ${(p.stock || 0) < 5 && (p.stock || 0) > 0 ? '<span class="stock-badge warn">Últimas unidades</span>' : ''}
      ${semEstoque ? '<span class="stock-badge out">Esgotado</span>' : ''}
    </div>
    <div class="product-body">
      <p class="product-name">${esc(p.name)}</p>
      <p class="product-desc">${esc(p.description || '')}</p>
      <div class="product-prices">
        <span class="price-main">${fmt(p.priceRetail || 0)}</span>
        <span class="price-label">varejo</span>
      </div>
      <div class="price-ws"><svg class=ic><use href=#i-tag></use></svg> ${fmt(p.priceWholesale || 0)} <span>atacado</span></div>
      <p class="stock-label"><svg class=ic><use href=#i-box></use></svg> ${p.stock || 0} disp.${p.sizes ? ` · ${esc(p.sizes)}` : ''}</p>
    </div>
    <div class="product-footer" onclick="event.stopPropagation()">
      <div class="qty-row">
        <button class="qty-btn" onclick="adjQty(${p.id},-1)">−</button>
        <input class="qty-in" id="qty-${p.id}" type="number" value="1" min="1" max="${p.stock || 99}"/>
        <button class="qty-btn" onclick="adjQty(${p.id},1)">+</button>
      </div>
      <button class="btn btn-primary btn-block btn-sm${semEstoque ? ' disabled' : ''}" onclick="${semEstoque ? 'void 0' : `addCart(${p.id})`}" ${semEstoque ? 'disabled' : ''}>
        ${semEstoque ? 'Esgotado' : '<svg class=ic><use href=#i-cart></use></svg> Adicionar'}
      </button>
    </div>
  </article>`;
}

// O campo de quantidade da grade é "qty-<id>" e o do modal de detalhes é "mqty-<id>":
// ids repetidos faziam o modal alterar (e ler) o campo da grade atrás dele.
function adjQty(id, d, prefixo = 'qty') {
  const inp = document.getElementById(`${prefixo}-${id}`);
  if (!inp) return;
  const p = G.products.find((p) => p.id === id);
  inp.value = Math.max(1, Math.min((parseInt(inp.value) || 1) + d, p?.stock || 99));
}

async function addCart(id, prefixo = 'qty') {
  const inp = document.getElementById(`${prefixo}-${id}`);
  const qty = Math.max(1, inp ? parseInt(inp.value) || 1 : 1);
  const p = G.products.find((p) => p.id === id);
  if (!p) return;
  const ex = G.cart.find((i) => i.product.id === id);
  // Estoque: o que já está no carrinho + o que está sendo adicionado não pode passar do disponível
  const stock = p.stock || 0,
    jaNoCarrinho = ex ? ex.qty : 0;
  if (stock <= 0) {
    toast('Produto esgotado.', 'warn');
    return;
  }
  const pode = Math.min(qty, stock - jaNoCarrinho);
  if (pode <= 0) {
    toast(`Você já tem todas as ${stock} unidades disponíveis no carrinho.`, 'warn');
    return;
  }
  if (ex) ex.qty += pode;
  else G.cart.push({ product: p, qty: pode });
  await DB.saveCart(G.cart);
  updateNav();
  updateBadge();
  const prog = document.getElementById('hero-progress');
  if (prog) prog.innerHTML = heroProgressoHTML();
  if (pode < qty) toast(`Só temos ${stock} unidade(s) — adicionamos ${pode}.`, 'warn');
  else toast(!G.user ? 'Adicionado! Faça login para finalizar' : 'Produto adicionado!', 'success');
}

// Confere o carrinho com o estoque ATUAL (busca de novo no banco).
// Ajusta quantidades/remove itens sem estoque e devolve a lista de avisos.
async function validarEstoqueCarrinho() {
  G.products = await DB.getAllProducts();
  const { cart, avisos } = Calc.ajustarEstoque(G.cart, G.products);
  G.cart = cart;
  await DB.saveCart(G.cart);
  return avisos;
}

// Modal detalhe do produto
function openProductDetail(id) {
  const p = G.products.find((pr) => pr.id === id);
  if (!p) return;
  const img = p.imageData || p.imageUrl;
  modal(
    `<div class="modal-header">
    <h3>${esc(p.name)}</h3>
    <button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button>
  </div>
  <div class="modal-body" style="display:grid;grid-template-columns:1fr 1fr;gap:1.25rem">
    <div>${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" style="width:100%;border-radius:var(--radius);object-fit:cover;max-height:300px"/>` : `<div style="height:240px;background:var(--beige);color:var(--border2);display:flex;align-items:center;justify-content:center;font-size:4rem"><svg class=ic><use href=#i-shirt></use></svg></div>`}</div>
    <div>
      <span class="chip rose" style="margin-bottom:.75rem;display:inline-block">${esc(p.category || '')}</span>
      <p style="color:var(--muted);font-size:.9rem;margin-bottom:1rem;line-height:1.6">${esc(p.description || '')}</p>
      <div style="margin-bottom:.5rem"><span style="font-size:1.5rem;font-weight:700">${fmt(p.priceRetail || 0)}</span> <span style="color:var(--muted);font-size:.85rem">varejo</span></div>
      <div style="color:var(--success);font-weight:500;margin-bottom:1rem"><svg class=ic><use href=#i-tag></use></svg> ${fmt(p.priceWholesale || 0)} atacado (${STORE_CONFIG.wholesaleMinItems}+ peças)</div>
      ${p.sizes ? `<p style="font-size:.85rem;color:var(--muted);margin-bottom:.75rem">Tamanhos: ${esc(p.sizes)}</p>` : ''}
      <p style="font-size:.82rem;color:var(--muted);margin-bottom:1rem"><svg class=ic><use href=#i-box></use></svg> ${p.stock || 0} unidades disponíveis</p>
      <div class="qty-row" style="margin-bottom:.75rem">
        <button class="qty-btn" onclick="adjQty(${p.id},-1,'mqty')">−</button>
        <input class="qty-in" id="mqty-${p.id}" type="number" value="1" min="1" max="${p.stock || 99}"/>
        <button class="qty-btn" onclick="adjQty(${p.id},1,'mqty')">+</button>
      </div>
      <button class="btn btn-primary btn-block" onclick="addCart(${p.id},'mqty');this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-cart></use></svg> Adicionar ao Carrinho</button>
    </div>
  </div>`,
    { lg: true },
  );
}
