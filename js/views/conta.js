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
          <div class="avatar-circle" style="background:${u.avatarColor || 'var(--rose)'};color:#fff;font-size:2rem;cursor:pointer">${u.avatarEmoji || esc(u.name[0].toUpperCase())}</div>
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
      <div class="avatar-circle" id="av-prev" style="background:${G.user.avatarColor || 'var(--rose)'};color:#fff;font-size:2rem;margin:0 auto .75rem">${G.user.avatarEmoji || esc(G.user.name[0])}</div>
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
