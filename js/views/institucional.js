// ================================================================
//  PÁGINAS INSTITUCIONAIS — Política de Troca e Contato
//  <svg class=ic><use href=#i-edit></use></svg> Textos e prazos em js/config.js <svg class=ic><use href=#i-arrow-right></use></svg> POLITICA_CONFIG / STORE_CONFIG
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
        ${STORE_CONFIG.phone ? `<p class="contact-line"><svg class=ic><use href=#i-phone></use></svg> ${esc(STORE_CONFIG.phone)}</p>` : ''}
        ${STORE_CONFIG.email ? `<p class="contact-line"><svg class=ic><use href=#i-mail></use></svg> <a href="mailto:${esc(STORE_CONFIG.email)}">${esc(STORE_CONFIG.email)}</a></p>` : ''}
        ${wa ? `<p class="contact-line"><svg class=ic><use href=#i-whatsapp></use></svg> <a href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a></p>` : ''}
        <p class="contact-line"><svg class=ic><use href=#i-instagram></use></svg> <a href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">${esc(STORE_CONFIG.instagram)}</a></p>
        <p class="section-label" style="margin-top:1.25rem">Endereço</p>
        <p class="contact-line"><svg class=ic><use href=#i-pin></use></svg> ${esc(a.rua)}, ${esc(a.numero)} — ${esc(a.bairro)}<br/>${esc(a.cidade)}/${esc(a.estado)} · CEP ${esc(a.cep)}</p>
        <p class="section-label" style="margin-top:1.25rem">Horário de atendimento</p>
        <p class="contact-line" style="white-space:pre-line">${esc(FOOTER_CONFIG.horario)}</p>
      </div></div>
      <div class="card"><div class="card-body">
        <p class="section-label">Envie uma mensagem</p>
        <p class="text-muted" style="font-size:.82rem;margin-bottom:.75rem">${waComTexto ? 'Ao enviar, abrimos o WhatsApp da loja com a sua mensagem pronta.' : 'Ao enviar, copiamos a sua mensagem e abrimos o WhatsApp da loja. É só colar na conversa.'}</p>
        <div class="form-group"><label>Seu nome</label><input id="ct-n" value="${esc(G.user?.name || '')}" placeholder="Como podemos te chamar?"/></div>
        <div class="form-group"><label>Mensagem</label><textarea id="ct-m" rows="4" placeholder="Escreva sua dúvida ou pedido…"></textarea></div>
        <button class="btn btn-primary btn-block" onclick="enviarContato()"><svg class=ic><use href=#i-whatsapp></use></svg> Enviar pelo WhatsApp</button>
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
