/**
 * Vercel Serverless Function — /api/firebase-config
 * Retorna exclusivamente a configuração pública do Firebase Web SDK + Site Key
 * opcional do App Check a partir das Environment Variables do servidor.
 * NUNCA retorna chaves privadas (ex.: GEMINI_API_KEY ou Admin SDK).
 */

function normalizeOrigin(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return '';
  }
}

function isOriginAllowed(req) {
  const host = String((process.env.VERCEL ? (req.headers['x-forwarded-host'] || req.headers.host) : req.headers.host) || '').split(',')[0].trim().toLowerCase();
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const proto = isLocal ? 'http' : 'https';
  const selfOrigin = host ? `${proto}://${host}` : '';

  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const origin = normalizeOrigin(req.headers.origin || '');
  const referer = normalizeOrigin(req.headers.referer || '');
  const candidate = origin || referer;

  // Requisição direta sem Origin/Referer (ex.: fetch same-origin sem Referer por Referrer-Policy: no-referrer)
  if (!candidate) {
    return !secFetchSite || secFetchSite === 'same-origin' || secFetchSite === 'none';
  }

  const allowed = new Set();
  if (selfOrigin) allowed.add(selfOrigin);
  if (process.env.VERCEL_URL) allowed.add(`https://${String(process.env.VERCEL_URL).toLowerCase()}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowed.add(`https://${String(process.env.VERCEL_PROJECT_PRODUCTION_URL).toLowerCase()}`);
  }
  const extra = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => normalizeOrigin(s.trim()))
    .filter(Boolean);
  extra.forEach((o) => allowed.add(o));

  if (allowed.has(candidate)) return true;

  // Ambiente local de desenvolvimento
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(candidate)) {
    return isLocal;
  }

  return false;
}

function setSecurityHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Vary', 'Origin, Sec-Fetch-Site');
}

module.exports = function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  if (!isOriginAllowed(req)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'Forbidden origin' }));
    return;
  }

  const apiKey = String(process.env.FIREBASE_API_KEY || '').trim();
  const authDomain = String(process.env.FIREBASE_AUTH_DOMAIN || '').trim();
  const projectId = String(process.env.FIREBASE_PROJECT_ID || '').trim();
  const storageBucket = String(process.env.FIREBASE_STORAGE_BUCKET || '').trim();
  const messagingSenderId = String(process.env.FIREBASE_MESSAGING_SENDER_ID || '').trim();
  const appId = String(process.env.FIREBASE_APP_ID || '').trim();

  if (!apiKey || !projectId || !appId) {
    res.statusCode = 503;
    res.end(JSON.stringify({ configured: false, error: 'Firebase runtime environment not configured' }));
    return;
  }

  const appCheckSiteKey = String(process.env.FIREBASE_APPCHECK_SITE_KEY || '').trim();
  const appCheckProvider = String(process.env.FIREBASE_APPCHECK_PROVIDER || 'recaptcha-v3').trim().toLowerCase();
  // E-mail institucional público opcional para pré-preencher o acesso da equipe (NUNCA armazenar senha em env!)
  const unitLoginEmail = String(process.env.FIREBASE_UNIT_LOGIN_EMAIL || '').trim();

  res.statusCode = 200;
  res.end(JSON.stringify({
    configured: true,
    firebaseConfig: {
      apiKey,
      authDomain,
      projectId,
      storageBucket,
      messagingSenderId,
      appId
    },
    unitLoginEmail: unitLoginEmail || null,
    appCheck: appCheckSiteKey
      ? {
          siteKey: appCheckSiteKey,
          provider: appCheckProvider === 'recaptcha-enterprise' ? 'recaptcha-enterprise' : 'recaptcha-v3'
        }
      : null
  }));
};
