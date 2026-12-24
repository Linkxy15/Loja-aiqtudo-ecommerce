// Níveis de acesso, senhas, QR Code, prazo do PIX e painel do Admin.
// O modo nuvem usa um Supabase simulado (NUVEM), nunca o real.
const { chromium } = require('playwright');
const servidor = require('./servidor');

const NUVEM = 'http://supabase.teste';
let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
};
const abrir = async (browser, server, hash = '', rotas) => {
  await new Promise((r) => (server.listening ? r() : server.listen(0, r)));
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.erros = [];
  page.externos = [];
  page.on('pageerror', (e) => page.erros.push(e.message));
  await page.route(/^https?:\/\/(?!localhost)/, (r) => {
    page.externos.push(r.request().url());
    return rotas && r.request().url().startsWith(NUVEM) ? rotas(r) : r.abort();
  });
  await page.goto(`http://localhost:${server.address().port}/index.html${hash}`);
  await page.waitForFunction(() => typeof DB !== 'undefined' && DB._db && G.view && !_navBusy);
  return page;
};
const foto = (page, nome) =>
  process.env.FOTOS && page.screenshot({ path: `${process.env.FOTOS}/${nome}.png`, fullPage: true });

async function local(browser) {
  const server = servidor('');
  const page = await abrir(browser, server);
  const entrar = async (email, senha) => {
    await page.evaluate(async () => {
      if (G.user) await doLogout();
      while (_navBusy) await delay(20);
      openLoginModal();
    });
    await page.fill('#a-em', email);
    await page.fill('#a-pw', senha);
    await page.click('.modal .btn-primary');
    await page.waitForFunction((e) => G.user?.email === e && !_navBusy, email);
  };
  const abas = async () => {
    await page.evaluate(() => navigate('admin'));
    await page.waitForTimeout(200);
    return page.locator('.tab-btn').allInnerTexts();
  };

  await page.evaluate(() => openLoginModal());
  await page.fill('#a-pw', 'segredo1');
  await page.click('.btn-olho');
  ok((await page.getAttribute('#a-pw', 'type')) === 'text', 'olho mostra a senha');
  await foto(page, 'login');
  await page.click('.btn-olho');
  ok(
    (await page.getAttribute('#a-pw', 'type')) === 'password' && (await page.inputValue('#a-pw')) === 'segredo1',
    'olho esconde de novo sem apagar',
  );

  await entrar('admin@aiqtudo.com', 'admin123');
  let a = await abas();
  ok(a.join().includes('Sistema') && a.join().includes('Usuários'), 'Admin vê Sistema e Usuários');
  ok(/Painel do Admin/.test(await page.locator('h2').first().innerText()), 'título é Painel do Admin');
  await page.waitForSelector('.graf-colunas');
  ok((await page.locator('[data-graf=vendas] .graf-col').count()) === 14, 'gráfico mostra 14 dias');
  await page.evaluate(() => setAdminTab('usuarios'));
  await page.evaluate(() => openAddUser());
  ok(
    (await page.locator('#nu-r option').allInnerTexts()).join() === 'Cliente,Funcionário,Diretor,Admin',
    'novo usuário tem os quatro acessos',
  );
  await page.evaluate(() => document.querySelector('.modal-overlay').remove());

  await entrar('diretor@aiqtudo.com', 'diretor123');
  a = (await abas()).join();
  ok(/Relatórios/.test(a) && !/Sistema|Usuários/.test(a), 'Diretor vê o painel sem Sistema e sem Usuários');
  ok(/Painel do Diretor/.test(await page.locator('h2').first().innerText()), 'título é Painel do Diretor');
  await page.evaluate(() => {
    G.adminTab = 'usuarios';
    return renderAdmin();
  });
  ok((await page.locator('button:has-text("Novo usuário")').count()) === 0, 'Diretor não abre Usuários nem forçando');
  await page.evaluate(() => navigate('funcionario'));
  ok(await page.evaluate(() => G.view === 'funcionario'), 'Diretor acessa Produtos');

  await entrar('funcionario@aiqtudo.com', 'funcionario123');
  await page.evaluate(() => navigate('admin'));
  ok(await page.evaluate(() => G.view === 'loja'), 'Funcionário não abre o painel');

  // O QR desenhado tem que ser exatamente o código PIX
  await page.evaluate(() => modal(`<div class="modal-body">${pixBoxHTML({ total: 10.5 })}</div>`));
  ok((await page.locator('.qr-frame svg').count()) === 1, 'QR Code é desenhado na própria página');
  ok(!page.externos.some((u) => /qrserver/.test(u)), 'nenhum site externo recebe o código PIX');
  ok(page.erros.length === 0, `sem erros de JavaScript (local) ${page.erros.join('; ')}`);
  server.close();
}

