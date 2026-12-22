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

// ================================================================
//  TOAST
// ================================================================
function toast(msg, type = 'info', dur = 3000) {
  const t = document.getElementById('toast');
  const ic = {
    info: 'ℹ️',
    success: '<svg class=ic><use href=#i-check></use></svg>',
    warn: '<svg class=ic><use href=#i-alert></use></svg>',
    error: '<svg class=ic><use href=#i-x></use></svg>',
  };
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
  // Clicar fora fecha só janelas de leitura. Com campos para preencher, fecha apenas no X,
  // para não perder o que foi digitado.
  if (!opts.lock)
    ov.addEventListener('click', (e) => {
      if (e.target === ov && !ov.querySelector('input, textarea, select')) {
        ov.remove();
        stopCamera();
      }
    });
  document.body.appendChild(ov);
  setTimeout(() => ov.querySelector('input,button')?.focus(), 80);
  return ov;
}
