const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('PWA Manifest: válido, instalável standalone e todos os ícones PNG existem em disco', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.name, 'Prescript');
  assert.equal(manifest.short_name, 'Prescript');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);

  const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
  assert.ok(sizes.includes('192x192:any'));
  assert.ok(sizes.includes('512x512:any'));
  assert.ok(sizes.includes('192x192:maskable'));
  assert.ok(sizes.includes('512x512:maskable'));

  for (const icon of manifest.icons) {
    const file = path.join(ROOT, icon.src);
    assert.ok(fs.existsSync(file), `Ícone ausente: ${icon.src}`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.length > 5000, `Ícone muito pequeno: ${icon.src}`);
    // Assinatura PNG (\x89PNG)
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    assert.equal(buf[2], 0x4e);
    assert.equal(buf[3], 0x47);
  }
});

test('Service Worker: precache integro em disco e bloqueio LGPD estrito para APIs e Firestore', () => {
  const swCode = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const listeners = {};
  const sandbox = {
    URL,
    Headers,
    Response,
    Promise,
    Set,
    self: {
      location: { origin: 'https://prescript-yfza.vercel.app' },
      addEventListener(evt, fn) { listeners[evt] = fn; },
      skipWaiting() {},
      clients: { claim: async () => {} }
    },
    caches: { open: async () => ({}), keys: async () => [], delete: async () => true },
    fetch: async () => new Response('')
  };
  vm.createContext(sandbox);
  vm.runInContext(swCode + '\nthis.__testExports = { CORE_PRECACHE_URLS, OPTIONAL_PRECACHE_URLS, isNeverCacheRequest, isStaticSameOriginAsset };', sandbox);

  const { CORE_PRECACHE_URLS, OPTIONAL_PRECACHE_URLS, isNeverCacheRequest, isStaticSameOriginAsset } = sandbox.__testExports;
  assert.ok(typeof listeners.install === 'function');
  assert.ok(typeof listeners.activate === 'function');
  assert.ok(typeof listeners.fetch === 'function');
  assert.ok(typeof listeners.message === 'function');

  // Todos os arquivos de CORE_PRECACHE_URLS e OPTIONAL_PRECACHE_URLS devem existir no repositório
  for (const u of [...CORE_PRECACHE_URLS, ...OPTIONAL_PRECACHE_URLS]) {
    if (u === '/') continue;
    const abs = path.join(ROOT, u.replace(/^\//, ''));
    assert.ok(fs.existsSync(abs), `Arquivo no precache do SW não existe em disco: ${u}`);
  }

  // Bloqueio LGPD: APIs, SW, POST, Authorization e Firestore/Auth JAMAIS entram em cache
  const mustBlock = [
    { method: 'GET', url: 'https://prescript-yfza.vercel.app/api/unit-auth' },
    { method: 'POST', url: 'https://prescript-yfza.vercel.app/api/ai-gemini' },
    { method: 'GET', url: 'https://prescript-yfza.vercel.app/api/firebase-config' },
    { method: 'GET', url: 'https://prescript-yfza.vercel.app/sw.js' },
    { method: 'POST', url: 'https://prescript-yfza.vercel.app/index.html' },
    { method: 'GET', url: 'https://prescript-yfza.vercel.app/src/scripts/script.js', headers: new Headers({ Authorization: 'Bearer secret' }) },
    { method: 'GET', url: 'https://firestore.googleapis.com/v1/projects/x/databases/(default)/documents/pacientes' },
    { method: 'GET', url: 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken' },
    { method: 'GET', url: 'https://accounts.google.com/o/oauth2/auth' }
  ];
  for (const c of mustBlock) {
    assert.equal(isNeverCacheRequest({ method: c.method, headers: c.headers || new Headers() }, new URL(c.url)), true, `Deveria bloquear cache de: ${c.method} ${c.url}`);
  }

  // Ativos estáticos do app e Google Fonts DEVEM ser permitidos
  const mustAllow = [
    'https://prescript-yfza.vercel.app/',
    'https://prescript-yfza.vercel.app/index.html',
    'https://prescript-yfza.vercel.app/src/scripts/script.js?v=20261230_lmeux1',
    'https://prescript-yfza.vercel.app/assets/img/lme-bg.jpg',
    'https://fonts.googleapis.com/css2?family=Inter:wght@400&display=swap',
    'https://fonts.gstatic.com/s/inter/v18/test.woff2'
  ];
  for (const u of mustAllow) {
    assert.equal(isNeverCacheRequest({ method: 'GET', headers: new Headers() }, new URL(u)), false, `Deveria permitir cache de: ${u}`);
  }

  assert.equal(isStaticSameOriginAsset(new URL('https://prescript-yfza.vercel.app/src/scripts/script.js?v=1')), true);
  assert.equal(isStaticSameOriginAsset(new URL('https://prescript-yfza.vercel.app/lme-bg.jpg')), true);
  assert.equal(isStaticSameOriginAsset(new URL('https://prescript-yfza.vercel.app/api/unit-auth')), false);
});

test('Vercel e index.html: cabeçalhos no-store em /sw.js e links PWA presentes', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const swRule = vercel.headers.find((h) => h.source === '/sw.js');
  assert.ok(swRule, 'vercel.json deve configurar headers para /sw.js');
  const swCc = swRule.headers.find((x) => x.key === 'Cache-Control')?.value || '';
  assert.ok(swCc.includes('no-store'), '/sw.js deve usar Cache-Control: no-store');

  const mfRule = vercel.headers.find((h) => h.source === '/manifest.webmanifest');
  assert.ok(mfRule, 'vercel.json deve configurar Content-Type para /manifest.webmanifest');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('rel="manifest" href="manifest.webmanifest"'));
  assert.ok(html.includes('src/scripts/pwa-manager.js'));
  assert.ok(html.includes('src/styles/pwa-manager.css'));
});

test('Setup de 1ª sessão (App Offline + Extensão IDS): detecta Edge/Chrome e expõe fluxo unificado', () => {
  const code = fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'pwa-manager.js'), 'utf8');
  const runWithUA = (ua) => {
    const store = new Map();
    const sandbox = {
      location: { protocol: 'https:', hostname: 'prescript-yfza.vercel.app' },
      navigator: { userAgent: ua, onLine: true, serviceWorker: { register: async () => ({ active: true }), addEventListener() {} } },
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v))
      },
      document: {
        readyState: 'complete',
        documentElement: { setAttribute() {}, getAttribute: () => null },
        body: { appendChild() {} },
        querySelector: () => null,
        getElementById: () => null,
        createElement: () => ({ setAttribute() {}, addEventListener() {}, click() {}, remove() {}, classList: { add() {}, remove() {}, contains: () => false }, querySelector: () => null }),
        addEventListener() {},
        removeEventListener() {}
      },
      matchMedia: () => ({ matches: false }),
      CustomEvent: class CustomEvent { constructor(t, i) { this.type = t; this.detail = i?.detail; } },
      Event: class Event { constructor(t) { this.type = t; } },
      setTimeout: () => 1,
      clearTimeout() {},
      window: null
    };
    sandbox.window = sandbox;
    sandbox.addEventListener = () => {};
    sandbox.dispatchEvent = () => true;
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    return sandbox.PrescriptPWA;
  };

  const pwaChrome = runWithUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36');
  assert.equal(pwaChrome.detectBrowserInfo().extensionsUrl, 'chrome://extensions');
  assert.equal(typeof pwaChrome.downloadExtension, 'function');
  assert.equal(typeof pwaChrome.openSetupWizard, 'function');

  const pwaEdge = runWithUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0');
  assert.equal(pwaEdge.detectBrowserInfo().extensionsUrl, 'edge://extensions');
  assert.equal(pwaEdge.detectBrowserInfo().name, 'Edge');
});
