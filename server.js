require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const { generateOutfits, askMuse } = require('./services/aiService');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 2_000_000) reject(new Error('Request too large')); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}

async function handleApi(req, res) {
  try {
    if (req.url === '/api/muse/status' && req.method === 'GET') return sendJson(res, 200, { configured: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL || 'gemini-3.6-flash' });
    const body = await readBody(req);
    if (req.url === '/api/muse/outfits' && req.method === 'POST') return sendJson(res, 200, await generateOutfits(body));
    if (req.url === '/api/muse/chat' && req.method === 'POST') return sendJson(res, 200, await askMuse(body));
    sendJson(res, 404, { error: 'Not found' });
  } catch (error) {
    sendJson(res, 400, { available: false, reason: 'bad-request', error: error.message });
  }
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return handleApi(req, res);
  const requested = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(root, requested === '/' ? 'index.html' : requested.replace(/^\/+/, ''));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return sendJson(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

server.listen(port, () => console.log(`Muse running at http://localhost:${port}`));
