// ================================================================
//  BOOT
// ================================================================
document.addEventListener('DOMContentLoaded', async () => {
  loaderOn(true);
  try {
    await DB.init();
    G.cart = await DB.getCart();
    // Os dois ao mesmo tempo: a loja abre sem esperar um para começar o outro
    [G.user, G.products] = await Promise.all([
      DB.isCloud() ? DB.restaurarSessao() : JSON.parse(sessionStorage.getItem('aiq_u')),
      DB.getAllProducts(),
    ]);
  } catch (e) {
    console.error(e);
    if (e.aiq) toast(esc(e.message), 'error', 6000);
  } finally {
    loaderOn(false);
  }
  const volta = new URLSearchParams(location.search);
  if (volta.get('pedido')) await voltarDoPagamento(volta);
  else await navigate(location.hash.replace('#', '').split('?')[0] || 'loja');
  if (G.novaSenha && G.user) openNovaSenha();
});

// Erros do banco em qualquer botão ou tela viram um aviso, em vez de falhar em silêncio
window.addEventListener('error', (e) => DB.registrarErro(e.message));
window.addEventListener('unhandledrejection', (e) => {
  // Internet caindo, sessão vencida e avisos do banco (P0001) não são defeitos do site
  if (!['rede', 'sessao', 'P0001'].includes(e.reason?.codigo))
    DB.registrarErro(`${e.reason?.message || e.reason} ${e.reason?.codigo || ''}`);
  if (!e.reason?.aiq) return;
  e.preventDefault();
  if (e.reason.codigo === 'sessao') {
    G.user = null;
    updateNav();
  }
  toast(esc(e.reason.message), 'error', 6000);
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
let _navBusy = false,
  _navProxima = null; // clique feito enquanto outra tela ainda abria
async function navigate(view, opts = {}) {
  if (_navBusy) {
    _navProxima = [view, opts];
    return;
  }
  _navBusy = true;
  const app = document.getElementById('app');
  try {
    // Rota desconhecida (ex.: #qualquercoisa) volta para a loja em vez de tela em branco
    if (!['loja', 'carrinho', 'funcionario', 'admin', 'minhasconta', 'politica', 'contato'].includes(view))
      view = 'loja';
    if (view === 'admin' && !ehGestor(G.user)) view = 'loja';
    if (view === 'funcionario' && !['funcionario', 'diretor', 'admin'].includes(G.user?.role)) view = 'loja';
    if ((view === 'carrinho' || view === 'minhasconta') && !G.user) {
      openLoginModal(() => navigate(view));
      return;
    }
    G.view = view;
    if (!opts.silent) location.hash = view;
    // A tela atual continua visível até a nova ficar pronta (só esmaece se demorar)
    app.classList.add('carregando');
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
    await M[view]();
    window.scrollTo({ top: 0, behavior: 'instant' });
    // A loja desenha o próprio rodapé
    if (['politica', 'contato'].includes(view)) renderFooter();
  } catch (e) {
    // Sem isso a tela anterior ficaria no lugar, como se o clique não tivesse funcionado
    app.innerHTML = `<div class="view"><div class="empty-state"><h2>Não foi possível abrir esta página</h2><button class="btn btn-primary mt-2" onclick="navigate('${G.view}')">Tentar de novo</button></div></div>`;
    throw e;
  } finally {
    app.classList.remove('carregando');
    _navBusy = false;
    const prox = _navProxima;
    _navProxima = null;
    if (prox && prox[0] !== G.view) navigate(...prox);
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
  let h = `<a class="nav-link${v === 'loja' ? ' active' : ''}" onclick="navigate('loja')"><svg class="ic so-celular"><use href=#i-home></use></svg>Loja</a>`;

  if (!u) {
    // Visitante: Loja | Carrinho | Entrar
    h += `<a class="nav-link nav-cart${v === 'carrinho' ? ' active' : ''}" onclick="navigate('carrinho')" aria-label="Carrinho"><svg class=ic><use href=#i-cart></use></svg><span class="so-celular">Carrinho</span><span class="cart-badge" style="display:${n > 0 ? 'flex' : 'none'}">${n}</span></a>`;
    h += `<a class="nav-link nav-link-cta" onclick="openLoginModal()"><svg class="ic so-celular"><use href=#i-user></use></svg>Entrar</a>`;
  } else {
    // Usuário logado
    if (u.role === 'funcionario') {
      // Funcionário: Loja | Produtos | Avatar | Sair  (sem carrinho)
      h += `<a class="nav-link${v === 'funcionario' ? ' active' : ''}" onclick="navigate('funcionario')"><svg class="ic so-celular"><use href=#i-box></use></svg>Produtos</a>`;
    }
    if (ehGestor(u)) {
      // Admin e Diretor: Loja | Painel | Produtos | Carrinho | Avatar | Sair
      h += `<a class="nav-link${v === 'admin' ? ' active' : ''}" onclick="navigate('admin')"><svg class="ic so-celular"><use href=#i-chart></use></svg>Painel</a>`;
      h += `<a class="nav-link${v === 'funcionario' ? ' active' : ''}" onclick="navigate('funcionario')"><svg class="ic so-celular"><use href=#i-box></use></svg>Produtos</a>`;
    }
    // Carrinho visível para cliente, Diretor e Admin (não para funcionário)
    if (u.role !== 'funcionario') {
      h += `<a class="nav-link nav-cart${v === 'carrinho' ? ' active' : ''}" onclick="navigate('carrinho')" aria-label="Carrinho"><svg class=ic><use href=#i-cart></use></svg><span class="so-celular">Carrinho</span><span class="cart-badge" style="display:${n > 0 ? 'flex' : 'none'}">${n}</span></a>`;
    }
    // Avatar + nome + Sair (sempre ao final, na ordem certa)
    const av = esc(u.name[0].toUpperCase());
    const ac = u.avatarColor || 'var(--rose)';
    h += `<a class="nav-link nav-link-avatar${v === 'minhasconta' ? ' active' : ''}" onclick="navigate('minhasconta')">
      <span class="nav-av" style="background:${ac};color:#fff">${av}</span>
      <span class="nav-name">${esc(u.name.split(' ')[0])}</span>
    </a>`;
    h += `<button class="nav-link nav-link-sair" onclick="doLogout()"><svg class="ic so-celular"><use href=#i-out></use></svg>Sair</button>`;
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
async function doLogout() {
  await DB.sair();
  G.user = null;
  G.adminTab = null;
  G.adminDados = null;
  sessionStorage.removeItem('aiq_u');
  navigate('loja');
}
