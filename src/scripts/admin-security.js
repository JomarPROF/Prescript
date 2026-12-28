/**
 * ============================================================================
 * PRESCRIPT — GUARDA ADMINISTRATIVA CRIPTOGRAFADA (PBKDF2-HMAC-SHA256)
 * - ZERO senha em texto puro no código-fonte ou localStorage
 * - Derivação PBKDF2-HMAC-SHA256 (310.000 iterações, salt 128 bits, OWASP 2024+)
 * - Verificação primária no servidor (/api/admin/verify) + fallback WebCrypto offline
 * - Proteção contra força bruta (bloqueio temporário após 5 tentativas falhas)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const KDF_ITERATIONS = 310000;
  const KDF_SALT_HEX = '7265ee5885b3df9d459dca8de258e660';
  const KDF_HASH_HEX = '7df76e6a50de770a4917a1b180268f4aae01cb4c3416785eca24aa75c5431067';

  const MAX_ATTEMPTS = 5;
  const LOCKOUT_MS = 60000;
  const LOCK_STORAGE_KEY = 'prescript_admin_lock_v1';

  let failedAttempts = 0;
  let lockedUntil = 0;

  function loadLockState() {
    try {
      const raw = sessionStorage.getItem(LOCK_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.lockedUntil === 'number' && parsed.lockedUntil > Date.now()) {
        lockedUntil = parsed.lockedUntil;
      }
      if (parsed && typeof parsed.failedAttempts === 'number') {
        failedAttempts = Math.max(0, Math.min(MAX_ATTEMPTS, parsed.failedAttempts));
      }
    } catch (_) {}
  }

  function saveLockState() {
    try {
      if (lockedUntil <= Date.now() && failedAttempts === 0) {
        sessionStorage.removeItem(LOCK_STORAGE_KEY);
      } else {
        sessionStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify({ failedAttempts, lockedUntil }));
      }
    } catch (_) {}
  }

  loadLockState();

  function hexToBytes(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return out;
  }

  function constantTimeEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= (a[i] ^ b[i]);
    }
    return diff === 0;
  }

  async function verifyOfflineWebCrypto(candidate) {
    if (typeof candidate !== 'string' || !candidate) return false;
    if (!global.crypto || !global.crypto.subtle) return false;

    const enc = new TextEncoder();
    const keyMat = await global.crypto.subtle.importKey(
      'raw',
      enc.encode(candidate),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derived = await global.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: hexToBytes(KDF_SALT_HEX),
        iterations: KDF_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMat,
      256
    );
    const derivedBytes = new Uint8Array(derived);
    const expectedBytes = hexToBytes(KDF_HASH_HEX);
    return constantTimeEqual(derivedBytes, expectedBytes);
  }

  async function verifyViaServer(candidate) {
    if (typeof fetch !== 'function') return null;
    try {
      const headers = { 'Content-Type': 'application/json' };
      try {
        const token = await global.__prescriptFirestoreBridge?.getIdToken?.();
        if (token) headers['Authorization'] = `Bearer ${token}`;
      } catch (_) {}
      const resp = await fetch('/api/admin/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({ credential: String(candidate || '') }),
        cache: 'no-store'
      });
      if (resp.status === 404 || resp.status === 405) return null;
      const data = await resp.json().catch(() => null);
      if (!data) return null;
      if (resp.status === 429) {
        const sec = Math.max(1, Number(data.retryAfterSec) || 60);
        lockedUntil = Date.now() + sec * 1000;
        saveLockState();
        return { ok: false, locked: true, retryAfterSec: sec };
      }
      return {
        ok: Boolean(data.ok),
        locked: Boolean(data.locked),
        retryAfterSec: Number(data.retryAfterSec) || 0,
        attemptsLeft: typeof data.attemptsLeft === 'number' ? data.attemptsLeft : undefined
      };
    } catch (e) {
      return null;
    }
  }

  async function verifyPassword(candidate) {
    loadLockState();
    const now = Date.now();
    if (lockedUntil > now) {
      return { ok: false, locked: true, retryAfterSec: Math.ceil((lockedUntil - now) / 1000) };
    }

    const serverRes = await verifyViaServer(candidate);
    if (serverRes !== null) {
      if (serverRes.ok) {
        failedAttempts = 0;
        lockedUntil = 0;
      } else if (serverRes.locked) {
        lockedUntil = Date.now() + (serverRes.retryAfterSec || 60) * 1000;
      }
      saveLockState();
      return serverRes;
    }

    const ok = await verifyOfflineWebCrypto(candidate);
    if (ok) {
      failedAttempts = 0;
      lockedUntil = 0;
      saveLockState();
      return { ok: true };
    }

    failedAttempts += 1;
    if (failedAttempts >= MAX_ATTEMPTS) {
      failedAttempts = 0;
      lockedUntil = Date.now() + LOCKOUT_MS;
      saveLockState();
      return { ok: false, locked: true, retryAfterSec: Math.ceil(LOCKOUT_MS / 1000) };
    }
    saveLockState();
    return { ok: false, locked: false, attemptsLeft: MAX_ATTEMPTS - failedAttempts };
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function requireAuth(actionLabel, onAuthorized, opts) {
    const options = opts || {};
    const title = options.title || 'Autorização do Administrador';
    const desc = options.desc || 'Esta ação crítica exige a senha criptografada de proteção do sistema.';
    const confirmLabel = options.confirmLabel || 'Autorizar';

    const existing = document.getElementById('prescript-admin-gate');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'prescript-admin-gate';
    overlay.className = 'pag-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'pag-modal-title');

    overlay.innerHTML = `
      <div class="pag-card">
        <div class="pag-head">
          <div class="pag-icon-tile" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
          </div>
          <div class="pag-head-text">
            <span class="pag-badge">Proteção PBKDF2-SHA256</span>
            <h2 class="pag-title" id="pag-modal-title">${escHtml(title)}</h2>
            <p class="pag-desc">${escHtml(desc)}</p>
          </div>
        </div>

        <div class="pag-action-pill">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
          <span>${escHtml(actionLabel || 'Ação protegida do sistema')}</span>
        </div>

        <label class="pag-field-label" for="pag-pass-input">Senha administrativa</label>
        <div class="pag-input-wrap">
          <input type="password" id="pag-pass-input" class="pag-input" placeholder="Digite a senha de proteção…" autocomplete="off" spellcheck="false">
          <button type="button" class="pag-eye-btn" id="pag-eye-btn" aria-label="Mostrar ou ocultar senha" title="Mostrar/ocultar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
        </div>
        <div class="pag-error" id="pag-error-msg" role="alert"></div>

        <div class="pag-actions">
          <button type="button" class="pag-btn pag-btn-cancel" id="pag-cancel-btn">Cancelar</button>
          <button type="button" class="pag-btn pag-btn-confirm" id="pag-confirm-btn">${escHtml(confirmLabel)}</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));

    const input = overlay.querySelector('#pag-pass-input');
    const eyeBtn = overlay.querySelector('#pag-eye-btn');
    const errEl = overlay.querySelector('#pag-error-msg');
    const cancelBtn = overlay.querySelector('#pag-cancel-btn');
    const confirmBtn = overlay.querySelector('#pag-confirm-btn');

    let countdownTimer = null;
    let busy = false;

    const close = () => {
      if (countdownTimer) clearInterval(countdownTimer);
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.remove('is-open');
      setTimeout(() => { if (overlay.parentNode) overlay.remove(); }, 180);
    };

    const startLockCountdown = (seconds) => {
      if (countdownTimer) clearInterval(countdownTimer);
      let left = Math.max(1, seconds);
      confirmBtn.disabled = true;
      input.disabled = true;
      errEl.textContent = `Muitas tentativas incorretas. Aguarde ${left}s para tentar novamente.`;
      countdownTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(countdownTimer);
          countdownTimer = null;
          confirmBtn.disabled = false;
          input.disabled = false;
          errEl.textContent = '';
          input.focus();
        } else {
          errEl.textContent = `Muitas tentativas incorretas. Aguarde ${left}s para tentar novamente.`;
        }
      }, 1000);
    };

    const submit = async () => {
      if (busy) return;
      const val = input.value || '';
      if (!val) {
        errEl.textContent = 'Digite a senha administrativa.';
        input.classList.add('is-error');
        setTimeout(() => input.classList.remove('is-error'), 360);
        input.focus();
        return;
      }
      busy = true;
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Verificando…';
      errEl.textContent = '';

      try {
        const res = await verifyPassword(val);
        if (res.ok) {
          close();
          if (typeof onAuthorized === 'function') {
            setTimeout(() => onAuthorized(), 20);
          }
          return;
        }
        input.value = '';
        input.classList.add('is-error');
        setTimeout(() => input.classList.remove('is-error'), 360);
        if (res.locked) {
          startLockCountdown(res.retryAfterSec || 60);
        } else {
          const leftTxt = typeof res.attemptsLeft === 'number'
            ? ` (${res.attemptsLeft} ${res.attemptsLeft === 1 ? 'tentativa restante' : 'tentativas restantes'})`
            : '';
          errEl.textContent = `Senha administrativa incorreta.${leftTxt}`;
          input.focus();
        }
      } finally {
        busy = false;
        if (!countdownTimer) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = confirmLabel;
        }
      }
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        submit();
      }
    };

    eyeBtn.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      input.focus();
    });
    cancelBtn.addEventListener('click', close);
    confirmBtn.addEventListener('click', submit);
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay) close();
    });
    document.addEventListener('keydown', onKey, true);

    if (lockedUntil > Date.now()) {
      startLockCountdown(Math.ceil((lockedUntil - Date.now()) / 1000));
    } else {
      setTimeout(() => input.focus(), 60);
    }
  }

  const api = Object.freeze({
    verifyPassword,
    requireAuth
  });

  Object.defineProperty(global, 'PrescriptAdminGuard', {
    value: api,
    writable: false,
    configurable: false
  });
})(window);
