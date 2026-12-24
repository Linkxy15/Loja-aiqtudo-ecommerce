// Monta a pasta dist/ que vai para o Cloudflare: junta os JS em um arquivo só e põe no nome
// do JS e do CSS um código do conteúdo. O navegador guarda esses dois para sempre; quando algo
// muda, o nome muda e ele baixa o novo.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const RAIZ = path.join(__dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

const TAG_JS = /[ \t]*<script src="(js\/[^"]+)"><\/script>\r?\n?/g;
const TAG_CSS = 'href="css/styles.css"';
let html = ler('index.html');
const arquivos = [...html.matchAll(TAG_JS)].map((m) => m[1]);
if (!arquivos.length || !html.includes(TAG_CSS)) throw new Error('index.html fora do formato esperado');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
const gravar = (nome, ext, texto) => {
  const codigo = crypto.createHash('sha256').update(texto).digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(DIST, 'assets', `${nome}.${codigo}.${ext}`), texto);
  return `assets/${nome}.${codigo}.${ext}`;
};
const js = gravar('app', 'js', arquivos.map(ler).join('\n;\n'));
const css = gravar('estilo', 'css', ler('css/styles.css'));

html = html
  .replace(TAG_JS, '')
  .replace(TAG_CSS, `href="${css}"`)
  .replace('</head>', `  <script defer src="${js}"></script>\n</head>`);
fs.writeFileSync(path.join(DIST, 'index.html'), html);
for (const f of ['_headers', 'LICENCA-icones.txt']) fs.copyFileSync(path.join(RAIZ, f), path.join(DIST, f));
console.log(`dist pronta: ${arquivos.length} arquivos JS em ${js}, ${css}`);
