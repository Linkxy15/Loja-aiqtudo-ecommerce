// ================================================================
//  VIEW: FUNCIONÁRIO
// ================================================================
async function renderFunc() {
  const [produtos, msgs] = await Promise.all([DB.getAllProducts(), DB.getAllMessages()]);
  G.products = produtos;
  const unread = msgs.filter((m) => m.type !== 'system' && !m.readBy?.includes(G.user?.id)).length;
  document.getElementById('app').innerHTML = `<div class="view">
  <div class="panel-header">
    <h2 class="serif">Painel do Funcionário</h2>
    <button class="btn btn-secondary btn-sm" onclick="openEditProfile()"><svg class=ic><use href=#i-edit></use></svg> Meu Perfil</button>
  </div>
  <div class="tab-bar">
    <button class="tab-btn ${G.funcTab === 'produtos' ? 'active' : ''}" data-tab="produtos" onclick="setFuncTab('produtos')"><span class="tab-icon"><svg class=ic><use href=#i-clipboard></use></svg></span>Produtos</button>
    <button class="tab-btn ${G.funcTab === 'novo' ? 'active' : ''}" data-tab="novo" onclick="setFuncTab('novo')"><span class="tab-icon"><svg class=ic><use href=#i-plus></use></svg></span>Novo Produto</button>
    <button class="tab-btn ${G.funcTab === 'pedidos' ? 'active' : ''}" data-tab="pedidos" onclick="setFuncTab('pedidos')"><span class="tab-icon"><svg class=ic><use href=#i-receipt></use></svg></span>Pedidos</button>
    <button class="tab-btn ${G.funcTab === 'concluidos' ? 'active' : ''}" data-tab="concluidos" onclick="setFuncTab('concluidos')"><span class="tab-icon"><svg class=ic><use href=#i-check></use></svg></span>Concluídos</button>
    <button class="tab-btn ${G.funcTab === 'chat' ? 'active' : ''}" data-tab="chat" onclick="setFuncTab('chat')"><span class="tab-icon"><svg class=ic><use href=#i-chat></use></svg></span>Chat${unread > 0 ? `<span class="tab-badge">${unread}</span>` : ''}</button>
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
// A equipe tem 10 minutos para confirmar o PIX: a lista de pedidos se atualiza sozinha
setInterval(() => {
  if (!DB.isCloud() || document.hidden || G.view !== 'funcionario' || G.funcTab !== 'pedidos') return;
  if (document.querySelector('.modal-overlay') || document.activeElement?.tagName === 'SELECT') return;
  renderFuncBody().catch(() => {}); // sem internet: tenta de novo na próxima
}, 20000);
async function renderFuncBody() {
  const el = document.getElementById('func-body');
  if (!el) return;
  if (G.funcTab === 'produtos') {
    el.innerHTML = `<div class="table-card"><table class="data-table"><thead><tr><th>Produto</th><th>Cat.</th><th>Varejo</th><th>Atacado</th><th>Estoque</th><th>Vendas</th><th>Status</th><th>Ações</th></tr></thead><tbody>${G.products.length === 0 ? '<tr><td colspan="8" class="empty-cell">Nenhum produto. Clique em Novo Produto.</td></tr>' : G.products.map((p) => `<tr><td><div class="prod-name-cell"><div class="prod-thumb">${p.imageData || p.imageUrl ? `<img src="${esc(p.imageData || p.imageUrl)}" alt="" loading="lazy"/>` : '<svg class=ic><use href=#i-shirt></use></svg>'}</div><span>${esc(p.name)}</span></div></td><td>${esc(p.category || '—')}</td><td>${fmt(p.priceRetail || 0)}</td><td>${fmt(p.priceWholesale || 0)}</td><td class="${(p.stock || 0) < 5 ? 'danger-text' : ''}">${p.stock || 0}</td><td>${p.salesCount || 0}</td><td><span class="status-dot ${p.active !== false ? 'on' : 'off'}">${p.active !== false ? 'Ativo' : 'Inativo'}</span></td><td class="actions-cell"><button class="btn btn-secondary btn-xs" onclick="openEditProd(${p.id})"><svg class=ic><use href=#i-edit></use></svg></button>${p.active !== false ? `<button class="btn btn-danger btn-xs" onclick="toggleProd(${p.id},false)">Pausar</button>` : `<button class="btn btn-secondary btn-xs" onclick="toggleProd(${p.id},true)">Ativar</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  } else if (G.funcTab === 'novo') {
    G.imgData = null;
    el.innerHTML = prodFormHTML(null);
  } else if (G.funcTab === 'pedidos' || G.funcTab === 'concluidos') {
    const aba = G.funcTab;
    const orders = await DB.getAllOrders();
    if (G.funcTab !== aba) return; // trocou de aba enquanto carregava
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
          <div><div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap"><span class="serif">#${o.id}</span><span class="chip ${o.isWholesale ? 'rose' : 'green'}">${o.isWholesale ? '<svg class=ic><use href=#i-tag></use></svg>' : '<svg class=ic><use href=#i-bag></use></svg>'} ${o.isWholesale ? 'Atacado' : 'Varejo'}</span><span class="chip gray">${o.entrega === 'retirada' ? '<svg class=ic><use href=#i-store></use></svg> Retirada' : '<svg class=ic><use href=#i-truck></use></svg> Entrega'}</span>${o.paymentConfirmed ? '<span class="chip green"><svg class=ic><use href=#i-check></use></svg> Pago</span>' : '<span class="chip warn"><svg class=ic><use href=#i-clock></use></svg> Pag.</span>'}</div>
          <p class="text-muted" style="font-size:.8rem;margin-top:.15rem">${esc(o.userName)} · ${fmtDate(o.date)} · ${(o.pagamento || '').toUpperCase()}</p></div>
          <span class="serif" style="font-size:1.2rem">${fmt(o.total || 0)}</span>
        </div>
        <div class="order-items">${(o.items || []).map((i) => `<span class="item-pill">${esc(i.product.name)}${i.size ? ` (${esc(i.size)})` : ''} ×${i.qty}</span>`).join('')}</div>
        ${entregaHTML(o)}
        ${prazoHTML(o)}
        ${o.canceladoPorPrazo ? '<p class="prazo">Cancelado por falta de pagamento no prazo.</p>' : ''}
        <div class="order-footer">
          <select class="status-select" onchange="updStatus(${o.id},this.value)">${['Aguardando pagamento', 'Confirmado', 'Em separação', 'Enviado', 'Entregue', 'Cancelado'].map((s) => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
          ${!o.paymentConfirmed && o.status !== 'Cancelado' ? `<button class="btn btn-primary btn-xs" onclick="confirmarPagamento(${o.id})"><svg class=ic><use href=#i-check></use></svg> Confirmar pagamento</button>` : ''}
          <button class="btn btn-secondary btn-xs" onclick="verPedido(${o.id})">Ver detalhes</button>
          <button class="btn btn-secondary btn-xs" onclick="openChat(${o.id})"><svg class=ic><use href=#i-chat></use></svg> Chat</button>
        </div>
      </div></div>`,
              )
              .join('')
      }
    </div>`;
  } else if (G.funcTab === 'chat') {
    const [msgs, orders] = await Promise.all([DB.getAllMessages(), DB.getAllOrders()]);
    if (G.funcTab !== 'chat') return; // trocou de aba enquanto carregava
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
      ${activeIds.length === 0 ? '<div class="empty-state"><div class="empty-icon"><svg class=ic><use href=#i-chat></use></svg></div><p class="text-muted">Nenhuma conversa ativa.</p></div>' : activeIds.map((oid) => chatListItem(oid, by[oid], orderMap[oid])).join('')}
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
async function msgSistema(orderId, text) {
  await DB.addMessage({
    orderId,
    type: 'system',
    from: 'Sistema',
    fromRole: 'sistema',
    fromId: null,
    readBy: [],
    text,
  });
}
async function confirmarPagamento(id) {
  await DB.confirmPayment(id);
  await msgSistema(id, 'Pagamento confirmado pela loja. Pedido confirmado!');
  toast('Pagamento confirmado!', 'success');
  renderFuncBody();
}
async function updStatus(id, status) {
  const orders = await DB.getAllOrders();
  const o = orders.find((x) => x.id === id);
  if (!o || o.status === status) return;
  // Cancelar devolve as peças ao estoque; sair de "Cancelado" tira de novo
  const sinal = status === 'Cancelado' ? -1 : o.status === 'Cancelado' ? 1 : 0;
  if (sinal !== 0 && !DB.isCloud()) {
    for (const i of o.items || []) await DB.updateProductStock(i.product.id, sinal * i.qty, i.size || '');
  }
  await DB.updateOrderStatus(id, status);
  if (sinal === -1) await msgSistema(id, 'Pedido cancelado. As peças voltaram ao estoque.');
  toast(`Status: ${status}`, 'success');
  renderFuncBody();
}

function prodFormHTML(p) {
  p = p || {};
  return `<div class="card"><div class="card-body"><h3 class="serif mb-2">${p.id ? 'Editar Produto' : 'Novo Produto'}</h3><div class="form-row"><div class="form-group"><label>Nome *</label><input id="pf-n" value="${esc(p.name || '')}" placeholder="Nome do produto"/></div><div class="form-group"><label>Categoria *</label><select id="pf-c">${['Vestidos', 'Blusas', 'Calças', 'Saias', 'Conjuntos', 'Blazers', 'Acessórios', 'Outros'].map((c) => `<option ${(p.category || '') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div><div class="form-group"><label>Descrição</label><textarea id="pf-d" rows="2">${esc(p.description || '')}</textarea></div><div class="form-row"><div class="form-group"><label>Preço Varejo (R$) *</label><input id="pf-r" type="number" step="0.01" value="${p.priceRetail || ''}" placeholder="0.00"/></div><div class="form-group"><label>Preço Atacado (R$) *</label><input id="pf-w" type="number" step="0.01" value="${p.priceWholesale || ''}" placeholder="0.00"/></div></div><div class="form-group"><label>Tamanhos</label><input id="pf-sz" value="${esc(p.sizes || '')}" placeholder="P, M, G, GG (deixe vazio se não houver tamanhos)" oninput="renderEstoqueForm()"/></div><div id="pf-estoque">${estoqueFormHTML(p.sizes || '', p)}</div><div class="form-group"><label>Imagem</label><div class="img-tabs"><button type="button" class="tab-btn-sm active" onclick="swImg('up',this)"><svg class=ic><use href=#i-upload></use></svg> Upload</button><button type="button" class="tab-btn-sm" onclick="swImg('url',this)"><svg class=ic><use href=#i-link></use></svg> URL</button><button type="button" class="tab-btn-sm" onclick="swImg('cam',this)"><svg class=ic><use href=#i-camera></use></svg> Câmera</button></div><div id="img-up"><div class="drop-zone" onclick="document.getElementById('img-fi').click()" ondragover="event.preventDefault()" ondrop="handleDrop(event)"><div class="dz-icon"><svg class=ic><use href=#i-image></use></svg></div><p>Arraste ou clique para selecionar</p><p style="font-size:.74rem;color:var(--muted)">JPG, PNG ou WEBP. A foto é reduzida sozinha.</p><input id="img-fi" type="file" accept="image/*" style="display:none" onchange="handleFile(this)"/></div></div><div id="img-url" style="display:none"><input id="pf-iu" value="${esc(p.imageUrl || '')}" placeholder="https://…" oninput="usarLink(this.value.trim())"/></div><div id="img-cam" style="display:none"><video id="cam-v" style="width:100%;border-radius:var(--radius);display:none" autoplay playsinline></video><canvas id="cam-c" style="display:none"></canvas><div style="display:flex;gap:.5rem;margin-top:.5rem"><button type="button" class="btn btn-secondary btn-sm" onclick="startCam()"><svg class=ic><use href=#i-camera></use></svg> Abrir câmera</button><button type="button" class="btn btn-primary btn-sm" id="snap-b" onclick="snapCam()" style="display:none"><svg class=ic><use href=#i-camera></use></svg> Capturar</button></div></div><div id="img-prev" style="${p.imageData || p.imageUrl ? '' : 'display:none'};margin-top:.75rem"><p style="font-size:.76rem;color:var(--muted);margin-bottom:.3rem">Preview:</p><div style="display:flex;align-items:center;gap:.75rem"><img id="img-pi" src="${esc(p.imageData || p.imageUrl || '')}" style="width:90px;height:90px;object-fit:cover;border-radius:var(--radius-sm);border:2px solid var(--border)"/><button type="button" onclick="clearImg()" class="btn btn-secondary btn-xs"><svg class=ic><use href=#i-x></use></svg> Remover</button></div></div></div><button class="btn btn-primary" id="pf-salvar" onclick="saveProd(${p.id || 'null'})">${p.id ? '<svg class=ic><use href=#i-save></use></svg> Salvar' : '<svg class=ic><use href=#i-plus></use></svg> Criar Produto'}</button></div></div>`;
}

// Campos de estoque: um por tamanho (se o produto tem tamanhos) ou um só (sem tamanhos).
// `atual` traz os valores já preenchidos: o produto sendo editado ou o que está digitado na tela.
function estoqueFormHTML(sizesTxt, atual = {}) {
  const lista = Calc.tamanhos({ sizes: sizesTxt });
  if (!lista.length) {
    return `<div class="form-group"><label>Estoque</label><input id="pf-s" type="number" min="0" value="${atual.stock || 0}"/></div>`;
  }
  // Produto antigo (só estoque total): divide igualmente entre os tamanhos como ponto de partida
  const legado = !Calc.porTamanho(atual) && (atual.stock || 0) > 0;
  const base = legado ? Math.floor(atual.stock / lista.length) : 0;
  const resto = legado ? atual.stock - base * lista.length : 0;
  return `<p class="section-label" style="margin-bottom:.4rem">Estoque por tamanho</p>
    ${legado ? '<div class="info-box" style="margin-bottom:.6rem"><svg class=ic><use href=#i-info></use></svg><span>Este produto tinha só o estoque total. Dividimos igualmente entre os tamanhos; ajuste as quantidades.</span></div>' : ''}
    <div class="size-stock-grid">${lista
      .map((t, i) => {
        const v =
          atual.sizeStock && t in atual.sizeStock
            ? atual.sizeStock[t]
            : legado
              ? base + (i === 0 ? resto : 0)
              : 0;
        return `<label class="size-stock-cell"><span>${esc(t)}</span><input type="number" min="0" class="pf-st" data-tam="${esc(t)}" value="${parseInt(v) || 0}"/></label>`;
      })
      .join('')}</div>`;
}
function renderEstoqueForm() {
  const box = document.getElementById('pf-estoque');
  if (!box) return;
  const digitado = { sizeStock: {} };
  $$('.pf-st').forEach((i) => (digitado.sizeStock[i.dataset.tam] = parseInt(i.value) || 0));
  const unico = document.getElementById('pf-s');
  if (unico) digitado.stock = parseInt(unico.value) || 0;
  box.innerHTML = estoqueFormHTML(document.getElementById('pf-sz').value, digitado);
}

function swImg(t, btn) {
  $$('.tab-btn-sm').forEach((b) => b.classList.remove('active'));
  btn?.classList.add('active');
  document.getElementById('img-up').style.display = t === 'up' ? '' : 'none';
  document.getElementById('img-url').style.display = t === 'url' ? '' : 'none';
  document.getElementById('img-cam').style.display = t === 'cam' ? '' : 'none';
  if (t !== 'cam') stopCamera();
}
// Reduz a foto para no máximo 1000 px e converte para WebP (JPG onde o navegador não gera WebP)
async function reduzirFoto(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * escala));
    c.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; // PNG transparente não vira fundo preto no JPG
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const gerar = (tipo) => new Promise((ok) => c.toBlob(ok, tipo, 0.82));
    const webp = await gerar('image/webp');
    return webp?.type === 'image/webp' ? webp : await gerar('image/jpeg');
  } finally {
    URL.revokeObjectURL(url);
  }
}
const lerDataURL = (blob) =>
  new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => erro(r.error);
    r.readAsDataURL(blob);
  });
async function escolherFoto(arquivo) {
  let foto = null;
  try {
    foto = await reduzirFoto(arquivo);
  } catch (e) {
    // formato que o navegador não abre: cai no aviso abaixo
  }
  if (!foto) return toast('Não foi possível abrir esta foto. Use JPG, PNG ou WEBP.', 'warn');
  G.imgData = foto;
  mostrarPreview(await lerDataURL(foto));
}
function handleFile(inp) {
  if (inp.files[0]) escolherFoto(inp.files[0]);
}
function handleDrop(ev) {
  ev.preventDefault();
  const f = ev.dataTransfer.files[0];
  if (f?.type.startsWith('image/')) escolherFoto(f);
}
function usarLink(url) {
  G.imgData = null;
  mostrarPreview(url);
}
function mostrarPreview(src) {
  const p = document.getElementById('img-prev'),
    i = document.getElementById('img-pi');
  if (p) p.style.display = src ? '' : 'none';
  if (i) i.src = src;
}
function clearImg() {
  G.imgData = null;
  const p = document.getElementById('img-prev');
  if (p) p.style.display = 'none';
  for (const id of ['img-fi', 'pf-iu']) {
    const campo = document.getElementById(id);
    if (campo) campo.value = '';
  }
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
  c.toBlob((b) => b && escolherFoto(b), 'image/jpeg', 0.95);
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
    `<div class="modal-header"><h3>Editar Produto</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove();stopCamera()"><svg class=ic><use href=#i-x></use></svg></button></div><div class="modal-body">${prodFormHTML(p)}</div>`,
    { lg: true },
  );
}
async function saveProd(id) {
  const name = document.getElementById('pf-n')?.value.trim(),
    cat = document.getElementById('pf-c')?.value,
    desc = document.getElementById('pf-d')?.value.trim(),
    retail = parseFloat(document.getElementById('pf-r')?.value),
    wholesale = parseFloat(document.getElementById('pf-w')?.value),
    sizes = document.getElementById('pf-sz')?.value.trim(),
    urlIn = document.getElementById('pf-iu')?.value.trim();
  if (!name || isNaN(retail) || isNaN(wholesale)) {
    toast('Preencha nome e preços!', 'warn');
    return;
  }
  // Estoque: por tamanho (soma vira o total) ou único
  const lista = Calc.tamanhos({ sizes });
  let sizeStock = {},
    stock = parseInt(document.getElementById('pf-s')?.value) || 0;
  if (lista.length) {
    $$('.pf-st').forEach((i) => (sizeStock[i.dataset.tam] = Math.max(0, parseInt(i.value) || 0)));
    stock = Calc.somaEstoque(sizeStock);
  }
  // G.imgData: foto nova (Blob), foto antiga guardada no próprio produto (texto) ou nada
  const nova = G.imgData instanceof Blob ? G.imgData : null;
  const antes = G.products.find((p) => p.id === id);
  const data = {
    name,
    category: cat,
    description: desc,
    priceRetail: retail,
    priceWholesale: wholesale,
    stock,
    sizeStock,
    sizes,
    imageData: nova ? '' : G.imgData || '',
    imageUrl: nova || G.imgData ? '' : urlIn || '',
    active: antes?.active !== false, // editar não reativa um produto pausado
  };
  if (id) data.id = id;
  const btn = document.getElementById('pf-salvar');
  btn.disabled = true; // o envio da foto demora: evita salvar duas vezes
  try {
    if (nova && DB.isCloud()) data.imageUrl = await SB.enviarFoto(nova);
    else if (nova) data.imageData = await lerDataURL(nova);
    await DB.saveProduct(data);
  } catch (e) {
    btn.disabled = false;
    if (nova && data.imageUrl) SB.apagarFoto(data.imageUrl).catch(() => {}); // não deixa foto sem dono
    throw e;
  }
  // A foto trocada ou removida não é mais usada
  if (DB.isCloud() && antes?.imageUrl !== data.imageUrl) SB.apagarFoto(antes?.imageUrl).catch(() => {});
  if (id) {
    toast('Produto atualizado!', 'success');
    window._ov?.remove();
  } else {
    toast('Produto criado!', 'success');
    G.funcTab = 'produtos';
  }
  G.imgData = null;
  G.products = await DB.getAllProducts();
  renderFunc();
}
