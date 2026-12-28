/**
 * Vercel Serverless Function — /api/unit-auth
 * Autenticação institucional da unidade protegida exclusivamente no servidor:
 * - Verifica credencial em tempo constante com PBKDF2-HMAC-SHA256 (310.000 iterações) + timingSafeEqual
 * - Nenhuma senha em texto puro armazenada no código-fonte ou enviada ao navegador
 * - Proteção contra CSRF/hotlink (Origin/Sec-Fetch-Site) e força bruta (rate-limit por IP)
 * - Emite Firebase Custom Token assinado via firebase-admin e garante provisão RBAC da unidade no Firestore
 */

const crypto = require('crypto');
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { inspectServiceAccountFromEnv } = require('./_service-account.js');

const ITERATIONS = 310000;
const MAX_BODY_BYTES = 1024;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60000;
const MAX_BUCKETS = 1000;
const ADMIN_APP_NAME = 'prescript-unit-auth';
const DEFAULT_SHARED_UID = 'unit_shared_caps3';
const DEFAULT_UNIT_ID = 'unit_caps3_joao_carlos';

// Hashes PBKDF2-HMAC-SHA256 (310.000 iterações, sal aleatório de 128 bits por credencial).
// Podem ser substituídos em produção via variável de ambiente UNIT_ACCESS_HASHES="saltHex:hashHex,..."
const DEFAULT_CREDENTIAL_SLOTS = Object.freeze([
  {
    saltHex: 'b712ac612a247d73f043ef7d97ad0cd6',
    hashHex: '412e3a8e11c0e61d3c6c32e820ba578ce4bab4dd569f997a3d9b547f2ad08435'
  },
  {
    saltHex: 'a278c44aa1033eb162ae2753a88c9d98',
    hashHex: '0a431aa3c011de1b4450c1be8631030a7095899d68b191a5f6af14570246d635'
  },
  {
    saltHex: '0af19bd29466325726d751b5b8871357',
    hashHex: '196b8cd429376a3eb8c8287228b3fc5a534a668c664fdf8df46a86fd7c342730'
  }
]);

const rateBuckets = new Map();
let cachedAdminServices = null;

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
  const hostHeader = String(
    (process.env.VERCEL ? (req.headers['x-forwarded-host'] || req.headers.host) : req.headers.host) || ''
  ).split(',')[0].trim().toLowerCase();
  const isLocal = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
  const proto = isLocal ? 'http' : 'https';
  const selfOrigin = hostHeader ? `${proto}://${hostHeader}` : '';

  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const origin = normalizeOrigin(req.headers.origin || '');
  const referer = normalizeOrigin(req.headers.referer || '');
  const candidate = origin || referer;
  if (!candidate) {
    return isLocal && (!secFetchSite || secFetchSite === 'same-origin' || secFetchSite === 'none');
  }

  const allowed = new Set();
  if (selfOrigin) allowed.add(selfOrigin);
  if (process.env.VERCEL_URL) allowed.add(`https://${String(process.env.VERCEL_URL).toLowerCase()}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowed.add(`https://${String(process.env.VERCEL_PROJECT_PRODUCTION_URL).toLowerCase()}`);
  }
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => normalizeOrigin(s.trim()))
    .filter(Boolean)
    .forEach((o) => allowed.add(o));

  if (allowed.has(candidate)) return true;
  if (isLocal && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(candidate)) return true;
  return false;
}

function getClientKey(req) {
  const sock = String(req.socket?.remoteAddress || 'local');
  if (process.env.VERCEL) {
    const fwd = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd || sock;
  }
  return sock;
}

function pruneBuckets(now) {
  if (rateBuckets.size <= MAX_BUCKETS) return;
  for (const [k, b] of rateBuckets) {
    if (!b || (b.lockedUntil <= now && now - (b.lastFailAt || 0) > LOCKOUT_MS)) {
      rateBuckets.delete(k);
    }
  }
  while (rateBuckets.size > MAX_BUCKETS) {
    const oldest = rateBuckets.keys().next().value;
    if (oldest === undefined) break;
    rateBuckets.delete(oldest);
  }
}

