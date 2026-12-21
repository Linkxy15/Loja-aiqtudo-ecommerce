// ================================================================
//  AIQTUDO — App v6  (completo, refinado)
// ================================================================
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const fmt = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDate = (d) =>
  new Date(d).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) =>
  String(s || '')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

// ================================================================
//  ESTADO GLOBAL
// ================================================================
let G = {
  user: null,
  products: [],
  cart: [],
  view: '',
  cartStep: 1,
  funcTab: 'produtos',
  adminTab: 'dashboard',
  lojaFilter: 'Todos',
  lojaSearch: '',
  delivery: { tipo: 'entrega', endereco: {}, pagamento: 'debito' },
  cupom: null,
  imgData: null,
  camStream: null,
  lastOrder: null,
  pendingOrderId: null,
};

// ================================================================
//  BOOT
// ================================================================
document.addEventListener('DOMContentLoaded', async () => {
  loaderOn(true);
  try {
    await DB.init();
    const sv = sessionStorage.getItem('aiq_u');
    if (sv)
      try {
        G.user = JSON.parse(sv);
      } catch (e) {}
    G.products = await DB.getAllProducts();
    G.cart = await DB.getCart();
  } finally {
    loaderOn(false);
  }
  navigate(location.hash.replace('#', '').split('?')[0] || 'loja');
});

function loaderOn(on) {
  let el = document.getElementById('page-loader');
  if (!el) {
    el = document.createElement('div');
    el.id = 'page-loader';
    el.innerHTML = '<div class="loader-ring"></div>';
    document.body.appendChild(el);
  }
  el.style.display = on ? 'flex' : 'none';
}

// ================================================================
//  ROUTER com transição fluida
// ================================================================
let _navBusy = false;
async function navigate(view, opts = {}) {
  if (_navBusy) return;
  _navBusy = true;
  try {
    // Rota desconhecida (ex.: #qualquercoisa) volta para a loja em vez de tela em branco
    if (!['loja', 'carrinho', 'funcionario', 'admin', 'minhasconta', 'politica', 'contato'].includes(view))
      view = 'loja';
    if (view === 'admin' && G.user?.role !== 'admin') view = 'loja';
    if (view === 'funcionario' && !['funcionario', 'admin'].includes(G.user?.role)) view = 'loja';
    if ((view === 'carrinho' || view === 'minhasconta') && !G.user) {
      openLoginModal(() => navigate(view));
      return;
    }
    G.view = view;
    if (!opts.silent) location.hash = view;
    const app = document.getElementById('app');
    // Fade out
    app.style.transition = 'opacity .18s ease, transform .18s ease';
    app.style.opacity = '0';
    app.style.transform = 'translateY(6px)';
    await delay(100);
    app.innerHTML = '';
    // Fade in
    app.style.opacity = '1';
    app.style.transform = 'translateY(0)';
    updateNav();
    updateBadge();
    const M = {
      loja: renderLoja,
      carrinho: renderCarrinho,
      funcionario: renderFunc,
      admin: renderAdmin,
      minhasconta: renderPerfil,
      politica: renderPolitica,
      contato: renderContato,
    };
    if (M[view]) await M[view]();
    // Render footer only on loja e nas páginas institucionais
    if (['loja', 'politica', 'contato'].includes(view)) renderFooter();
  } finally {
    _navBusy = false;
  }
}
window.addEventListener('hashchange', () => {
  const v = location.hash.replace('#', '').split('?')[0] || 'loja';
  if (v !== G.view) navigate(v, { silent: true });
});

// ================================================================
//  NAV
// ================================================================
function updateNav() {
  const nl = document.getElementById('nav-links');
  if (!nl) return;
  const u = G.user,
    v = G.view,
    n = G.cart.reduce((s, i) => s + i.qty, 0);

  // Links de navegação principais (lado esquerdo do grupo)
  let h = `<a class="nav-link${v === 'loja' ? ' active' : ''}" onclick="navigate('loja')">Loja</a>`;

  if (!u) {
    // Visitante: Loja | Carrinho | Entrar
    h += `<a class="nav-link nav-cart${v === 'carrinho' ? ' active' : ''}" onclick="navigate('carrinho')">🛒<span class="cart-badge" style="display:${n > 0 ? 'flex' : 'none'}">${n}</span></a>`;
    h += `<a class="nav-link nav-link-cta" onclick="openLoginModal()">Entrar</a>`;
  } else {
    // Usuário logado
    if (u.role === 'funcionario') {
      // Funcionário: Loja | Produtos | Avatar | Sair  (sem carrinho)
      h += `<a class="nav-link${v === 'funcionario' ? ' active' : ''}" onclick="navigate('funcionario')">Produtos</a>`;
    }
    if (u.role === 'admin') {
      // Admin: Loja | Painel | Produtos | Carrinho | Avatar | Sair
      h += `<a class="nav-link${v === 'admin' ? ' active' : ''}" onclick="navigate('admin')">Painel</a>`;
      h += `<a class="nav-link${v === 'funcionario' ? ' active' : ''}" onclick="navigate('funcionario')">Produtos</a>`;
    }
    // Carrinho visível para cliente e admin (não para funcionário)
    if (u.role !== 'funcionario') {
      h += `<a class="nav-link nav-cart${v === 'carrinho' ? ' active' : ''}" onclick="navigate('carrinho')">🛒<span class="cart-badge" style="display:${n > 0 ? 'flex' : 'none'}">${n}</span></a>`;
    }
    // Avatar + nome + Sair (sempre ao final, na ordem certa)
    const av = u.avatarEmoji || u.name[0].toUpperCase();
    const ac = u.avatarColor || 'var(--rose)';
    h += `<a class="nav-link nav-link-avatar${v === 'minhasconta' ? ' active' : ''}" onclick="navigate('minhasconta')">
      <span class="nav-av" style="background:${ac};color:#fff">${av}</span>
      <span class="nav-name">${u.name.split(' ')[0]}</span>
    </a>`;
    h += `<button class="nav-link nav-link-sair" onclick="doLogout()">Sair</button>`;
  }

  nl.innerHTML = h;
}
function updateBadge() {
  const el = document.getElementById('cart-count');
  if (!el) return;
  const n = G.cart.reduce((s, i) => s + i.qty, 0);
  el.textContent = n;
  el.style.display = n > 0 ? 'flex' : 'none';
}
function doLogout() {
  G.user = null;
  sessionStorage.removeItem('aiq_u');
  navigate('loja');
}

// ================================================================
//  TOAST
// ================================================================
function toast(msg, type = 'info', dur = 3000) {
  const t = document.getElementById('toast');
  const ic = { info: 'ℹ️', success: '✅', warn: '⚠️', error: '❌' };
  t.className = `toast toast-${type} show`;
  t.innerHTML = `<span>${ic[type] || 'ℹ️'}</span><span>${msg}</span>`;
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), dur);
}

// ================================================================
//  MODAL com animação
// ================================================================
function modal(html, opts = {}) {
  document.querySelector('.modal-overlay')?.remove();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  const sz = opts.lg ? '680px' : opts.xl ? '860px' : '500px';
  ov.innerHTML = `<div class="modal" style="max-width:${sz}">${html}</div>`;
  if (!opts.lock)
    ov.addEventListener('click', (e) => {
      if (e.target === ov) {
        ov.remove();
        stopCamera();
      }
    });
  document.body.appendChild(ov);
  setTimeout(() => ov.querySelector('input,button')?.focus(), 80);
  return ov;
}

// ================================================================
//  AUTH
// ================================================================
function openLoginModal(cb) {
  window._authCb = cb;
  modal(`
    <div class="modal-header">
      <div><h3>Acesse sua conta</h3><p class="text-muted">Ou crie uma conta gratuita</p></div>
      <button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button>
    </div>
    <div class="modal-body">
      <div class="tab-switch" id="auth-sw">
        <button class="ts-btn active" onclick="authTab('login',this)">Entrar</button>
        <button class="ts-btn" onclick="authTab('cadastro',this)">Criar conta</button>
      </div>
      <div id="auth-body" style="margin-top:1.25rem"></div>
    </div>`);
  authTab('login');
}
function authTab(tab, btn) {
  $$('#auth-sw .ts-btn').forEach((b) => b.classList.remove('active'));
  (btn || $$('#auth-sw .ts-btn')[tab === 'login' ? 0 : 1])?.classList.add('active');
  const el = document.getElementById('auth-body');
  if (!el) return;
  if (tab === 'login') {
    el.innerHTML = `<div class="form-group"><label>E-mail</label><input id="a-em" type="email" placeholder="seu@email.com" autocomplete="email"/></div>
      <div class="form-group"><label>Senha</label><input id="a-pw" type="password" placeholder="Sua senha" autocomplete="current-password"/></div>
      <p class="error-msg hidden" id="a-err">E-mail ou senha incorretos.</p>
      <button class="btn btn-primary btn-block mt-2" onclick="doLogin()">Entrar</button>`;
    setTimeout(
      () =>
        document.getElementById('a-pw')?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') doLogin();
        }),
      50,
    );
  } else {
    el.innerHTML = `<div class="form-group"><label>Nome completo</label><input id="r-nm" placeholder="Seu nome" autocomplete="name"/></div>
      <div class="form-group"><label>E-mail</label><input id="r-em" type="email" placeholder="seu@email.com"/></div>
      <div class="form-group"><label>Senha</label><input id="r-pw" type="password" placeholder="Mínimo 6 caracteres"/></div>
      <p class="error-msg hidden" id="r-err"></p>
      <button class="btn btn-primary btn-block mt-2" onclick="doRegister()">Criar conta</button>`;
  }
}
async function doLogin() {
  const u = await DB.authenticate(
    document.getElementById('a-em')?.value.trim(),
    document.getElementById('a-pw')?.value,
  );
  if (!u) {
    document.getElementById('a-err')?.classList.remove('hidden');
    return;
  }
  authOk(u);
}
async function doRegister() {
  const name = document.getElementById('r-nm')?.value.trim(),
    email = document.getElementById('r-em')?.value.trim(),
    pass = document.getElementById('r-pw')?.value,
    errEl = document.getElementById('r-err');
  if (!name || !email || (pass?.length || 0) < 6) {
    errEl.textContent = 'Preencha todos (senha mín. 6 chars).';
    errEl.classList.remove('hidden');
    return;
  }
  if (await DB.findUserByEmail(email)) {
    errEl.textContent = 'E-mail já cadastrado.';
    errEl.classList.remove('hidden');
    return;
  }
  const id = await DB.createUser({ name, email, password: pass, role: 'cliente' });
  const u = await DB.get('users', id);
  const { password: _, ...safe } = u;
  authOk(safe);
}
function authOk(user) {
  G.user = user;
  sessionStorage.setItem('aiq_u', JSON.stringify(user));
  document.querySelector('.modal-overlay')?.remove();
  updateNav();
  updateBadge();
  toast(`Bem-vinda, ${user.name.split(' ')[0]}! 🌸`, 'success');
  if (window._authCb) {
    const cb = window._authCb;
    window._authCb = null;
    cb();
  } else navigate(G.view || 'loja');
}

// ================================================================
//  CÁLCULO DE FRETE POR CEP / DISTÂNCIA
// ================================================================
async function calcFrete(cep, subtotal) {
  // Frete grátis acima do mínimo
  if (subtotal >= STORE_CONFIG.frete.freteGratisMinimoReais) return 0;
  if (!cep || cep.replace(/\D/g, '').length !== 8) return STORE_CONFIG.frete.fixoDistante;

  try {
    // Busca coords da loja (CEP base)
    const cepLoja = STORE_CONFIG.address.cep.replace(/\D/g, '');
    const cepCliente = cep.replace(/\D/g, '');
    const [rLoja, rCliente] = await Promise.all([
      fetch(`https://viacep.com.br/ws/${cepLoja}/json/`),
      fetch(`https://viacep.com.br/ws/${cepCliente}/json/`),
    ]);
    const dLoja = await rLoja.json();
    const dCli = await rCliente.json();
    if (dLoja.erro || dCli.erro) return STORE_CONFIG.frete.fixoDistante;

    // Estimativa simples por UF (heurística sem API de geo)
    const mesmaUF = (dLoja.uf || '').toUpperCase() === (dCli.uf || '').toUpperCase();
    const mesmaCidade = (dLoja.localidade || '').toUpperCase() === (dCli.localidade || '').toUpperCase();

    let kmEstimado;
    if (mesmaCidade) kmEstimado = 5;
    else if (mesmaUF) kmEstimado = 40;
    else kmEstimado = 200;

    // Tabela de frete
    const tab = STORE_CONFIG.frete.tabela;
    for (const row of tab) {
      if (kmEstimado <= row.atekm) return row.valor;
    }
    return tab[tab.length - 1].valor;
  } catch (e) {
    return STORE_CONFIG.frete.fixoDistante;
  }
}

