/* ============================================================================
   PRESCRIPT — SERVICE WORKER (PWA OFFLINE REAL · LGPD-SAFE)
   Cacheia exclusivamente código estático e ativos visuais do aplicativo.
   NUNCA armazena /api/*, Firestore, Firebase Auth, tokens ou dados de pacientes.
   ============================================================================ */
'use strict';

const CACHE_PREFIX = 'prescript-pwa-';
const CACHE_VERSION = 'v20270101-16';
const STATIC_CACHE = `${CACHE_PREFIX}static-${CACHE_VERSION}`;
const FONT_CACHE = `${CACHE_PREFIX}fonts-${CACHE_VERSION}`;

// Núcleo obrigatório para boot imediato offline (inclui HTML + scripts/estilos ativos + formulários)
const CORE_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/apple-touch-icon.png',
  '/assets/img/favicon-64.png',
  '/assets/img/logo-prescript.png',
  '/assets/img/logo.png',
  '/assets/img/prefeitura.png',
  '/assets/img/farmacia.png',
  '/assets/img/prefeitura_olindina.jpeg',
  '/assets/img/unibrasil_saude.jpeg',
  '/assets/img/lme-bg.jpg',
  '/assets/img/prescricao-internamento-bg.jpg',
  '/assets/splash/prescript-logo-mark.png',
  '/assets/splash/layer-p.png',
  '/assets/splash/layer-pen.png',
  '/assets/splash/layer-x.png',
  '/assets/splash/topography-576.webp',
  '/src/lib/gsap/gsap.min.js',
  '/src/lib/gsap/DrawSVGPlugin.min.js',
  '/src/lib/gsap/MotionPathPlugin.min.js',
  '/src/lib/liquid-glass/liquid-glass.css',
  '/src/lib/liquid-glass/liquid-glass.js',
  '/src/scripts/security-sanitize.js',
  '/src/scripts/dados.js',
  '/src/scripts/voz.js',
  '/src/scripts/admin-security.js',
  '/src/scripts/db-paths.js',
  '/src/scripts/realtime-sync.js',
  '/src/scripts/print-confirmation.js',
  '/src/scripts/script.js',
  '/src/scripts/state-b-motion.js',
  '/src/scripts/liquid-lens.js',
  '/src/scripts/prescript-cursor-fx.js',
  '/src/scripts/animated-list.js',
  '/src/scripts/notifications-center.js',
  '/src/scripts/unified-notifications.js',
  '/src/scripts/lme-studio.js',
  '/src/scripts/pz-page-nav-lg.js',
  '/src/scripts/preview-zoom.js',
  '/src/scripts/lote-pro.js',
  '/src/scripts/theme-engine.js',
  '/src/scripts/liquid-glass-engine.js',
  '/src/scripts/settings-pro.js',
  '/src/scripts/prescript-parallax-bg.js',
  '/src/scripts/suporte-chat.js',
  '/src/scripts/rx-swipe-item.js',
  '/src/scripts/prontuario-panel.js',
  '/src/scripts/agenda-core.js',
  '/src/scripts/agenda-components.js',
  '/src/scripts/agenda-ui.js',
  '/src/scripts/residencia-terapeutica.js',
  '/src/scripts/internamento-pro.js',
  '/src/scripts/manual-medicamentos-data.js',
  '/src/scripts/manual-medicamentos.js',
  '/src/scripts/manual-search-worker.js',
  '/src/scripts/custom-meds-studio.js',
  '/src/scripts/med-autocomplete.js',
  '/src/scripts/rx-top-edit.js',
  '/src/scripts/rx-reorder.js',
  '/src/scripts/radial-utility-wheel.js',
  '/src/scripts/sidebar-motion-fx.js',
  '/src/scripts/sidebar-sections.js',
  '/src/scripts/design-theory-refine.js',
  '/src/scripts/workspace-liquid-lens.js',
  '/src/scripts/print-hub-pro.js',
  '/src/scripts/loading-topography.js',
  '/src/scripts/prescript-intro.js',
  '/src/scripts/prescript-skeleton.js',
  '/src/scripts/prescript-console.js',
  '/src/scripts/audit-logger.js',
  '/src/scripts/lgpd-compliance.js',
  '/src/scripts/notificacao-b-card.js',
  '/src/scripts/visual-library.js',
  '/src/scripts/visual-plan.js',
  '/src/scripts/visual-qr.js',
  '/src/scripts/visual-schedule-guide.js',
  '/src/scripts/pwa-manager.js',
  '/src/scripts/ids-bridge.js',
  '/src/styles/styles.css',
  '/src/styles/enterprise.css',
  '/src/styles/theme-system.css',
  '/src/styles/liquid-glass.css',
  '/src/styles/liquid-glass-apple.css',
  '/src/styles/liquid-lens.css',
  '/src/styles/prescription-liquid-glass.css',
  '/src/styles/print-confirmation.css',
  '/src/styles/lme-studio.css',
  '/src/styles/print-hub-pro.css',
  '/src/styles/loading-design-system.css',
  '/src/styles/prescript-console.css',
  '/src/styles/prescript-skeleton.css',
  '/src/styles/prescript-intro.css',
  '/src/styles/lgpd-compliance.css',
  '/src/styles/notificacao-b-card.css',
  '/src/styles/realtime-sync.css',
  '/src/styles/overdose-alert-pro.css',
  '/src/styles/animated-list.css',
  '/src/styles/admin-security.css',
  '/src/styles/agenda.css',
  '/src/styles/custom-meds-studio.css',
  '/src/styles/design-theory-refine.css',
  '/src/styles/internamento-pro.css',
  '/src/styles/low-spec-mode.css',
  '/src/styles/manual-medicamentos.css',
  '/src/styles/med-autocomplete.css',
  '/src/styles/preview-zoom.css',
  '/src/styles/prontuario-panel.css',
  '/src/styles/pz-page-nav-lg.css',
  '/src/styles/radial-utility-wheel.css',
  '/src/styles/residencia-terapeutica.css',
  '/src/styles/rx-reorder.css',
  '/src/styles/rx-swipe-item.css',
  '/src/styles/rx-top-edit.css',
  '/src/styles/settings-pro.css',
  '/src/styles/sidebar-motion-fx.css',
  '/src/styles/sidebar-sections.css',
  '/src/styles/state-b-motion.css',
  '/src/styles/ui-scale-compact.css',
  '/src/styles/visual-schedule-guide.css',
  '/src/styles/workspace-liquid-lens.css',
  '/src/styles/pwa-manager.css',
  '/src/styles/ids-bridge.css'
];

