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

function categoriasHTML(active) {
  const cats = ['Todos', ...new Set(active.map((p) => p.category).filter(Boolean))];
  return cats
    .map(
      (c) =>
        `<button class="chip${c === G.lojaFilter ? ' active' : ''}" data-cat="${esc(c)}" onclick="lojaFilter(this.dataset.cat)">${esc(c)}</button>`,
    )
    .join('');
}

// Busca preço e estoque atuais com a loja já aberta; só mexe na tela se algo mudou
async function atualizarProdutos() {
  const antes = JSON.stringify(G.products);
  const novos = await DB.getAllProducts();
  if (JSON.stringify(novos) === antes) return;
  G.products = novos;
  const filtros = document.getElementById('filter-row');
  if (!filtros) return;
  filtros.innerHTML = categoriasHTML(produtosVisiveis().active);
  atualizarGrade();
}

async function renderLoja() {
  // Na nuvem, mostra na hora o que já foi carregado e confere no banco em seguida
  if (!DB.isCloud() || !G.products.length) G.products = await DB.getAllProducts();
  else if (Date.now() - DB.produtosEm > 5000) atualizarProdutos();
  const { active, list } = produtosVisiveis();
  const WS = STORE_CONFIG.wholesaleMinItems;

  document.getElementById('app').innerHTML = `<div class="view">

  <!-- Abertura da vitrine -->
  <section class="loja-hero${STORE_CONFIG.heroImage ? ' with-img' : ''}">
    <div class="hero-main">
      <p class="hero-pre">Atacado e varejo · Manaus</p>
      <h1 class="hero-title">Moda feminina para vestir <em>todos os dias</em></h1>
      <div class="hero-actions">
        <button class="btn btn-primary" onclick="document.getElementById('filter-row')?.scrollIntoView({behavior:'smooth',block:'start'})">Ver a coleção</button>
        <button class="btn btn-secondary" onclick="navigate('politica')">Política de troca</button>
      </div>
    </div>
    ${STORE_CONFIG.heroImage ? `<img class="hero-img" src="${esc(STORE_CONFIG.heroImage)}" alt="Coleção AiqTudo"/>` : ''}
    <ul class="hero-facts">
      <li>
        <span class="bolha"><svg class=ic><use href=#i-tag></use></svg></span>
        <strong>Preço de atacado</strong>
        <span>A partir de ${WS} peças, em toda a compra.</span>
        ${active.length > 0 ? `<div class="hero-progress" id="hero-progress">${heroProgressoHTML()}</div>` : ''}
      </li>
      <li><span class="bolha"><svg class=ic><use href=#i-truck></use></svg></span><strong>Entrega ou retirada</strong><span>Receba em casa ou retire na loja, na Cidade Nova.</span></li>
      <li><span class="bolha"><svg class=ic><use href=#i-pix></use></svg></span><strong>${DB.pagaOnline() ? 'PIX ou cartão' : DB.isCloud() ? 'Pague com PIX' : 'Pague como preferir'}</strong><span>${DB.pagaOnline() ? 'Pagamento seguro pelo Mercado Pago.' : DB.isCloud() ? 'Sem taxa, com QR Code ou Copia e Cola.' : 'PIX sem taxa, débito ou crédito.'}</span></li>
    </ul>
  </section>

  <!-- Filtros e busca -->
  <div class="loja-toolbar">
    <div class="filter-row" id="filter-row">${categoriasHTML(active)}</div>
    <label class="search-box"><svg class=ic><use href=#i-search></use></svg><input id="loja-busca" type="text" value="${esc(G.lojaSearch)}" placeholder="Buscar produto…" oninput="buscarLoja(this.value)" autocomplete="off"/></label>
  </div>

  <!-- Grid de produtos -->
  <div class="products-grid entrando" id="products-grid">${gradeHTML(active, list)}</div>
  </div>`;

  renderFooter();
}

// Atualiza só a grade de produtos (a caixa de busca continua com o foco)
// `animar`: só ao trocar de categoria; durante a digitação da busca ficaria piscando
function atualizarGrade(animar = false) {
  const grid = document.getElementById('products-grid');
  if (!grid) return;
  const { active, list } = produtosVisiveis();
  grid.classList.toggle('entrando', animar);
  grid.innerHTML = gradeHTML(active, list);
}
function buscarLoja(texto) {
  G.lojaSearch = texto;
  atualizarGrade();
}
function lojaFilter(cat) {
  G.lojaFilter = cat;
  $$('#filter-row .chip').forEach((b) => b.classList.toggle('active', b.dataset.cat === cat));
  atualizarGrade(true);
}

