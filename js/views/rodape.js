// ================================================================
//  FOOTER
// ================================================================
function renderFooter() {
  const old = document.getElementById('site-footer');
  if (old) old.remove();
  const ft = document.createElement('footer');
  ft.id = 'site-footer';
  ft.className = 'site-footer';
  // ✏️ EDITE o conteúdo do footer em js/config.js → FOOTER_CONFIG
  ft.innerHTML = `<div class="footer-inner">
    <div class="footer-col">
      <p class="footer-brand">${esc(STORE_CONFIG.name)}</p>
      <p class="footer-about">${esc(FOOTER_CONFIG.sobre)}</p>
      <div class="footer-social">
        ${waLink() ? `<a href="${esc(waLink())}" target="_blank" rel="noopener" class="social-btn">💬 WhatsApp</a>` : ''}
        <a href="https://instagram.com/${STORE_CONFIG.instagram.replace('@', '')}" target="_blank" rel="noopener" class="social-btn">📷 Instagram</a>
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
      ${STORE_CONFIG.phone ? `<p class="footer-contact">📞 ${esc(STORE_CONFIG.phone)}</p>` : ''}
      ${STORE_CONFIG.email ? `<p class="footer-contact">📧 ${esc(STORE_CONFIG.email)}</p>` : ''}
      <p class="footer-contact">📍 ${esc(STORE_CONFIG.address.rua)}, ${esc(STORE_CONFIG.address.numero)} — ${esc(STORE_CONFIG.address.cidade)}/${esc(STORE_CONFIG.address.estado)}</p>
      <p class="footer-contact" style="margin-top:.5rem;white-space:pre-line">${esc(FOOTER_CONFIG.horario)}</p>
    </div>
    <div class="footer-col">
      <p class="footer-col-title">Atacado & Varejo</p>
      <div class="footer-wholesale-card">
        <p>🏷️ A partir de <strong>${STORE_CONFIG.wholesaleMinItems} peças</strong> você paga o preço de atacado!</p>
      </div>
      <p class="footer-col-title" style="margin-top:.75rem">Segurança</p>
      <div class="footer-badges">
        <span class="foot-badge">🔒 SSL</span>
        <span class="foot-badge">✅ Seguro</span>
        <span class="foot-badge">🚚 Rápido</span>
      </div>
    </div>
  </div>
  <div class="footer-bottom">
    <p>${esc(FOOTER_CONFIG.copyright)}</p>
    ${DB.isCloud() ? '<span class="cloud-badge">☁️ Sync ativo</span>' : ''}
  </div>`;
  document.body.appendChild(ft);
}
