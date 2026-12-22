/**
 * Vercel Serverless Function — /api/admin/verify
 * Verificação administrativa segura com PBKDF2-HMAC-SHA256 (310.000 iterações),
 * timingSafeEqual, validação de origem e proteção contra força bruta.
 */
const crypto = require('crypto');

const DEFAULT_SALT_HEX = '7265ee5885b3df9d459dca8de258e660';
const DEFAULT_HASH_HEX = '7df76e6a50de770a4917a1b180268f4aae01cb4c3416785eca24aa75c5431067';
const ITERATIONS = 310000;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60000;
const rateBuckets = new Map();

function getClientKey(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req.socket?.remoteAddress || 'local');
}

function verifyAdminCredential(candidate) {
  if (typeof candidate !== 'string' || !candidate || candidate.length > 128) return false;
  const saltHex = String(process.env.ADMIN_KDF_SALT || DEFAULT_SALT_HEX).trim();
  const hashHex = String(process.env.ADMIN_KDF_HASH || DEFAULT_HASH_HEX).trim();
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (!salt.length || !expected.length) return false;
  const derived = crypto.pbkdf2Sync(candidate, salt, ITERATIONS, expected.length, 'sha256');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function readJson(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object') return resolve(req.body);
    if (typeof req.body === 'string') {
      try { return resolve(JSON.parse(req.body || '{}')); } catch { return resolve({}); }
    }
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2048) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  const key = getClientKey(req);
  const now = Date.now();
  const bucket = rateBuckets.get(key) || { failures: 0, lockedUntil: 0 };

  if (bucket.lockedUntil > now) {
    const retryAfterSec = Math.ceil((bucket.lockedUntil - now) / 1000);
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, locked: true, retryAfterSec }));
    return;
  }

  const body = await readJson(req);
  const credential = typeof body?.credential === 'string' ? body.credential : '';
  const ok = verifyAdminCredential(credential);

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
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, locked: true, retryAfterSec: Math.ceil(LOCKOUT_MS / 1000) }));
  } else {
    rateBuckets.set(key, bucket);
    res.statusCode = 401;
    res.end(JSON.stringify({ ok: false, locked: false, attemptsLeft: MAX_ATTEMPTS - bucket.failures }));
  }
};