function getConfiguredSlots() {
  const envRaw = String(process.env.UNIT_ACCESS_HASHES || '').trim();
  if (envRaw) {
    const parsed = envRaw
      .split(',')
      .map((pair) => pair.trim())
      .filter(Boolean)
      .map((pair) => {
        const idx = pair.indexOf(':');
        if (idx <= 0) return null;
        const saltHex = pair.slice(0, idx).trim();
        const hashHex = pair.slice(idx + 1).trim();
        if (!/^[0-9a-f]{32,128}$/i.test(saltHex) || !/^[0-9a-f]{64}$/i.test(hashHex)) return null;
        return { saltHex, hashHex };
      })
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
  }
  return DEFAULT_CREDENTIAL_SLOTS;
}

function derivePbkdf2(candidate, salt) {
  return new Promise((resolve) => {
    crypto.pbkdf2(candidate, salt, ITERATIONS, 32, 'sha256', (err, derived) => {
      if (err || !derived || derived.length !== 32) return resolve(null);
      resolve(derived);
    });
  });
}

async function verifyUnitPasscode(candidate) {
  if (typeof candidate !== 'string' || !candidate || candidate.length > 128) return false;
  const slots = getConfiguredSlots();
  let matched = false;
  // Avalia todos os slots sem curto-circuito para mitigar vazamento por tempo de resposta
  for (const slot of slots) {
    const salt = Buffer.from(slot.saltHex, 'hex');
    const expected = Buffer.from(slot.hashHex, 'hex');
    if (salt.length < 16 || expected.length !== 32) continue;
    const derived = await derivePbkdf2(candidate, salt);
    if (derived && derived.length === expected.length && crypto.timingSafeEqual(derived, expected)) {
      matched = true;
    }
  }
  return matched;
}

function readJson(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return resolve(req.body);
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      try { return resolve(JSON.parse(String(req.body) || '{}')); } catch { return resolve({}); }
    }
    let raw = '';
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => {
      try { req.destroy(); } catch {}
      done({});
    }, 8000);

    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > MAX_BODY_BYTES) {
        try { req.destroy(); } catch {}
        done({});
      }
    });
    req.on('end', () => {
      try { done(JSON.parse(raw || '{}')); } catch { done({}); }
    });
    req.on('error', () => done({}));
    req.on('close', () => done({}));
  });
}

function parseServiceAccountFromEnv() {
  const res = inspectServiceAccountFromEnv(process.env);
  return res.ok ? res.serviceAccount : null;
}

function getAdminServices() {
  if (cachedAdminServices) return { ok: true, reason: 'ready', ...cachedAdminServices };
  const saCheck = inspectServiceAccountFromEnv(process.env);
  if (!saCheck.ok || !saCheck.serviceAccount) {
    return { ok: false, reason: saCheck.reason || 'missing_service_account', auth: null, db: null };
  }
  const sa = saCheck.serviceAccount;
  try {
    const existing = getApps().find((a) => a.name === ADMIN_APP_NAME);
    const app = existing || initializeApp({ credential: cert(sa), projectId: sa.projectId }, ADMIN_APP_NAME);
    cachedAdminServices = {
      auth: getAuth(app),
      db: getFirestore(app)
    };
    return { ok: true, reason: 'ready', ...cachedAdminServices };
  } catch (err) {
    console.error('[unit-auth] Falha ao inicializar firebase-admin:', err?.code || 'admin_init_error');
    return { ok: false, reason: 'admin_init_error', auth: null, db: null };
  }
}

