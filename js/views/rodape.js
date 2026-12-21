// ================================================================
//  FOOTER
// ================================================================
function renderFooter() {
  const old = document.getElementById('site-footer');
  if (old) old.remove();
  const ft = document.createElement('footer');
  ft.id = 'site-footer';
  ft.className = 'site-footer';
  // <svg class=ic><use href=#i-edit></use></svg> EDITE o conteúdo do footer em js/config.js <svg class=ic><use href=#i-arrow-right></use></svg> FOOTER_CONFIG
  ft.innerHTML = `<div class="footer-inner">
    <div class="footer-col">
      <p class="footer-brand"><span class="wm">Ai<i>Q</i>tudo</span></p>
      <p class="footer-about">${esc(FOOTER_CONFIG.sobre)}</p>
      <div class="footer-social">
        ${waLink() ? `<a href="${esc(waLink())}" target="_blank" rel="noopener" class="social-btn"><svg class=ic><use href=#i-whatsapp></use></svg> WhatsApp</a>` : ''}
        <a href="https://instagram.com/${STORE_CONFIG.instagram.replace('@', '')}" target="_blank" rel="noopener" class="social-btn"><svg class=ic><use href=#i-instagram></use></svg> Instagram</a>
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
      ${STORE_CONFIG.phone ? `<p class="footer-contact"><svg class=ic><use href=#i-phone></use></svg> ${esc(STORE_CONFIG.phone)}</p>` : ''}
      ${STORE_CONFIG.email ? `<p class="footer-contact"><svg class=ic><use href=#i-mail></use></svg> ${esc(STORE_CONFIG.email)}</p>` : ''}
      <p class="footer-contact"><svg class=ic><use href=#i-pin></use></svg> ${esc(STORE_CONFIG.address.rua)}, ${esc(STORE_CONFIG.address.numero)} — ${esc(STORE_CONFIG.address.cidade)}/${esc(STORE_CONFIG.address.estado)}</p>
      <p class="footer-contact" style="margin-top:.5rem;white-space:pre-line">${esc(FOOTER_CONFIG.horario)}</p>
    </div>
    <div class="footer-col">
      <p class="footer-col-title">Atacado & Varejo</p>
      <div class="footer-wholesale-card">
        <p><svg class=ic><use href=#i-tag></use></svg> A partir de <strong>${STORE_CONFIG.wholesaleMinItems} peças</strong> você paga o preço de atacado!</p>
      </div>
      <p class="footer-col-title" style="margin-top:.75rem">Segurança</p>
      <div class="footer-badges">
        <span class="foot-badge"><svg class=ic><use href=#i-lock></use></svg> SSL</span>
        <span class="foot-badge"><svg class=ic><use href=#i-check></use></svg> Seguro</span>
        <span class="foot-badge"><svg class=ic><use href=#i-truck></use></svg> Rápido</span>
      </div>
    </div>
  </div>
  <div class="footer-bottom">
    <p>${esc(FOOTER_CONFIG.copyright)}</p>
    ${DB.isCloud() ? '<span class="cloud-badge"><svg class=ic><use href=#i-cloud></use></svg> Sync ativo</span>' : ''}
  </div>`;
  document.body.appendChild(ft);
}
