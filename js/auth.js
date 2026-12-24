// ================================================================
//  AUTH
// ================================================================
function openLoginModal(cb) {
  window._authCb = cb;
  modal(`
    <div class="modal-header">
      <div><h3>Acesse sua conta</h3><p class="text-muted">Ou crie uma conta gratuita</p></div>
      <button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button>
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
      <div class="form-group"><label>Senha</label>${senhaHTML('a-pw', 'Sua senha', 'current-password')}</div>
      <p class="error-msg hidden" id="a-err">E-mail ou senha incorretos.</p>
      <button class="btn btn-primary btn-block mt-2" onclick="doLogin()">Entrar</button>
      ${DB.isCloud() ? '<button class="btn btn-ghost btn-block mt-1" onclick="telaRecuperar()">Esqueci minha senha</button>' : ''}`;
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
      <div class="form-group"><label>Senha</label>${senhaHTML('r-pw', 'Mínimo 8, com letras e números')}</div>
      <p class="error-msg hidden" id="r-err"></p>
      <button class="btn btn-primary btn-block mt-2" onclick="doRegister()">Criar conta</button>`;
  }
}
// ---- Esqueci minha senha (modo nuvem) ----
function telaRecuperar() {
  const email = document.getElementById('a-em')?.value.trim() || '';
  document.getElementById('auth-body').innerHTML =
    `<p class="text-muted" style="margin-bottom:1rem">Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.</p>
      <div class="form-group"><label>E-mail</label><input id="rec-em" type="email" value="${esc(email)}" placeholder="seu@email.com" autocomplete="email"/></div>
      <p class="error-msg hidden" id="rec-err"></p>
      <button class="btn btn-primary btn-block mt-2" id="rec-btn" onclick="pedirRecuperacao()">Enviar link</button>
      <button class="btn btn-ghost btn-block mt-1" onclick="authTab('login')">Voltar para o login</button>`;
  document.getElementById('rec-em').focus();
}
async function pedirRecuperacao() {
  const email = document.getElementById('rec-em')?.value.trim(),
    err = document.getElementById('rec-err'),
    btn = document.getElementById('rec-btn');
  err.classList.add('hidden');
  btn.disabled = true;
  try {
    if (!email) throw erroLoja('Informe o e-mail.');
    await DB.pedirNovaSenha(email);
    // A mensagem é a mesma se a conta não existir, para não revelar quem é cliente
    document.getElementById('auth-body').innerHTML =
      `<div class="info-box"><svg class=ic><use href=#i-info></use></svg><span>Se houver uma conta com <strong>${esc(email)}</strong>, o link chega em alguns minutos. Confira também o spam.</span></div>`;
  } catch (e) {
    err.textContent = e.aiq ? e.message : 'Não foi possível enviar. Tente de novo.';
    err.classList.remove('hidden');
    btn.disabled = false;
  }
}
// Aberta quando a pessoa volta pelo link do e-mail
function openNovaSenha() {
  modal(`<div class="modal-header"><h3>Criar nova senha</h3><button class="btn-icon" aria-label="Fechar" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button></div>
  <div class="modal-body">
    <div class="form-group"><label>Nova senha</label>${senhaHTML('ns-n', 'Mínimo 8, com letras e números')}</div>
    <div class="form-group"><label>Confirmar</label>${senhaHTML('ns-c', 'Repita a nova senha')}</div>
    <p class="error-msg hidden" id="ns-err"></p>
    <button class="btn btn-primary btn-block mt-1" onclick="salvarNovaSenha()">Salvar senha</button>
  </div>`);
}
async function salvarNovaSenha() {
  const nova = document.getElementById('ns-n')?.value,
    err = document.getElementById('ns-err');
  let msg = Senha.forca(nova);
  if (!msg && nova !== document.getElementById('ns-c')?.value) msg = 'Senhas não coincidem.';
  if (!msg) {
    try {
      await DB.updateUser(G.user.id, { password: nova });
    } catch (e) {
      msg = e.codigo === 'same_password' ? 'Escolha uma senha diferente da atual.' : e.aiq ? e.message : 'Não foi possível salvar. Tente de novo.';
    }
  }
  if (msg) {
    err.textContent = msg;
    err.classList.remove('hidden');
    return;
  }
  G.novaSenha = false;
  document.querySelector('.modal-overlay')?.remove();
  toast('Senha alterada!', 'success');
}
async function doLogin() {
  const err = document.getElementById('a-err');
  let u = null,
    msg = 'E-mail ou senha incorretos.';
  try {
    u = await DB.authenticate(
      document.getElementById('a-em')?.value.trim(),
      document.getElementById('a-pw')?.value,
    );
  } catch (e) {
    msg = e.aiq ? e.message : 'Não foi possível entrar. Tente de novo.';
  }
  if (!u) {
    err.textContent = msg;
    err.classList.remove('hidden');
    return;
  }
  authOk(u);
}
async function doRegister() {
  const name = document.getElementById('r-nm')?.value.trim(),
    email = document.getElementById('r-em')?.value.trim(),
    pass = document.getElementById('r-pw')?.value,
    errEl = document.getElementById('r-err');
  const fraca = Senha.forca(pass);
  if (!name || !email || fraca) {
    errEl.textContent = !name || !email ? 'Preencha nome e e-mail.' : fraca;
    errEl.classList.remove('hidden');
    return;
  }
  if (DB.isCloud()) {
    try {
      const r = await DB.cadastrar({ name, email, password: pass });
      if (r.user) return authOk(r.user);
      document.getElementById('auth-body').innerHTML =
        `<div class="info-box"><svg class=ic><use href=#i-info></use></svg><span>Enviamos um link para <strong>${esc(email)}</strong>. Clique nele para confirmar a conta e depois entre com sua senha.</span></div>`;
    } catch (e) {
      errEl.textContent = e.aiq ? e.message : 'Não foi possível criar a conta. Tente de novo.';
      errEl.classList.remove('hidden');
    }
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
  toast(`Bem-vinda, ${esc(user.name.split(' ')[0])}!`, 'success');
  if (window._authCb) {
    const cb = window._authCb;
    window._authCb = null;
    cb();
  } else navigate(G.view || 'loja');
}
