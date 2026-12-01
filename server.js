// Адмін-модуль «Товари» (варіант 5): ID, Name, Description, Price, Date Added, Sklad (1/0)
// Запуск: node server.js  ->  http://localhost:5173
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 5173;
const DATA = path.join(__dirname, 'data.json');
const VERSION = '1.0.3';

function load() {
  if (!fs.existsSync(DATA)) return [];
  return JSON.parse(fs.readFileSync(DATA, 'utf8'));
}
function save(items) {
  fs.writeFileSync(DATA, JSON.stringify(items, null, 2), 'utf8');
}

// Перевірка полів товару. Повертає список помилок (порожній, якщо все добре).
function validate(p) {
  const errors = [];
  if (!p.id || !String(p.id).trim()) errors.push('ID є обов’язковим');
  if (!p.name || !String(p.name).trim()) errors.push('Name є обов’язковим');
  if (p.price === '' || p.price === undefined || p.price === null) errors.push('Price є обов’язковим');
  else if (isNaN(Number(p.price))) errors.push('Price має бути числом');
  else if (Number(p.price) < 0) errors.push('Price не може бути від’ємним');
  if (!p.dateAdded) errors.push('Date Added є обов’язковим');
  else if (isNaN(Date.parse(p.dateAdded))) errors.push('Date Added має бути датою');
  if (!['0', '1', 0, 1].includes(p.sklad)) errors.push('Sklad має бути 1 або 0');
  return errors;
}

function normalize(p) {
  return {
    id: String(p.id).trim(),             // BUG-3 fix (#1): пробіли на краях ID обрізаються
    name: String(p.name).trim(),
    description: p.description ? String(p.description).trim() : '',
    price: Number(p.price),
    dateAdded: p.dateAdded,
    sklad: Number(p.sklad),
  };
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type });
  // BUG-1 fix: Buffer (вміст статичних файлів) віддаємо як є, а не через JSON.stringify
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch { resolve(null); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  console.log(new Date().toISOString(), req.method, url.pathname);

  if (url.pathname === '/api/version') return send(res, 200, { version: VERSION });

  if (url.pathname === '/api/products') {
    let items = load();
    if (req.method === 'GET') {
      const sort = url.searchParams.get('sort');         // name | price
      const dir = url.searchParams.get('dir') === 'desc' ? -1 : 1;
      if (sort === 'name') items.sort((a, b) => dir * a.name.localeCompare(b.name, 'uk'));
      if (sort === 'price') items.sort((a, b) => dir * (a.price - b.price));
      return send(res, 200, items);
    }
    if (req.method === 'POST') {
      const p = await readBody(req);
      if (!p) return send(res, 400, { errors: ['Некоректний JSON'] });
      const errors = validate(p);
      if (items.some((x) => x.id.trim() === String(p.id).trim())) errors.push('Товар з таким ID вже існує');
      if (errors.length) return send(res, 400, { errors });
      const item = normalize(p);
      items.push(item);
      save(items);
      return send(res, 201, item);
    }
  }

  const m = url.pathname.match(/^\/api\/products\/(.+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    const items = load();
    const idx = items.findIndex((x) => x.id === id);
    if (idx === -1) return send(res, 404, { errors: ['Товар не знайдено'] });
    if (req.method === 'PUT') {
      const p = await readBody(req);
      if (!p) return send(res, 400, { errors: ['Некоректний JSON'] });
      const errors = validate(p);
      const newId = String(p.id).trim();
      if (newId !== id.trim() && items.some((x) => x.id.trim() === newId)) errors.push('Товар з таким ID вже існує');
      if (errors.length) return send(res, 400, { errors });
      items[idx] = normalize(p);
      save(items);
      return send(res, 200, items[idx]);
    }
    if (req.method === 'DELETE') {
      items.splice(idx, 1);
      save(items);
      return send(res, 204, '');
    }
  }

  // статичні файли
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const full = path.join(__dirname, 'public', file);
  if (full.startsWith(path.join(__dirname, 'public')) && fs.existsSync(full) && fs.statSync(full).isFile()) {
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
    return send(res, 200, fs.readFileSync(full), types[path.extname(full)] || 'application/octet-stream');
  }
  send(res, 404, { errors: ['Not found'] });
});

server.listen(PORT, () => console.log(`Products admin v${VERSION}: http://localhost:${PORT}`));
