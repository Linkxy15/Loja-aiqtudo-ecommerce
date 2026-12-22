// ================================================================
//  CHAT — com leitura, notificações e pedidos concluídos
// ================================================================
const DONE_STATUS = ['Entregue', 'Cancelado'];

async function openChat(orderId) {
  const msgs = await DB.getMessagesByOrder(orderId);
  const u = G.user;
  // Marca como lida
  if (DB.isCloud()) await DB.marcarLidas(orderId);
  else for (const m of msgs) {
    if (m.type !== 'system' && m.fromId !== u?.id && (!m.readBy || !m.readBy.includes(u?.id))) {
      await DB.markReadByUser(m.id, u?.id);
    }
  }
  const order = await DB.get('orders', orderId);
  const isDone = DONE_STATUS.includes(order?.status);

  modal(
    `
    <div class="modal-header">
      <div>
        <h3><svg class=ic><use href=#i-chat></use></svg> Chat — Pedido #${orderId}</h3>
        <p class="text-muted">${isDone ? `<span class="chip gray">Pedido ${order?.status}</span>` : 'Converse com a equipe da loja'}</p>
      </div>
      <button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button>
    </div>
    <div class="modal-body" style="padding-top:.5rem">
      <div id="chat-feed" class="chat-feed">${msgs.length === 0 ? '<p class="chat-empty">Sem mensagens. Inicie a conversa!</p>' : msgs.map((m) => chatBubble(m, u)).join('')}</div>
      ${
        isDone
          ? `<div class="info-box" style="margin-top:.75rem;text-align:center">Este pedido foi encerrado. O chat está em modo leitura.</div>`
          : `<div class="chat-input-row"><input id="chat-in" placeholder="Digite sua mensagem…" onkeydown="if(event.key==='Enter')sendChat(${orderId})"/><button class="btn btn-primary btn-sm" onclick="sendChat(${orderId})">Enviar</button></div>`
      }
    </div>`,
    { lg: true },
  );
  setTimeout(() => {
    const f = document.getElementById('chat-feed');
    if (f) f.scrollTop = f.scrollHeight;
    document.getElementById('chat-in')?.focus();
  }, 80);
}
function chatBubble(m, u) {
  if (m.type === 'system') return `<div class="chat-sys">${esc(m.text).replace(/\n/g, '<br/>')}</div>`;
  const isMe = u && m.fromId === u.id;
  const allRead = m.readBy && m.readBy.length > 1;
  return `<div class="chat-msg ${isMe ? 'me' : 'them'}">
    <p class="chat-meta">${esc(m.from)} · ${new Date(m.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${isMe && allRead ? ' · <span style="color:var(--success);font-size:.7rem"><svg class=ic><use href=#i-check></use></svg><svg class=ic><use href=#i-check></use></svg> Lido</span>' : isMe ? ' · <span style="color:var(--muted);font-size:.7rem"><svg class=ic><use href=#i-check></use></svg> Enviado</span>' : ''}</p>
    <div class="chat-bubble">${esc(m.text)}</div>
  </div>`;
}
async function sendChat(orderId) {
  const inp = document.getElementById('chat-in'),
    text = inp?.value.trim();
  if (!text) return;
  const u = G.user;
  await DB.addMessage({
    orderId,
    type: 'user',
    fromId: u?.id || null,
    from: u?.name || 'Visitante',
    fromRole: u?.role || 'cliente',
    text,
    readBy: [u?.id].filter(Boolean),
  });
  inp.value = '';
  const msgs = await DB.getMessagesByOrder(orderId);
  const f = document.getElementById('chat-feed');
  if (f) {
    f.innerHTML = msgs.map((m) => chatBubble(m, u)).join('');
    f.scrollTop = f.scrollHeight;
  }
}
