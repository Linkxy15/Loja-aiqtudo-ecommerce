// ================================================================
//  DETALHES DO PEDIDO — usado pela equipe, pelo Diretor e pela cliente
// ================================================================

// Endereço em linhas de texto, pulando o que não foi preenchido
function linhasEndereco(e = {}) {
  const junta = (partes, sep) => partes.filter(Boolean).join(sep);
  return [
    junta([e.rua || 'Rua não informada', e.numero && `nº ${e.numero}`], ', '),
    e.complemento && `Complemento: ${e.complemento}`,
    junta([e.bairro, junta([e.cidade, e.estado], '/')], ' — '),
    e.cep && `CEP ${e.cep}`,
  ].filter(Boolean);
}

function entregaHTML(o) {
  if (o.entrega === 'retirada')
    return `<div class="info-box pedido-entrega"><svg class=ic><use href=#i-store></use></svg><span><strong>Retirada na loja</strong></span></div>`;
  return `<div class="info-box pedido-entrega"><svg class=ic><use href=#i-truck></use></svg><span><strong>Entregar em:</strong><br/>${linhasEndereco(o.endereco).map(esc).join('<br/>')}</span></div>`;
}

async function verPedido(id) {
  const o = await DB.get('orders', id);
  if (!o) return toast('Pedido não encontrado.', 'warn');
  const linha = (nome, valor, cls = '') =>
    `<div class="sum-row ${cls}"><span>${nome}</span><span>${valor}</span></div>`;
  // Só pedidos com cartão (modo local) têm taxa: é o que sobra no total
  const taxa = Calc.arred((o.total || 0) - ((o.subtotal || 0) - (o.desconto || 0) + (o.frete || 0)));

  modal(
    `<div class="modal-header">
      <div><h3>Pedido #${o.id}</h3><p class="text-muted">${fmtDate(o.date)} · ${esc(o.status)}</p></div>
      <button class="btn-icon" aria-label="Fechar" onclick="this.closest('.modal-overlay').remove()"><svg class=ic><use href=#i-x></use></svg></button>
    </div>
    <div class="modal-body">
      <p class="section-label">Cliente</p>
      <p style="margin-bottom:1.25rem">${esc(o.userName)}</p>

      <p class="section-label">Entrega</p>
      ${entregaHTML(o)}
      ${o.entrega === 'retirada' ? '' : `<button class="btn btn-secondary btn-xs" id="copiar-end">Copiar endereço</button>`}

      <p class="section-label" style="margin-top:1.25rem">Itens (${o.totalItems || 0} peças · ${o.isWholesale ? 'atacado' : 'varejo'})</p>
      ${(o.items || [])
        .map((i) => {
          const preco = o.isWholesale ? i.product.priceWholesale : i.product.priceRetail;
          const tam = i.size ? ` · Tamanho ${esc(i.size)}` : '';
          return linha(`${esc(i.product.name)}${tam}<br/><small>${i.qty} × ${fmt(preco)}</small>`, fmt(preco * i.qty));
        })
        .join('')}

      <p class="section-label" style="margin-top:1.25rem">Valores</p>
      ${linha('Subtotal', fmt(o.subtotal || 0))}
      ${o.desconto > 0 ? linha(`Cupom ${esc(o.cupom)}`, `-${fmt(o.desconto)}`, 'green') : ''}
      ${linha('Frete', o.entrega === 'retirada' ? 'Retirada' : o.frete > 0 ? fmt(o.frete) : 'Grátis')}
      ${taxa > 0 ? linha('Taxa do cartão', `+${fmt(taxa)}`) : ''}
      <div class="sum-total"><span>Total</span><span>${fmt(o.total || 0)}</span></div>
      ${linha('Pagamento', `${esc((o.pagamento || '').toUpperCase())} · ${o.paymentConfirmed ? 'Pago' : 'Ainda não confirmado'}`)}
    </div>`,
    { lg: true },
  );
  document.getElementById('copiar-end')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText([o.userName, ...linhasEndereco(o.endereco)].join('\n'));
      toast('Endereço copiado!', 'success');
    } catch (e) {
      toast('Não foi possível copiar. Selecione o texto do endereço.', 'warn');
    }
  });
}
