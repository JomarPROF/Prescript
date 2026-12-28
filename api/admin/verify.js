/**
 * Vercel Serverless Function — /api/admin/verify
 * Verificação administrativa segura com PBKDF2-HMAC-SHA256 assíncrono (310.000 iterações),
 * timingSafeEqual, validação de origem/Content-Type e proteção contra força bruta.
 */
const crypto = require('crypto');

const DEFAULT_SALT_HEX = '7265ee5885b3df9d459dca8de258e660';
const DEFAULT_HASH_HEX = '7df76e6a50de770a4917a1b180268f4aae01cb4c3416785eca24aa75c5431067';
const ITERATIONS = 310000;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60000;
const MAX_BUCKETS = 1000;
const rateBuckets = new Map();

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
  const hostHeader = String((process.env.VERCEL ? (req.headers['x-forwarded-host'] || req.headers.host) : req.headers.host) || '').split(',')[0].trim().toLowerCase();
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

function verifyAdminCredential(candidate) {
  return new Promise((resolve) => {
    if (typeof candidate !== 'string' || !candidate || candidate.length > 128) return resolve(false);
    const saltHex = String(process.env.ADMIN_KDF_SALT || DEFAULT_SALT_HEX).trim();
    const hashHex = String(process.env.ADMIN_KDF_HASH || DEFAULT_HASH_HEX).trim();
    if (!/^[0-9a-f]{32,128}$/i.test(saltHex) || !/^[0-9a-f]{64}$/i.test(hashHex)) return resolve(false);
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (salt.length < 16 || expected.length !== 32) return resolve(false);

    crypto.pbkdf2(candidate, salt, ITERATIONS, expected.length, 'sha256', (err, derived) => {
      if (err || !derived || derived.length !== expected.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derived, expected));
    });
  });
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
      if (raw.length > 2048) {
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

function pruneBuckets(now) {
  if (rateBuckets.size <= MAX_BUCKETS) return;
  for (const [k, v] of rateBuckets.entries()) {
    if (v.lockedUntil <= now && v.failures === 0) rateBuckets.delete(k);
    if (rateBuckets.size <= MAX_BUCKETS / 2) break;
  }
  if (rateBuckets.size > MAX_BUCKETS) rateBuckets.clear();
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  if (!isOriginAllowed(req)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ ok: false, error: 'Forbidden origin' }));
    return;
  }

  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (ct && !ct.includes('application/json')) {
    res.statusCode = 415;
    res.end(JSON.stringify({ ok: false, error: 'Unsupported media type' }));
    return;
  }

  const key = getClientKey(req);
  const now = Date.now();
  pruneBuckets(now);
  const bucket = rateBuckets.get(key) || { failures: 0, lockedUntil: 0 };

  if (bucket.lockedUntil > now) {
    const retryAfterSec = Math.ceil((bucket.lockedUntil - now) / 1000);
    res.setHeader('Retry-After', String(retryAfterSec));
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, locked: true, retryAfterSec }));
    return;
  }

  const body = await readJson(req);
  const credential = typeof body?.credential === 'string' ? body.credential : '';
  const ok = await verifyAdminCredential(credential);

  if (ok) {
    rateBuckets.delete(key);
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  bucket.failures += 1;
  if (bucket.failures >= MAX_ATTEMPTS) {
    bucket.failures = 0;
    bucket.lockedUntil = Date.now() + LOCKOUT_MS;
    rateBuckets.set(key, bucket);
    res.setHeader('Retry-After', String(Math.ceil(LOCKOUT_MS / 1000)));
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, locked: true, retryAfterSec: Math.ceil(LOCKOUT_MS / 1000) }));
  } else {
    rateBuckets.set(key, bucket);
    res.statusCode = 401;
    res.end(JSON.stringify({ ok: false, locked: false, attemptsLeft: MAX_ATTEMPTS - bucket.failures }));
  }
};