async function nuvem(browser) {
  const server = servidor(NUVEM);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = `x.${b64({ sub: 'u1' })}.x`;
  const agora = Math.floor(Date.now() / 1000);
  const chamadas = [];
  const pedido = {
    id: 7, user_id: 1, user_name: 'Ana', items: [{ qty: 1, size: '', product: { id: 1, name: 'Saia', priceRetail: 80, priceWholesale: 50 } }],
    subtotal: 80, total: 80, total_items: 1, pagamento: 'pix', entrega: 'retirada', endereco: {}, status: 'Aguardando pagamento',
    payment_confirmed: false, created_at: new Date().toISOString(), expira_em: new Date(Date.now() + 600000).toISOString(),
  };
  const dias = Array.from({ length: 14 }, (_, i) => ({
    dia: new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10),
    vendas: [0, 120, 340.5, 80, 0, 210, 560, 430, 90, 300, 610, 720, 200, 480][i], pedidos: i % 5, vencidos: i % 3, cadastros: i % 4, erros: i === 12 ? 1 : 0,
  }));
  const sistema = {
    dias, status: { Entregue: 9, Cancelado: 3, 'Aguardando pagamento': 1 }, bancoBytes: 12e6, usuarios: 4, acessosHoje: 2,
    rotinaEm: new Date().toISOString(), ultimosErros: [{ texto: '<img src=x onerror=alert(1)>', tela: 'loja', em: new Date().toISOString() }],
  };
  const produto = {
    id: 3, name: 'Saia', category: 'Saias', price_retail: 80, price_wholesale: 50, stock: 4, sizes: '', size_stock: {}, active: false,
    image_url: `${NUVEM}/storage/v1/object/public/produtos/antiga.webp`, image_data: '', created_at: new Date().toISOString(),
  };
  const falhar = { produto: false };
  const rotas = (r) => {
    const u = new URL(r.request().url());
    chamadas.push({ url: u.pathname + u.search, metodo: r.request().method(), corpo: r.request().postData(), tipo: r.request().headers()['content-type'], bytes: r.request().postDataBuffer()?.length });
    if (falhar.produto && r.request().method() === 'PATCH')
      return r.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' });
    const corpos = {
      '/rest/v1/profiles': [{ id: 1, name: 'Ana', email: 'ana@x.com', role: 'admin', created_at: new Date().toISOString() }],
      '/rest/v1/orders': [pedido],
      '/rest/v1/products': [produto],
      '/rest/v1/rpc/painel_sistema': sistema,
      '/functions/v1/pagar': { url: `${NUVEM}/pagina-mp` },
      '/functions/v1/mp-aviso': { resultado: 'confirmado' },
      '/auth/v1/recover': {},
      '/auth/v1/user': {},
    };
    return r.fulfill({
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' },
      contentType: 'application/json',
      body: JSON.stringify(corpos[u.pathname] ?? []),
    });
  };
  const sessao = `access_token=${token}&refresh_token=r&expires_in=3600&expires_at=${agora + 3600}`;

  let page = await abrir(browser, server, '', rotas);
  await page.evaluate(() => openLoginModal());
  await page.fill('#a-em', 'ana@x.com');
  await page.click('text=Esqueci minha senha');
  ok((await page.inputValue('#rec-em')) === 'ana@x.com', '"Esqueci minha senha" aproveita o e-mail digitado');
  await page.click('#rec-btn');
  await page.waitForSelector('text=Se houver uma conta');
  const rec = chamadas.find((c) => c.url.startsWith('/auth/v1/recover') && c.metodo === 'POST');
  ok(rec?.corpo.includes('ana@x.com') && rec.url.includes('redirect_to='), 'pede o link de recuperação ao Supabase');

  page = await abrir(browser, server, '#error=access_denied&error_code=otp_expired', rotas);
  ok(/expirou/.test(await page.locator('#toast').innerText()), 'link vencido avisa a pessoa');

  page = await abrir(browser, server, `#${sessao}&type=recovery`, rotas);
  await page.waitForSelector('#ns-n');
  ok(!page.url().includes('access_token'), 'o link de recuperação some do endereço');
  await page.fill('#ns-n', 'novaSenha1');
  await page.fill('#ns-c', 'outra');
  await page.click('text=Salvar senha');
  ok(/não coincidem/.test(await page.locator('#ns-err').innerText()), 'confere as duas senhas');
  await page.fill('#ns-c', 'novaSenha1');
  await page.click('text=Salvar senha');
  await page.waitForFunction(() => !document.querySelector('.modal-overlay'));
  ok(chamadas.some((c) => c.url === '/auth/v1/user' && c.metodo === 'PUT' && c.corpo.includes('novaSenha1')), 'grava a senha nova');

  await page.evaluate(() => navigate('admin'));
  await page.waitForSelector('.graf-colunas');
  ok((await page.locator('.graf').count()) === 5, 'Admin vê os cinco gráficos na nuvem');
  ok(/Funcionando/.test(await page.locator('#admin-body').innerText()), 'mostra o cancelamento automático funcionando');
  ok((await page.locator('#admin-body img').count()) === 0, 'texto de erro não injeta HTML');
  await page.hover('[data-graf=vendas] .graf-col:nth-child(7)');
  await page.waitForTimeout(900);
  await foto(page, 'admin');
  await page.setViewportSize({ width: 390, height: 800 });
  await foto(page, 'admin-celular');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'painel cabe no celular');

  // Fotos: reduzidas no navegador e guardadas no Storage, nunca dentro do produto
  const fotoGrande = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [2400, 3000];
      c.getContext('2d').fillRect(300, 300, 900, 900);
      return c.toDataURL('image/png').split(',')[1];
    }),
    'base64',
  );
  const editar = async () => {
    await page.evaluate(async () => {
      document.querySelector('.modal-overlay')?.remove();
      await delay(300);
      openEditProd(3);
    });
    await page.setInputFiles('#img-fi', { name: 'f.png', mimeType: 'image/png', buffer: fotoGrande });
    await page.waitForFunction(() => G.imgData instanceof Blob);
    chamadas.length = 0;
  };
  const storage = (metodo) => chamadas.filter((c) => c.metodo === metodo && c.url.startsWith('/storage/v1/object/produtos/'));
  await page.evaluate(() => navigate('funcionario'));
  await editar();
  const tam = await page.evaluate(async () => {
    const b = await createImageBitmap(G.imgData);
    return [b.width, b.height, G.imgData.type].join();
  });
  ok(tam === '800,1000,image/webp', `foto é reduzida e vira WebP (${tam})`);
  await page.click('#pf-salvar');
  await page.waitForFunction(() => !document.querySelector('.modal-overlay:not(.modal-saindo)'));
  await page.waitForTimeout(200);
  let envio = storage('POST')[0];
  const salvo = JSON.parse(chamadas.find((c) => c.metodo === 'PATCH').corpo);
  ok(envio?.tipo === 'image/webp' && envio.bytes > 0, 'foto vai para o Storage');
  ok(salvo.image_data === '' && salvo.image_url.endsWith(envio.url.split('/').pop()), 'produto guarda só o endereço da foto');
  ok(salvo.active === false, 'editar não reativa produto pausado');
  ok(storage('DELETE')[0]?.url.endsWith('/antiga.webp') && !storage('DELETE')[0].tipo, 'foto trocada é apagada');
  falhar.produto = true;
  await editar();
  await page.click('#pf-salvar');
  await page.waitForFunction(() => !document.getElementById('pf-salvar').disabled);
  await page.waitForTimeout(200);
  envio = storage('POST')[0];
  ok(storage('DELETE').map((c) => c.url).join() === envio.url, 'se o produto não salva, só a foto nova é apagada');
  falhar.produto = false;
  await page.evaluate(() => clearImg());
  chamadas.length = 0;
  await page.click('#pf-salvar');
  await page.waitForFunction(() => !document.querySelector('.modal-overlay:not(.modal-saindo)'));
  ok(JSON.parse(chamadas.find((c) => c.metodo === 'PATCH').corpo).image_url === '', 'Remover tira a foto do produto');
  await page.evaluate(() => openEditProd(3));
  await page.setInputFiles('#img-fi', { name: 'f.png', mimeType: 'image/png', buffer: Buffer.from('nada') });
  await page.waitForFunction(() => /Não foi possível abrir/.test(document.getElementById('toast').innerText));
  ok(await page.evaluate(() => !G.imgData), 'arquivo que não é foto é recusado');
  await page.evaluate(async () => {
    document.querySelector('.modal-overlay').remove();
    await delay(300);
  });

  await page.evaluate(() => navigate('minhasconta'));
  await page.evaluate(() => abrirPix(7));
  ok(/(9:5\d|10:00)/.test(await page.locator('.modal .prazo').innerText()), 'PIX mostra a contagem de 10 minutos');
  await page.waitForTimeout(600);
  await foto(page, 'pix');
  await page.evaluate(() => (document.querySelector('.modal .prazo').dataset.expira = new Date(0).toISOString()));
  await page.waitForSelector('.pix-box.vencido');
  ok(!(await page.locator('.modal .qr-frame').isVisible()), 'prazo vencido esconde o QR Code');
  pedido.status = 'Cancelado';
  pedido.cancelado_por_prazo = true;
  await page.evaluate(async () => {
    document.querySelector('.modal-overlay').remove();
    await delay(300); // espera a animação de fechar
    await abrirPix(7);
  });
  ok((await page.locator('.modal .qr-frame').count()) === 0, 'pedido cancelado não abre o PIX');
  // Pagamento online (Mercado Pago simulado)
  Object.assign(pedido, { status: 'Aguardando pagamento', cancelado_por_prazo: false });
  await page.evaluate(async () => {
    STORE_CONFIG.pagamento.online = true;
    document.querySelector('.modal-overlay')?.remove();
    await delay(300);
    await abrirPix(7);
  });
  ok((await page.locator('.modal .qr-frame').count()) === 0 && (await page.locator('.modal [data-espera]').count()) === 1, 'pagamento online troca o QR da loja pelo botão Pagar agora');
  await page.waitForTimeout(400);
  await foto(page, 'pagar');
  Object.assign(pedido, { status: 'Confirmado', payment_confirmed: true });
  await page.waitForFunction(() => /Pagamento aprovado/.test(document.getElementById('toast').innerText), null, { timeout: 9000 });
  ok((await page.locator('.modal-overlay:not(.modal-saindo)').count()) === 0, 'a tela percebe sozinha que o pedido foi pago');
  await page.evaluate(async () => {
    G.cart = [{ product: { ...G.products[0], id: 3, stock: 4, active: true }, qty: 1, size: '' }];
    G.cartStep = 3;
    G.delivery = { tipo: 'retirada', endereco: {}, pagamento: 'debito' };
    DB.cotarPedido = async () => ({ sub: 80, isW: false, n: 1, desc: 0, frete: 0, taxa: 0, total: 80 });
    await navigate('carrinho');
  });
  ok(/PIX, crédito ou débito/.test(await page.locator('#pay-body').innerText()) && (await page.locator('#cc-num').count()) === 0, 'a loja não pede dados de cartão');
  await foto(page, 'passo-pagamento');
  // Volta do Mercado Pago
  chamadas.length = 0;
  await page.goto(`${page.url().split(/[?#]/)[0]}?pedido=7&payment_id=555&status=approved`);
  await page.waitForSelector('text=Pedido Confirmado!');
  ok(chamadas.some((c) => c.url.includes('mp-aviso') && c.url.includes('data.id=555')), 'na volta, pede para o servidor conferir o pagamento');
  ok(!page.url().includes('payment_id'), 'os dados do pagamento somem do endereço');
  Object.assign(pedido, { status: 'Aguardando pagamento', payment_confirmed: false });
  await page.evaluate(() => (STORE_CONFIG.pagamento.online = true));
  await page.evaluate(() => pagarOnline(7).catch(() => {}));
  await page.waitForTimeout(300);
  ok(chamadas.some((c) => c.url === '/functions/v1/pagar' && c.corpo === '{"pedido":7}'), 'Pagar agora envia só o número do pedido');
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.waitForFunction(() => typeof DB !== 'undefined' && DB._db && G.view && !_navBusy);
  // Relógio do aparelho 20 minutos adiantado: o prazo continua certo
  const desvio = await page.evaluate((s) => {
    SB.guardarSessao({ access_token: 'x', refresh_token: 'r', expires_in: 3600, expires_at: s + 3600 - 1200 });
    return Date.now() - SB.agora();
  }, agora);
  ok(Math.abs(desvio - 1200000) < 30000, 'prazo não depende do relógio do aparelho');
  ok(page.erros.length === 0, `sem erros de JavaScript (nuvem) ${page.erros.join('; ')}`);
  server.close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([local(browser), nuvem(browser)]);
  await browser.close();
  console.log(falhas ? `\n${falhas} falha(s)` : '\nE2E OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
