// Servidor estático dos testes. `supabaseUrl` substitui a do config.js: os testes nunca usam o banco real.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
module.exports = (supabaseUrl) =>
  http.createServer((req, res) => {
    let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
    fs.readFile(f, (e, data) => {
      if (e) {
        res.writeHead(404);
        return res.end();
      }
      if (path.basename(f) === 'config.js') {
        const antes = String(data);
        data = antes.replace(/const SUPABASE_URL = '[^']*'/, `const SUPABASE_URL = '${supabaseUrl}'`);
        if (!data.includes(`const SUPABASE_URL = '${supabaseUrl}'`)) throw new Error('SUPABASE_URL não encontrada');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      res.end(data);
    });
  });