// ================================================================
//  VIEW: LOJA — design elegante
// ================================================================
async function renderLoja() {
  G.products = await DB.getAllProducts();
  const active = G.products.filter((p) => p.active !== false);
  const cats = ['Todos', ...new Set(active.map((p) => p.category).filter(Boolean))];
  let list = G.lojaFilter === 'Todos' ? active : active.filter((p) => p.category === G.lojaFilter);
  if (G.lojaSearch.trim()) {
    const q = G.lojaSearch.toLowerCase();
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q),
    );
  }
  const n = G.cart.reduce((s, i) => s + i.qty, 0),
    pct = Math.min(100, (n / STORE_CONFIG.wholesaleMinItems) * 100),
    isW = n >= STORE_CONFIG.wholesaleMinItems;
  const WS = STORE_CONFIG.wholesaleMinItems;

  document.getElementById('app').innerHTML = `<div class="view">

  <!-- HERO da loja -->
  <div class="loja-hero">
    <div class="hero-content">
      <p class="hero-pre">✨ Atacado &amp; Varejo</p>
      <h1 class="hero-title">Moda Feminina com Estilo</h1>
      <p class="hero-sub">A partir de <strong>${WS} peças</strong> você garante o preço de atacado em toda a compra.</p>
      ${
        active.length > 0
          ? `<div class="hero-progress">
        <div class="ws-bar-label">${isW ? `<span class="ws-active-label">✅ Preço de atacado ativo!</span>` : `<span>🛍️ Faltam <strong>${WS - n}</strong> peça(s) para atacado</span>`}<span class="ws-counter">${n}/${WS}</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>`
          : ''
      }
    </div>
    <div class="hero-badge-area">
      <div class="hero-badge">🏷️</div>
    </div>
  </div>

  <!-- Filtros e busca -->
  <div class="loja-toolbar">
    <div class="filter-row">${cats.map((c) => `<button class="chip${c === G.lojaFilter ? ' active' : ''}" onclick="lojaFilter('${c}')">${c}</button>`).join('')}</div>
    <div class="search-box"><span>🔍</span><input type="text" value="${G.lojaSearch}" placeholder="Buscar produto…" oninput="G.lojaSearch=this.value;renderLoja()" autocomplete="off"/></div>
  </div>

  <!-- Grid de produtos -->
  <div class="products-grid">
    ${
      list.length === 0
        ? `<div class="empty-grid">${active.length === 0 ? '<div class="empty-icon">👗</div><h3>Loja em preparação</h3><p class="text-muted">Em breve novos produtos!</p>' : '<div class="empty-icon">🔍</div><p class="text-muted">Nenhum produto encontrado.</p>'}</div>`
        : list.map((p) => prodCard(p)).join('')
    }
  </div>
  </div>`;

  renderFooter();
}
function lojaFilter(cat) {
  G.lojaFilter = cat;
  renderLoja();
}

function prodCard(p) {
  const img = p.imageData || p.imageUrl;
  return `<article class="product-card" onclick="openProductDetail(${p.id})">
    <div class="product-img-wrap">
      ${img ? `<img class="product-img" src="${img}" alt="${esc(p.name)}" loading="lazy"/>` : `<div class="product-img product-img-ph">👗</div>`}
      <span class="product-cat-badge">${esc(p.category || '')}</span>
      ${(p.stock || 0) < 5 && (p.stock || 0) > 0 ? '<span class="stock-badge warn">Últimas unidades</span>' : ''}
      ${(p.stock || 0) === 0 ? '<span class="stock-badge out">Esgotado</span>' : ''}
    </div>
    <div class="product-body">
      <p class="product-name">${esc(p.name)}</p>
      <p class="product-desc">${esc(p.description || '')}</p>
      <div class="product-prices">
        <span class="price-main">${fmt(p.priceRetail || 0)}</span>
        <span class="price-label">varejo</span>
      </div>
      <div class="price-ws">🏷️ ${fmt(p.priceWholesale || 0)} <span>atacado</span></div>
      <p class="stock-label">📦 ${p.stock || 0} disp.${p.sizes ? ` · ${p.sizes}` : ''}</p>
    </div>
    <div class="product-footer" onclick="event.stopPropagation()">
      <div class="qty-row">
        <button class="qty-btn" onclick="adjQty(${p.id},-1)">−</button>
        <input class="qty-in" id="qty-${p.id}" type="number" value="1" min="1" max="${p.stock || 99}"/>
        <button class="qty-btn" onclick="adjQty(${p.id},1)">+</button>
      </div>
      <button class="btn btn-primary btn-block btn-sm${(p.stock || 0) === 0 ? ' disabled' : ''}" onclick="${(p.stock || 0) === 0 ? 'void 0' : `addCart(${p.id})`}" ${(p.stock || 0) === 0 ? 'disabled' : ''}>
        ${(p.stock || 0) === 0 ? 'Esgotado' : '🛒 Adicionar'}
      </button>
    </div>
  </article>`;
}

function adjQty(id, d) {
  const inp = document.querySelector(`#qty-${id}`);
  if (!inp) return;
  const p = G.products.find((p) => p.id === id);
  inp.value = Math.max(1, Math.min(parseInt(inp.value) + d, p?.stock || 99));
}

async function addCart(id) {
  const inp = document.querySelector(`#qty-${id}`);
  const qty = inp ? parseInt(inp.value) || 1 : 1;
  const p = G.products.find((p) => p.id === id);
  if (!p) return;
  const ex = G.cart.find((i) => i.product.id === id);
  // Estoque: soma do que já está no carrinho + o que está sendo adicionado não pode passar do disponível
  const stock = p.stock || 0,
    jaNoCarrinho = ex ? ex.qty : 0;
  if (stock <= 0) {
    toast('Produto esgotado.', 'warn');
    return;
  }
  if (jaNoCarrinho + qty > stock) {
    const pode = stock - jaNoCarrinho;
    if (pode <= 0) {
      toast(`Você já tem todas as ${stock} unidades disponíveis no carrinho.`, 'warn');
      return;
    }
    toast(`Só temos ${stock} unidade(s) — adicionamos ${pode}.`, 'warn');
    if (ex) ex.qty += pode;
    else G.cart.push({ product: p, qty: pode });
    await DB.saveCart(G.cart);
    updateNav();
    updateBadge();
    renderLoja();
    return;
  }
  if (ex) ex.qty += qty;
  else G.cart.push({ product: p, qty });
  await DB.saveCart(G.cart);
  updateNav();
  updateBadge();
  renderLoja();
  toast(!G.user ? 'Adicionado! Faça login para finalizar' : 'Produto adicionado! 🛒', 'success');
}

// Confere o carrinho com o estoque ATUAL (busca de novo no banco).
// Ajusta quantidades/remove itens sem estoque e devolve a lista de avisos.
async function validarEstoqueCarrinho() {
  G.products = await DB.getAllProducts();
  const avisos = [];
  for (const item of [...G.cart]) {
    const atual = G.products.find((p) => p.id === item.product.id);
    const disp = atual && atual.active !== false ? atual.stock || 0 : 0;
    if (disp <= 0) {
      G.cart = G.cart.filter((i) => i !== item);
      avisos.push(`"${item.product.name}" esgotou e saiu do carrinho.`);
    } else if (item.qty > disp) {
      item.qty = disp;
      avisos.push(`"${item.product.name}": só restam ${disp} unidade(s); ajustamos a quantidade.`);
    }
    if (atual) item.product = atual; // preços e dados atualizados
  }
  if (avisos.length) await DB.saveCart(G.cart);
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
    <button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button>
  </div>
  <div class="modal-body" style="display:grid;grid-template-columns:1fr 1fr;gap:1.25rem">
    <div>${img ? `<img src="${img}" style="width:100%;border-radius:var(--radius);object-fit:cover;max-height:300px"/>` : `<div style="height:240px;background:linear-gradient(135deg,#FFF0F4,#FFE8EE);border-radius:var(--radius);display:flex;align-items:center;justify-content:center;font-size:4rem">👗</div>`}</div>
    <div>
      <span class="chip rose" style="margin-bottom:.75rem;display:inline-block">${esc(p.category || '')}</span>
      <p style="color:var(--muted);font-size:.9rem;margin-bottom:1rem;line-height:1.6">${esc(p.description || '')}</p>
      <div style="margin-bottom:.5rem"><span style="font-size:1.5rem;font-weight:700">${fmt(p.priceRetail || 0)}</span> <span style="color:var(--muted);font-size:.85rem">varejo</span></div>
      <div style="color:var(--success);font-weight:500;margin-bottom:1rem">🏷️ ${fmt(p.priceWholesale || 0)} atacado (${STORE_CONFIG.wholesaleMinItems}+ peças)</div>
      ${p.sizes ? `<p style="font-size:.85rem;color:var(--muted);margin-bottom:.75rem">Tamanhos: ${p.sizes}</p>` : ''}
      <p style="font-size:.82rem;color:var(--muted);margin-bottom:1rem">📦 ${p.stock || 0} unidades disponíveis</p>
      <div class="qty-row" style="margin-bottom:.75rem">
        <button class="qty-btn" onclick="adjQty(${p.id},-1)">−</button>
        <input class="qty-in" id="qty-${p.id}" type="number" value="1" min="1" max="${p.stock || 99}"/>
        <button class="qty-btn" onclick="adjQty(${p.id},1)">+</button>
      </div>
      <button class="btn btn-primary btn-block" onclick="addCart(${p.id});this.closest('.modal-overlay').remove()">🛒 Adicionar ao Carrinho</button>
    </div>
  </div>`,
    { lg: true },
  );
}

// ================================================================
//  FOOTER
// ================================================================
function renderFooter() {
  const old = document.getElementById('site-footer');
  if (old) old.remove();
  const ft = document.createElement('footer');
  ft.id = 'site-footer';
  ft.className = 'site-footer';
  // ✏️ EDITE o conteúdo do footer em js/config.js → FOOTER_CONFIG
  ft.innerHTML = `<div class="footer-inner">
    <div class="footer-col">
      <p class="footer-brand">${esc(STORE_CONFIG.name)}</p>
      <p class="footer-about">${esc(FOOTER_CONFIG.sobre)}</p>
      <div class="footer-social">
        ${waLink() ? `<a href="${esc(waLink())}" target="_blank" rel="noopener" class="social-btn">💬 WhatsApp</a>` : ''}
        <a href="https://instagram.com/${STORE_CONFIG.instagram.replace('@', '')}" target="_blank" rel="noopener" class="social-btn">📷 Instagram</a>
      </div>
    </div>
    <div class="footer-col">
      <p class="footer-col-title">Links Rápidos</p>
      <ul class="footer-links">
        ${FOOTER_CONFIG.links.map((l) => `<li><a onclick="navigate('${l.href.replace('#', '')}')" class="footer-link">${esc(l.label)}</a></li>`).join('')}
      </ul>
    </div>
    <div class="footer-col">
      <p class="footer-col-title">Contato</p>
      ${STORE_CONFIG.phone ? `<p class="footer-contact">📞 ${esc(STORE_CONFIG.phone)}</p>` : ''}
      ${STORE_CONFIG.email ? `<p class="footer-contact">📧 ${esc(STORE_CONFIG.email)}</p>` : ''}
      <p class="footer-contact">📍 ${esc(STORE_CONFIG.address.rua)}, ${esc(STORE_CONFIG.address.numero)} — ${esc(STORE_CONFIG.address.cidade)}/${esc(STORE_CONFIG.address.estado)}</p>
      <p class="footer-contact" style="margin-top:.5rem;white-space:pre-line">${esc(FOOTER_CONFIG.horario)}</p>
    </div>
    <div class="footer-col">
      <p class="footer-col-title">Atacado & Varejo</p>
      <div class="footer-wholesale-card">
        <p>🏷️ A partir de <strong>${STORE_CONFIG.wholesaleMinItems} peças</strong> você paga o preço de atacado!</p>
      </div>
      <p class="footer-col-title" style="margin-top:.75rem">Segurança</p>
      <div class="footer-badges">
        <span class="foot-badge">🔒 SSL</span>
        <span class="foot-badge">✅ Seguro</span>
        <span class="foot-badge">🚚 Rápido</span>
      </div>
    </div>
  </div>
  <div class="footer-bottom">
    <p>${esc(FOOTER_CONFIG.copyright)}</p>
    ${DB.isCloud() ? '<span class="cloud-badge">☁️ Sync ativo</span>' : ''}
  </div>`;
  document.body.appendChild(ft);
}

// ================================================================
//  PÁGINAS INSTITUCIONAIS — Política de Troca e Contato
//  ✏️ Textos e prazos em js/config.js → POLITICA_CONFIG / STORE_CONFIG
// ================================================================
async function renderPolitica() {
  const fill = (t) => t.replace(/\{(\w+)\}/g, (_, k) => POLITICA_CONFIG[k] ?? '');
  document.getElementById('app').innerHTML = `<div class="view">
    <div class="panel-header"><div><h2 class="serif">Política de Troca e Devolução</h2><p class="text-muted">Compre com tranquilidade na ${esc(STORE_CONFIG.name)}</p></div></div>
    <div class="card"><div class="card-body">
      ${POLITICA_CONFIG.itens
        .map(
          (i) => `<div style="margin-bottom:1.25rem">
        <p class="section-label">${esc(i.titulo)}</p>
        <p style="line-height:1.7;color:var(--muted)">${esc(fill(i.texto))}</p>
      </div>`,
        )
        .join('')}
      <div class="info-box"><p>Ficou com alguma dúvida? <a style="color:var(--rose);cursor:pointer" onclick="navigate('contato')">Fale com a gente</a>.</p></div>
    </div></div>
  </div>`;
}

// Link do WhatsApp da loja. Com número (STORE_CONFIG.whatsapp) a mensagem pode ir pronta;
// sem número, usa o link curto (STORE_CONFIG.whatsappLink), que não leva texto.
function waLink(text) {
  const n = (STORE_CONFIG.whatsapp || '').replace(/\D/g, '');
  if (n) return `https://wa.me/${n}` + (text ? `?text=${encodeURIComponent(text)}` : '');
  return STORE_CONFIG.whatsappLink || '';
}

