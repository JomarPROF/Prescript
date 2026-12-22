/**
 * Vercel Serverless Function — /api/ai-gemini
 * Proxy seguro server-side para a API do Google Gemini:
 * - Lê GEMINI_API_KEY exclusivamente de process.env (nunca no cliente)
 * - Valida Origin/Referer (anti-CSRF / anti-hotlink)
 * - Exige Firebase ID Token válido no cabeçalho Authorization: Bearer <token>
 * - Aplica limite de tamanho de payload e rate-limit por usuário/IP
 * - Mantém o prompt de sistema fixo no servidor (proteção contra sequestro de instruções)
 */

const MAX_BODY_BYTES = 16 * 1024;
const MAX_MESSAGE_CHARS = 2000;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 15;
const rateStore = new Map();

const SYSTEM_INSTRUCTION =
  'Você é a IA de suporte operacional do sistema clínico Prescript (CAPS). ' +
  'Responda apenas sobre uso do aplicativo, atalhos, fluxos de prescrição e organização. ' +
  'Nunca realize diagnóstico ou conduta médica autônoma. ' +
  'Responda em texto puro e conciso, sem tags HTML e sem código executável.';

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
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const proto = String(req.headers['x-forwarded-proto'] || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')).split(',')[0].trim();
  const selfOrigin = host ? `${proto}://${host}` : '';
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();

  const origin = normalizeOrigin(req.headers.origin || '');
  const referer = normalizeOrigin(req.headers.referer || '');
  const candidate = origin || referer;

  if (!candidate) {
    return !secFetchSite || secFetchSite === 'same-origin' || secFetchSite === 'none';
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
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(candidate)) {
    return host.startsWith('localhost') || host.startsWith('127.0.0.1');
  }
  return false;
}

function getClientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req.socket?.remoteAddress || 'unknown');
}

function checkRateLimit(bucketKey) {
  const now = Date.now();
  const entry = rateStore.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    rateStore.set(bucketKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    // Limpeza oportunista para evitar crescimento sem limite em instâncias quentes
    if (rateStore.size > 500) {
      for (const [k, v] of rateStore.entries()) {
        if (now > v.resetAt) rateStore.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body && typeof req.body === 'object') {
      resolve(req.body);
      return;
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        return;
      }
      try { resolve(JSON.parse(req.body || '{}')); } catch { reject(Object.assign(new Error('Invalid JSON'), { statusCode: 400 })); }
      return;
    }

    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw || '{}'));
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', () => reject(Object.assign(new Error('Read error'), { statusCode: 400 })));
  });
}

async function verifyFirebaseIdToken(idToken) {
  const firebaseApiKey = String(process.env.FIREBASE_API_KEY || '').trim();
  if (!firebaseApiKey || !idToken || idToken.length > 4096) return null;

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  );
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  const user = data && Array.isArray(data.users) ? data.users[0] : null;
  if (!user || !user.localId || user.disabled) return null;
  return { uid: String(user.localId) };
}

function setSecurityHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

module.exports = async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  if (!isOriginAllowed(req)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'Forbidden origin' }));
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const bearerMatch = authHeader.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  if (!bearerMatch) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'Autenticação obrigatória para usar o assistente de IA.' }));
    return;
  }

  const verifiedUser = await verifyFirebaseIdToken(bearerMatch[1]).catch(() => null);
  if (!verifiedUser) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'Sessão inválida ou expirada. Faça login novamente.' }));
    return;
  }

  const rl = checkRateLimit(`uid:${verifiedUser.uid}:${getClientIp(req)}`);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.statusCode = 429;
    res.end(JSON.stringify({ error: 'Limite temporário de solicitações atingido. Aguarde alguns segundos.' }));
    return;
  }

  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: 'Serviço de suporte inteligente temporariamente indisponível.' }));
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    res.statusCode = err.statusCode || 400;
    res.end(JSON.stringify({ error: 'Requisição inválida.' }));
    return;
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Mensagem vazia.' }));
    return;
  }
  if (message.length > MAX_MESSAGE_CHARS) {
    res.statusCode = 413;
    res.end(JSON.stringify({ error: `Mensagem muito longa (máximo ${MAX_MESSAGE_CHARS} caracteres).` }));
    return;
  }

  const model = String(process.env.GEMINI_MODEL || 'gemini-2.5-flash').replace(/[^a-zA-Z0-9._-]/g, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiKey
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${SYSTEM_INSTRUCTION}\n\nPergunta do usuário: ${message}` }]
          }
        ],
        generationConfig: {
          maxOutputTokens: 700,
          temperature: 0.35
        }
      })
    });

    if (!upstream.ok) {
      res.statusCode = 502;
      res.end(JSON.stringify({ error: 'Não foi possível obter resposta do assistente no momento.' }));
      return;
    }

    const data = await upstream.json().catch(() => null);
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof reply !== 'string' || !reply.trim()) {
      res.statusCode = 502;
      res.end(JSON.stringify({ error: 'Resposta vazia do assistente. Tente novamente.' }));
      return;
    }

    res.statusCode = 200;
    res.end(JSON.stringify({ text: reply.trim() }));
  } catch {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'Erro de comunicação com o serviço de suporte.' }));
  }
};
