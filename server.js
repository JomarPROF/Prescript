const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = path.resolve(__dirname);

// Carrega .env e .env.local no ambiente de desenvolvimento local (sem sobrescrever process.env existente)
function loadLocalEnvFile(fileName) {
  const full = path.join(ROOT_DIR, fileName);
  if (!fs.existsSync(full)) return;
  try {
    const raw = fs.readFileSync(full, 'utf8');
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) return;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    });
  } catch {}
}
loadLocalEnvFile('.env');
loadLocalEnvFile('.env.local');

const firebaseConfigHandler = require('./api/firebase-config.js');
const aiGeminiHandler = require('./api/ai-gemini.js');
const adminVerifyHandler = require('./api/admin/verify.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

const BLOCKED_STATIC = new Set([
  'server.js',
  'package.json',
  'package-lock.json',
  'firestore.rules',
  '.env',
  '.env.local',
  '.env.example',
  'env.local.js'
]);

const BLOCKED_EXT = new Set(['.pem', '.key', '.p12', '.pfx', '.bak', '.old']);

const CSP_VALUE = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com https://cdnjs.cloudflare.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/",
  "connect-src https://www.gstatic.com/firebasejs/ 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/",
  "frame-src 'self' https://prescript-232ed.firebaseapp.com https://accounts.google.com https://*.google.com https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/",
  "img-src 'self' data: blob: https:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'"
].join('; ');

const server = http.createServer((req, res) => {
  const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (cleanPath === '/api/firebase-config') {
    firebaseConfigHandler(req, res);
    return;
  }
  if (cleanPath === '/api/ai-gemini') {
    aiGeminiHandler(req, res);
    return;
  }
  if (cleanPath === '/api/admin/verify') {
    adminVerifyHandler(req, res);
    return;
  }

  // Nunca expõe arquivos-fonte de funções serverless como arquivos estáticos
  if (cleanPath === '/api' || cleanPath.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let safeUrl = cleanPath;
  const LEGACY_ALIASES = {
    '/lme-bg.jpg': '/assets/img/lme-bg.jpg',
    '/prefeitura.png': '/assets/img/prefeitura.png',
    '/prefeitura.jpg': '/assets/img/prefeitura.png',
    '/farmacia.png': '/assets/img/farmacia.png',
    '/farmacia.jpg': '/assets/img/farmacia.png',
    '/prefeitura_olindina.jpeg': '/assets/img/prefeitura_olindina.jpeg',
    '/unibrasil_saude.jpeg': '/assets/img/unibrasil_saude.jpeg',
    '/logo.png': '/assets/img/logo.png',
    '/assets/logo-prescript.png': '/assets/img/logo-prescript.png'
  };
  if (LEGACY_ALIASES[safeUrl]) safeUrl = LEGACY_ALIASES[safeUrl];
  const relTarget = safeUrl === '/' ? 'index.html' : safeUrl.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT_DIR, relTarget);
  const relFromRoot = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');

  // Bloqueia path traversal, dotfiles, diretórios restritos e arquivos sensíveis
  const baseName = path.basename(filePath).toLowerCase();
  const ext = path.extname(filePath).toLowerCase();
  const blockedDir = /^(?:api|docs|scripts|scratch|_quarentena_revisao|\.git|\.agents|\.restore_points)(?:\/|$)/i.test(relFromRoot);
  if (
    !filePath.startsWith(ROOT_DIR) ||
    relFromRoot.startsWith('..') ||
    baseName.startsWith('.') ||
    BLOCKED_STATIC.has(baseName) ||
    BLOCKED_EXT.has(ext) ||
    blockedDir
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
    res.end('403 Forbidden');
    return;
  }

  const contentType = MIME[ext] || 'application/octet-stream';

  fs.stat(filePath, (err, stats) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('404 Not Found');
      } else {
        res.writeHead(500);
        res.end('500 Server Error');
      }
      return;
    }

    const finalPath = stats.isDirectory() ? path.join(filePath, 'index.html') : filePath;

    const range = req.headers.range;
    if (range && (ext === '.mp4' || ext === '.webm')) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1;
      const chunkSize = (end - start) + 1;
      const stream = fs.createReadStream(finalPath, { start, end });
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stats.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });
      stream.pipe(res);
    } else {
      const headers = {
        'Content-Type': contentType,
        'Content-Length': stats.size,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow, noarchive'
      };
      if (ext === '.html') {
        headers['Permissions-Policy'] = 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)';
        headers['Content-Security-Policy'] = CSP_VALUE;
      }
      res.writeHead(200, headers);
      fs.createReadStream(finalPath).pipe(res);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Prescript rodando em http://localhost:${PORT}/`);
});