async function renderContato() {
  const a = STORE_CONFIG.address;
  const ig = STORE_CONFIG.instagram.replace('@', '');
  const wa = waLink();
  const waComTexto = !!(STORE_CONFIG.whatsapp || '').replace(/\D/g, '');
  document.getElementById('app').innerHTML = `<div class="view">
    <div class="panel-header"><div><h2 class="serif">Contato</h2><p class="text-muted">Estamos prontas para atender você</p></div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.25rem;align-items:start">
      <div class="card"><div class="card-body">
        <p class="section-label">Fale conosco</p>
        ${STORE_CONFIG.phone ? `<p class="contact-line">📞 ${esc(STORE_CONFIG.phone)}</p>` : ''}
        ${STORE_CONFIG.email ? `<p class="contact-line">📧 <a href="mailto:${esc(STORE_CONFIG.email)}">${esc(STORE_CONFIG.email)}</a></p>` : ''}
        ${wa ? `<p class="contact-line">💬 <a href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a></p>` : ''}
        <p class="contact-line">📷 <a href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">${esc(STORE_CONFIG.instagram)}</a></p>
        <p class="section-label" style="margin-top:1.25rem">Endereço</p>
        <p class="contact-line">📍 ${esc(a.rua)}, ${esc(a.numero)} — ${esc(a.bairro)}<br/>${esc(a.cidade)}/${esc(a.estado)} · CEP ${esc(a.cep)}</p>
        <p class="section-label" style="margin-top:1.25rem">Horário de atendimento</p>
        <p class="contact-line" style="white-space:pre-line">${esc(FOOTER_CONFIG.horario)}</p>
      </div></div>
      <div class="card"><div class="card-body">
        <p class="section-label">Envie uma mensagem</p>
        <p class="text-muted" style="font-size:.82rem;margin-bottom:.75rem">${waComTexto ? 'Ao enviar, abrimos o WhatsApp da loja com a sua mensagem pronta.' : 'Ao enviar, copiamos a sua mensagem e abrimos o WhatsApp da loja. É só colar na conversa.'}</p>
        <div class="form-group"><label>Seu nome</label><input id="ct-n" value="${esc(G.user?.name || '')}" placeholder="Como podemos te chamar?"/></div>
        <div class="form-group"><label>Mensagem</label><textarea id="ct-m" rows="4" placeholder="Escreva sua dúvida ou pedido…"></textarea></div>
        <button class="btn btn-primary btn-block" onclick="enviarContato()">💬 Enviar pelo WhatsApp</button>
      </div></div>
    </div>
  </div>`;
}
function enviarContato() {
  const nome = (document.getElementById('ct-n')?.value || '').trim(),
    msg = (document.getElementById('ct-m')?.value || '').trim();
  if (!nome || !msg) {
    toast('Preencha seu nome e a mensagem.', 'warn');
    return;
  }
  const txt = `Olá, sou ${nome}.\n${msg}`;
  const url = waLink(txt);
  if (!url) {
    toast('O WhatsApp da loja ainda não foi configurado.', 'warn');
    return;
  }
  // Link curto não leva texto pronto: copia a mensagem para o cliente colar na conversa
  if (!(STORE_CONFIG.whatsapp || '').replace(/\D/g, ''))
    navigator.clipboard?.writeText(txt).then(
      () => toast('Mensagem copiada! Cole na conversa do WhatsApp.', 'success'),
      () => {},
    );
  window.open(url, '_blank', 'noopener');
}

// ================================================================
//  CARRINHO — 4 steps com cálculo de frete real
// ================================================================
function calcCart() {
  const n = G.cart.reduce((s, i) => s + i.qty, 0);
  const isW = n >= STORE_CONFIG.wholesaleMinItems;
  const sub = G.cart.reduce(
    (s, i) => s + (isW ? i.product.priceWholesale : i.product.priceRetail) * i.qty,
    0,
  );
  return { n, isW, sub };
}
function calcTaxaPag(sub, tipo) {
  const t = STORE_CONFIG.pagamento;
  if (tipo === 'debito') return sub * t.debitoTaxa;
  if (tipo === 'credito') return sub * t.creditoTaxa;
  return 0; // pix sem taxa
}
async function calcFreteAtual(sub) {
  if (sub >= STORE_CONFIG.frete.freteGratisMinimoReais) return 0;
  if (G.delivery.tipo === 'retirada') return 0;
  const cep = G.delivery.endereco?.cep || '';
  return calcFrete(cep, sub);
}

async function renderCarrinho() {
  const app = document.getElementById('app');
  if (G.cart.length === 0 && G.cartStep !== 4) {
    app.innerHTML = `<div class="view"><div class="empty-state"><div class="empty-icon">🛒</div><h2>Carrinho vazio</h2><p class="text-muted">Adicione produtos da nossa coleção!</p><button class="btn btn-primary mt-2" onclick="navigate('loja')">Ver Produtos</button></div></div>`;
    return;
  }
  const labels = ['Carrinho', 'Entrega', 'Pagamento', 'Confirmação'];
  app.innerHTML = `<div class="view">
    <div class="stepper">${labels.map((l, i) => `<div class="step-item ${G.cartStep === i + 1 ? 'active' : ''} ${G.cartStep > i + 1 ? 'done' : ''}"><div class="step-dot">${G.cartStep > i + 1 ? '✓' : i + 1}</div><span>${l}</span></div>${i < labels.length - 1 ? '<div class="step-line"></div>' : ''}`).join('')}</div>
    <div id="cart-panel" class="panel-in"></div>
  </div>`;
  await ({ 1: cartStep1, 2: cartStep2, 3: cartStep3, 4: cartStep4 }[G.cartStep] || cartStep1)();
}
async function goStep(s) {
  if (s > G.cartStep && s <= 3) {
    const avisos = await validarEstoqueCarrinho();
    if (avisos.length) {
      avisos.forEach((a) => toast(a, 'warn', 6000));
      updateNav();
      updateBadge();
      G.cartStep = 1;
      await renderCarrinho();
      return;
    }
  }
  if (s === 3 && G.cartStep === 2 && !saveAddr()) return;
  G.cartStep = s;
  await renderCarrinho();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Step 1: Itens
async function cartStep1() {
  const { n, isW, sub } = calcCart();
  const frete = await calcFreteAtual(sub);
  const taxa = calcTaxaPag(sub, G.delivery.pagamento);
  const desc = calcDesc(sub);
  const total = sub + frete + taxa - desc;
  const pct = Math.min(100, (n / STORE_CONFIG.wholesaleMinItems) * 100);
  const WS = STORE_CONFIG.wholesaleMinItems;
  document.getElementById('cart-panel').innerHTML = `<div class="cart-layout">
  <div class="cart-main">
    <div class="card mb-1"><div class="card-body compact">
      <div class="ws-bar-label">${isW ? `<strong style="color:var(--success)">🎉 Atacado ativo!</strong>` : `Falta <strong>${WS - n}</strong> peça(s) para atacado`}<span class="ws-counter">${n}/${WS}</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    </div></div>
    <div class="card mb-1">
      ${G.cart
        .map((item) => {
          const price = isW ? item.product.priceWholesale : item.product.priceRetail;
          const eco = isW ? (item.product.priceRetail - item.product.priceWholesale) * item.qty : 0;
          const img = item.product.imageData || item.product.imageUrl;
          return `<div class="cart-row"><div class="cart-thumb">${img ? `<img src="${img}"/>` : ''}</div><div class="cart-info"><p class="cart-name">${esc(item.product.name)}</p><p class="cart-sub">${esc(item.product.category || '')}</p><div class="cart-price-row"><span class="cart-price">${fmt(price)}<small>/un.</small></span>${isW ? `<span class="eco-badge">Eco. ${fmt(eco)}</span>` : ''}</div><div class="qty-row"><button class="qty-btn" onclick="cAdj(${item.product.id},-1)">−</button><span class="qty-val">${item.qty}</span><button class="qty-btn" onclick="cAdj(${item.product.id},1)">+</button></div></div><div class="cart-subtotal"><p>${fmt(price * item.qty)}</p><button class="rm-btn" onclick="cRm(${item.product.id})">🗑️</button></div></div>`;
        })
        .join('')}
    </div>
    <div class="card"><div class="card-body compact">
      <p class="section-label">🎟️ Cupom de desconto</p>
      <p class="text-muted" style="font-size:.75rem;margin-bottom:.6rem">Se você possui um código de desconto, insira-o abaixo.</p>
      ${
        G.cupom
          ? `<div class="cupom-active"><span>✓ ${G.cupom} — ${CUPONS[G.cupom].desc}</span><button onclick="G.cupom=null;cartStep1()">Remover</button></div>`
          : `<div class="cupom-row"><input id="cupom-in" placeholder="Seu código de cupom"/><button class="btn btn-secondary btn-sm" onclick="applyCupom()">Aplicar</button></div>`
      }
    </div></div>
  </div>
  ${sumCard(sub, isW, n, desc, frete, taxa, total, 1)}
  </div>`;
}

// Step 2: Entrega
async function cartStep2() {
  const { sub, isW, n } = calcCart();
  const e = G.delivery.endereco;
  const frete = await calcFreteAtual(sub);
  const taxa = calcTaxaPag(sub, G.delivery.pagamento);
  const desc = calcDesc(sub);
  const total = sub + frete + taxa - desc;
  document.getElementById('cart-panel').innerHTML = `<div class="cart-layout">
  <div class="cart-main"><div class="card"><div class="card-body">
    <h3 style="margin-bottom:1.25rem">Como deseja receber?</h3>
    <div class="delivery-opts">
      <div class="delivery-card ${G.delivery.tipo === 'entrega' ? 'sel' : ''}" onclick="selDel('entrega',this)">
        <span class="del-icon">🚚</span><p class="del-title">Entrega</p><p class="del-sub">Receba no seu endereço</p>
      </div>
      <div class="delivery-card ${G.delivery.tipo === 'retirada' ? 'sel' : ''}" onclick="selDel('retirada',this)">
        <span class="del-icon">🏪</span><p class="del-title">Retirar na loja</p><p class="del-sub">Sem custo de frete</p>
      </div>
    </div>
    <div id="addr-panel" style="${G.delivery.tipo === 'retirada' ? 'display:none' : ''}">
      <p class="section-label" style="margin-top:1.25rem">📍 Endereço de entrega</p>
      <div class="form-row">
        <div class="form-group"><label>CEP *</label><input id="a-cep" value="${e.cep || ''}" placeholder="00000-000" maxlength="9" oninput="this.value=this.value.replace(/\\D/g,'').replace(/^(\\d{5})(\\d)/,'$1-$2').slice(0,9);onCepChange(this.value)"/></div>
        <div class="form-group"><label>Número *</label><input id="a-num" value="${e.numero || ''}" placeholder="123"/></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Rua</label><input id="a-rua" value="${e.rua || ''}" placeholder="Rua, Av…"/></div>
        <div class="form-group"><label>Bairro</label><input id="a-bai" value="${e.bairro || ''}" placeholder="Bairro"/></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Cidade</label><input id="a-cid" value="${e.cidade || ''}" placeholder="Cidade"/></div>
        <div class="form-group"><label>Estado</label><select id="a-uf">${['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'].map((s) => `<option ${e.estado === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      </div>
      <div class="form-group"><label>Complemento</label><input id="a-comp" value="${e.complemento || ''}" placeholder="Apto, bloco…"/></div>
      <div id="frete-preview" style="margin-top:.5rem;font-size:.85rem;color:var(--muted)">
        ${e.cep ? `🚚 Frete estimado: <strong>${fmt(frete)}</strong>` : ''} 
      </div>
    </div>
    <div id="pickup-panel" style="${G.delivery.tipo === 'entrega' ? 'display:none' : ''}">
      <div class="info-box mt-2">
        <p><strong>🏪 ${esc(STORE_CONFIG.name)}</strong></p>
        <p style="font-size:.88rem;color:var(--muted);margin-top:.3rem">${esc(STORE_CONFIG.address.rua)}, ${esc(STORE_CONFIG.address.numero)} — ${esc(STORE_CONFIG.address.bairro)}<br/>${esc(FOOTER_CONFIG.horario)}</p>
      </div>
    </div>
  </div></div></div>
  ${sumCard(sub, isW, n, desc, frete, taxa, total, 2)}
  </div>`;
}
function selDel(tipo, el) {
  G.delivery.tipo = tipo;
  $$('.delivery-card').forEach((d) => d.classList.remove('sel'));
  el?.classList.add('sel');
  document.getElementById('addr-panel').style.display = tipo === 'retirada' ? 'none' : '';
  document.getElementById('pickup-panel').style.display = tipo === 'retirada' ? '' : 'none';
}
async function onCepChange(cep) {
  if (cep.replace(/\D/g, '').length !== 8) return;
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep.replace(/\D/g, '')}/json/`),
      d = await r.json();
    if (!d.erro) {
      const f = (id) => document.getElementById(id);
      if (f('a-rua')) f('a-rua').value = d.logradouro || '';
      if (f('a-bai')) f('a-bai').value = d.bairro || '';
      if (f('a-cid')) f('a-cid').value = d.localidade || '';
      if (f('a-uf')) f('a-uf').value = d.uf || 'SP';
      // Atualiza preview de frete
      const { sub } = calcCart();
      const fr = await calcFrete(cep, sub);
      const pv = document.getElementById('frete-preview');
      if (pv) pv.innerHTML = `🚚 Frete estimado: <strong>${fr === 0 ? 'Grátis' : fmt(fr)}</strong>`;
    }
  } catch (e) {}
}
function saveAddr() {
  if (G.delivery.tipo === 'entrega') {
    const cep = document.getElementById('a-cep')?.value.trim(),
      num = document.getElementById('a-num')?.value.trim();
    if (!cep || !num) {
      toast('Informe o CEP e o número.', 'warn');
      return false;
    }
    G.delivery.endereco = {
      cep,
      numero: num,
      rua: document.getElementById('a-rua')?.value.trim() || '',
      bairro: document.getElementById('a-bai')?.value.trim() || '',
      cidade: document.getElementById('a-cid')?.value.trim() || '',
      estado: document.getElementById('a-uf')?.value || '',
      complemento: document.getElementById('a-comp')?.value.trim() || '',
    };
  }
  return true;
}

