/**
 * Helper privado compartilhado (/api/_service-account.js)
 * Interpreta com resiliência as credenciais da conta de serviço Firebase Admin
 * configuradas nas Environment Variables da Vercel (sem dependências externas e
 * sem jamais expor qualquer segredo em logs ou respostas HTTP).
 */

function stripWrappingQuotes(raw) {
  let s = String(raw || '').trim();
  while (
    s.length >= 2 &&
    ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function escapeLiteralNewlinesInJsonStrings(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        inString = false;
        out += ch;
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        // ignora CR dentro de string JSON colada no Windows/Vercel
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

function tryParseServiceAccountJson(rawInput) {
  const candidates = [];
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  candidates.push(trimmed);
  const unwrapped = stripWrappingQuotes(trimmed);
  if (unwrapped && unwrapped !== trimmed) candidates.push(unwrapped);

  // Tenta também decodificação Base64 quando o valor não começa com '{'
  for (const base of [trimmed, unwrapped]) {
    if (base && !base.startsWith('{') && /^[A-Za-z0-9+/=\s_-]+$/.test(base) && base.length >= 40) {
      try {
        const decoded = Buffer.from(base.replace(/\s+/g, ''), 'base64').toString('utf8').trim();
        if (decoded.startsWith('{')) candidates.push(decoded);
      } catch {}
    }
  }

  for (const cand of candidates) {
    const attempts = [cand, escapeLiteralNewlinesInJsonStrings(cand)];
    for (const text of attempts) {
      try {
        let parsed = JSON.parse(text);
        // Caso o JSON tenha sido serializado duas vezes ("\"{...}\"")
        if (typeof parsed === 'string') {
          parsed = JSON.parse(escapeLiteralNewlinesInJsonStrings(parsed.trim()));
        }
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch {}
    }
  }
  return null;
}

function normalizePrivateKey(rawKey) {
  const cleaned = stripWrappingQuotes(rawKey)
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!cleaned || !/BEGIN [A-Z ]*PRIVATE KEY/.test(cleaned) || !/END [A-Z ]*PRIVATE KEY/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

/**
 * Inspeciona as Environment Variables da conta de serviço do Firebase Admin.
 * Retorna:
 *   - { ok: true,  reason: 'ready',                   serviceAccount: { projectId, clientEmail, privateKey } }
 *   - { ok: false, reason: 'missing_service_account', serviceAccount: null }
 *   - { ok: false, reason: 'invalid_service_account', serviceAccount: null }
 */
function inspectServiceAccountFromEnv(env = process.env) {
  const rawJson = String(env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    const obj = tryParseServiceAccountJson(rawJson);
    const projectId = String(obj?.project_id || obj?.projectId || '').trim();
    const clientEmail = String(obj?.client_email || obj?.clientEmail || '').trim();
    const privateKey = normalizePrivateKey(obj?.private_key || obj?.privateKey || '');
    if (projectId && clientEmail && privateKey) {
      return {
        ok: true,
        reason: 'ready',
        serviceAccount: { projectId, clientEmail, privateKey }
      };
    }
    return { ok: false, reason: 'invalid_service_account', serviceAccount: null };
  }

  const projectId = stripWrappingQuotes(env.FIREBASE_PROJECT_ID || '');
  const clientEmail = stripWrappingQuotes(env.FIREBASE_CLIENT_EMAIL || '');
  const rawPrivateKey = String(env.FIREBASE_PRIVATE_KEY || '').trim();
  if (clientEmail || rawPrivateKey) {
    const privateKey = normalizePrivateKey(rawPrivateKey);
    if (projectId && clientEmail && privateKey) {
      return {
        ok: true,
        reason: 'ready',
        serviceAccount: { projectId, clientEmail, privateKey }
      };
    }
    return { ok: false, reason: 'invalid_service_account', serviceAccount: null };
  }

  return { ok: false, reason: 'missing_service_account', serviceAccount: null };
}

module.exports = {
  inspectServiceAccountFromEnv,
  stripWrappingQuotes,
  normalizePrivateKey
};
