// ================================================================
//  CÁLCULO DE FRETE POR CEP / DISTÂNCIA
// ================================================================
async function calcFrete(cep, subtotal) {
  const cfg = STORE_CONFIG.frete;
  // Frete grátis acima do mínimo
  if (subtotal >= cfg.freteGratisMinimoReais) return 0;
  if (!cep || cep.replace(/\D/g, '').length !== 8) return cfg.fixoDistante;

  try {
    const cepLoja = STORE_CONFIG.address.cep.replace(/\D/g, '');
    const cepCliente = cep.replace(/\D/g, '');
    const [rLoja, rCliente] = await Promise.all([
      fetch(`https://viacep.com.br/ws/${cepLoja}/json/`),
      fetch(`https://viacep.com.br/ws/${cepCliente}/json/`),
    ]);
    const dLoja = await rLoja.json();
    const dCli = await rCliente.json();
    if (dLoja.erro || dCli.erro) return cfg.fixoDistante;
    // Estimativa simples por cidade/UF (sem API de geolocalização) <svg class=ic><use href=#i-arrow-right></use></svg> tabela de frete
    return Calc.fretePorKm(Calc.estimarKm(dLoja, dCli), cfg.tabela);
  } catch (e) {
    return cfg.fixoDistante;
  }
}

// ================================================================
//  CARRINHO — 4 steps com cálculo de frete real
// ================================================================
function calcCart() {
  return Calc.carrinho(G.cart, STORE_CONFIG.wholesaleMinItems);
}

// Todos os valores do pedido atual de uma vez (usado em todas as etapas do carrinho).
// Retirada na loja e cupom de frete grátis zeram o frete.
async function totaisAtuais(pagamento = G.delivery.pagamento) {
  // Na nuvem quem faz a conta é o banco: alterar valores no navegador não muda o pedido
  if (DB.isCloud()) {
    G.delivery.pagamento = 'pix'; // sem acréscimo: no pagamento online a pessoa escolhe a forma na página do Mercado Pago
    return DB.cotarPedido(G.cart, {
      cupom: G.cupom,
      tipo: G.delivery.tipo,
      cep: G.delivery.endereco?.cep,
    });
  }
  const base = calcCart();
  const desc = Calc.desconto(base.sub, G.cupom, CUPONS);
  const semFrete = G.delivery.tipo === 'retirada' || Calc.cupomDeFrete(G.cupom, CUPONS);
  const frete = semFrete ? 0 : await calcFrete(G.delivery.endereco?.cep || '', base.sub);
  const taxa = Calc.taxaPagamento(base.sub, pagamento, STORE_CONFIG.pagamento);
  return { ...base, desc, frete, taxa, total: Calc.total({ sub: base.sub, desc, frete, taxa }) };
}

