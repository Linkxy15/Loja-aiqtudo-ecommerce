// Teste de ponta a ponta no navegador (Playwright + servidor estático).
// Uso: npm run test:e2e
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
  fs.readFile(f, (e, data) => {
    if (e) {
      res.writeHead(404);
      return res.end();
    }
    // Os testes usam sempre o banco local do navegador, nunca o Supabase real
    if (path.basename(f) === 'config.js') {
      data = String(data).replace(/const SUPABASE_URL = '[^']*'/, "const SUPABASE_URL = ''");
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(data);
  });
});

let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.dismiss());
  await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());

  await page.goto(url);
  await page.waitForFunction(() => typeof DB !== 'undefined' && DB._db);
  await page.evaluate(async () => {
    const base = { active: true, category: 'Vestidos', priceWholesale: 50, sizes: 'P, M' };
    await DB.saveProduct({ ...base, name: 'Vestido Azul', priceRetail: 100, stock: 5, description: 'azul' });
    await DB.saveProduct({
      ...base,
      name: 'Saia <b>Rosa</b>',
      category: 'Saias',
      priceRetail: 80,
      stock: 3,
      description: 'rosa',
    });
    await navigate('loja');
  });
  await page.waitForSelector('.product-card');
  ok((await page.locator('.product-card').count()) === 2, 'loja lista os 2 produtos');
  ok((await page.locator('.product-name b').count()) === 0, 'nome do produto é escapado (sem HTML injetado)');

  const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
  ok(!EMOJI.test(await page.locator('body').innerText()), 'vitrine sem emojis');
  ok(
    !!(await page.evaluate(() => DB.findUserByEmail('cliente@aiqtudo.com'))),
    'conta cliente de teste existe',
  );

  // Segurança: senhas com hash, conta antiga é convertida no login
  const seg = await page.evaluate(async () => {
    const dir = await DB.findUserByEmail('diretor@aiqtudo.com');
    await DB._add('users', {
      name: 'Antiga',
      email: 'antiga@x.com',
      password: btoa('antiga123'),
      role: 'cliente',
    });
    const certo = await DB.authenticate('ANTIGA@x.com ', 'antiga123');
    const errado = await DB.authenticate('antiga@x.com', 'errada123');
    const depois = await DB.findUserByEmail('antiga@x.com');
    return {
      hashSeed: dir.password.startsWith('pbkdf2$'),
      certo: !!certo && !('password' in certo),
      errado: errado === null,
      migrou: depois.password.startsWith('pbkdf2$'),
    };
  });
  ok(seg.hashSeed, 'contas de demonstração são salvas com hash PBKDF2');
  ok(seg.certo && seg.errado, 'login aceita a senha certa e recusa a errada (sem devolver o hash)');
  ok(seg.migrou, 'conta antiga em btoa é convertida para hash no primeiro login');

  // Janelas: clicar fora não fecha formulários (login), só janelas de leitura
  await page.evaluate(() => openLoginModal());
  await page.fill('#a-em', 'maria@x.com');
  await page.mouse.click(5, 5);
  ok(
    (await page.locator('#a-em').count()) === 1 && (await page.inputValue('#a-em')) === 'maria@x.com',
    'clicar fora do login não fecha nem apaga o que foi digitado',
  );
  const campo = await page.locator('#a-em').boundingBox();
  await page.mouse.move(campo.x + 60, campo.y + 10);
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  ok((await page.locator('#a-em').count()) === 1, 'selecionar texto e soltar fora não fecha o login');
  await page.click('.modal-overlay .btn-icon');
  ok((await page.locator('.modal-overlay').count()) === 0, 'o X fecha o login');
  await page.evaluate(() => modal('<div class="modal-body">Aviso</div>'));
  await page.mouse.click(5, 5);
  ok((await page.locator('.modal-overlay').count()) === 0, 'clicar fora fecha janela de leitura');

  // Busca: o campo mantém o foco enquanto se digita
  await page.click('#loja-busca');
  await page.keyboard.type('vest', { delay: 30 });
  ok((await page.inputValue('#loja-busca')) === 'vest', 'busca mantém o texto digitado');
  ok(await page.evaluate(() => document.activeElement?.id === 'loja-busca'), 'busca mantém o foco');
  ok((await page.locator('.product-card').count()) === 1, 'busca filtra a grade');
  await page.fill('#loja-busca', '');
  await page.dispatchEvent('#loja-busca', 'input');

  // Modal: ids de quantidade não colidem com a grade
  const id = await page.evaluate(() => G.products.find((p) => p.name === 'Vestido Azul').id);
  await page.evaluate((i) => openProductDetail(i), id);
  await page.click(`button[onclick="adjQty(${id},1,'mqty')"]`);
  ok((await page.inputValue(`#mqty-${id}`)) === '2', 'modal altera a própria quantidade');
  ok((await page.inputValue(`#qty-${id}`)) === '1', 'quantidade da grade não é afetada');
  // Sem tamanho escolhido, não adiciona
  await page.click('.modal-overlay .btn-primary');
  ok(await page.evaluate(() => G.cart.length === 0), 'sem tamanho escolhido não adiciona ao carrinho');
  ok((await page.locator('.modal-overlay').count()) === 1, 'modal continua aberto pedindo o tamanho');
  await page.click('.modal-overlay .size-chip[data-tam="M"]');
  await page.click('.modal-overlay .btn-primary');
  ok(
    await page.evaluate(() => G.cart[0]?.qty === 2 && G.cart[0]?.size === 'M'),
    'adiciona 2 (tam. M) do modal ao carrinho',
  );
  // Outro tamanho do mesmo produto vira outra linha; o estoque soma as duas
  const linhas = await page.evaluate(async (i) => {
    G.tam[i] = 'P';
    await addCart(i);
    return { n: G.cart.length, total: G.cart.reduce((s, x) => s + x.qty, 0) };
  }, id);
  ok(linhas.n === 2 && linhas.total === 3, 'tamanho diferente vira linha separada no carrinho');
  await page.evaluate(() => {
    G.cart = G.cart.filter((x) => x.size === 'M');
  });
  await page.evaluate(() => document.querySelector('.modal-overlay')?.remove());

  // Cálculo: FRETE0 zera o frete, arredonda dinheiro
  const tot = await page.evaluate(async () => {
    G.delivery = {
      tipo: 'entrega',
      endereco: { cep: '69090-355', cidade: 'Manaus', estado: 'AM' },
      pagamento: 'pix',
    };
    G.cupom = null;
    G.cart[0].qty = 1; // 1 peça (R$ 100): abaixo do mínimo de frete grátis
    const a = await totaisAtuais();
    G.cupom = 'FRETE0';
    const b = await totaisAtuais();
    G.cupom = null;
    return { a: a.frete, b: b.frete };
  });
  ok(tot.b === 0 && tot.a > 0, `FRETE0 zera o frete (${tot.a} -> ${tot.b})`);

  // Excesso no carrinho é ajustado ao estoque
  const aj = await page.evaluate(async () => {
    G.cart[0].qty = 99;
    G.cart.push({ product: G.cart[0].product, qty: 99, size: 'P' });
    const avisos = await validarEstoqueCarrinho();
    return { qty: G.cart.reduce((s, x) => s + x.qty, 0), n: avisos.length };
  });
  ok(aj.qty === 5 && aj.n >= 1, 'carrinho é limitado ao estoque disponível (somando tamanhos)');

  // Pedido PIX nasce "Aguardando pagamento"; estoque baixa
  await page.evaluate(() => {
    G.cart[0].qty = 2;
    return DB.saveCart(G.cart);
  });
  await page.evaluate(async () => {
    G.user = await DB.findUserByEmail('  GERENTE@aiqtudo.com ');
    G.delivery = { tipo: 'retirada', endereco: {}, pagamento: 'pix' };
    await finalizarPedido(false);
  });
  const ped = await page.evaluate(async () => (await DB.getAllOrders())[0]);
  ok(
    ped && ped.status === 'Aguardando pagamento' && !ped.paymentConfirmed,
    'pedido PIX fica Aguardando pagamento',
  );
  ok(ped.items[0].size === 'M', 'pedido guarda o tamanho escolhido');
  ok(!ped.items[0].product.imageData, 'pedido guarda item enxuto (sem imagem)');
  ok(
    (await page.evaluate((i) => DB.get('products', i).then((p) => p.stock), id)) === 3,
    'estoque baixou 5 -> 3',
  );

  // Funcionário: confirmar pagamento e cancelar devolve estoque
  await page.evaluate((i) => confirmarPagamento(i), ped.id);
  const p2 = await page.evaluate(async () => (await DB.getAllOrders())[0]);
  ok(p2.paymentConfirmed && p2.status === 'Confirmado', 'confirmar pagamento muda o pedido para Confirmado');
  await page.evaluate((i) => updStatus(i, 'Cancelado'), ped.id);
  ok(
    (await page.evaluate((i) => DB.get('products', i).then((p) => p.stock), id)) === 5,
    'cancelar devolve o estoque (3 -> 5)',
  );
  await page.evaluate((i) => updStatus(i, 'Enviado'), ped.id);
  ok(
    (await page.evaluate((i) => DB.get('products', i).then((p) => p.stock), id)) === 3,
    'reativar baixa o estoque de novo',
  );

  // Estoque por tamanho: cadastro pelo formulário, chips, limite por tamanho, baixa e devolução
  const tam = await page.evaluate(async () => {
    G.funcTab = 'novo';
    document.getElementById('app').innerHTML = `<div id="func-body">${prodFormHTML(null)}</div>`;
    document.getElementById('pf-n').value = 'Blusa Teste';
    document.getElementById('pf-r').value = '50';
    document.getElementById('pf-w').value = '30';
    const sz = document.getElementById('pf-sz');
    sz.value = 'P, M, G';
    sz.dispatchEvent(new Event('input'));
    const campos = document.querySelectorAll('.pf-st').length;
    document.querySelector('.pf-st[data-tam="P"]').value = '2';
    document.querySelector('.pf-st[data-tam="M"]').value = '0';
    document.querySelector('.pf-st[data-tam="G"]').value = '4';
    await saveProd('null');
    const prod = (await DB.getAllProducts()).find((p) => p.name === 'Blusa Teste');
    return { campos, prod };
  });
  ok(tam.campos === 3, 'formulário mostra um campo de estoque por tamanho');
  ok(
    tam.prod.stock === 6 && tam.prod.sizeStock.G === 4,
    'cadastro salva o estoque por tamanho e a soma total',
  );
  const t2 = await page.evaluate(async (pid) => {
    await navigate('loja');
    G.products = await DB.getAllProducts();
    const p = G.products.find((x) => x.id === pid);
    const html = tamanhosHTML(p);
    G.cart = [];
    G.tam[pid] = 'P';
    await addCart(pid); // 1 de P
    await addCart(pid); // 2 de P (limite)
    const okDois = G.cart[0].qty;
    const r3 = await addCart(pid); // passa do limite de P
    G.user = await DB.findUserByEmail('gerente@aiqtudo.com');
    G.delivery = { tipo: 'retirada', endereco: {}, pagamento: 'pix' };
    await finalizarPedido(false);
    const aposVenda = (await DB.getAllProducts()).find((x) => x.id === pid);
    const ped = (await DB.getAllOrders())[0];
    await updStatus(ped.id, 'Cancelado');
    const aposCancel = (await DB.getAllProducts()).find((x) => x.id === pid);
    return {
      mDesab: /sold-out[^>]*data-tam="M"|data-tam="M"[^>]*disabled/.test(html),
      okDois,
      r3,
      venda: aposVenda.sizeStock,
      cancel: aposCancel.sizeStock,
      tot: aposCancel.stock,
    };
  }, tam.prod.id);
  ok(t2.mDesab, 'tamanho sem estoque aparece desabilitado');
  ok(t2.okDois === 2 && t2.r3 === false, 'não passa do estoque do tamanho escolhido');
  ok(t2.venda.P === 0 && t2.venda.G === 4, 'venda baixa só o tamanho comprado');
  ok(t2.cancel.P === 2 && t2.tot === 6, 'cancelar devolve ao tamanho certo');

  // Telefone: obrigatório na entrega, formatado ao digitar
  await page.evaluate(async () => {
    G.cart = [{ product: G.products.find((p) => p.name === 'Vestido Azul'), qty: 1, size: 'M' }];
    G.delivery = { tipo: 'entrega', pagamento: 'pix', endereco: { cep: '69090-355', numero: '42' } };
    G.cartStep = 2;
    await navigate('carrinho');
  });
  await page.fill('#a-tel', '');
  await page.evaluate(() => goStep(3));
  ok((await page.locator('#a-tel').count()) === 1, 'sem telefone não passa para o pagamento');
  await page.click('#a-tel');
  await page.keyboard.type('92988887777');
  ok((await page.inputValue('#a-tel')) === '(92) 98888-7777', 'telefone é formatado ao digitar');
  await page.evaluate(() => goStep(3));
  ok(
    await page.evaluate(() => G.cartStep === 3 && G.delivery.endereco.telefone === '92988887777'),
    'com telefone segue para o pagamento e guarda só os números',
  );

  // Detalhes do pedido: a equipe vê o endereço completo, sem HTML injetado
  await page.evaluate(async () => {
    G.cart = [{ product: G.products.find((p) => p.name === 'Vestido Azul'), qty: 1, size: 'M' }];
    G.delivery = {
      tipo: 'entrega',
      pagamento: 'pix',
      endereco: {
        cep: '69090-355',
        rua: 'Rua <i>das Flores</i>',
        numero: '42',
        bairro: 'Cidade Nova',
        cidade: 'Manaus',
        estado: 'AM',
        complemento: 'Apto 7',
        telefone: '92988887777',
      },
    };
    await finalizarPedido(false);
    G.funcTab = 'pedidos';
    await navigate('funcionario');
  });
  const temEndereco = (t) =>
    ['Rua <i>das Flores</i>, nº 42', 'Apto 7', 'Cidade Nova — Manaus/AM', '69090-355'].every((x) => t.includes(x));
  ok(
    temEndereco(await page.locator('.order-header ~ .pedido-entrega').first().innerText()),
    'cartão do pedido mostra o endereço completo para a equipe',
  );
  const zap = await page.locator('.pedido-entrega .btn-zap').first().getAttribute('href');
  ok(zap.startsWith('https://wa.me/5592988887777?text='), 'equipe tem o botão de WhatsApp da cliente');
  await page.locator('button:has-text("Ver detalhes")').first().click();
  await page.waitForSelector('.modal .sum-total');
  const det = await page.locator('.modal').innerText();
  ok(temEndereco(det) && /1 × R\$\s100,00/.test(det), 'detalhes mostram endereço, itens e valores');
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO });
  await page.click('.modal .btn-icon');
  await page.waitForTimeout(300);
  ok((await page.locator('.modal').count()) === 0, 'a janela some por completo depois da animação');

  // Carrinho esvaziado mostra a tela de carrinho vazio
  await page.evaluate(async () => {
    G.cartStep = 1;
    G.cart = [{ product: G.products[0], qty: 1 }];
    await DB.saveCart(G.cart);
    await navigate('carrinho');
  });
  await page.waitForSelector('#cart-panel');
  await page.evaluate(() => cAdj(Calc.chave(G.cart[0]), -1));
  await page.waitForTimeout(300);
  ok(/vazio/i.test(await page.locator('#app').innerText()), 'carrinho esvaziado mostra tela de vazio');

  // Rotas principais abrem sem erro
  for (const v of ['loja', 'politica', 'contato']) {
    await page.evaluate((x) => navigate(x), v);
    await page.waitForTimeout(150);
  }
  ok(erros.length === 0, `sem erros de JavaScript ${erros.length ? '(' + erros.join('; ') + ')' : ''}`);

  await browser.close();
  server.close();
  console.log(falhas ? `\n${falhas} falha(s)` : '\nE2E OK');
  process.exit(falhas ? 1 : 0);
})();
