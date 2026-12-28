/**
 * ============================================================================
 * PRESCRIPT — NÚCLEO CENTRAL DE SANITIZAÇÃO XSS, VALIDAÇÃO DE URLs E HIGIENE
 * DE CONSOLE EM PRODUÇÃO (OWASP Top 10 / LGPD)
 * ============================================================================
 */
(function (global) {
  'use strict';

  const HTML_ESCAPE_MAP = Object.freeze({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '`': '&#96;'
  });

  const HTML_ESCAPE_RE = /[&<>"'`]/g;
  const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(HTML_ESCAPE_RE, (ch) => HTML_ESCAPE_MAP[ch]);
  }

  function escapeAttr(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(CONTROL_CHARS_RE, '')
      .replace(HTML_ESCAPE_RE, (ch) => HTML_ESCAPE_MAP[ch]);
  }

  function escapeWithBreaks(value) {
    return escapeHtml(value).replace(/\r\n|\r|\n/g, '<br>');
  }

  /**
   * Valida protocolos em URLs dinâmicas:
   * - Permite apenas caminhos relativos seguros, https: ou http:
   * - Opcionalmente permite blob: e data:image/(png|jpeg|jpg|webp|gif)
   * - Bloqueia estritamente javascript:, vbscript:, data:text/html e data:image/svg+xml
   */
  function safeUrl(rawUrl, opts) {
    const options = opts || {};
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.replace(CONTROL_CHARS_RE, '').trim();
    if (!trimmed) return '';

    // Bloqueia ofuscação por entidades HTML antes da validação de esquema
    if (/&#|&(?:colon|tab|newline);/i.test(trimmed)) {
      return '';
    }

    const lowered = trimmed.toLowerCase();
    if (lowered.startsWith('javascript:') || lowered.startsWith('vbscript:') || lowered.startsWith('file:')) {
      return '';
    }

    if (lowered.startsWith('data:')) {
      if (options.allowDataImage && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
        return trimmed;
      }
      return '';
    }

    if (lowered.startsWith('blob:')) {
      return options.allowBlob ? trimmed : '';
    }

    // Bloqueia protocol-relative (//evil.com) e variações com barra invertida (/\evil.com, \\evil.com)
    if (trimmed.startsWith('//') || trimmed.startsWith('\\') || trimmed.startsWith('/\\')) {
      return '';
    }

    // Caminho relativo seguro (sem esquema)
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return trimmed;
    }

    try {
      const parsed = new URL(trimmed, global.location ? global.location.origin : 'https://localhost');
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch {
      return '';
    }
    return '';
  }

  function setSafeText(el, text) {
    if (el && typeof el === 'object') {
      el.textContent = text === null || text === undefined ? '' : String(text);
    }
    return el;
  }

  function createSafeEl(tag, attrs, text) {
    const el = document.createElement(String(tag || 'div'));
    if (attrs && typeof attrs === 'object') {
      Object.keys(attrs).forEach((k) => {
        const key = String(k || '');
        if (!key || /^on/i.test(key)) return;
        const val = attrs[k];
        if (val === null || val === undefined || val === false) return;
        if (key === 'href' || key === 'src') {
          const clean = safeUrl(String(val), {
            allowDataImage: key === 'src',
            allowBlob: key === 'src'
          });
          if (clean) el.setAttribute(key, clean);
        } else if (key === 'className') {
          el.className = String(val);
        } else {
          el.setAttribute(key, val === true ? '' : String(val));
        }
      });
    }
    if (text !== null && text !== undefined) {
      el.textContent = String(text);
    }
    return el;
  }

  function isLocalDevHost() {
    try {
      const loc = global.location;
      if (!loc) return false;
      if (loc.protocol === 'file:') return false;
      const h = (loc.hostname || '').toLowerCase();
      return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
    } catch {
      return false;
    }
  }

  function redactSensitiveText(input) {
    return String(input || '')
      .replace(/AIza[0-9A-Za-z_-]{35}/g, '[REDACTED_KEY]')
      .replace(/\b(?:sk|gsk|ghp|github_pat)_[A-Za-z0-9_-]{16,}\b/gi, '[REDACTED_TOKEN]')
      .replace(/Bearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[REDACTED_CPF]')
      .replace(/\b[12789]\d{2}[\s.-]?\d{4}[\s.-]?\d{4}[\s.-]?\d{4}\b/g, '[REDACTED_CNS]')
      .replace(/(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}-\d{4}\b/g, '[REDACTED_PHONE]');
  }

  // Higiene de console em produção (fora de localhost): evita vazamento de PII/PHI/tokens no DevTools
  function installProductionConsoleGuard() {
    if (isLocalDevHost() || !global.console) return;
    const noop = function () {};
    try {
      global.console.log = noop;
      global.console.info = noop;
      global.console.debug = noop;
      global.console.dir = noop;
      global.console.table = noop;
      global.console.trace = noop;
      global.console.group = noop;
      global.console.groupCollapsed = noop;

      const origError = typeof global.console.error === 'function' ? global.console.error.bind(global.console) : noop;
      const origWarn = typeof global.console.warn === 'function' ? global.console.warn.bind(global.console) : noop;

      const sanitizeArg = (arg) => {
        if (typeof arg === 'string') return redactSensitiveText(arg);
        if (arg instanceof Error) return redactSensitiveText(`${arg.name}: ${arg.message}`);
        if (arg && typeof arg === 'object') return '[Objeto oculto em produção]';
        return arg;
      };

      global.console.error = function () {
        const cleanArgs = Array.prototype.slice.call(arguments, 0, 3).map(sanitizeArg);
        origError.apply(global.console, cleanArgs);
      };
      global.console.warn = function () {
        const cleanArgs = Array.prototype.slice.call(arguments, 0, 3).map(sanitizeArg);
        origWarn.apply(global.console, cleanArgs);
      };
    } catch {}
  }

  installProductionConsoleGuard();

  const api = Object.freeze({
    escapeHtml,
    escapeAttr,
    escapeWithBreaks,
    safeUrl,
    setSafeText,
    createSafeEl,
    isLocalDevHost,
    redactSensitiveText
  });

  try {
    Object.defineProperty(global, 'PrescriptSanitize', {
      value: api,
      writable: false,
      configurable: false,
      enumerable: true
    });
  } catch {
    global.PrescriptSanitize = api;
  }
})(window);