function prodCard(p) {
  const img = p.imageData || p.imageUrl;
  const semEstoque = (p.stock || 0) === 0;
  return `<article class="product-card" onclick="openProductDetail(${p.id})">
    <div class="product-img-wrap">
      ${img ? `<img class="product-img" src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" decoding="async"/>` : `<div class="product-img product-img-ph"><svg class=ic><use href=#i-shirt></use></svg></div>`}
      ${(p.stock || 0) < 5 && (p.stock || 0) > 0 ? '<span class="stock-badge warn">Últimas unidades</span>' : ''}
      ${semEstoque ? '<span class="stock-badge out">Esgotado</span>' : ''}
    </div>
    <div class="product-body">
      <p class="product-cat">${esc(p.category || '')}</p>
      <p class="product-name">${esc(p.name)}</p>
      <p class="product-desc">${esc(p.description || '')}</p>
      <div class="product-prices">
        <span class="price-main">${fmt(p.priceRetail || 0)}</span>
        <span class="price-label">varejo</span>
      </div>
      <div class="price-ws"><svg class=ic><use href=#i-tag></use></svg> ${fmt(p.priceWholesale || 0)} <span>atacado</span></div>
      <p class="stock-label"><svg class=ic><use href=#i-box></use></svg> ${p.stock || 0} disp.</p>
    </div>
    <div class="product-footer" onclick="event.stopPropagation()">
      ${tamanhosHTML(p)}
      <div class="qty-row${semEstoque ? ' hidden' : ''}">
        <button class="qty-btn" aria-label="Diminuir" onclick="adjQty(${p.id},-1)">−</button>
        <input class="qty-in" id="qty-${p.id}" aria-label="Quantidade" type="number" value="1" min="1" max="${p.stock || 99}"/>
        <button class="qty-btn" aria-label="Aumentar" onclick="adjQty(${p.id},1)">+</button>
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

// Seletor de tamanho (chips). O tamanho escolhido fica em G.tam[id] e vale para a grade e o detalhe.
function tamanhosHTML(p) {
  const lista = Calc.tamanhos(p);
  if (!lista.length) return '';
  return `<div class="size-row" role="group" aria-label="Tamanho">${lista
    .map(
      (t) =>
        `<button type="button" class="size-chip${G.tam[p.id] === t ? ' active' : ''}${Calc.porTamanho(p) && Calc.estoqueDe(p, t) <= 0 ? ' sold-out' : ''}" data-tam="${esc(t)}" ${Calc.porTamanho(p) && Calc.estoqueDe(p, t) <= 0 ? 'disabled title="Sem estoque neste tamanho"' : ''} onclick="escolherTam(${p.id},this.dataset.tam,this)">${esc(t)}</button>`,
    )
    .join('')}</div>`;
}
function escolherTam(id, tam, el) {
  G.tam[id] = tam;
  el.parentElement.querySelectorAll('.size-chip').forEach((b) => b.classList.toggle('active', b === el));
  el.parentElement.classList.remove('size-missing');
}

async function addCart(id, prefixo = 'qty') {
  const inp = document.getElementById(`${prefixo}-${id}`);
  const qty = Math.max(1, inp ? parseInt(inp.value) || 1 : 1);
  const p = G.products.find((p) => p.id === id);
  if (!p) return false;
  // Se o produto tem tamanhos, a pessoa precisa escolher um
  const tamanhos = Calc.tamanhos(p);
  const size = tamanhos.length ? G.tam[id] || '' : '';
  if (tamanhos.length && !size) {
    document.querySelectorAll('.size-row').forEach((r) => {
      if (r.querySelector(`[onclick^="escolherTam(${id},"]`)) r.classList.add('size-missing');
    });
    toast('Escolha um tamanho antes de adicionar.', 'warn');
    return false;
  }
  const ex = G.cart.find((i) => i.product.id === id && (i.size || '') === size);
  // Estoque do tamanho escolhido (ou do produto) menos o que já está no carrinho
  const stock = Calc.estoqueDe(p, size),
    jaNoCarrinho = Calc.qtdNoCarrinho(G.cart, p, size);
  if (stock <= 0) {
    toast(size ? `Tamanho ${size} sem estoque.` : 'Produto esgotado.', 'warn');
    return false;
  }
  const pode = Math.min(qty, stock - jaNoCarrinho);
  if (pode <= 0) {
    toast(`Você já tem todas as ${stock} unidades disponíveis no carrinho.`, 'warn');
    return false;
  }
  if (ex) ex.qty += pode;
  else G.cart.push({ product: p, qty: pode, size });
  await DB.saveCart(G.cart);
  updateNav();
  updateBadge();
  voarParaCarrinho(inp);
  const prog = document.getElementById('hero-progress');
  if (prog) prog.innerHTML = heroProgressoHTML();
  if (pode < qty) toast(`Só temos ${stock} unidade(s): adicionamos ${pode}.`, 'warn');
  else toast(!G.user ? 'Adicionado! Faça login para finalizar' : 'Produto adicionado!', 'success');
  return true;
}

// Uma miniatura da peça "voa" até o carrinho, que dá um pulinho ao receber
function voarParaCarrinho(origem) {
  const alvo = document.querySelector('.nav-cart');
  if (!alvo) return;
  alvo.classList.add('pulo');
  const foto = origem?.closest('.product-card, .modal')?.querySelector('img');
  if (!foto || semMovimento()) return;
  const de = foto.getBoundingClientRect(),
    ate = alvo.getBoundingClientRect(),
    lado = 90;
  const mini = foto.cloneNode();
  mini.className = 'miniatura-voando';
  mini.removeAttribute('style');
  mini.style.left = `${de.left + de.width / 2 - lado / 2}px`;
  mini.style.top = `${de.top + de.height / 2 - lado / 2}px`;
  document.body.appendChild(mini);
  const dx = ate.left + ate.width / 2 - (de.left + de.width / 2),
    dy = ate.top + ate.height / 2 - (de.top + de.height / 2);
  mini.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${dx * 0.6}px, ${dy * 0.8 - 40}px) scale(.6)`, opacity: 0.95, offset: 0.6 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.3 },
    ],
    { duration: 650, easing: 'cubic-bezier(.3,.1,.3,1)' },
  ).onfinish = () => mini.remove();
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
  <div class="modal-body duas-colunas">
    <div>${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" style="width:100%;border-radius:var(--radius);object-fit:cover;max-height:300px"/>` : `<div style="height:240px;border-radius:var(--radius);background:var(--beige);color:var(--border2);display:flex;align-items:center;justify-content:center;font-size:4rem"><svg class=ic><use href=#i-shirt></use></svg></div>`}</div>
    <div>
      <span class="chip rose" style="margin-bottom:.75rem;display:inline-block">${esc(p.category || '')}</span>
      <p style="color:var(--muted);font-size:.9rem;margin-bottom:1rem;line-height:1.6">${esc(p.description || '')}</p>
      <div style="margin-bottom:.5rem"><span style="font-size:1.5rem;font-weight:700">${fmt(p.priceRetail || 0)}</span> <span style="color:var(--muted);font-size:.85rem">varejo</span></div>
      <div style="color:var(--success);font-weight:500;margin-bottom:1rem"><svg class=ic><use href=#i-tag></use></svg> ${fmt(p.priceWholesale || 0)} atacado (${STORE_CONFIG.wholesaleMinItems}+ peças)</div>
      ${Calc.tamanhos(p).length ? `<p class="section-label" style="margin-bottom:.4rem">Tamanho</p>${tamanhosHTML(p)}` : ''}
      <p style="font-size:.82rem;color:var(--muted);margin-bottom:1rem"><svg class=ic><use href=#i-box></use></svg> ${p.stock || 0} unidades disponíveis</p>
      <div class="qty-row" style="margin-bottom:.75rem">
        <button class="qty-btn" onclick="adjQty(${p.id},-1,'mqty')">−</button>
        <input class="qty-in" id="mqty-${p.id}" type="number" value="1" min="1" max="${p.stock || 99}"/>
        <button class="qty-btn" onclick="adjQty(${p.id},1,'mqty')">+</button>
      </div>
      <button class="btn btn-primary btn-block" onclick="addCart(${p.id},'mqty').then((ok) => ok && document.querySelector('.modal-overlay')?.remove())"><svg class=ic><use href=#i-cart></use></svg> Adicionar ao Carrinho</button>
    </div>
  </div>`,
    { lg: true },
  );
}