// Step 3: Pagamento — SEM boleto, com taxa débito/crédito
async function cartStep3() {
  const { sub, isW, n } = calcCart();
  const frete = await calcFreteAtual(sub);
  const taxa = calcTaxaPag(sub, G.delivery.pagamento);
  const desc = calcDesc(sub);
  const total = sub + frete + taxa - desc;
  const pago = G.delivery.pagamento;
  document.getElementById('cart-panel').innerHTML = `<div class="cart-layout">
  <div class="cart-main">
    <div class="card mb-1"><div class="card-body">
      <h3 style="margin-bottom:1.25rem">Forma de Pagamento</h3>
      <div class="pay-tabs" id="pay-tabs">
        <button class="pay-tab${pago === 'debito' ? ' active' : ''}" onclick="selPay('debito',this)">💳 Débito <span class="pay-fee">+${(STORE_CONFIG.pagamento.debitoTaxa * 100).toFixed(0)}%</span></button>
        <button class="pay-tab${pago === 'credito' ? ' active' : ''}" onclick="selPay('credito',this)">💳 Crédito <span class="pay-fee">+${(STORE_CONFIG.pagamento.creditoTaxa * 100).toFixed(0)}%</span></button>
        <button class="pay-tab${pago === 'pix' ? ' active' : ''}" onclick="selPay('pix',this)">📱 PIX <span class="pay-fee" style="color:var(--success)">sem taxa</span></button>
      </div>
      <div id="pay-body" class="panel-in" style="margin-top:1.25rem"></div>
    </div></div>
    <div class="card"><div class="card-body compact">
      <p class="section-label">📋 Resumo</p>
      ${G.cart
        .map((i) => {
          const p = isW ? i.product.priceWholesale : i.product.priceRetail;
          return `<div class="sum-row"><span>${esc(i.product.name)} ×${i.qty}</span><span>${fmt(p * i.qty)}</span></div>`;
        })
        .join('')}
      ${desc > 0 ? `<div class="sum-row green"><span>Cupom (${G.cupom})</span><span>-${fmt(desc)}</span></div>` : ''}
      <div class="sum-row"><span>Frete</span><span>${frete === 0 ? 'Grátis' : fmt(frete)}</span></div>
      ${taxa > 0 ? `<div class="sum-row"><span>Taxa ${pago} (${pago === 'debito' ? '3%' : '5%'})</span><span>+${fmt(taxa)}</span></div>` : ''}
      <div class="sum-total"><span>Total</span><span>${fmt(total)}</span></div>
    </div></div>
  </div>
  <div class="cart-aside">
    <div class="card sticky-card"><div class="card-body">
      <p class="section-label">Total</p>
      <p class="big-total">${fmt(total)}</p>
      <div id="pay-confirm"></div>
      <button class="btn btn-secondary btn-block mt-1" onclick="goStep(2)">← Voltar</button>
    </div></div>
  </div>
  </div>`;
  renderPayBody(pago, total);
}
async function selPay(tipo, btn) {
  G.delivery.pagamento = tipo;
  $$('#pay-tabs .pay-tab').forEach((b) => b.classList.remove('active'));
  btn?.classList.add('active');
  const { sub } = calcCart();
  const frete = await calcFreteAtual(sub);
  const taxa = calcTaxaPag(sub, tipo);
  const desc = calcDesc(sub);
  const total = sub + frete + taxa - desc;
  const pb = document.getElementById('pay-body');
  if (pb) {
    pb.classList.remove('panel-in');
    void pb.offsetWidth;
    pb.classList.add('panel-in');
  }
  // Atualiza total
  const bt = document.querySelector('.big-total');
  if (bt) bt.textContent = fmt(total);
  renderPayBody(tipo, total);
}

