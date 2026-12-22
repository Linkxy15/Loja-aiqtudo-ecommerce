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
      <div class="sync-pill ${DB.isCloud() ? 'on' : 'off'}"><div class="sync-dot-sm"></div><span>${DB.isCloud() ? '<svg class=ic><use href=#i-cloud></use></svg> Supabase ativo' : '<svg class=ic><use href=#i-save></use></svg> Banco local'}</span></div>
      <button class="btn btn-secondary btn-sm" onclick="openSyncHelp()"><svg class=ic><use href=#i-refresh></use></svg> Sincronização</button>
      <button class="btn btn-secondary btn-sm" onclick="openEditProfile()"><svg class=ic><use href=#i-edit></use></svg> Meu Perfil</button>
    </div>
  </div>
  <div class="tab-bar">
    <button class="tab-btn ${G.adminTab === 'dashboard' ? 'active' : ''}" data-tab="dashboard" onclick="setAdminTab('dashboard')"><span class="tab-icon"><svg class=ic><use href=#i-chart></use></svg></span>Relatórios</button>
    <button class="tab-btn ${G.adminTab === 'pedidos' ? 'active' : ''}" data-tab="pedidos" onclick="setAdminTab('pedidos')"><span class="tab-icon"><svg class=ic><use href=#i-receipt></use></svg></span>Pedidos</button>
    <button class="tab-btn ${G.adminTab === 'concluidos' ? 'active' : ''}" data-tab="concluidos" onclick="setAdminTab('concluidos')"><span class="tab-icon"><svg class=ic><use href=#i-check></use></svg></span>Concluídos</button>
    <button class="tab-btn ${G.adminTab === 'produtos' ? 'active' : ''}" data-tab="produtos" onclick="setAdminTab('produtos')"><span class="tab-icon"><svg class=ic><use href=#i-box></use></svg></span>Produtos</button>
    <button class="tab-btn ${G.adminTab === 'usuarios' ? 'active' : ''}" data-tab="usuarios" onclick="setAdminTab('usuarios')"><span class="tab-icon"><svg class=ic><use href=#i-users></use></svg></span>Usuários</button>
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
        <p class="section-label"><svg class=ic><use href=#i-star></use></svg> Mais Vendidos</p>
        ${top.length === 0 ? '<p class="text-muted">Nenhuma venda ainda.</p>' : `<div class="bar-chart">${top.map((p) => `<div class="bar-row"><span class="bar-lbl" title="${esc(p.name)}">${esc(p.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(((p.salesCount || 0) / maxS) * 100)}%"></div></div><span class="bar-val">${p.salesCount || 0}</span></div>`).join('')}</div>`}
      </div></div>

      <!-- KPIs operacionais -->
      <div class="card"><div class="card-body">
        <p class="section-label"><svg class=ic><use href=#i-chart></use></svg> Operacional</p>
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
        <p class="section-label"><svg class=ic><use href=#i-chart></use></svg> Pedidos por Status</p>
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
        <p class="section-label"><svg class=ic><use href=#i-card></use></svg> Receita por Pagamento</p>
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
      <p class="section-label"><svg class=ic><use href=#i-clipboard></use></svg> Últimos Pedidos</p>
      ${
        orders.length === 0
          ? '<p class="text-muted">Nenhum pedido ainda.</p>'
          : `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Cliente</th><th>Total</th><th>Tipo</th><th>Pagamento</th><th>Data</th><th>Status</th><th>Pago</th></tr></thead><tbody>${orders
              .slice(0, 10)
              .map(
                (o) =>
                  `<tr><td class="mono"><button class="btn btn-secondary btn-xs" onclick="verPedido(${o.id})">#${o.id} · Ver</button></td><td>${esc(o.userName)}</td><td><strong>${fmt(o.total || 0)}</strong></td><td><span class="chip ${o.isWholesale ? 'rose' : 'green'}">${o.isWholesale ? 'Atacado' : 'Varejo'}</span></td><td>${(o.pagamento || '—').toUpperCase()}</td><td style="font-size:.82rem">${new Date(o.date).toLocaleDateString('pt-BR')}</td><td><span class="chip gray">${o.status}</span></td><td>${o.paymentConfirmed ? '<span class="chip green"><svg class=ic><use href=#i-check></use></svg></span>' : '<span class="chip warn"><svg class=ic><use href=#i-clock></use></svg></span>'}</td></tr>`,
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
      ${list.length === 0 ? '<p class="text-muted">Nenhum pedido nesta aba.</p>' : `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Cliente</th><th>Peças</th><th>Tipo</th><th>Pagamento</th><th>Entrega</th><th>Total</th><th>Data</th><th>Status</th><th>Pago</th></tr></thead><tbody>${list.map((o) => `<tr><td class="mono"><button class="btn btn-secondary btn-xs" onclick="verPedido(${o.id})">#${o.id} · Ver</button></td><td>${esc(o.userName)}</td><td>${o.totalItems || 0}</td><td><span class="chip ${o.isWholesale ? 'rose' : 'green'}">${o.isWholesale ? 'Atacado' : 'Varejo'}</span></td><td>${(o.pagamento || '—').toUpperCase()}</td><td>${o.entrega === 'retirada' ? '<svg class=ic><use href=#i-store></use></svg> Retirada' : '<svg class=ic><use href=#i-truck></use></svg> Entrega'}</td><td><strong>${fmt(o.total || 0)}</strong></td><td style="font-size:.82rem">${new Date(o.date).toLocaleDateString('pt-BR')}</td><td><span class="chip gray">${o.status}</span></td><td>${o.paymentConfirmed ? '<span class="chip green"><svg class=ic><use href=#i-check></use></svg></span>' : '<span class="chip warn"><svg class=ic><use href=#i-clock></use></svg></span>'}</td></tr>`).join('')}</tbody></table></div>`}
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
                  `<tr><td><div class="prod-name-cell"><div class="prod-thumb">${p.imageData || p.imageUrl ? `<img src="${p.imageData || p.imageUrl}"/>` : '<svg class=ic><use href=#i-shirt></use></svg>'}</div><span>${esc(p.name)}</span></div></td><td>${esc(p.category || '—')}</td><td><strong>${p.salesCount || 0}</strong></td><td class="${(p.stock || 0) < 5 ? 'danger-text' : ''}">${p.stock || 0}</td><td>${fmt(p.priceRetail || 0)}</td><td>${fmt(p.priceWholesale || 0)}</td><td>${fmt((p.salesCount || 0) * (p.priceRetail || 0))}</td><td><span class="status-dot ${p.active !== false ? 'on' : 'off'}">${p.active !== false ? 'Ativo' : 'Inativo'}</span></td></tr>`,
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
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Acesso</th><th>Ações</th></tr></thead><tbody>${users.map((u) => `<tr><td>${esc(u.name)}${u.isDefault ? ` <span style="font-size:.7rem;color:var(--muted)">(padrão)</span>` : ''}</td><td style="font-size:.84rem">${esc(u.email)}</td><td><span class="role-badge ${u.role === 'admin' ? 'rose' : u.role === 'funcionario' ? 'warn' : 'green'}">${u.role === 'admin' ? '<svg class=ic><use href=#i-star></use></svg> Diretor' : u.role === 'funcionario' ? '<svg class=ic><use href=#i-box></use></svg> Funcionário' : '<svg class=ic><use href=#i-bag></use></svg> Cliente'}</span></td><td class="actions-cell"><button class="btn btn-secondary btn-xs" onclick="openEditUser(${u.id})"><svg class=ic><use href=#i-edit></use></svg></button>${u.id !== G.user?.id ? `<button class="btn btn-danger btn-xs" onclick="deleteUser(${u.id})"><svg class=ic><use href=#i-trash></use></svg></button>` : '<span class="text-muted" style="font-size:.75rem">Você</span>'}</td></tr>`).join('')}</tbody></table></div>
    </div></div>
    <div style="display:flex;flex-direction:column;gap:1rem">
      <div class="sync-panel">
        <div class="sync-panel-header"><span style="font-size:1.3rem">${DB.isCloud() ? '<svg class=ic><use href=#i-cloud></use></svg>' : '<svg class=ic><use href=#i-save></use></svg>'}</span><div>
          <p style="font-weight:600;font-size:.9rem">${DB.isCloud() ? 'Supabase (Cloud)' : 'Banco Local'}</p>
          <div class="sync-pill ${DB.isCloud() ? 'on' : 'off'}" style="margin-top:.2rem"><div class="sync-dot-sm"></div><span style="font-size:.78rem">${DB.isCloud() ? 'Cross-browser ativo' : 'Apenas neste navegador'}</span></div>
        </div></div>
        ${
          DB.isCloud()
            ? `<p class="text-muted" style="font-size:.8rem;margin-bottom:.85rem">Dados em nuvem — qualquer navegador acessa os mesmos dados em tempo real.</p>`
            : `<p class="text-muted" style="font-size:.8rem;margin-bottom:.85rem">Configure o Supabase em <code>js/config.js</code> para sincronizar entre navegadores.<br/>Veja o arquivo <code>SUPABASE_SETUP.sql</code>.</p>`
        }
        <button class="btn btn-${DB.isCloud() ? 'secondary' : 'primary'} btn-sm btn-block" onclick="openSyncHelp()"><svg class=ic><use href=#i-clipboard></use></svg> ${DB.isCloud() ? 'Ver configuração' : 'Como configurar'}</button>
      </div>
      <div class="card"><div class="card-body">
        <p class="section-label"><svg class=ic><use href=#i-box></use></svg> Backup Manual</p>
        <div style="display:flex;flex-direction:column;gap:.5rem">
          <button class="btn btn-secondary btn-sm" onclick="exportBak()"><svg class=ic><use href=#i-download></use></svg> Exportar backup</button>
          <button class="btn btn-secondary btn-sm" onclick="document.getElementById('bk-fi').click()"><svg class=ic><use href=#i-upload></use></svg> Importar backup</button>
          <input id="bk-fi" type="file" accept=".json" style="display:none" onchange="importBak(this)"/>
        </div>
      </div></div>
    </div></div>`;
  }
}

// Users CRUD (admin)
function openAddUser() {
  modal(
    `<div class="modal-header"><h3>Novo Usuário</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button></div><div class="modal-body"><div class="form-group"><label>Nome *</label><input id="nu-n" placeholder="Nome completo"/></div><div class="form-group"><label>E-mail *</label><input id="nu-e" type="email" placeholder="email@exemplo.com"/></div><div class="form-group"><label>Senha *</label><input id="nu-p" type="password" placeholder="Mínimo 8, com letras e números"/></div><div class="form-group"><label>Acesso</label><select id="nu-r"><option value="cliente">Cliente</option><option value="funcionario">Funcionário</option><option value="admin">Diretor</option></select></div><p class="error-msg hidden" id="nu-err"></p><button class="btn btn-primary btn-block mt-1" onclick="addUser()">Criar</button></div>`,
  );
}
async function addUser() {
  const name = document.getElementById('nu-n')?.value.trim(),
    email = document.getElementById('nu-e')?.value.trim(),
    pass = document.getElementById('nu-p')?.value,
    role = document.getElementById('nu-r')?.value,
    errEl = document.getElementById('nu-err');
  const fraca = Senha.forca(pass);
  if (!name || !email || fraca) {
    errEl.textContent = !name || !email ? 'Preencha nome e e-mail.' : fraca;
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
    `<div class="modal-header"><h3>Editar Usuário</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button></div><div class="modal-body"><div class="form-group"><label>Nome</label><input id="eu-n" value="${esc(u.name)}"/></div><div class="form-group"><label>E-mail</label><input id="eu-e" type="email" value="${esc(u.email)}" ${DB.isCloud() ? 'disabled' : ''}/></div><div class="form-group"><label>Acesso</label><select id="eu-r"><option value="cliente" ${u.role === 'cliente' ? 'selected' : ''}>Cliente</option><option value="funcionario" ${u.role === 'funcionario' ? 'selected' : ''}>Funcionário</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Diretor</option></select></div>${DB.isCloud() ? '' : '<div class="form-group"><label>Nova Senha (opcional)</label><input id="eu-p" type="password" placeholder="Deixe em branco para manter"/></div>'}<p class="error-msg hidden" id="eu-err"></p><button class="btn btn-primary btn-block" onclick="saveEditUser(${id})"><svg class=ic><use href=#i-save></use></svg> Salvar</button></div>`,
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
  if (pass && Senha.forca(pass)) {
    errEl.textContent = Senha.forca(pass);
    errEl.classList.remove('hidden');
    return;
  }
  // Nunca deixar a loja sem nenhum Diretor
  const todos = await DB.getAllUsers();
  const atual = todos.find((x) => x.id === id);
  if (atual?.role === 'admin' && role !== 'admin' && todos.filter((x) => x.role === 'admin').length <= 1) {
    errEl.textContent = 'A loja precisa de pelo menos um Diretor.';
    errEl.classList.remove('hidden');
    return;
  }
  const upd = { name, email, role, isDefault: false };
  if (pass) upd.password = pass;
  await DB.updateUser(id, upd);
  toast('Usuário atualizado!', 'success');
  document.querySelector('.modal-overlay')?.remove();
  renderAdmin();
}
async function deleteUser(id) {
  if (!confirm('Remover este usuário?')) return;
  const todos = await DB.getAllUsers();
  const alvo = todos.find((x) => x.id === id);
  if (alvo?.role === 'admin' && todos.filter((x) => x.role === 'admin').length <= 1) {
    toast('A loja precisa de pelo menos um Diretor.', 'warn');
    return;
  }
  await DB.deleteUser(id);
  toast('Usuário removido.', 'info');
  renderAdmin();
}

// Sync help
function openSyncHelp() {
  modal(
    `<div class="modal-header"><h3>${DB.isCloud() ? 'Configuração Supabase' : 'Como configurar o Supabase'}</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button></div>
  <div class="modal-body">
    ${
      DB.isCloud()
        ? `<div class="sync-status-box on"><span style="font-size:1.4rem"><svg class=ic><use href=#i-cloud></use></svg></span><div><p style="font-weight:600;color:var(--success)">Supabase configurado e ativo</p><p style="font-size:.82rem;color:var(--muted)">URL: ${SUPABASE_URL?.slice(0, 30)}...</p></div></div>`
        : `<div class="info-box" style="margin-bottom:1.25rem;font-size:.84rem">
      <p style="font-weight:600;margin-bottom:.75rem">Configuração em 5 passos (gratuito)</p>
      <ol style="padding-left:1.1rem;line-height:2.2;color:var(--muted)">
        <li>Acesse <a href="https://supabase.com" target="_blank" style="color:var(--rose)">supabase.com</a> <svg class=ic><use href=#i-arrow-right></use></svg> <strong>Start your project</strong></li>
        <li>Crie um projeto (escolha a região mais próxima)</li>
        <li>Vá em <strong>SQL Editor</strong> <svg class=ic><use href=#i-arrow-right></use></svg> copie e execute o conteúdo de <code>SUPABASE_SETUP.sql</code></li>
        <li>Vá em <strong>Settings <svg class=ic><use href=#i-arrow-right></use></svg> API</strong> <svg class=ic><use href=#i-arrow-right></use></svg> copie "Project URL" e "anon public key"</li>
        <li>Edite <code>js/config.js</code>: preencha <code>SUPABASE_URL</code> e <code>SUPABASE_ANON</code></li>
      </ol>
      <p style="margin-top:.5rem">Após configurar, recarregue a página. <svg class=ic><use href=#i-check></use></svg></p>
    </div>`
    }
    <div class="card"><div class="card-body compact">
      <p class="section-label"><svg class=ic><use href=#i-box></use></svg> Backup Manual</p>
      <div style="display:flex;gap:.5rem">
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="exportBak()"><svg class=ic><use href=#i-download></use></svg> Exportar</button>
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="document.getElementById('sync-bk').click()"><svg class=ic><use href=#i-upload></use></svg> Importar</button>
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
    toast(e.message?.startsWith('Importação') ? e.message : 'Arquivo inválido.', 'error');
  }
}
