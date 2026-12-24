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
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Níveis de acesso. Admin vê tudo; Diretor vê o painel da loja, sem os usuários
const PAPEIS = {
  admin: { nome: 'Admin', cor: 'rose', icone: 'crown' },
  diretor: { nome: 'Diretor', cor: 'blue', icone: 'chart' },
  funcionario: { nome: 'Funcionário', cor: 'warn', icone: 'badge' },
  cliente: { nome: 'Cliente', cor: 'green', icone: 'bag' },
};
const ehGestor = (u) => ['admin', 'diretor'].includes(u?.role);
const papelHTML = (role) => {
  const p = PAPEIS[role] || PAPEIS.cliente;
  return `<span class="role-badge ${p.cor}"><svg class=ic><use href=#i-${p.icone}></use></svg> ${p.nome}</span>`;
};
const opcoesPapel = (atual) =>
  ['cliente', 'funcionario', 'diretor', 'admin']
    .map((r) => `<option value="${r}"${r === atual ? ' selected' : ''}>${PAPEIS[r].nome}</option>`)
    .join('');

// Campo de senha com o botão de mostrar e esconder
const senhaHTML = (id, dica, auto = 'new-password') =>
  `<div class="campo-senha"><input id="${id}" type="password" placeholder="${dica}" autocomplete="${auto}"/><button type="button" class="btn-olho" aria-label="Mostrar senha" onclick="verSenha(this)"><svg class=ic><use href=#i-eye></use></svg></button></div>`;
function verSenha(btn) {
  const campo = btn.previousElementSibling;
  const mostrar = campo.type === 'password';
  campo.type = mostrar ? 'text' : 'password';
  btn.classList.toggle('aberto', mostrar);
  btn.setAttribute('aria-label', mostrar ? 'Esconder senha' : 'Mostrar senha');
}

// ================================================================
//  PRAZO DO PIX — contagem regressiva em qualquer elemento com data-expira
// ================================================================
function prazoHTML(o) {
  if (!o.expiraEm || o.paymentConfirmed || o.status !== 'Aguardando pagamento') return '';
  return `<p class="prazo" data-expira="${esc(o.expiraEm)}">${textoPrazo(o.expiraEm)}</p>`;
}
function textoPrazo(expira) {
  const s = Math.ceil((new Date(expira) - SB.agora()) / 1000);
  if (s <= 0) return 'Prazo encerrado: o pedido será cancelado.';
  return `Tempo para ${DB.pagaOnline() ? 'pagar' : 'confirmar o PIX'}: <strong>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</strong>`;
}
setInterval(() => {
  $$('[data-expira]').forEach((el) => {
    el.innerHTML = textoPrazo(el.dataset.expira);
    if (new Date(el.dataset.expira) <= SB.agora()) el.closest('.pix-box')?.classList.add('vencido');
  });
}, 1000);

// ================================================================
//  TOAST
// ================================================================
function toast(msg, type = 'info', dur = 3000) {
  const t = document.getElementById('toast');
  const ic = {
    info: '<svg class=ic><use href=#i-info></use></svg>',
    success: '<svg class=ic><use href=#i-check></use></svg>',
    warn: '<svg class=ic><use href=#i-alert></use></svg>',
    error: '<svg class=ic><use href=#i-x></use></svg>',
  };
  t.className = `toast toast-${type} show`;
  t.innerHTML = `<span>${ic[type] || ic.info}</span><span>${msg}</span>`;
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), dur);
}

// ================================================================
//  MODAL com animação
// ================================================================
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Tira a janela da página na hora (o resto do código já pode abrir outra) e deixa só
// uma cópia visual, sem ids e sem cliques, sumindo aos poucos.
function fecharComAnimacao(ov) {
  if (!ov.isConnected || ov.classList.contains('modal-saindo')) return;
  Element.prototype.remove.call(ov);
  if (semMovimento()) return;
  ov.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  ov.className = 'modal-saindo';
  ov.inert = true;
  document.body.appendChild(ov);
  setTimeout(() => Element.prototype.remove.call(ov), 180);
}

function modal(html, opts = {}) {
  document.querySelector('.modal-overlay')?.remove();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  const sz = opts.lg ? '680px' : opts.xl ? '860px' : '500px';
  ov.innerHTML = `<div class="modal" style="max-width:${sz}">${html}</div>`;
  // Clicar fora fecha só janelas de leitura. Com campos para preencher, fecha apenas no X,
  // para não perder o que foi digitado.
  ov.remove = () => fecharComAnimacao(ov);
  if (!opts.lock)
    ov.addEventListener('click', (e) => {
      if (e.target === ov && !ov.querySelector('input, textarea, select')) {
        ov.remove();
        stopCamera();
      }
    });
  document.body.appendChild(ov);
  // Começa no primeiro campo de texto; sem campo, no botão de fechar
  setTimeout(
    () => (ov.querySelector('.modal-body input:not([type=number],[type=file])') || ov.querySelector('button'))?.focus(),
    80,
  );
  return ov;
}