function renderPayBody(tipo, total) {
  const el = document.getElementById('pay-body');
  if (!el) return;
  if (tipo === 'debito' || tipo === 'credito') {
    const isCred = tipo === 'credito';
    el.innerHTML = `<div class="form-group"><label>Número do Cartão *</label><input id="cc-num" placeholder="0000 0000 0000 0000" maxlength="19" oninput="this.value=this.value.replace(/[^0-9]/g,'').replace(/(.{4})/g,'$1 ').trim().slice(0,19)" autocomplete="cc-number"/></div>
      <div class="form-group"><label>Nome no Cartão *</label><input id="cc-name" placeholder="Nome como está no cartão" autocomplete="cc-name"/></div>
      <div class="form-row">
        <div class="form-group"><label>Validade *</label><input id="cc-exp" placeholder="MM/AA" maxlength="5" oninput="let v=this.value.replace(/\\D/g,'');if(v.length>2)v=v.slice(0,2)+'/'+v.slice(2);this.value=v.slice(0,5)" autocomplete="cc-exp"/></div>
        <div class="form-group"><label>CVV *</label><input id="cc-cvv" type="password" placeholder="•••" maxlength="4" autocomplete="cc-csc"/></div>
      </div>
      ${isCred ? `<div class="form-group"><label>Parcelas</label><select id="cc-parc">${[1, 2, 3, 6, 12].map((n) => `<option value="${n}">${n}x de ${fmt(total / n)}${n <= 3 ? ' (sem juros)' : ' (com juros)'}</option>`).join('')}</select></div>` : ''}
      <div class="info-box"><span>🔒</span> Dados protegidos com criptografia SSL</div>`;
    setPayConfirm(tipo, total);
  } else {
    // PIX — usa configuração de js/config.js
    // ✏️ Para mudar o QR Code, edite PIX_CONFIG em js/config.js
    // Payload "Copia e Cola" real (BR Code) com o valor do pedido — js/pix.js
    let code = '';
    try {
      code = PIX.payload(PIX_CONFIG, total, STORE_CONFIG.address.cidade);
    } catch (e) {
      console.error('PIX', e);
    }
    const qrUrl =
      PIX_CONFIG.qrCodeUrl ||
      (code
        ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(code)}`
        : '');
    G.pixCode = code;
    el.innerHTML = `<div class="pix-box">
      <p class="text-muted" style="margin-bottom:1rem">Escaneie o QR Code com seu banco ou use o PIX Copia e Cola</p>
      ${qrUrl ? `<div class="qr-frame"><img src="${qrUrl}" width="200" height="200" alt="QR Code PIX"/></div>` : '<p class="error-msg">PIX indisponível: chave não configurada.</p>'}
      ${
        code
          ? `<p style="font-size:.78rem;color:var(--muted);margin:.5rem 0 .3rem">PIX Copia e Cola</p>
      <div class="pix-key" style="word-break:break-all;font-size:.72rem;user-select:all">${esc(code)}</div>
      <button class="btn btn-secondary btn-sm" style="margin:.5rem auto 0;display:block" onclick="navigator.clipboard?.writeText(G.pixCode).then(()=>toast('Código PIX copiado!','success'))">📋 Copiar código PIX</button>`
          : ''
      }
      <p style="margin-top:.75rem;font-weight:600;color:var(--success)">Valor: ${fmt(total)}</p>
      <div class="info-box" style="margin-top:.75rem;text-align:left">💡 Após pagar, clique em "Já paguei" abaixo para confirmar o pedido.</div>
    </div>`;
    setPayConfirm('pix', total);
  }
}
function setPayConfirm(tipo, total) {
  const el = document.getElementById('pay-confirm');
  if (!el) return;
  if (tipo === 'debito' || tipo === 'credito') {
    el.innerHTML = `<button class="btn btn-primary btn-block mt-2" style="padding:.9rem;font-size:1rem" onclick="confirmarCartao()">💳 Pagar ${fmt(total)} e Confirmar</button>`;
  } else {
    el.innerHTML = `<div class="info-box" style="margin-top:1rem;margin-bottom:.75rem">📲 Após realizar o PIX, confirme o pedido abaixo.</div>
      <button class="btn btn-primary btn-block" style="padding:.9rem;font-size:1rem" onclick="confirmarPix()">✅ Já paguei — Confirmar Pedido</button>`;
  }
}
async function confirmarCartao() {
  const num = (document.getElementById('cc-num')?.value || '').replace(/\s/g, ''),
    name = (document.getElementById('cc-name')?.value || '').trim(),
    exp = document.getElementById('cc-exp')?.value || '',
    cvv = document.getElementById('cc-cvv')?.value || '';
  if (num.length < 16 || !name || exp.length < 5 || cvv.length < 3) {
    toast('Preencha todos os dados do cartão!', 'warn');
    return;
  }
  modal(
    `<div class="modal-body" style="text-align:center;padding:2.5rem">
    <div style="font-size:2.5rem;margin-bottom:1rem">💳</div>
    <h3>Processando pagamento…</h3>
    <p class="text-muted mt-1">Aguarde, confirmando com a operadora</p>
    <div class="pay-progress"><div class="pay-fill"></div></div>
  </div>`,
    { lock: true },
  );
  await delay(2800);
  document.querySelector('.modal-overlay')?.remove();
  await finalizarPedido(true);
}
async function confirmarPix() {
  // PIX: cria pedido como "Aguardando confirmação PIX"
  await finalizarPedido(true);
}

async function finalizarPedido(paymentConfirmed = false) {
  // Última checagem de estoque antes de criar o pedido
  const avisos = await validarEstoqueCarrinho();
  if (avisos.length) {
    avisos.forEach((a) => toast(a, 'warn', 6000));
    G.cartStep = 1;
    updateNav();
    updateBadge();
    await renderCarrinho();
    return;
  }
  const { sub, isW, n } = calcCart();
  const frete = await calcFreteAtual(sub);
  const taxa = calcTaxaPag(sub, G.delivery.pagamento);
  const desc = calcDesc(sub);
  const total = sub + frete + taxa - desc;

  const id = await DB.createOrder({
    userId: G.user?.id || null,
    userName: G.user?.name || 'Visitante',
    items: JSON.parse(JSON.stringify(G.cart)),
    subtotal: sub,
    desconto: desc,
    cupom: G.cupom || '',
    frete,
    total,
    isWholesale: isW,
    totalItems: n,
    pagamento: G.delivery.pagamento,
    entrega: G.delivery.tipo,
    endereco: G.delivery.tipo === 'entrega' ? { ...G.delivery.endereco } : {},
    paymentConfirmed,
  });

  // Atualiza estoque
  for (const item of G.cart) await DB.updateProductStock(item.product.id, item.qty);

  // Mensagem sistema no chat
  const endStr =
    G.delivery.tipo === 'retirada'
      ? '🏪 Retirada na loja'
      : `🚚 ${G.delivery.endereco.rua || ''},${G.delivery.endereco.numero || ''} — ${G.delivery.endereco.cidade || ''}`;
  await DB.addMessage({
    orderId: id,
    type: 'system',
    from: 'Sistema',
    fromRole: 'sistema',
    fromId: null,
    readBy: [],
    text: `🛍️ Nova compra!\n👤 ${G.user?.name || 'Visitante'}\n💰 Total: ${fmt(total)}\n💳 ${G.delivery.pagamento.toUpperCase()}\n${endStr}\n${isW ? '🏷️ ATACADO' : '🛍️ VAREJO'}\n📋 Status: ${paymentConfirmed ? 'Pagamento confirmado' : 'Aguardando confirmação'}`,
  });

  G.cart = [];
  G.cupom = null;
  G.delivery = { tipo: 'entrega', endereco: {}, pagamento: 'debito' };
  await DB.clearCart();
  G.products = await DB.getAllProducts();
  updateNav();
  updateBadge();
  G.cartStep = 4;
  G.lastOrder = await DB.get('orders', id);
  renderCarrinho();
}

// Step 4: Sucesso
function cartStep4() {
  const o = G.lastOrder;
  if (!o) {
    navigate('loja');
    return;
  }
  document.getElementById('cart-panel').innerHTML =
    `<div style="text-align:center;padding:3rem 1rem;animation:fadeUp .3s ease">
    <div style="font-size:4rem;margin-bottom:1rem">🎉</div>
    <h2>Pedido ${o.paymentConfirmed ? 'Confirmado' : 'Recebido'}!</h2>
    <p class="text-muted mt-1">Pedido #${o.id} · ${fmtDate(o.date)}</p>
    ${!o.paymentConfirmed ? `<div class="info-box" style="max-width:460px;margin:1rem auto">⏳ Aguardando confirmação de pagamento. Nossa equipe irá verificar e atualizar seu pedido.</div>` : ''}
    <div class="card mt-3" style="max-width:460px;margin:1.5rem auto 0;text-align:left"><div class="card-body">
      <p class="section-label">Resumo</p>
      ${(o.items || [])
        .map((i) => {
          const p = o.isWholesale ? i.product.priceWholesale : i.product.priceRetail;
          return `<div class="sum-row"><span>${esc(i.product.name)} ×${i.qty}</span><span>${fmt(p * i.qty)}</span></div>`;
        })
        .join('')}
      ${(o.desconto || 0) > 0 ? `<div class="sum-row green"><span>Cupom</span><span>-${fmt(o.desconto)}</span></div>` : ''}
      <div class="sum-row"><span>Frete</span><span>${(o.frete || 0) === 0 ? 'Grátis' : fmt(o.frete)}</span></div>
      <div class="sum-total"><span>Total</span><span>${fmt(o.total)}</span></div>
      <div class="badge-row mt-2">
        ${o.isWholesale ? '<span class="chip rose">🏷️ Atacado</span>' : '<span class="chip green">🛍️ Varejo</span>'}
        <span class="chip gray">💳 ${(o.pagamento || '').toUpperCase()}</span>
        <span class="chip gray">${o.entrega === 'retirada' ? '🏪 Retirada' : '🚚 Entrega'}</span>
      </div>
    </div></div>
    <div class="card mt-2" style="max-width:460px;margin:.75rem auto;text-align:left"><div class="card-body"><p style="font-weight:600;margin-bottom:.4rem">💬 Fale com a loja</p><p class="text-muted" style="margin-bottom:.75rem;font-size:.88rem">Acompanhe seu pedido ou tire dúvidas.</p><button class="btn btn-primary btn-sm" onclick="openChat(${o.id})">Abrir Chat →</button></div></div>
    <button class="btn btn-rose mt-3" onclick="G.cartStep=1;navigate('loja')">🌸 Continuar Comprando</button>
  </div>`;
}

function sumCard(sub, isW, n, desc, frete, taxa, total, step) {
  return `<div class="cart-aside"><div class="card sticky-card"><div class="card-body">
    <p class="section-label">Resumo</p>
    ${isW ? `<div class="ws-badge-active">🏷️ Preço de atacado ativo!</div>` : ''}
    <div class="sum-row"><span>Subtotal (${n} peças)</span><span>${fmt(sub)}</span></div>
    ${desc > 0 ? `<div class="sum-row green"><span>Cupom (${G.cupom})</span><span>-${fmt(desc)}</span></div>` : ''}
    <div class="sum-row"><span>Frete</span><span>${frete === 0 ? '<span class="chip green" style="font-size:.72rem">Grátis</span>' : fmt(frete)}</span></div>
    ${taxa > 0 ? `<div class="sum-row"><span>Taxa ${G.delivery.pagamento === 'debito' ? 'débito (3%)' : 'crédito (5%)'}</span><span>+${fmt(taxa)}</span></div>` : ''}
    ${sub < STORE_CONFIG.frete.freteGratisMinimoReais && frete > 0 && G.delivery.tipo !== 'retirada' ? `<p class="text-muted" style="font-size:.74rem;margin-top:-.1rem">Faltam ${fmt(STORE_CONFIG.frete.freteGratisMinimoReais - sub)} para frete grátis</p>` : ''}
    <div class="sum-total"><span>Total</span><span>${fmt(total)}</span></div>
    <button class="btn btn-primary btn-block mt-3" style="padding:.85rem" onclick="goStep(${step + 1})">${step === 1 ? 'Continuar → Entrega' : step === 2 ? 'Continuar → Pagamento' : 'Finalizar'}</button>
    ${step > 1 ? `<button class="btn btn-secondary btn-block mt-1" onclick="goStep(${step - 1})">← Voltar</button>` : ''}
    <button class="btn btn-ghost btn-block mt-1" onclick="navigate('loja')" style="font-size:.82rem">← Continuar Comprando</button>
    <div class="trust-row"><span>🔒 Seguro</span><span>🚚 Rápido</span><span>↩️ Troca</span></div>
  </div></div></div>`;
}
function calcDesc(sub) {
  if (!G.cupom || !CUPONS[G.cupom]) return 0;
  const c = CUPONS[G.cupom];
  if (c.tipo === 'pct') return sub * (c.val / 100);
  if (c.tipo === 'fixo') return Math.min(c.val, sub);
  return 0;
}
function applyCupom() {
  const v = (document.getElementById('cupom-in')?.value || '').toUpperCase().trim();
  // ✏️ Os cupons estão definidos em js/config.js → CUPONS
  if (CUPONS[v]) {
    G.cupom = v;
    toast(`Cupom aplicado: ${CUPONS[v].desc}`, 'success');
    cartStep1();
  } else toast('Cupom inválido ou expirado.', 'warn');
}
async function cAdj(id, d) {
  const item = G.cart.find((i) => i.product.id === id);
  if (!item) return;
  const stock = G.products.find((p) => p.id === id)?.stock ?? item.product.stock ?? 0;
  if (d > 0 && item.qty + d > stock) {
    toast(`Só temos ${stock} unidade(s) disponíveis.`, 'warn');
    return;
  }
  item.qty = Math.max(0, item.qty + d);
  if (item.qty === 0) G.cart = G.cart.filter((i) => i.product.id !== id);
  await DB.saveCart(G.cart);
  cartStep1();
  updateBadge();
}
async function cRm(id) {
  G.cart = G.cart.filter((i) => i.product.id !== id);
  await DB.saveCart(G.cart);
  renderCarrinho();
  updateNav();
  updateBadge();
}

// ================================================================
//  CHAT — com leitura, notificações e pedidos concluídos
// ================================================================
const DONE_STATUS = ['Entregue', 'Cancelado'];

async function openChat(orderId) {
  const msgs = await DB.getMessagesByOrder(orderId);
  const u = G.user;
  // Marca como lida
  for (const m of msgs) {
    if (m.type !== 'system' && m.fromId !== u?.id && (!m.readBy || !m.readBy.includes(u?.id))) {
      await DB.markReadByUser(m.id, u?.id);
    }
  }
  const order = await DB.get('orders', orderId);
  const isDone = DONE_STATUS.includes(order?.status);

  modal(
    `
    <div class="modal-header">
      <div>
        <h3>💬 Chat — Pedido #${orderId}</h3>
        <p class="text-muted">${isDone ? `<span class="chip gray">Pedido ${order?.status}</span>` : 'Converse com a equipe da loja'}</p>
      </div>
      <button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button>
    </div>
    <div class="modal-body" style="padding-top:.5rem">
      <div id="chat-feed" class="chat-feed">${msgs.length === 0 ? '<p class="chat-empty">Sem mensagens. Inicie a conversa!</p>' : msgs.map((m) => chatBubble(m, u)).join('')}</div>
      ${
        isDone
          ? `<div class="info-box" style="margin-top:.75rem;text-align:center">Este pedido foi encerrado. O chat está em modo leitura.</div>`
          : `<div class="chat-input-row"><input id="chat-in" placeholder="Digite sua mensagem…" onkeydown="if(event.key==='Enter')sendChat(${orderId})"/><button class="btn btn-primary btn-sm" onclick="sendChat(${orderId})">Enviar</button></div>`
      }
    </div>`,
    { lg: true },
  );
  setTimeout(() => {
    const f = document.getElementById('chat-feed');
    if (f) f.scrollTop = f.scrollHeight;
    document.getElementById('chat-in')?.focus();
  }, 80);
}
function chatBubble(m, u) {
  if (m.type === 'system') return `<div class="chat-sys">${esc(m.text).replace(/\n/g, '<br/>')}</div>`;
  const isMe = u && m.fromId === u.id;
  const allRead = m.readBy && m.readBy.length > 1;
  return `<div class="chat-msg ${isMe ? 'me' : 'them'}">
    <p class="chat-meta">${esc(m.from)} · ${new Date(m.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${isMe && allRead ? ' · <span style="color:var(--success);font-size:.7rem">✓✓ Lido</span>' : isMe ? ' · <span style="color:var(--muted);font-size:.7rem">✓ Enviado</span>' : ''}</p>
    <div class="chat-bubble">${esc(m.text)}</div>
  </div>`;
}
async function sendChat(orderId) {
  const inp = document.getElementById('chat-in'),
    text = inp?.value.trim();
  if (!text) return;
  const u = G.user;
  await DB.addMessage({
    orderId,
    type: 'user',
    fromId: u?.id || null,
    from: u?.name || 'Visitante',
    fromRole: u?.role || 'cliente',
    text,
    readBy: [u?.id].filter(Boolean),
  });
  inp.value = '';
  const msgs = await DB.getMessagesByOrder(orderId);
  const f = document.getElementById('chat-feed');
  if (f) {
    f.innerHTML = msgs.map((m) => chatBubble(m, u)).join('');
    f.scrollTop = f.scrollHeight;
  }
}

// ================================================================
//  VIEW: PERFIL — rico e editável
// ================================================================
async function renderPerfil() {
  const u = G.user;
  const allOrders = u.role === 'cliente' ? await DB.getOrdersByUser(u.id) : await DB.getAllOrders();
  const activeOrders = allOrders.filter((o) => !DONE_STATUS.includes(o.status));
  const doneOrders = allOrders.filter((o) => DONE_STATUS.includes(o.status));

  document.getElementById('app').innerHTML = `<div class="view">
  <div class="profile-layout">
    <!-- Sidebar -->
    <div class="profile-side">
      <div class="card profile-card"><div class="card-body" style="text-align:center">
        <div class="avatar-wrap" onclick="openAvatarPicker()" title="Clique para personalizar">
          <div class="avatar-circle" style="background:${u.avatarColor || 'var(--rose)'};color:#fff;font-size:2rem;cursor:pointer">${u.avatarEmoji || u.name[0].toUpperCase()}</div>
          <div class="avatar-hint">✏️</div>
        </div>
        <h3 class="serif" style="margin-top:.75rem">${esc(u.name)}</h3>
        <p class="text-muted" style="font-size:.85rem">${esc(u.email)}</p>
        ${u.phone ? `<p class="text-muted" style="font-size:.82rem">📱 ${esc(u.phone)}</p>` : ''}
        <span class="role-badge ${u.role === 'admin' ? 'rose' : u.role === 'funcionario' ? 'warn' : 'green'}">${u.role === 'admin' ? '👑 Diretor' : u.role === 'funcionario' ? '📦 Funcionário' : '🛍️ Cliente'}</span>
        <div style="margin-top:1.25rem;display:flex;flex-direction:column;gap:.5rem">
          <button class="btn btn-primary btn-block btn-sm" onclick="openEditProfile()">✏️ Editar Perfil</button>
          <button class="btn btn-secondary btn-block btn-sm" onclick="openChangePass()">🔑 Alterar Senha</button>
        </div>
      </div></div>
      <div class="card mt-1"><div class="card-body">
        <p class="section-label">Estatísticas</p>
        <div class="profile-stat"><span>Pedidos ativos</span><strong>${activeOrders.length}</strong></div>
        <div class="profile-stat"><span>Pedidos concluídos</span><strong>${doneOrders.length}</strong></div>
        <div class="profile-stat"><span>Total gasto</span><strong>${fmt(allOrders.reduce((s, o) => s + (o.total || 0), 0))}</strong></div>
        <div class="profile-stat"><span>Atacado</span><strong>${allOrders.filter((o) => o.isWholesale).length} pedidos</strong></div>
      </div></div>
      ${DB.isCloud() ? '<div class="card mt-1"><div class="card-body"><p class="section-label">Banco de Dados</p><div class="sync-pill on" style="margin-top:.25rem"><div class="sync-dot-sm"></div><span style="font-size:.8rem">Supabase ativo ✅</span></div><p class="text-muted" style="font-size:.78rem;margin-top:.4rem">Dados sincronizados em tempo real entre todos os navegadores.</p></div></div>' : ''}
    </div>

    <!-- Principal -->
    <div class="profile-main">
      <!-- Pedidos Ativos -->
      <div style="display:flex;align-items:center;gap:.75rem;margin-bottom:1rem">
        <h3 class="serif">Pedidos Ativos (${activeOrders.length})</h3>
      </div>
      ${
        activeOrders.length === 0
          ? `<div class="card mb-2"><div class="card-body text-center"><p class="text-muted">Nenhum pedido ativo.</p><button class="btn btn-primary mt-2" onclick="navigate('loja')">Comprar agora</button></div></div>`
          : activeOrders.map((o) => orderCard(o)).join('')
      }

      <!-- Pedidos Concluídos -->
      ${
        doneOrders.length > 0
          ? `<div style="display:flex;align-items:center;gap:.75rem;margin:1.5rem 0 1rem">
        <h3 class="serif">Pedidos Concluídos (${doneOrders.length})</h3>
        <span class="chip gray">Arquivo</span>
      </div>
      <div class="done-orders">${doneOrders.map((o) => orderCard(o, true)).join('')}</div>`
          : ''
      }
    </div>
  </div>
  </div>`;
}
function orderCard(o, faded = false) {
  return `<div class="card mb-1 order-card${faded ? ' order-done' : ''}"><div class="card-body">
    <div class="order-header">
      <div><p class="serif" style="font-size:1rem">Pedido #${o.id}</p><p class="text-muted" style="font-size:.8rem">${fmtDate(o.date)}</p></div>
      <div style="text-align:right"><p style="font-weight:700;font-size:1rem">${fmt(o.total || 0)}</p><span class="order-status ${DONE_STATUS.includes(o.status) ? 'done' : ''}">${o.status}</span></div>
    </div>
    <div class="order-items">${(o.items || []).map((i) => `<span class="item-pill">${esc(i.product.name)} ×${i.qty}</span>`).join('')}</div>
    <div class="order-footer">
      ${o.isWholesale ? '<span class="chip rose">🏷️ Atacado</span>' : '<span class="chip green">🛍️ Varejo</span>'}
      <span class="chip gray">${o.entrega === 'retirada' ? '🏪 Retirada' : '🚚 Entrega'}</span>
      ${o.paymentConfirmed ? '<span class="chip green">✅ Pago</span>' : '<span class="chip warn">⏳ Pagamento</span>'}
      ${!DONE_STATUS.includes(o.status) ? `<button class="btn btn-secondary btn-xs" onclick="openChat(${o.id})">💬 Chat</button>` : `<button class="btn btn-ghost btn-xs" onclick="openChat(${o.id})">💬 Ver conversa</button>`}
    </div>
  </div></div>`;
}

// Avatar picker
function openAvatarPicker() {
  const emojis = [
    '😊',
    '🌸',
    '✨',
    '🦋',
    '🌺',
    '💎',
    '🌙',
    '⭐',
    '🎀',
    '🦄',
    '🌻',
    '💫',
    '🔥',
    '🎵',
    '🌈',
    '👑',
    '🎭',
    '🌷',
  ];
  const colors = [
    '#E8879A',
    '#C96A7E',
    '#6AB4A0',
    '#A08CCC',
    '#E8A87C',
    '#7AB8E8',
    '#C47AA0',
    '#5A8C70',
    '#8C6A5A',
    '#4A90D9',
  ];
  modal(`<div class="modal-header"><h3>🎨 Personalizar Avatar</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button></div>
  <div class="modal-body">
    <p class="section-label">Escolha um emoji</p>
    <div class="emoji-grid">${emojis.map((e) => `<button class="emoji-btn${G.user.avatarEmoji === e ? ' active' : ''}" onclick="setAvE('${e}',this)">${e}</button>`).join('')}</div>
    <p class="section-label" style="margin-top:1rem">Escolha uma cor</p>
    <div class="color-grid">${colors.map((c) => `<button class="color-btn${G.user.avatarColor === c ? ' active' : ''}" style="background:${c}" onclick="setAvC('${c}',this)"></button>`).join('')}</div>
    <div style="text-align:center;margin-top:1.25rem">
      <div class="avatar-circle" id="av-prev" style="background:${G.user.avatarColor || 'var(--rose)'};color:#fff;font-size:2rem;margin:0 auto .75rem">${G.user.avatarEmoji || G.user.name[0]}</div>
      <button class="btn btn-primary" onclick="saveAvatar()">Salvar Avatar</button>
    </div>
  </div>`);
}
function setAvE(e, btn) {
  G.user.avatarEmoji = e;
  $$('.emoji-btn').forEach((b) => b.classList.remove('active'));
  btn?.classList.add('active');
  const p = document.getElementById('av-prev');
  if (p) p.textContent = e;
}
function setAvC(c, btn) {
  G.user.avatarColor = c;
  $$('.color-btn').forEach((b) => b.classList.remove('active'));
  btn?.classList.add('active');
  const p = document.getElementById('av-prev');
  if (p) p.style.background = c;
}
async function saveAvatar() {
  await DB.updateUser(G.user.id, { avatarEmoji: G.user.avatarEmoji, avatarColor: G.user.avatarColor });
  sessionStorage.setItem('aiq_u', JSON.stringify(G.user));
  document.querySelector('.modal-overlay')?.remove();
  toast('Avatar atualizado! 🌸', 'success');
  updateNav();
  renderPerfil();
}
function openEditProfile() {
  modal(`<div class="modal-header"><h3>✏️ Editar Perfil</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button></div>
  <div class="modal-body">
    <div class="form-group"><label>Nome completo</label><input id="ep-n" value="${esc(G.user.name)}"/></div>
    <div class="form-group"><label>E-mail</label><input id="ep-e" type="email" value="${esc(G.user.email)}"/></div>
    <div class="form-group"><label>Telefone</label><input id="ep-p" value="${esc(G.user.phone || '')}" placeholder="(00) 00000-0000"/></div>
    <p class="error-msg hidden" id="ep-err"></p>
    <button class="btn btn-primary btn-block mt-1" onclick="saveProfile()">💾 Salvar</button>
  </div>`);
}
async function saveProfile() {
  const name = document.getElementById('ep-n')?.value.trim(),
    email = document.getElementById('ep-e')?.value.trim(),
    phone = document.getElementById('ep-p')?.value.trim(),
    errEl = document.getElementById('ep-err');
  if (!name || !email) {
    errEl.textContent = 'Nome e e-mail são obrigatórios.';
    errEl.classList.remove('hidden');
    return;
  }
  const ex = await DB.findUserByEmail(email);
  if (ex && ex.id !== G.user.id) {
    errEl.textContent = 'E-mail já em uso.';
    errEl.classList.remove('hidden');
    return;
  }
  await DB.updateUser(G.user.id, { name, email, phone, isDefault: false });
  G.user = { ...G.user, name, email, phone };
  sessionStorage.setItem('aiq_u', JSON.stringify(G.user));
  updateNav();
  document.querySelector('.modal-overlay')?.remove();
  toast('Perfil atualizado! ✅', 'success');
  renderPerfil();
}
function openChangePass() {
  modal(`<div class="modal-header"><h3>🔑 Alterar Senha</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button></div>
  <div class="modal-body">
    <div class="form-group"><label>Senha Atual</label><input id="cp-o" type="password" placeholder="Sua senha atual"/></div>
    <div class="form-group"><label>Nova Senha</label><input id="cp-n" type="password" placeholder="Mínimo 6 caracteres"/></div>
    <div class="form-group"><label>Confirmar</label><input id="cp-c" type="password" placeholder="Repita a nova senha"/></div>
    <p class="error-msg hidden" id="cp-err"></p>
    <button class="btn btn-primary btn-block mt-1" onclick="changePass()">🔑 Alterar</button>
  </div>`);
}
async function changePass() {
  const old = document.getElementById('cp-o')?.value,
    np = document.getElementById('cp-n')?.value,
    nc = document.getElementById('cp-c')?.value,
    errEl = document.getElementById('cp-err');
  const u = await DB.authenticate(G.user.email, old);
  if (!u) {
    errEl.textContent = 'Senha atual incorreta.';
    errEl.classList.remove('hidden');
    return;
  }
  if ((np?.length || 0) < 6) {
    errEl.textContent = 'Nova senha mín. 6 caracteres.';
    errEl.classList.remove('hidden');
    return;
  }
  if (np !== nc) {
    errEl.textContent = 'Senhas não coincidem.';
    errEl.classList.remove('hidden');
    return;
  }
  await DB.updateUser(G.user.id, { password: np });
  document.querySelector('.modal-overlay')?.remove();
  toast('Senha alterada! 🔑', 'success');
}

// ================================================================
//  VIEW: FUNCIONÁRIO
// ================================================================
async function renderFunc() {
  G.products = await DB.getAllProducts();
  const msgs = await DB.getAllMessages();
  const unread = msgs.filter((m) => m.type !== 'system' && !m.readBy?.includes(G.user?.id)).length;
  document.getElementById('app').innerHTML = `<div class="view">
  <div class="panel-header">
    <h2 class="serif">Painel do Funcionário</h2>
    <button class="btn btn-secondary btn-sm" onclick="openEditProfile()">✏️ Meu Perfil</button>
  </div>
  <div class="tab-bar">
    <button class="tab-btn ${G.funcTab === 'produtos' ? 'active' : ''}" data-tab="produtos" onclick="setFuncTab('produtos')"><span class="tab-icon">📋</span>Produtos</button>
    <button class="tab-btn ${G.funcTab === 'novo' ? 'active' : ''}" data-tab="novo" onclick="setFuncTab('novo')"><span class="tab-icon">➕</span>Novo Produto</button>
    <button class="tab-btn ${G.funcTab === 'pedidos' ? 'active' : ''}" data-tab="pedidos" onclick="setFuncTab('pedidos')"><span class="tab-icon">🧾</span>Pedidos</button>
    <button class="tab-btn ${G.funcTab === 'concluidos' ? 'active' : ''}" data-tab="concluidos" onclick="setFuncTab('concluidos')"><span class="tab-icon">✅</span>Concluídos</button>
    <button class="tab-btn ${G.funcTab === 'chat' ? 'active' : ''}" data-tab="chat" onclick="setFuncTab('chat')"><span class="tab-icon">💬</span>Chat${unread > 0 ? `<span class="tab-badge">${unread}</span>` : ''}</button>
  </div>
  <div id="func-body" class="panel-in"></div>
  </div>`;
  await renderFuncBody();
}
async function setFuncTab(tab) {
  G.funcTab = tab;
  $$('.tab-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const body = document.getElementById('func-body');
  if (body) {
    body.classList.remove('panel-in');
    void body.offsetWidth;
    body.classList.add('panel-in');
  }
  await renderFuncBody();
}
async function renderFuncBody() {
  const el = document.getElementById('func-body');
  if (!el) return;
  if (G.funcTab === 'produtos') {
    el.innerHTML = `<div class="table-card"><table class="data-table"><thead><tr><th>Produto</th><th>Cat.</th><th>Varejo</th><th>Atacado</th><th>Estoque</th><th>Vendas</th><th>Status</th><th>Ações</th></tr></thead><tbody>${G.products.length === 0 ? '<tr><td colspan="8" class="empty-cell">Nenhum produto. Clique em Novo Produto.</td></tr>' : G.products.map((p) => `<tr><td><div class="prod-name-cell"><div class="prod-thumb">${p.imageData || p.imageUrl ? `<img src="${p.imageData || p.imageUrl}"/>` : '👗'}</div><span>${esc(p.name)}</span></div></td><td>${esc(p.category || '—')}</td><td>${fmt(p.priceRetail || 0)}</td><td>${fmt(p.priceWholesale || 0)}</td><td class="${(p.stock || 0) < 5 ? 'danger-text' : ''}">${p.stock || 0}</td><td>${p.salesCount || 0}</td><td><span class="status-dot ${p.active !== false ? 'on' : 'off'}">${p.active !== false ? 'Ativo' : 'Inativo'}</span></td><td class="actions-cell"><button class="btn btn-secondary btn-xs" onclick="openEditProd(${p.id})">✏️</button>${p.active !== false ? `<button class="btn btn-danger btn-xs" onclick="toggleProd(${p.id},false)">Pausar</button>` : `<button class="btn btn-secondary btn-xs" onclick="toggleProd(${p.id},true)">Ativar</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  } else if (G.funcTab === 'novo') {
    el.innerHTML = prodFormHTML(null);
  } else if (G.funcTab === 'pedidos' || G.funcTab === 'concluidos') {
    const orders = await DB.getAllOrders();
    const list =
      G.funcTab === 'pedidos'
        ? orders.filter((o) => !DONE_STATUS.includes(o.status))
        : orders.filter((o) => DONE_STATUS.includes(o.status));
    el.innerHTML = `<div class="orders-list">
      <div class="orders-summary"><span class="chip rose">${list.filter((o) => o.isWholesale).length} atacado</span><span class="chip green">${list.filter((o) => !o.isWholesale).length} varejo</span></div>
      ${
        list.length === 0
          ? '<div class="empty-state"><p class="text-muted">Nenhum pedido nesta aba.</p></div>'
          : list
              .map(
                (
                  o,
                ) => `<div class="card mb-1${DONE_STATUS.includes(o.status) ? ' order-done' : ''}"><div class="card-body">
        <div class="order-header">
          <div><div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap"><span class="serif">#${o.id}</span><span class="chip ${o.isWholesale ? 'rose' : 'green'}">${o.isWholesale ? '🏷️' : '🛍️'} ${o.isWholesale ? 'Atacado' : 'Varejo'}</span><span class="chip gray">${o.entrega === 'retirada' ? '🏪 Retirada' : '🚚 Entrega'}</span>${o.paymentConfirmed ? '<span class="chip green">✅ Pago</span>' : '<span class="chip warn">⏳ Pag.</span>'}</div>
          <p class="text-muted" style="font-size:.8rem;margin-top:.15rem">${esc(o.userName)} · ${fmtDate(o.date)} · ${(o.pagamento || '').toUpperCase()}</p></div>
          <span class="serif" style="font-size:1.2rem">${fmt(o.total || 0)}</span>
        </div>
        <div class="order-items">${(o.items || []).map((i) => `<span class="item-pill">${esc(i.product.name)} ×${i.qty}</span>`).join('')}</div>
        <div class="order-footer">
          <select class="status-select" onchange="updStatus(${o.id},this.value)">${['Confirmado', 'Em separação', 'Enviado', 'Entregue', 'Cancelado'].map((s) => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <button class="btn btn-secondary btn-xs" onclick="openChat(${o.id})">💬 Chat</button>
        </div>
      </div></div>`,
              )
              .join('')
      }
    </div>`;
  } else if (G.funcTab === 'chat') {
    const msgs = await DB.getAllMessages();
    const orders = await DB.getAllOrders();
    const orderMap = {};
    orders.forEach((o) => (orderMap[o.id] = o));
    const by = {};
    msgs.forEach((m) => {
      if (!by[m.orderId]) by[m.orderId] = [];
      by[m.orderId].push(m);
    });
    const ids = Object.keys(by).sort(
      (a, b) => new Date(by[b][by[b].length - 1].date) - new Date(by[a][by[a].length - 1].date),
    );
    const activeIds = ids.filter((id) => !DONE_STATUS.includes(orderMap[id]?.status));
    const doneIds = ids.filter((id) => DONE_STATUS.includes(orderMap[id]?.status));

    el.innerHTML = `<div class="chat-list">
      ${activeIds.length === 0 ? '<div class="empty-state"><div class="empty-icon">💬</div><p class="text-muted">Nenhuma conversa ativa.</p></div>' : activeIds.map((oid) => chatListItem(oid, by[oid], orderMap[oid])).join('')}
      ${doneIds.length > 0 ? `<div style="margin:1.25rem 0 .75rem"><p class="section-label">Conversas encerradas</p></div>${doneIds.map((oid) => chatListItem(oid, by[oid], orderMap[oid], true)).join('')}` : ''}
    </div>`;
  }
}
function chatListItem(oid, ml, order, faded = false) {
  const last = ml[ml.length - 1];
  const nr = ml.filter((m) => m.type !== 'system' && !m.readBy?.includes(G.user?.id)).length;
  return `<div class="chat-list-item${faded ? ' order-done' : ''}" onclick="openChat(${oid})">
    <div class="cli-content">
      <div style="display:flex;align-items:center;gap:.5rem">
        <span class="serif">Pedido #${oid}</span>
        ${nr > 0 ? `<span class="tab-badge">${nr}</span>` : ''}
        ${faded ? '<span class="chip gray" style="font-size:.7rem">Encerrado</span>' : ''}
      </div>
      <p class="cli-preview">${esc((last.text || '').replace(/\n/g, ' ')).slice(0, 60)}…</p>
    </div>
    <p class="cli-time">${new Date(last.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
  </div>`;
}
async function toggleProd(id, active) {
  const p = await DB.get('products', id);
  if (!p) return;
  const upd = { ...p, active };
  await DB.saveProduct(upd);
  toast(active ? 'Ativado!' : 'Pausado!', active ? 'success' : 'warn');
  G.products = await DB.getAllProducts();
  renderFunc();
}
async function updStatus(id, status) {
  await DB.updateOrderStatus(id, status);
  toast(`Status: ${status}`, 'success');
  renderFuncBody();
}

function prodFormHTML(p) {
  p = p || {};
  return `<div class="card"><div class="card-body"><h3 class="serif mb-2">${p.id ? 'Editar Produto' : 'Novo Produto'}</h3><div class="form-row"><div class="form-group"><label>Nome *</label><input id="pf-n" value="${esc(p.name || '')}" placeholder="Nome do produto"/></div><div class="form-group"><label>Categoria *</label><select id="pf-c">${['Vestidos', 'Blusas', 'Calças', 'Saias', 'Conjuntos', 'Blazers', 'Acessórios', 'Outros'].map((c) => `<option ${(p.category || '') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div><div class="form-group"><label>Descrição</label><textarea id="pf-d" rows="2">${esc(p.description || '')}</textarea></div><div class="form-row"><div class="form-group"><label>Preço Varejo (R$) *</label><input id="pf-r" type="number" step="0.01" value="${p.priceRetail || ''}" placeholder="0.00"/></div><div class="form-group"><label>Preço Atacado (R$) *</label><input id="pf-w" type="number" step="0.01" value="${p.priceWholesale || ''}" placeholder="0.00"/></div></div><div class="form-row"><div class="form-group"><label>Estoque</label><input id="pf-s" type="number" value="${p.stock || 0}"/></div><div class="form-group"><label>Tamanhos</label><input id="pf-sz" value="${esc(p.sizes || '')}" placeholder="P, M, G, GG"/></div></div><div class="form-group"><label>Imagem</label><div class="img-tabs"><button type="button" class="tab-btn-sm active" onclick="swImg('up',this)">📁 Upload</button><button type="button" class="tab-btn-sm" onclick="swImg('url',this)">🔗 URL</button><button type="button" class="tab-btn-sm" onclick="swImg('cam',this)">📷 Câmera</button></div><div id="img-up"><div class="drop-zone" onclick="document.getElementById('img-fi').click()" ondragover="event.preventDefault()" ondrop="handleDrop(event)"><div class="dz-icon">🖼️</div><p>Arraste ou clique para selecionar</p><p style="font-size:.74rem;color:var(--muted)">JPG, PNG, WEBP · máx 5MB</p><input id="img-fi" type="file" accept="image/*" style="display:none" onchange="handleFile(this)"/></div></div><div id="img-url" style="display:none"><input id="pf-iu" value="${esc(p.imageUrl || '')}" placeholder="https://…"/></div><div id="img-cam" style="display:none"><video id="cam-v" style="width:100%;border-radius:var(--radius);display:none" autoplay playsinline></video><canvas id="cam-c" style="display:none"></canvas><div style="display:flex;gap:.5rem;margin-top:.5rem"><button type="button" class="btn btn-secondary btn-sm" onclick="startCam()">📷 Abrir câmera</button><button type="button" class="btn btn-primary btn-sm" id="snap-b" onclick="snapCam()" style="display:none">📸 Capturar</button></div></div><div id="img-prev" style="${p.imageData || p.imageUrl ? '' : 'display:none'};margin-top:.75rem"><p style="font-size:.76rem;color:var(--muted);margin-bottom:.3rem">Preview:</p><div style="display:flex;align-items:center;gap:.75rem"><img id="img-pi" src="${esc(p.imageData || p.imageUrl || '')}" style="width:90px;height:90px;object-fit:cover;border-radius:var(--radius-sm);border:2px solid var(--border)"/><button type="button" onclick="clearImg()" class="btn btn-secondary btn-xs">✕ Remover</button></div></div></div><button class="btn btn-primary" onclick="saveProd(${p.id || 'null'})">${p.id ? '💾 Salvar' : '➕ Criar Produto'}</button></div></div>`;
}

function swImg(t, btn) {
  $$('.tab-btn-sm').forEach((b) => b.classList.remove('active'));
  btn?.classList.add('active');
  document.getElementById('img-up').style.display = t === 'up' ? '' : 'none';
  document.getElementById('img-url').style.display = t === 'url' ? '' : 'none';
  document.getElementById('img-cam').style.display = t === 'cam' ? '' : 'none';
  if (t !== 'cam') stopCamera();
}
function handleFile(inp) {
  const f = inp.files[0];
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) {
    toast('Imagem muito grande (máx 5MB)', 'warn');
    return;
  }
  const r = new FileReader();
  r.onload = (e) => setImgPrev(e.target.result);
  r.readAsDataURL(f);
}
function handleDrop(ev) {
  ev.preventDefault();
  const f = ev.dataTransfer.files[0];
  if (!f || !f.type.startsWith('image/')) return;
  const r = new FileReader();
  r.onload = (e) => setImgPrev(e.target.result);
  r.readAsDataURL(f);
}
function setImgPrev(src) {
  G.imgData = src;
  const p = document.getElementById('img-prev'),
    i = document.getElementById('img-pi');
  if (p) p.style.display = '';
  if (i) i.src = src;
}
function clearImg() {
  G.imgData = null;
  const p = document.getElementById('img-prev');
  if (p) p.style.display = 'none';
  const f = document.getElementById('img-fi');
  if (f) f.value = '';
}
async function startCam() {
  try {
    G.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = document.getElementById('cam-v');
    v.srcObject = G.camStream;
    v.style.display = '';
    const b = document.getElementById('snap-b');
    if (b) b.style.display = '';
  } catch (e) {
    toast('Câmera não disponível', 'warn');
  }
}
function snapCam() {
  const v = document.getElementById('cam-v'),
    c = document.getElementById('cam-c');
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  setImgPrev(c.toDataURL('image/jpeg', 0.85));
  stopCamera();
}
function stopCamera() {
  if (G.camStream) {
    G.camStream.getTracks().forEach((t) => t.stop());
    G.camStream = null;
  }
  const v = document.getElementById('cam-v');
  if (v) {
    v.style.display = 'none';
    v.srcObject = null;
  }
  const b = document.getElementById('snap-b');
  if (b) b.style.display = 'none';
}
function openEditProd(id) {
  const p = G.products.find((pr) => pr.id === id);
  G.imgData = p?.imageData || null;
  window._ov = modal(
    `<div class="modal-header"><h3>Editar Produto</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove();stopCamera()">✕</button></div><div class="modal-body">${prodFormHTML(p)}</div>`,
    { lg: true },
  );
}
async function saveProd(id) {
  const name = document.getElementById('pf-n')?.value.trim(),
    cat = document.getElementById('pf-c')?.value,
    desc = document.getElementById('pf-d')?.value.trim(),
    retail = parseFloat(document.getElementById('pf-r')?.value),
    wholesale = parseFloat(document.getElementById('pf-w')?.value),
    stock = parseInt(document.getElementById('pf-s')?.value) || 0,
    sizes = document.getElementById('pf-sz')?.value.trim(),
    urlIn = document.getElementById('pf-iu')?.value.trim();
  if (!name || isNaN(retail) || isNaN(wholesale)) {
    toast('Preencha nome e preços!', 'warn');
    return;
  }
  const imageData = G.imgData || null,
    imageUrl = !imageData ? urlIn || null : null;
  const data = {
    name,
    category: cat,
    description: desc,
    priceRetail: retail,
    priceWholesale: wholesale,
    stock,
    sizes,
    imageData,
    imageUrl,
  };
  if (id !== 'null' && id) {
    data.id = id;
    await DB.saveProduct(data);
    toast('Produto atualizado!', 'success');
    window._ov?.remove();
  } else {
    await DB.saveProduct(data);
    toast('Produto criado!', 'success');
    G.funcTab = 'produtos';
  }
  G.imgData = null;
  G.products = await DB.getAllProducts();
  renderFunc();
}

// ================================================================
//  VIEW: ADMIN — relatórios completos
// ================================================================
async function renderAdmin() {
  const [orders, products, users] = await Promise.all([
    DB.getAllOrders(),
    DB.getAllProducts(),
    DB.getAllUsers(),
  ]);
  document.getElementById('app').innerHTML = `<div class="view">
  <div class="panel-header">
    <div><h2 class="serif">Painel do Diretor</h2><p class="text-muted">Olá, ${esc(G.user.name.split(' ')[0])}</p></div>
    <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">
      <div class="sync-pill ${DB.isCloud() ? 'on' : 'off'}"><div class="sync-dot-sm"></div><span>${DB.isCloud() ? '☁️ Supabase ativo' : '💾 Banco local'}</span></div>
      <button class="btn btn-secondary btn-sm" onclick="openSyncHelp()">🔄 Sincronização</button>
      <button class="btn btn-secondary btn-sm" onclick="openEditProfile()">✏️ Meu Perfil</button>
    </div>
  </div>
  <div class="tab-bar">
    <button class="tab-btn ${G.adminTab === 'dashboard' ? 'active' : ''}" data-tab="dashboard" onclick="setAdminTab('dashboard')"><span class="tab-icon">📊</span>Relatórios</button>
    <button class="tab-btn ${G.adminTab === 'pedidos' ? 'active' : ''}" data-tab="pedidos" onclick="setAdminTab('pedidos')"><span class="tab-icon">🧾</span>Pedidos</button>
    <button class="tab-btn ${G.adminTab === 'concluidos' ? 'active' : ''}" data-tab="concluidos" onclick="setAdminTab('concluidos')"><span class="tab-icon">✅</span>Concluídos</button>
    <button class="tab-btn ${G.adminTab === 'produtos' ? 'active' : ''}" data-tab="produtos" onclick="setAdminTab('produtos')"><span class="tab-icon">📦</span>Produtos</button>
    <button class="tab-btn ${G.adminTab === 'usuarios' ? 'active' : ''}" data-tab="usuarios" onclick="setAdminTab('usuarios')"><span class="tab-icon">👥</span>Usuários</button>
  </div>
  <div id="admin-body" class="panel-in"></div>
  </div>`;
  renderAdminBody(orders, products, users);
}
async function setAdminTab(tab) {
  G.adminTab = tab;
  $$('.tab-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const body = document.getElementById('admin-body');
  if (body) {
    body.classList.remove('panel-in');
    void body.offsetWidth;
    body.classList.add('panel-in');
  }
  const [orders, products, users] = await Promise.all([
    DB.getAllOrders(),
    DB.getAllProducts(),
    DB.getAllUsers(),
  ]);
  renderAdminBody(orders, products, users);
}
function renderAdminBody(orders, products, users) {
  const el = document.getElementById('admin-body');
  if (!el) return;
  const rev = orders.reduce((s, o) => s + (o.total || 0), 0);
  const tot = orders.length,
    wsN = orders.filter((o) => o.isWholesale).length;
  const doneOrders = orders.filter((o) => DONE_STATUS.includes(o.status));
  const activeOrds = orders.filter((o) => !DONE_STATUS.includes(o.status));
  const top = [...products].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0)).slice(0, 6);
  const maxS = Math.max(...top.map((p) => p.salesCount || 0), 1);

  if (G.adminTab === 'dashboard') {
    // Receita por método de pagamento
    const revPix = orders.filter((o) => o.pagamento === 'pix').reduce((s, o) => s + (o.total || 0), 0);
    const revCard = orders
      .filter((o) => o.pagamento === 'debito' || o.pagamento === 'credito')
      .reduce((s, o) => s + (o.total || 0), 0);
    // Receita por tipo
    const revWs = orders.filter((o) => o.isWholesale).reduce((s, o) => s + (o.total || 0), 0);
    const revRt = orders.filter((o) => !o.isWholesale).reduce((s, o) => s + (o.total || 0), 0);
    // Status dos pedidos
    const byStatus = {};
    orders.forEach((o) => {
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    });

    el.innerHTML = `
    <!-- KPIs principais -->
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-stripe"></div><p class="stat-label">Receita Total</p><p class="stat-value">${fmt(rev)}</p><p class="stat-sub">${tot} pedido(s)</p></div>
      <div class="stat-card"><div class="stat-stripe"></div><p class="stat-label">Ticket Médio</p><p class="stat-value">${tot > 0 ? fmt(rev / tot) : fmt(0)}</p><p class="stat-sub">por pedido</p></div>
      <div class="stat-card"><div class="stat-stripe"></div><p class="stat-label">Atacado</p><p class="stat-value">${wsN}</p><p class="stat-sub">${tot > 0 ? Math.round((wsN / tot) * 100) : 0}% — ${fmt(revWs)}</p></div>
      <div class="stat-card"><div class="stat-stripe"></div><p class="stat-label">Varejo</p><p class="stat-value">${tot - wsN}</p><p class="stat-sub">${tot > 0 ? Math.round(((tot - wsN) / tot) * 100) : 0}% — ${fmt(revRt)}</p></div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.25rem;margin-bottom:1.25rem">
      <!-- Mais vendidos -->
      <div class="card"><div class="card-body">
        <p class="section-label">🏆 Mais Vendidos</p>
        ${top.length === 0 ? '<p class="text-muted">Nenhuma venda ainda.</p>' : `<div class="bar-chart">${top.map((p) => `<div class="bar-row"><span class="bar-lbl" title="${esc(p.name)}">${esc(p.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(((p.salesCount || 0) / maxS) * 100)}%"></div></div><span class="bar-val">${p.salesCount || 0}</span></div>`).join('')}</div>`}
      </div></div>

      <!-- KPIs operacionais -->
      <div class="card"><div class="card-body">
        <p class="section-label">📈 Operacional</p>
        <div class="kpi-list">
          <div class="kpi-row"><span>Produtos ativos</span><strong>${products.filter((p) => p.active !== false).length}</strong></div>
          <div class="kpi-row warn"><span>Estoque crítico (&lt;5)</span><strong>${products.filter((p) => (p.stock || 0) < 5 && p.active !== false).length}</strong></div>
          <div class="kpi-row"><span>Pedidos ativos</span><strong>${activeOrds.length}</strong></div>
          <div class="kpi-row success"><span>Entregues</span><strong>${doneOrders.filter((o) => o.status === 'Entregue').length}</strong></div>
          <div class="kpi-row warn"><span>Em separação</span><strong>${orders.filter((o) => o.status === 'Em separação').length}</strong></div>
          <div class="kpi-row"><span>Rev. PIX</span><strong>${fmt(revPix)}</strong></div>
          <div class="kpi-row"><span>Rev. Cartão</span><strong>${fmt(revCard)}</strong></div>
        </div>
      </div></div>
    </div>

    <!-- Status dos pedidos -->
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.25rem;margin-bottom:1.25rem">
      <div class="card"><div class="card-body">
        <p class="section-label">📊 Pedidos por Status</p>
        <div class="bar-chart">
          ${Object.entries(byStatus)
            .sort((a, b) => b[1] - a[1])
            .map(
              ([s, c]) =>
                `<div class="bar-row"><span class="bar-lbl">${s}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round((c / tot) * 100)}%"></div></div><span class="bar-val">${c}</span></div>`,
            )
            .join('')}
        </div>
      </div></div>
      <div class="card"><div class="card-body">
        <p class="section-label">💳 Receita por Pagamento</p>
        <div class="kpi-list">
          ${['pix', 'debito', 'credito']
            .map((m) => {
              const rv = orders.filter((o) => o.pagamento === m).reduce((s, o) => s + (o.total || 0), 0);
              const ct = orders.filter((o) => o.pagamento === m).length;
              return `<div class="kpi-row"><span>${m.toUpperCase()} (${ct} ped.)</span><strong>${fmt(rv)}</strong></div>`;
            })
            .join('')}
        </div>
      </div></div>
    </div>

    <!-- Últimos pedidos -->
    <div class="card"><div class="card-body">
      <p class="section-label">📋 Últimos Pedidos</p>
      ${
        orders.length === 0
          ? '<p class="text-muted">Nenhum pedido ainda.</p>'
          : `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Cliente</th><th>Total</th><th>Tipo</th><th>Pagamento</th><th>Data</th><th>Status</th><th>Pago</th></tr></thead><tbody>${orders
              .slice(0, 10)
              .map(
                (o) =>
                  `<tr><td class="mono">#${o.id}</td><td>${esc(o.userName)}</td><td><strong>${fmt(o.total || 0)}</strong></td><td><span class="chip ${o.isWholesale ? 'rose' : 'green'}">${o.isWholesale ? 'Atacado' : 'Varejo'}</span></td><td>${(o.pagamento || '—').toUpperCase()}</td><td style="font-size:.82rem">${new Date(o.date).toLocaleDateString('pt-BR')}</td><td><span class="chip gray">${o.status}</span></td><td>${o.paymentConfirmed ? '<span class="chip green">✅</span>' : '<span class="chip warn">⏳</span>'}</td></tr>`,
              )
              .join('')}</tbody></table></div>`
      }
    </div></div>`;
  } else if (G.adminTab === 'pedidos' || G.adminTab === 'concluidos') {
    const list =
      G.adminTab === 'pedidos'
        ? orders.filter((o) => !DONE_STATUS.includes(o.status))
        : orders.filter((o) => DONE_STATUS.includes(o.status));
    el.innerHTML = `<div class="card"><div class="card-body">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:.5rem">
        <p class="section-label">${G.adminTab === 'pedidos' ? 'Pedidos Ativos' : 'Pedidos Concluídos'} (${list.length})</p>
        <div style="display:flex;gap:.4rem"><span class="chip rose">${list.filter((o) => o.isWholesale).length} atacado</span><span class="chip green">${list.filter((o) => !o.isWholesale).length} varejo</span></div>
      </div>
      ${list.length === 0 ? '<p class="text-muted">Nenhum pedido nesta aba.</p>' : `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Cliente</th><th>Peças</th><th>Tipo</th><th>Pagamento</th><th>Entrega</th><th>Total</th><th>Data</th><th>Status</th><th>Pago</th></tr></thead><tbody>${list.map((o) => `<tr><td class="mono">#${o.id}</td><td>${esc(o.userName)}</td><td>${o.totalItems || 0}</td><td><span class="chip ${o.isWholesale ? 'rose' : 'green'}">${o.isWholesale ? 'Atacado' : 'Varejo'}</span></td><td>${(o.pagamento || '—').toUpperCase()}</td><td>${o.entrega === 'retirada' ? '🏪 Retirada' : '🚚 Entrega'}</td><td><strong>${fmt(o.total || 0)}</strong></td><td style="font-size:.82rem">${new Date(o.date).toLocaleDateString('pt-BR')}</td><td><span class="chip gray">${o.status}</span></td><td>${o.paymentConfirmed ? '<span class="chip green">✅</span>' : '<span class="chip warn">⏳</span>'}</td></tr>`).join('')}</tbody></table></div>`}
    </div></div>`;
  } else if (G.adminTab === 'produtos') {
    el.innerHTML = `<div class="card"><div class="card-body">
      <p class="section-label">Produtividade por Peça</p>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Produto</th><th>Cat.</th><th>Vendas</th><th>Estoque</th><th>Varejo</th><th>Atacado</th><th>Receita Est.</th><th>Status</th></tr></thead>
      <tbody>${
        products.length === 0
          ? '<tr><td colspan="8" class="empty-cell">Nenhum produto cadastrado.</td></tr>'
          : [...products]
              .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0))
              .map(
                (p) =>
                  `<tr><td><div class="prod-name-cell"><div class="prod-thumb">${p.imageData || p.imageUrl ? `<img src="${p.imageData || p.imageUrl}"/>` : '👗'}</div><span>${esc(p.name)}</span></div></td><td>${esc(p.category || '—')}</td><td><strong>${p.salesCount || 0}</strong></td><td class="${(p.stock || 0) < 5 ? 'danger-text' : ''}">${p.stock || 0}</td><td>${fmt(p.priceRetail || 0)}</td><td>${fmt(p.priceWholesale || 0)}</td><td>${fmt((p.salesCount || 0) * (p.priceRetail || 0))}</td><td><span class="status-dot ${p.active !== false ? 'on' : 'off'}">${p.active !== false ? 'Ativo' : 'Inativo'}</span></td></tr>`,
              )
              .join('')
      }</tbody>
      </table></div>
    </div></div>`;
  } else if (G.adminTab === 'usuarios') {
    el.innerHTML = `<div style="display:grid;grid-template-columns:1fr 290px;gap:1.25rem;align-items:start">
    <div class="card"><div class="card-body">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
        <p class="section-label">Usuários do Sistema</p>
        <button class="btn btn-primary btn-sm" onclick="openAddUser()">+ Novo usuário</button>
      </div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Acesso</th><th>Ações</th></tr></thead><tbody>${users.map((u) => `<tr><td>${esc(u.name)}${u.isDefault ? ` <span style="font-size:.7rem;color:var(--muted)">(padrão)</span>` : ''}</td><td style="font-size:.84rem">${esc(u.email)}</td><td><span class="role-badge ${u.role === 'admin' ? 'rose' : u.role === 'funcionario' ? 'warn' : 'green'}">${u.role === 'admin' ? '👑 Diretor' : u.role === 'funcionario' ? '📦 Funcionário' : '🛍️ Cliente'}</span></td><td class="actions-cell"><button class="btn btn-secondary btn-xs" onclick="openEditUser(${u.id})">✏️</button>${u.id !== G.user?.id ? `<button class="btn btn-danger btn-xs" onclick="deleteUser(${u.id})">🗑️</button>` : '<span class="text-muted" style="font-size:.75rem">Você</span>'}</td></tr>`).join('')}</tbody></table></div>
    </div></div>
    <div style="display:flex;flex-direction:column;gap:1rem">
      <div class="sync-panel">
        <div class="sync-panel-header"><span style="font-size:1.3rem">${DB.isCloud() ? '☁️' : '💾'}</span><div>
          <p style="font-weight:600;font-size:.9rem">${DB.isCloud() ? 'Supabase (Cloud)' : 'Banco Local'}</p>
          <div class="sync-pill ${DB.isCloud() ? 'on' : 'off'}" style="margin-top:.2rem"><div class="sync-dot-sm"></div><span style="font-size:.78rem">${DB.isCloud() ? 'Cross-browser ativo' : 'Apenas neste navegador'}</span></div>
        </div></div>
        ${
          DB.isCloud()
            ? `<p class="text-muted" style="font-size:.8rem;margin-bottom:.85rem">Dados em nuvem — qualquer navegador acessa os mesmos dados em tempo real.</p>`
            : `<p class="text-muted" style="font-size:.8rem;margin-bottom:.85rem">Configure o Supabase em <code>js/config.js</code> para sincronizar entre navegadores.<br/>Veja o arquivo <code>SUPABASE_SETUP.sql</code>.</p>`
        }
        <button class="btn btn-${DB.isCloud() ? 'secondary' : 'primary'} btn-sm btn-block" onclick="openSyncHelp()">📖 ${DB.isCloud() ? 'Ver configuração' : 'Como configurar'}</button>
      </div>
      <div class="card"><div class="card-body">
        <p class="section-label">📦 Backup Manual</p>
        <div style="display:flex;flex-direction:column;gap:.5rem">
          <button class="btn btn-secondary btn-sm" onclick="exportBak()">⬇️ Exportar backup</button>
          <button class="btn btn-secondary btn-sm" onclick="document.getElementById('bk-fi').click()">⬆️ Importar backup</button>
          <input id="bk-fi" type="file" accept=".json" style="display:none" onchange="importBak(this)"/>
        </div>
      </div></div>
    </div></div>`;
  }
}

// Users CRUD (admin)
function openAddUser() {
  modal(
    `<div class="modal-header"><h3>Novo Usuário</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button></div><div class="modal-body"><div class="form-group"><label>Nome *</label><input id="nu-n" placeholder="Nome completo"/></div><div class="form-group"><label>E-mail *</label><input id="nu-e" type="email" placeholder="email@exemplo.com"/></div><div class="form-group"><label>Senha *</label><input id="nu-p" type="password" placeholder="Mínimo 6 caracteres"/></div><div class="form-group"><label>Acesso</label><select id="nu-r"><option value="cliente">🛍️ Cliente</option><option value="funcionario">📦 Funcionário</option><option value="admin">👑 Diretor</option></select></div><p class="error-msg hidden" id="nu-err"></p><button class="btn btn-primary btn-block mt-1" onclick="addUser()">Criar</button></div>`,
  );
}
async function addUser() {
  const name = document.getElementById('nu-n')?.value.trim(),
    email = document.getElementById('nu-e')?.value.trim(),
    pass = document.getElementById('nu-p')?.value,
    role = document.getElementById('nu-r')?.value,
    errEl = document.getElementById('nu-err');
  if (!name || !email || (pass?.length || 0) < 6) {
    errEl.textContent = 'Preencha todos (senha mín. 6).';
    errEl.classList.remove('hidden');
    return;
  }
  if (await DB.findUserByEmail(email)) {
    errEl.textContent = 'E-mail já cadastrado.';
    errEl.classList.remove('hidden');
    return;
  }
  await DB.createUser({ name, email, password: pass, role });
  toast('Usuário criado!', 'success');
  document.querySelector('.modal-overlay')?.remove();
  renderAdmin();
}
async function openEditUser(id) {
  const users = await DB.getAllUsers();
  const u = users.find((x) => x.id === id);
  if (!u) return;
  modal(
    `<div class="modal-header"><h3>Editar Usuário</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button></div><div class="modal-body"><div class="form-group"><label>Nome</label><input id="eu-n" value="${esc(u.name)}"/></div><div class="form-group"><label>E-mail</label><input id="eu-e" type="email" value="${esc(u.email)}"/></div><div class="form-group"><label>Acesso</label><select id="eu-r"><option value="cliente" ${u.role === 'cliente' ? 'selected' : ''}>🛍️ Cliente</option><option value="funcionario" ${u.role === 'funcionario' ? 'selected' : ''}>📦 Funcionário</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>👑 Diretor</option></select></div><div class="form-group"><label>Nova Senha (opcional)</label><input id="eu-p" type="password" placeholder="Deixe em branco para manter"/></div><p class="error-msg hidden" id="eu-err"></p><button class="btn btn-primary btn-block" onclick="saveEditUser(${id})">💾 Salvar</button></div>`,
  );
}
async function saveEditUser(id) {
  const name = document.getElementById('eu-n')?.value.trim(),
    email = document.getElementById('eu-e')?.value.trim(),
    role = document.getElementById('eu-r')?.value,
    pass = document.getElementById('eu-p')?.value,
    errEl = document.getElementById('eu-err');
  if (!name || !email) {
    errEl.textContent = 'Nome e e-mail obrigatórios.';
    errEl.classList.remove('hidden');
    return;
  }
  const ex = await DB.findUserByEmail(email);
  if (ex && ex.id !== id) {
    errEl.textContent = 'E-mail já em uso.';
    errEl.classList.remove('hidden');
    return;
  }
  const upd = { name, email, role, isDefault: false };
  if (pass && pass.length >= 6) upd.password = pass;
  await DB.updateUser(id, upd);
  toast('Usuário atualizado!', 'success');
  document.querySelector('.modal-overlay')?.remove();
  renderAdmin();
}
async function deleteUser(id) {
  if (!confirm('Remover este usuário?')) return;
  await DB.deleteUser(id);
  toast('Usuário removido.', 'info');
  renderAdmin();
}

// Sync help
function openSyncHelp() {
  modal(
    `<div class="modal-header"><h3>${DB.isCloud() ? 'Configuração Supabase' : 'Como configurar o Supabase'}</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()">✕</button></div>
  <div class="modal-body">
    ${
      DB.isCloud()
        ? `<div class="sync-status-box on"><span style="font-size:1.4rem">☁️</span><div><p style="font-weight:600;color:var(--success)">Supabase configurado e ativo</p><p style="font-size:.82rem;color:var(--muted)">URL: ${SUPABASE_URL?.slice(0, 30)}...</p></div></div>`
        : `<div class="info-box" style="margin-bottom:1.25rem;font-size:.84rem">
      <p style="font-weight:600;margin-bottom:.75rem">🚀 Configuração em 5 passos (gratuito)</p>
      <ol style="padding-left:1.1rem;line-height:2.2;color:var(--muted)">
        <li>Acesse <a href="https://supabase.com" target="_blank" style="color:var(--rose)">supabase.com</a> → <strong>Start your project</strong></li>
        <li>Crie um projeto (escolha a região mais próxima)</li>
        <li>Vá em <strong>SQL Editor</strong> → copie e execute o conteúdo de <code>SUPABASE_SETUP.sql</code></li>
        <li>Vá em <strong>Settings → API</strong> → copie "Project URL" e "anon public key"</li>
        <li>Edite <code>js/config.js</code>: preencha <code>SUPABASE_URL</code> e <code>SUPABASE_ANON</code></li>
      </ol>
      <p style="margin-top:.5rem">Após configurar, recarregue a página. ✅</p>
    </div>`
    }
    <div class="card"><div class="card-body compact">
      <p class="section-label">📦 Backup Manual</p>
      <div style="display:flex;gap:.5rem">
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="exportBak()">⬇️ Exportar</button>
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="document.getElementById('sync-bk').click()">⬆️ Importar</button>
        <input id="sync-bk" type="file" accept=".json" style="display:none" onchange="importBak(this)"/>
      </div>
    </div></div>
  </div>`,
    { lg: true },
  );
}

async function exportBak() {
  const json = await DB.exportData();
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `aiqtudo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Backup exportado!', 'success');
}
async function importBak(inp) {
  const f = inp.files[0];
  if (!f) return;
  try {
    await DB.importData(await f.text());
    G.products = await DB.getAllProducts();
    toast('Backup importado!', 'success');
    document.querySelector('.modal-overlay')?.remove();
    renderAdmin();
  } catch (e) {
    toast('Arquivo inválido.', 'error');
  }
}