// Ativos secundários (parallax webp) cacheados em melhor esforço sem bloquear a instalação
const OPTIONAL_PRECACHE_URLS = [
  '/assets/parallax/fundo-wallpaper.webp',
  '/assets/parallax/01-capsula-grande.webp',
  '/assets/parallax/02-capsula-media.webp',
  '/assets/parallax/03-capsula-pequena.webp',
  '/assets/parallax/04-comprimido.webp',
  '/assets/parallax/05-placa-rx.webp',
  '/assets/parallax/06-frasco.webp',
  '/assets/parallax/07-anel-gelo.webp',
  '/assets/parallax/08-anel-azul.webp',
  '/assets/parallax/09-gota.webp',
  '/assets/parallax/10-cruz-medica.webp',
  '/assets/parallax/11-bokeh-frente.webp'
];

const NEVER_CACHE_HOST_PATTERNS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseio.com',
  'firebaseapp.com',
  'content-firebaseappcheck.googleapis.com',
  'accounts.google.com',
  'recaptcha.net',
  'google.com'
];

const ALLOWED_FONT_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

function isNeverCacheRequest(req, url) {
  if (!req || req.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (req.headers && req.headers.has('authorization')) return true;

  // Bloqueio estrito LGPD: jamais cachear APIs, rotas autenticadas ou o próprio SW
  if (url.origin === self.location.origin) {
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return true;
    if (url.pathname === '/sw.js') return true;
    return false;
  }

  // Origens externas: permite apenas fontes tipográficas estáticas
  if (ALLOWED_FONT_HOSTS.has(url.hostname)) return false;
  if (NEVER_CACHE_HOST_PATTERNS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))) return true;
  return true;
}

function isStaticSameOriginAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  return (
    p.startsWith('/src/') ||
    p.startsWith('/assets/') ||
    p === '/manifest.webmanifest' ||
    p === '/lme-bg.jpg' ||
    p === '/prefeitura.png' ||
    p === '/farmacia.png' ||
    p === '/prefeitura_olindina.jpeg' ||
    p === '/unibrasil_saude.jpeg' ||
    p === '/logo.png'
  );
}

async function precacheList(cache, urls) {
  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res && res.ok) {
          await cache.put(url, res.clone());
        }
      } catch (_) {}
    })
  );
}

async function pruneOldVersionedEntries(cache, requestUrl) {
  try {
    const keys = await cache.keys();
    const targetPath = requestUrl.pathname;
    await Promise.all(
      keys.map((k) => {
        try {
          const ku = new URL(k.url);
          if (ku.origin === requestUrl.origin && ku.pathname === targetPath && ku.href !== requestUrl.href) {
            return cache.delete(k);
          }
        } catch (_) {}
        return null;
      })
    );
  } catch (_) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await precacheList(cache, CORE_PRECACHE_URLS);
    // Pré-cacheia ativos secundários em segundo plano sem atrasar nem falhar a instalação
    precacheList(cache, OPTIONAL_PRECACHE_URLS).catch(() => {});
    // Ativa silenciosamente sem travar em waiting nem exigir banner de "Nova versão pronta"
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== STATIC_CACHE && name !== FONT_CACHE)
        .map((name) => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_PWA_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: CACHE_VERSION, cache: STATIC_CACHE });
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  if (isNeverCacheRequest(req, url)) return;

  // 1. Navegação HTML (/ ou /index.html): Network-First para refletir deploys imediatamente,
  //    com fallback instantâneo ao shell em cache quando o computador estiver sem internet.
  if (req.mode === 'navigate' || (url.origin === self.location.origin && (url.pathname === '/' || url.pathname === '/index.html'))) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      try {
        const netRes = await fetch(req, { cache: 'no-cache' });
        if (netRes && netRes.ok && netRes.type === 'basic') {
          cache.put('/index.html', netRes.clone()).catch(() => {});
          cache.put('/', netRes.clone()).catch(() => {});
        }
        return netRes;
      } catch (_) {
        const cached = (await cache.match('/index.html')) || (await cache.match('/'));
        if (cached) return cached;
        return new Response(
          '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Prescript Offline</title><body style="background:#050912;color:#f1f5f9;font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><div style="text-align:center;max-width:360px;padding:24px"><h2 style="margin:0 0 8px">Prescript sem conexão</h2><p style="opacity:.78;font-size:14px">Abra o sistema uma vez com internet para concluir o cache offline local.</p></div></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  // 2. Ativos estáticos da mesma origem (/src/*, /assets/*, manifest, brasões):
  //    Cache-First pela URL exata (respeita ?v=... de novos deploys e remove versões antigas);
  //    se offline e ?v= diferir, resolve por pathname via ignoreSearch: true.
  if (isStaticSameOriginAsset(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const exactHit = await cache.match(req);
      if (exactHit) return exactHit;

      try {
        const netRes = await fetch(req);
        if (netRes && netRes.ok && (netRes.type === 'basic' || netRes.type === 'cors')) {
          await cache.put(req, netRes.clone());
          pruneOldVersionedEntries(cache, url);
        }
        return netRes;
      } catch (_) {
        const fallbackHit = await cache.match(req, { ignoreSearch: true });
        if (fallbackHit) return fallbackHit;
        return Response.error();
      }
    })());
    return;
  }

  // 3. Fontes do Google Fonts: Stale-While-Revalidate para manter tipografia consistente offline
  if (ALLOWED_FONT_HOSTS.has(url.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      const cached = await cache.match(req);
      const netPromise = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      }).catch(() => null);
      if (cached) return cached;
      const netRes = await netPromise;
      return netRes || new Response('', { status: 204 });
    })());
  }
});