async function renderCarrinho() {
  const app = document.getElementById('app');
  if (G.cart.length === 0 && G.cartStep !== 4) {
    app.innerHTML = `<div class="view"><div class="empty-state"><div class="empty-icon"><svg class=ic><use href=#i-cart></use></svg></div><h2>Carrinho vazio</h2><p class="text-muted">Adicione produtos da nossa coleção!</p><button class="btn btn-primary mt-2" onclick="navigate('loja')">Ver Produtos</button></div></div>`;
    return;
  }
  const labels = ['Carrinho', 'Entrega', 'Pagamento', 'Confirmação'];
  app.innerHTML = `<div class="view">
    <div class="stepper">${labels.map((l, i) => `<div class="step-item ${G.cartStep === i + 1 ? 'active' : ''} ${G.cartStep > i + 1 ? 'done' : ''}"><div class="step-dot">${G.cartStep > i + 1 ? '<svg class=ic><use href=#i-check></use></svg>' : i + 1}</div><span>${l}</span></div>${i < labels.length - 1 ? '<div class="step-line"></div>' : ''}`).join('')}</div>
    <div id="cart-panel" class="panel-in"></div>
  </div>`;
  const passo = { 1: cartStep1, 2: cartStep2, 3: cartStep3, 4: cartStep4 }[G.cartStep] || cartStep1;
  try {
    await passo();
  } catch (e) {
    if (!e.aiq) throw e;
    // Pode ser um produto pausado ou um cupom vencido: ajusta o carrinho e deixa tentar de novo
    G.cupom = null;
    const painel = document.getElementById('cart-panel');
    if (painel)
      painel.innerHTML = `<div class="empty-state"><p>${esc(e.message)}</p><button class="btn btn-primary mt-2" onclick="atualizarCarrinho()">Atualizar carrinho</button></div>`;
  }
}
async function atualizarCarrinho() {
  const avisos = await validarEstoqueCarrinho();
  avisos.forEach((a) => toast(esc(a), 'warn', 6000));
  G.cartStep = 1;
  updateNav();
  updateBadge();
  await renderCarrinho();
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
  const { n, isW, sub, desc, frete, taxa, total } = await totaisAtuais();
  const pct = Math.min(100, (n / STORE_CONFIG.wholesaleMinItems) * 100);
  const WS = STORE_CONFIG.wholesaleMinItems;
  document.getElementById('cart-panel').innerHTML = `<div class="cart-layout">
  <div class="cart-main">
    <div class="card mb-1"><div class="card-body compact">
      <div class="ws-bar-label">${isW ? `<strong style="color:var(--success)">Atacado ativo!</strong>` : `Falta <strong>${WS - n}</strong> peça(s) para atacado`}<span class="ws-counter">${n}/${WS}</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    </div></div>
    <div class="card mb-1">
      ${G.cart
        .map((item) => {
          const price = isW ? item.product.priceWholesale : item.product.priceRetail;
          const eco = isW ? (item.product.priceRetail - item.product.priceWholesale) * item.qty : 0;
          const img = item.product.imageData || item.product.imageUrl;
          return `<div class="cart-row"><div class="cart-thumb">${img ? `<img src="${esc(img)}" alt=""/>` : '<svg class=ic><use href=#i-shirt></use></svg>'}</div><div class="cart-info"><p class="cart-name">${esc(item.product.name)}</p><p class="cart-sub">${esc(item.product.category || '')}${item.size ? ` · Tamanho ${esc(item.size)}` : ''}</p><div class="cart-price-row"><span class="cart-price">${fmt(price)}<small>/un.</small></span>${isW ? `<span class="eco-badge">Eco. ${fmt(eco)}</span>` : ''}</div><div class="qty-row"><button class="qty-btn" onclick="cAdj('${esc(Calc.chave(item))}',-1)">−</button><span class="qty-val">${item.qty}</span><button class="qty-btn" onclick="cAdj('${esc(Calc.chave(item))}',1)">+</button></div></div><div class="cart-subtotal"><p>${fmt(price * item.qty)}</p><button class="rm-btn" onclick="cRm('${esc(Calc.chave(item))}')"><svg class=ic><use href=#i-trash></use></svg></button></div></div>`;
        })
        .join('')}
    </div>
    <div class="card"><div class="card-body compact">
      <p class="section-label"><svg class=ic><use href=#i-ticket></use></svg> Cupom de desconto</p>
      <p class="text-muted" style="font-size:.75rem;margin-bottom:.6rem">Se você possui um código de desconto, insira-o abaixo.</p>
      ${
        G.cupom
          ? `<div class="cupom-active"><span><svg class=ic><use href=#i-check></use></svg> ${G.cupom} — ${CUPONS[G.cupom].desc}</span><button onclick="G.cupom=null;cartStep1()">Remover</button></div>`
          : `<div class="cupom-row"><input id="cupom-in" placeholder="Seu código de cupom"/><button class="btn btn-secondary btn-sm" onclick="applyCupom()">Aplicar</button></div>`
      }
    </div></div>
  </div>
  ${sumCard(sub, isW, n, desc, frete, taxa, total, 1)}
  </div>`;
}

// Step 2: Entrega
async function cartStep2() {
  const { sub, isW, n, desc, frete, taxa, total } = await totaisAtuais();
  const e = G.delivery.endereco;
  document.getElementById('cart-panel').innerHTML = `<div class="cart-layout">
  <div class="cart-main"><div class="card"><div class="card-body">
    <h3 style="margin-bottom:1.25rem">Como deseja receber?</h3>
    <div class="delivery-opts">
      <div class="delivery-card ${G.delivery.tipo === 'entrega' ? 'sel' : ''}" onclick="selDel('entrega',this)">
        <span class="del-icon"><svg class=ic><use href=#i-truck></use></svg></span><p class="del-title">Entrega</p><p class="del-sub">Receba no seu endereço</p>
      </div>
      <div class="delivery-card ${G.delivery.tipo === 'retirada' ? 'sel' : ''}" onclick="selDel('retirada',this)">
        <span class="del-icon"><svg class=ic><use href=#i-store></use></svg></span><p class="del-title">Retirar na loja</p><p class="del-sub">Sem custo de frete</p>
      </div>
    </div>
    <div id="addr-panel" style="${G.delivery.tipo === 'retirada' ? 'display:none' : ''}">
      <p class="section-label" style="margin-top:1.25rem"><svg class=ic><use href=#i-pin></use></svg> Endereço de entrega</p>
      <div class="form-row">
        <div class="form-group"><label>CEP *</label><input id="a-cep" value="${esc(e.cep)}" placeholder="00000-000" maxlength="9" oninput="this.value=this.value.replace(/\\D/g,'').replace(/^(\\d{5})(\\d)/,'$1-$2').slice(0,9);onCepChange(this.value)"/></div>
        <div class="form-group"><label>Número *</label><input id="a-num" value="${esc(e.numero)}" placeholder="123"/></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Rua</label><input id="a-rua" value="${esc(e.rua)}" placeholder="Rua, Av…"/></div>
        <div class="form-group"><label>Bairro</label><input id="a-bai" value="${esc(e.bairro)}" placeholder="Bairro"/></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Cidade</label><input id="a-cid" value="${esc(e.cidade)}" placeholder="Cidade"/></div>
        <div class="form-group"><label>Estado</label><select id="a-uf">${['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'].map((s) => `<option ${e.estado === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      </div>
      <div class="form-group"><label>Complemento</label><input id="a-comp" value="${esc(e.complemento)}" placeholder="Apto, bloco, ponto de referência…"/></div>
      <div class="form-group"><label for="a-tel">Telefone / WhatsApp *</label><input id="a-tel" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" value="${esc(Calc.mascaraTelefone(e.telefone || G.user?.phone))}" placeholder="(92) 90000-0000" oninput="this.value=Calc.mascaraTelefone(this.value)"/><p class="campo-dica">A loja usa só para falar com você sobre esta entrega.</p></div>
      <div id="frete-preview" style="margin-top:.5rem;font-size:.85rem;color:var(--muted)">
        ${e.cep ? `<svg class=ic><use href=#i-truck></use></svg> Frete estimado: <strong>${frete === 0 ? 'Grátis' : fmt(frete)}</strong>` : ''} 
      </div>
    </div>
    <div id="pickup-panel" style="${G.delivery.tipo === 'entrega' ? 'display:none' : ''}">
      <div class="info-box mt-2">
        <p><strong><svg class=ic><use href=#i-store></use></svg> ${esc(STORE_CONFIG.name)}</strong></p>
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
      const fr = DB.isCloud()
        ? (await DB.cotarPedido(G.cart, { cupom: G.cupom, tipo: 'entrega', cep })).frete
        : await calcFrete(cep, calcCart().sub);
      const pv = document.getElementById('frete-preview');
      if (pv)
        pv.innerHTML = `<svg class=ic><use href=#i-truck></use></svg> Frete estimado: <strong>${fr === 0 ? 'Grátis' : fmt(fr)}</strong>`;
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
    const telefone = Calc.telefone(document.getElementById('a-tel')?.value);
    if (!telefone) {
      toast('Informe um telefone com DDD, como (92) 98888-7777.', 'warn');
      document.getElementById('a-tel')?.focus();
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
      telefone,
    };
  }
  return true;
}