async function mintUnitCustomToken() {
  const services = getAdminServices();
  if (!services.ok) {
    return { cloudConfigured: false, cloudReason: services.reason, customToken: null };
  }

  const sharedUid = String(process.env.FIREBASE_UNIT_SHARED_UID || DEFAULT_SHARED_UID).trim() || DEFAULT_SHARED_UID;
  const unitId = String(process.env.FIREBASE_UNIT_ID || DEFAULT_UNIT_ID).trim() || DEFAULT_UNIT_ID;

  // Garante provisão automática do documento RBAC da unidade para liberar leitura/escrita nas firestore.rules
  try {
    const userRef = services.db.collection('usuarios').doc(sharedUid);
    const snap = await userRef.get();
    if (!snap.exists) {
      await userRef.set({
        uid: sharedUid,
        nomeCompleto: 'Equipe CAPS III',
        crm: '',
        role: 'medico',
        unitId,
        ativo: true,
        isUnitSharedAccount: true,
        criadoEm: FieldValue.serverTimestamp(),
        atualizadoEm: FieldValue.serverTimestamp()
      });
    } else {
      const data = snap.data() || {};
      if (data.ativo !== true || data.unitId !== unitId || data.isUnitSharedAccount !== true) {
        await userRef.set({
          ativo: true,
          role: data.role || 'medico',
          unitId,
          isUnitSharedAccount: true,
          atualizadoEm: FieldValue.serverTimestamp()
        }, { merge: true });
      }
    }
  } catch (err) {
    const wrapped = new Error('Falha ao acessar Cloud Firestore pelo servidor.');
    wrapped.cloudReason = 'firestore_admin_error';
    wrapped.code = err?.code || 'firestore_admin_error';
    throw wrapped;
  }

  const customToken = await services.auth.createCustomToken(sharedUid, {
    unitId,
    role: 'medico',
    sharedUnit: true
  });

  return { cloudConfigured: true, cloudReason: 'ready', customToken, unitId };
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

async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  if (!isOriginAllowed(req)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ ok: false, error: 'Origem não autorizada' }));
    return;
  }

  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (ct && !ct.includes('application/json')) {
    res.statusCode = 415;
    res.end(JSON.stringify({ ok: false, error: 'Content-Type inválido' }));
    return;
  }

  const key = getClientKey(req);
  const now = Date.now();
  pruneBuckets(now);
  const bucket = rateBuckets.get(key) || { fails: 0, lockedUntil: 0, lastFailAt: 0 };

  if (bucket.lockedUntil > now) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, error: 'Muitas tentativas. Aguarde antes de tentar novamente.', retryAfterSec }));
    return;
  }

  const body = await readJson(req);
  const candidate = typeof body.password === 'string' ? body.password : '';
  const valid = await verifyUnitPasscode(candidate);

  if (!valid) {
    bucket.fails += 1;
    bucket.lastFailAt = now;
    if (bucket.fails >= MAX_ATTEMPTS) {
      bucket.lockedUntil = now + LOCKOUT_MS;
      bucket.fails = 0;
    }
    rateBuckets.set(key, bucket);
    res.statusCode = 401;
    res.end(JSON.stringify({ ok: false, error: 'Senha de acesso incorreta.' }));
    return;
  }

  rateBuckets.delete(key);

  try {
    const tokenRes = await mintUnitCustomToken();
    res.statusCode = 200;
    if (tokenRes.cloudConfigured && tokenRes.customToken) {
      res.end(JSON.stringify({
        ok: true,
        mode: 'custom_token',
        cloudConfigured: true,
        cloudReason: 'ready',
        customToken: tokenRes.customToken,
        unitId: tokenRes.unitId
      }));
    } else {
      res.end(JSON.stringify({
        ok: true,
        mode: 'local_verified',
        cloudConfigured: false,
        cloudReason: tokenRes.cloudReason || 'missing_service_account'
      }));
    }
  } catch (err) {
    const reason = err?.cloudReason || 'token_error';
    console.error('[unit-auth] Erro ao emitir token da unidade:', err?.code || reason);
    res.statusCode = 500;
    const msg = reason === 'firestore_admin_error'
      ? 'O servidor não conseguiu acessar o Cloud Firestore. Verifique se o banco Firestore foi criado e se a conta de serviço pertence ao mesmo projeto.'
      : 'Erro interno ao autenticar a unidade na nuvem.';
    res.end(JSON.stringify({ ok: false, cloudReason: reason, error: msg }));
  }
}

handler._verifyUnitPasscode = verifyUnitPasscode;
handler._inspectServiceAccountFromEnv = inspectServiceAccountFromEnv;
handler._resetRateLimits = () => {
  rateBuckets.clear();
  cachedAdminServices = null;
};

module.exports = handler;