// Step 3: Pagamento — SEM boleto, com taxa débito/crédito
async function cartStep3() {
  const { isW, desc, frete, taxa, total } = await totaisAtuais();
  const pago = G.delivery.pagamento;
  document.getElementById('cart-panel').innerHTML = `<div class="cart-layout">
  <div class="cart-main">
    <div class="card mb-1"><div class="card-body">
      <h3 style="margin-bottom:1.25rem">Forma de Pagamento</h3>
      <div class="pay-tabs${DB.pagaOnline() ? ' hidden' : ''}" id="pay-tabs">
        ${DB.isCloud() ? '' : `<button class="pay-tab${pago === 'debito' ? ' active' : ''}" onclick="selPay('debito',this)"><svg class=ic><use href=#i-card></use></svg> Débito <span class="pay-fee">+${(STORE_CONFIG.pagamento.debitoTaxa * 100).toFixed(0)}%</span></button>
        <button class="pay-tab${pago === 'credito' ? ' active' : ''}" onclick="selPay('credito',this)"><svg class=ic><use href=#i-card></use></svg> Crédito <span class="pay-fee">+${(STORE_CONFIG.pagamento.creditoTaxa * 100).toFixed(0)}%</span></button>`}
        <button class="pay-tab${pago === 'pix' ? ' active' : ''}" onclick="selPay('pix',this)"><svg class=ic><use href=#i-pix></use></svg> PIX <span class="pay-fee" style="color:var(--success)">sem taxa</span></button>
      </div>
      <div id="pay-body" class="panel-in" style="margin-top:1.25rem"></div>
    </div></div>
    <div class="card"><div class="card-body compact">
      <p class="section-label"><svg class=ic><use href=#i-clipboard></use></svg> Resumo</p>
      ${G.cart
        .map((i) => {
          const p = isW ? i.product.priceWholesale : i.product.priceRetail;
          return `<div class="sum-row"><span>${esc(i.product.name)}${i.size ? ` (${esc(i.size)})` : ''} ×${i.qty}</span><span>${fmt(p * i.qty)}</span></div>`;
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
      <button class="btn btn-secondary btn-block mt-1" onclick="goStep(2)"><svg class=ic><use href=#i-arrow-left></use></svg> Voltar</button>
    </div></div>
  </div>
  </div>`;
  renderPayBody(pago, total);
}
async function selPay(tipo, btn) {
  G.delivery.pagamento = tipo;
  $$('#pay-tabs .pay-tab').forEach((b) => b.classList.remove('active'));
  btn?.classList.add('active');
  const { total } = await totaisAtuais(tipo);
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
  if (DB.pagaOnline()) {
    el.innerHTML = `<div class="info-box"><svg class=ic><use href=#i-lock></use></svg><span>Pague com <strong>PIX, crédito ou débito</strong> na página segura do Mercado Pago. O preço é o mesmo em qualquer forma, e suas peças ficam reservadas por 10 minutos.</span></div>`;
    setPayConfirm('online', total);
  } else if (tipo === 'debito' || tipo === 'credito') {
    const isCred = tipo === 'credito';
    el.innerHTML = `<div class="form-group"><label>Número do Cartão *</label><input id="cc-num" placeholder="0000 0000 0000 0000" maxlength="19" oninput="this.value=this.value.replace(/[^0-9]/g,'').replace(/(.{4})/g,'$1 ').trim().slice(0,19)" autocomplete="cc-number"/></div>
      <div class="form-group"><label>Nome no Cartão *</label><input id="cc-name" placeholder="Nome como está no cartão" autocomplete="cc-name"/></div>
      <div class="form-row">
        <div class="form-group"><label>Validade *</label><input id="cc-exp" placeholder="MM/AA" maxlength="5" oninput="let v=this.value.replace(/\\D/g,'');if(v.length>2)v=v.slice(0,2)+'/'+v.slice(2);this.value=v.slice(0,5)" autocomplete="cc-exp"/></div>
        <div class="form-group"><label>CVV *</label><input id="cc-cvv" type="password" placeholder="•••" maxlength="4" autocomplete="cc-csc"/></div>
      </div>
      ${isCred ? `<div class="form-group"><label>Parcelas</label><select id="cc-parc">${[1, 2, 3, 6, 12].map((n) => `<option value="${n}">${n}x de ${fmt(total / n)}${n <= 3 ? ' (sem juros)' : ' (com juros)'}</option>`).join('')}</select></div>` : ''}
      <div class="info-box"><span><svg class=ic><use href=#i-lock></use></svg></span> Dados protegidos com criptografia SSL</div>`;
    setPayConfirm(tipo, total);
  } else {
    // O código PIX só aparece depois que o pedido existe e a peça está reservada
    el.innerHTML = `<div class="info-box"><svg class=ic><use href=#i-info></use></svg><span>Ao fazer o pedido, suas peças ficam reservadas${DB.isCloud() ? ' por 10 minutos' : ''} e o QR Code do PIX aparece na próxima tela.</span></div>`;
    setPayConfirm('pix', total);
  }
}
// QR Code e "Copia e Cola" (BR Code, js/pix.js) com o valor do pedido.
// Para mudar a chave, edite PIX_CONFIG em js/config.js
function pixBoxHTML(o) {
  if (DB.pagaOnline()) return pagarBoxHTML(o);
  const total = o.total;
  let code = '';
  try {
    code = PIX.payload(PIX_CONFIG, total, STORE_CONFIG.address.cidade);
  } catch (e) {
    console.error('PIX', e);
  }
  const qr = PIX_CONFIG.qrCodeUrl
    ? `<img src="${esc(PIX_CONFIG.qrCodeUrl)}" width="200" height="200" alt="QR Code PIX"/>`
    : code && PIX.qrSVG(code);
  G.pixCode = code;
  return `<div class="pix-box">
      ${prazoHTML(o)}
      <p class="text-muted" style="margin-bottom:1rem">Escaneie o QR Code com seu banco ou use o PIX Copia e Cola</p>
      ${qr ? `<div class="qr-frame">${qr}</div>` : '<p class="error-msg">PIX indisponível: chave não configurada.</p>'}
      ${
        code
          ? `<p style="font-size:.78rem;color:var(--muted);margin:.5rem 0 .3rem">PIX Copia e Cola</p>
      <div class="pix-key" style="word-break:break-all;font-size:.72rem;user-select:all">${esc(code)}</div>
      <button class="btn btn-secondary btn-sm" style="margin:.5rem auto 0;display:block" onclick="navigator.clipboard?.writeText(G.pixCode).then(()=>toast('Código PIX copiado!','success'))">Copiar código PIX</button>`
          : ''
      }
      <p style="margin-top:.75rem;font-weight:600;color:var(--success)">Valor: ${fmt(total)}</p>
      <div class="info-box" style="margin-top:.75rem;text-align:left"><svg class=ic><use href=#i-info></use></svg> ${o.expiraEm ? 'A loja precisa confirmar o PIX dentro do prazo, então pague logo e avise pelo chat do pedido. Depois do prazo, o pedido é cancelado.' : 'Depois que você pagar, a loja confere o PIX e confirma o pedido.'}</div>
    </div>`;
}
// Pagamento pela página do Mercado Pago. data-espera: a tela confere sozinha se já foi pago
function pagarBoxHTML(o) {
  return `<div class="pix-box" data-espera="${o.id}">
      ${prazoHTML(o)}
      <p style="margin-bottom:1rem;font-weight:600">Valor: ${fmt(o.total)}</p>
      <button class="btn btn-primary btn-block" onclick="pagarOnline(${o.id},this)"><svg class=ic><use href=#i-lock></use></svg> Pagar agora</button>
      <p class="text-muted" style="margin-top:.75rem;font-size:.84rem">PIX, crédito ou débito no Mercado Pago. O pedido se confirma sozinho. Depois do prazo ele é cancelado, e um pagamento atrasado é devolvido.</p>
    </div>`;
}
async function pagarOnline(id, btn) {
  if (btn) btn.disabled = true;
  try {
    location.href = await DB.linkPagamento(id);
  } finally {
    // Se a pessoa voltar pela seta do navegador, o botão funciona de novo
    setTimeout(() => btn && (btn.disabled = false), 4000);
  }
}
// A pessoa voltou da página do Mercado Pago (endereço ?pedido=…&payment_id=…&status=…)
async function voltarDoPagamento(params) {
  history.replaceState(null, '', location.pathname);
  if (!G.user) return navigate('minhasconta');
  const pagamento = params.get('payment_id');
  if (/^\d+$/.test(pagamento || '')) await DB.conferirPagamento(pagamento).catch(() => {}); // o aviso automático chega depois
  const o = /^\d+$/.test(params.get('pedido')) ? await DB.get('orders', params.get('pedido')) : null;
  if (!o) return navigate('minhasconta');
  G.lastOrder = o;
  G.cartStep = 4;
  await navigate('carrinho');
  if (params.get('status') === 'rejected' && !o.paymentConfirmed)
    toast('O pagamento foi recusado. Tente de novo ou use outra forma.', 'warn', 6000);
}
let _conferindo = false;
setInterval(async () => {
  const el = document.querySelector('[data-espera]');
  if (!el || document.hidden || _conferindo) return;
  _conferindo = true;
  try {
    const o = await DB.get('orders', el.dataset.espera);
    if (!o || o.status === 'Aguardando pagamento' || !el.isConnected) return;
    el.removeAttribute('data-espera');
    if (o.paymentConfirmed) toast('Pagamento aprovado!', 'success');
    else toast('O prazo terminou e o pedido foi cancelado.', 'warn', 6000);
    el.closest('.modal-overlay')?.remove();
    if (G.view === 'minhasconta') await renderPerfil();
    else if (G.view === 'carrinho' && G.cartStep === 4) {
      G.lastOrder = o;
      await renderCarrinho();
    }
  } catch (e) {
    // sem internet: tenta de novo na próxima
  } finally {
    _conferindo = false;
  }
}, 4000);
async function abrirPix(id) {
  const o = await DB.get('orders', id);
  if (o?.status !== 'Aguardando pagamento') {
    toast('Este pedido não está mais aguardando pagamento.', 'warn');
    return renderPerfil();
  }
  modal(`<div class="modal-header"><h3>${DB.pagaOnline() ? 'Pagar pedido' : 'Pagar com PIX'}</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button></div>
  <div class="modal-body">${pixBoxHTML(o)}</div>`);
}
function setPayConfirm(tipo, total) {
  const el = document.getElementById('pay-confirm');
  if (!el) return;
  if (tipo === 'debito' || tipo === 'credito') {
    el.innerHTML = `<button class="btn btn-primary btn-block mt-2" style="padding:.9rem" onclick="confirmarCartao()"><svg class=ic><use href=#i-card></use></svg> Pagar ${fmt(total)} e Confirmar</button>`;
  } else {
    el.innerHTML = `<button class="btn btn-primary btn-block mt-2" style="padding:.9rem" onclick="confirmarPix()"><svg class=ic><use href=#i-check></use></svg> ${tipo === 'online' ? 'Fazer pedido e pagar' : 'Fazer pedido e ver o PIX'}</button>`;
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
    <div style="font-size:2.5rem;margin-bottom:1rem"><svg class=ic><use href=#i-card></use></svg></div>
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
  // PIX: o pedido nasce "Aguardando pagamento"; a equipe confirma quando o dinheiro cair
  await finalizarPedido(false);
}

async function finalizarPedido(paymentConfirmed = false) {
  if (G.enviando) return; // evita dois pedidos com clique duplo
  G.enviando = true;
  try {
    await enviarPedido(paymentConfirmed);
  } finally {
    G.enviando = false;
  }
}
async function enviarPedido(paymentConfirmed) {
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
  const { sub, isW, n, desc, frete, total } = await totaisAtuais();
  if (DB.isCloud()) {
    const novo = await DB.criarPedido(G.cart, {
      cupom: G.cupom,
      tipo: G.delivery.tipo,
      endereco: G.delivery.endereco,
      total,
    });
    await pedidoCriado(novo);
    if (DB.pagaOnline()) await pagarOnline(novo); // se falhar, a tela do pedido tem o botão "Pagar agora"
    return;
  }

  const id = await DB.createOrder({
    userId: G.user?.id || null,
    userName: G.user?.name || 'Visitante',
    items: G.cart.map((i) => Calc.itemDePedido(i)),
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
  for (const item of G.cart) await DB.updateProductStock(item.product.id, item.qty, item.size || '');

  // Mensagem sistema no chat
  const endStr =
    G.delivery.tipo === 'retirada'
      ? '<svg class=ic><use href=#i-store></use></svg> Retirada na loja'
      : `<svg class=ic><use href=#i-truck></use></svg> ${G.delivery.endereco.rua || ''},${G.delivery.endereco.numero || ''} — ${G.delivery.endereco.cidade || ''}`;
  await DB.addMessage({
    orderId: id,
    type: 'system',
    from: 'Sistema',
    fromRole: 'sistema',
    fromId: null,
    readBy: [],
    text: `Nova compra!\n${G.user?.name || 'Visitante'}\nTotal: ${fmt(total)}\n${G.delivery.pagamento.toUpperCase()}\n${endStr}\n${isW ? 'ATACADO' : 'VAREJO'}\nStatus: ${paymentConfirmed ? 'Pagamento confirmado' : 'Aguardando confirmação'}`,
  });
  await pedidoCriado(id);
}
async function pedidoCriado(id) {
  G.cart = [];
  G.cupom = null;
  G.delivery = { tipo: 'entrega', endereco: {}, pagamento: 'debito' };
  await DB.clearCart();
  G.products = await DB.getAllProducts();
  updateNav();
  updateBadge();
  G.cartStep = 4;
  G.lastOrder = await DB.get('orders', id);
  await renderCarrinho();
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
    <svg class="sucesso" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36"/><path d="M25 41l10.5 10.5L56 30"/></svg>
    <h2>Pedido ${o.status === 'Cancelado' ? 'Cancelado' : o.paymentConfirmed ? 'Confirmado!' : 'Recebido!'}</h2>
    <p class="text-muted mt-1">Pedido #${o.id} · ${fmtDate(o.date)}</p>
    ${o.status === 'Aguardando pagamento' && !DB.pagaOnline() ? `<div class="info-box" style="max-width:460px;margin:1rem auto"><svg class=ic><use href=#i-clock></use></svg> Aguardando confirmação de pagamento. Nossa equipe irá verificar e atualizar seu pedido.</div>` : ''}
    ${o.status === 'Aguardando pagamento' && !o.paymentConfirmed && o.pagamento === 'pix' ? `<div class="card" style="max-width:460px;margin:1rem auto 0"><div class="card-body">${pixBoxHTML(o)}</div></div>` : ''}
    <div class="card mt-3" style="max-width:460px;margin:1.5rem auto 0;text-align:left"><div class="card-body">
      <p class="section-label">Resumo</p>
      ${(o.items || [])
        .map((i) => {
          const p = o.isWholesale ? i.product.priceWholesale : i.product.priceRetail;
          return `<div class="sum-row"><span>${esc(i.product.name)}${i.size ? ` (${esc(i.size)})` : ''} ×${i.qty}</span><span>${fmt(p * i.qty)}</span></div>`;
        })
        .join('')}
      ${(o.desconto || 0) > 0 ? `<div class="sum-row green"><span>Cupom</span><span>-${fmt(o.desconto)}</span></div>` : ''}
      <div class="sum-row"><span>Frete</span><span>${(o.frete || 0) === 0 ? 'Grátis' : fmt(o.frete)}</span></div>
      <div class="sum-total"><span>Total</span><span>${fmt(o.total)}</span></div>
      <div class="badge-row mt-2">
        ${o.isWholesale ? '<span class="chip rose"><svg class=ic><use href=#i-tag></use></svg> Atacado</span>' : '<span class="chip green"><svg class=ic><use href=#i-bag></use></svg> Varejo</span>'}
        ${o.paymentConfirmed || !DB.pagaOnline() ? `<span class="chip gray"><svg class=ic><use href=#i-card></use></svg> ${(o.pagamento || '').toUpperCase()}</span>` : ''}
        <span class="chip gray">${o.entrega === 'retirada' ? '<svg class=ic><use href=#i-store></use></svg> Retirada' : '<svg class=ic><use href=#i-truck></use></svg> Entrega'}</span>
      </div>
    </div></div>
    <div class="card mt-2" style="max-width:460px;margin:.75rem auto;text-align:left"><div class="card-body"><p style="font-weight:600;margin-bottom:.4rem"><svg class=ic><use href=#i-chat></use></svg> Fale com a loja</p><p class="text-muted" style="margin-bottom:.75rem;font-size:.88rem">Acompanhe seu pedido ou tire dúvidas.</p><button class="btn btn-primary btn-sm" onclick="openChat(${o.id})">Abrir Chat <svg class=ic><use href=#i-arrow-right></use></svg></button></div></div>
    <button class="btn btn-rose mt-3" onclick="G.cartStep=1;navigate('loja')">Continuar Comprando</button>
  </div>`;
}

function sumCard(sub, isW, n, desc, frete, taxa, total, step) {
  return `<div class="cart-aside"><div class="card sticky-card"><div class="card-body">
    <p class="section-label">Resumo</p>
    ${isW ? `<div class="ws-badge-active"><svg class=ic><use href=#i-tag></use></svg> Preço de atacado ativo!</div>` : ''}
    <div class="sum-row"><span>Subtotal (${n} peças)</span><span>${fmt(sub)}</span></div>
    ${desc > 0 ? `<div class="sum-row green"><span>Cupom (${G.cupom})</span><span>-${fmt(desc)}</span></div>` : ''}
    <div class="sum-row"><span>Frete</span><span>${frete === 0 ? '<span class="chip green" style="font-size:.72rem">Grátis</span>' : fmt(frete)}</span></div>
    ${taxa > 0 ? `<div class="sum-row"><span>Taxa ${G.delivery.pagamento === 'debito' ? 'débito (3%)' : 'crédito (5%)'}</span><span>+${fmt(taxa)}</span></div>` : ''}
    ${sub < STORE_CONFIG.frete.freteGratisMinimoReais && frete > 0 && G.delivery.tipo !== 'retirada' ? `<p class="text-muted" style="font-size:.74rem;margin-top:-.1rem">Faltam ${fmt(STORE_CONFIG.frete.freteGratisMinimoReais - sub)} para frete grátis</p>` : ''}
    <div class="sum-total"><span>Total</span><span>${fmt(total)}</span></div>
    <button class="btn btn-primary btn-block mt-3" style="padding:.85rem" onclick="goStep(${step + 1})">${step === 1 ? 'Continuar <svg class=ic><use href=#i-arrow-right></use></svg> Entrega' : step === 2 ? 'Continuar <svg class=ic><use href=#i-arrow-right></use></svg> Pagamento' : 'Finalizar'}</button>
    ${step > 1 ? `<button class="btn btn-secondary btn-block mt-1" onclick="goStep(${step - 1})"><svg class=ic><use href=#i-arrow-left></use></svg> Voltar</button>` : ''}
    <button class="btn btn-ghost btn-block mt-1" onclick="navigate('loja')" style="font-size:.82rem"><svg class=ic><use href=#i-arrow-left></use></svg> Continuar Comprando</button>
    <div class="trust-row"><span><svg class=ic><use href=#i-lock></use></svg> Seguro</span><span><svg class=ic><use href=#i-bolt></use></svg> Rápido</span><span><svg class=ic><use href=#i-refresh></use></svg> Troca</span></div>
  </div></div></div>`;
}
async function applyCupom() {
  const v = (document.getElementById('cupom-in')?.value || '').toUpperCase().trim();
  // Modo local: cupons em js/config.js. Nuvem: tabela "coupons" do banco
  const c = v ? await DB.buscarCupom(v) : null;
  if (!c) return toast('Cupom inválido ou expirado.', 'warn');
  CUPONS[v] = c;
  G.cupom = v;
  toast(`Cupom aplicado: ${esc(c.desc)}`, 'success');
  await cartStep1();
}
async function cAdj(chave, d) {
  const item = G.cart.find((i) => Calc.chave(i) === chave);
  if (!item) return;
  const prod = G.products.find((p) => p.id === item.product.id) || item.product;
  const stock = Calc.estoqueDe(prod, item.size || '');
  const noCarrinho = Calc.qtdNoCarrinho(G.cart, prod, item.size || '');
  if (d > 0 && noCarrinho + d > stock) {
    toast(`Só temos ${stock} unidade(s) disponíveis.`, 'warn');
    return;
  }
  item.qty = Math.max(0, item.qty + d);
  if (item.qty === 0) G.cart = G.cart.filter((i) => Calc.chave(i) !== chave);
  await DB.saveCart(G.cart);
  await renderCarrinho(); // se o carrinho esvaziou, mostra a tela de carrinho vazio
  updateNav();
  updateBadge();
}
async function cRm(chave) {
  G.cart = G.cart.filter((i) => Calc.chave(i) !== chave);
  await DB.saveCart(G.cart);
  renderCarrinho();
  updateNav();
  updateBadge();
}
