/* ==========================================================================
   PRONTUÁRIO INTEGRADO — TELA SUBSTITUTIVA NO PAINEL ESQUERDO (LIQUID GLASS)
   Substitui definitivamente a antiga gaveta lateral (#prontuario-drawer)
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     AJUSTES (constantes configuráveis no topo)
     ------------------------------------------------------------------------ */
  const PAGINA_PACIENTES = 50;
  const DEBOUNCE_BUSCA_MS = 150;
  const DURACAO_TROCA_MS = 280;
  const DURACAO_CARREGAR_MS = 900;
  const TEMPO_DESFAZER_MS = 6000;
  const MASCARAR_CNS = true;
  const INATIVIDADE_MIN = 5;
  const MODO_CARREGAR_PADRAO = 'substituir';
  const VIRTUALIZAR_ACIMA_DE = 100;

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #3f8cff, #2563eb)',
    'linear-gradient(135deg, #38a3f5, #2478d8)',
    'linear-gradient(135deg, #4a7dff, #2c4fd0)',
    'linear-gradient(135deg, #2f9ae0, #1f6fb8)',
    'linear-gradient(135deg, #5a8bff, #3a5fd9)'
  ];

  const MONTHS_PT = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];

  const PINNED_STORAGE_KEY = 'prescript_pinned_patients_v1';
  const AUDIT_STORAGE_KEY = 'prescript_audit_deletions_v1';

  /* ------------------------------------------------------------------------
     ÍCONES SVG DE TRAÇO UNIFORME (stroke-width 1.6, zero emojis)
     ------------------------------------------------------------------------ */
  const ICO = {
    arrowLeft: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
    chevronRight: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>',
    chevronDown: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    sort: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="14" y2="12"/><line x1="4" y1="18" x2="9" y2="18"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    pin: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    pinDiag: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3l5 5-3 3-1 5-3 3-5-5-6 6-1-1 6-6-5-5 3-3 5-1 3-3z"/></svg>',
    pinDiagFilled: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3l5 5-3 3-1 5-3 3-5-5-6 6-1-1 6-6-5-5 3-3 5-1 3-3z"/></svg>',
    star: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    starFilled: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    doc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    load: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    print: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    history: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
    shield: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    alert: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    warnTriangle: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    repeat: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
  };

  /* ------------------------------------------------------------------------
     UTILITÁRIOS PUROS (sem logar nomes de pacientes — LGPD)
     ------------------------------------------------------------------------ */
  function escapeHtml(str) {
    if (window.PrescriptSanitize && typeof window.PrescriptSanitize.escapeHtml === 'function') {
      return window.PrescriptSanitize.escapeHtml(str);
    }
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  function normalizeText(str) {
    if (!str) return '';
    return String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function hashName(name) {
    const s = normalizeText(name);
    let h = 5381;
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) + h) ^ s.charCodeAt(i);
    }
    return Math.abs(h);
  }

  function getAvatarGradient(name) {
    return AVATAR_GRADIENTS[hashName(name) % AVATAR_GRADIENTS.length];
  }

  function getInitials(name) {
    if (!name) return '?';
    const parts = String(name).trim().split(/\s+/)
      .map((w) => w.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9]+$/g, ''))
      .filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function toTitleCase(name) {
    if (!name) return '';
    const minor = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'em']);
    return String(name)
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((w, idx) => {
        if (idx > 0 && minor.has(w)) return w;
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }

  function formatMedSentenceCase(med) {
    if (!med) return '';
    let s = String(med).trim().replace(/\s+/g, ' ');
    // Converte para sentence case preservando números, unidades em minúscula e siglas clínicas
    const lower = s.toLowerCase();
    let out = lower.charAt(0).toUpperCase() + lower.slice(1);
    out = out
      .replace(/\b(\d+(?:[.,]\d+)?)\s*(mg\/ml|mcg\/ml|mg\/5ml|mg|mcg|g|ml|ui|u|%)\b/gi, (_, num, unit) => `${num} ${unit.toLowerCase().replace('ml', 'mL')}`)
      .replace(/\b(sos|vo|im|ev|iv|sl|xr|cr|sr|la|er|lp)\b/gi, (m) => m.toUpperCase());
    return out;
  }

  function stripUsoPrefix(poso) {
    const clean = String(poso || '').trim().replace(/^\s*uso\s*:\s*/i, '').trim();
    if (!clean) return '';
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function hasExplicitTime(dStr, isoStr) {
    const s1 = typeof dStr === 'string' ? dStr.trim() : '';
    const s2 = typeof isoStr === 'string' ? isoStr.trim() : '';
    if (/\d{1,2}:\d{2}/.test(s1)) return true;
    if (/T\d{2}:\d{2}/.test(s2)) return true;
    return false;
  }

  function formatCompactDateTime(date, withTime = true) {
    if (!date || isNaN(date.getTime())) return 'Data não registrada';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    if (!withTime) return `${d}/${m}/${y}`;
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${d}/${m}/${y} · ${hh}:${mm}`;
  }

  function formatPrescriberDisplay(rawDoctor, fallbackProfile) {
    const raw = String(rawDoctor || '').trim().replace(/\s+/g, ' ');
    const minor = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

    const resolveFromProfiles = (nameWithoutPrefix) => {
      const profiles = Array.isArray(window.App?.profiles) ? window.App.profiles : [];
      const target = normalizeText(nameWithoutPrefix);
      if (!target) return null;
      const matches = profiles.filter((pr) => {
        const pn = normalizeText(String(pr?.name || '').replace(/^(dr\.?|dra\.?|dr\(a\)\.?)\s+/i, ''));
        return pn && (pn === target || pn.startsWith(`${target} `) || target.startsWith(`${pn} `));
      });
      if (matches.length === 1) return { profile: matches[0], unique: true };
      const exact = matches.find((pr) => {
        const pn = normalizeText(String(pr?.name || '').replace(/^(dr\.?|dra\.?|dr\(a\)\.?)\s+/i, ''));
        return pn === target;
      });
      if (exact) return { profile: exact, unique: true };
      return matches.length > 0 ? { profile: matches[0], unique: false } : null;
    };

    const pickShort = (str) => {
      const titled = toTitleCase(str);
      const parts = titled.split(' ').filter(Boolean);
      if (parts.length <= 2) return titled;
      let last = parts[parts.length - 1];
      for (let i = parts.length - 1; i >= 1; i--) {
        if (!minor.has(parts[i].toLowerCase())) {
          last = parts[i];
          break;
        }
      }
      return `${parts[0]} ${last}`;
    };

    let source = raw;
    let explicitPrefix = '';
    if (!source && fallbackProfile && fallbackProfile.name) {
      source = String(fallbackProfile.name).trim();
      if (fallbackProfile.titlePrefix) explicitPrefix = String(fallbackProfile.titlePrefix).trim();
    }
    if (!source) return 'Corpo clínico';

    const prefMatch = source.match(/^(dra\.?|dr\.?|dr\(a\)\.?)\s+(.+)$/i);
    let cleanBody = source;
    if (prefMatch) {
      const pLow = prefMatch[1].toLowerCase();
      if (pLow.startsWith('dra')) explicitPrefix = 'Dra.';
      else if (pLow === 'dr' || pLow === 'dr.') explicitPrefix = 'Dr.';
      cleanBody = prefMatch[2].trim();
    }

    const matchInfo = resolveFromProfiles(cleanBody);
    const matchedProfile = matchInfo ? matchInfo.profile : null;
    if (matchedProfile) {
      if (!explicitPrefix) {
        if (matchedProfile.titlePrefix) {
          explicitPrefix = String(matchedProfile.titlePrefix).trim();
        } else if (/^dra\.?\s+/i.test(String(matchedProfile.name || ''))) {
          explicitPrefix = 'Dra.';
        } else if (/^dr\.?\s+/i.test(String(matchedProfile.name || ''))) {
          explicitPrefix = 'Dr.';
        }
      }
      const cleanTokens = cleanBody.split(/\s+/).filter(Boolean);
      const profileClean = String(matchedProfile.name || '').replace(/^(dr\.?|dra\.?|dr\(a\)\.?)\s+/i, '').trim();
      if (cleanTokens.length === 1 && matchInfo.unique && profileClean) {
        cleanBody = profileClean;
      }
    }

    const shortBody = pickShort(cleanBody);
    return explicitPrefix ? `${explicitPrefix} ${shortBody}` : shortBody;
  }

  function computePatientAge(birthDateStr) {
    if (!birthDateStr) return null;
    const d = parseRecordDate(String(birthDateStr), String(birthDateStr));
    if (!d) return null;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const mDiff = now.getMonth() - d.getMonth();
    if (mDiff < 0 || (mDiff === 0 && now.getDate() < d.getDate())) age--;
    if (!Number.isFinite(age) || age < 0 || age > 125) return null;
    return age;
  }

  function getPatientRtHouse(patient) {
    if (!patient) return '';
    try {
      const rt = window.PrescriptRT;
      if (!rt || typeof rt.getActiveResidents !== 'function') return '';
      const residents = rt.getActiveResidents();
      if (!Array.isArray(residents) || residents.length === 0) return '';
      const normName = patient.normalizedName || normalizeText(patient.displayName || patient.name);
      const match = residents.find((r) => {
        if (!r) return false;
        const rk = normalizeText(r.pacienteKey || r.nome || '');
        return rk && rk === normName;
      });
      return match && match.casa ? String(match.casa).trim() : '';
    } catch (_) {
      return '';
    }
  }

  const C1_PSYCH_KEYWORDS = [
    'QUETIAPINA', 'OLANZAPINA', 'RISPERIDONA', 'CLOZAPINA', 'HALOPERIDOL', 'CLORPROMAZINA',
    'LEVOMEPROMAZINA', 'ARIPIPRAZOL', 'ZUCLOPENTIXOL', 'PALIPERIDONA', 'AMISSULPRIDA',
    'LITIO', 'CARBOLITIUM', 'VALPROATO', 'DIVALPROATO', 'ACIDO VALPROICO', 'DEPAKENE', 'DEPAKOTE',
    'CARBAMAZEPINA', 'OXCARBAZEPINA', 'LAMOTRIGINA', 'TOPIRAMATO', 'FENOBARBITAL', 'FENITOINA',
    'PREGABALINA', 'GABAPENTINA', 'FLUOXETINA', 'SERTRALINA', 'ESCITALOPRAM', 'CITALOPRAM',
    'PAROXETINA', 'VENLAFAXINA', 'DESVENLAFAXINA', 'DULOXETINA', 'MIRTAZAPINA', 'TRAZODONA',
    'BUPROPIONA', 'AMITRIPTILINA', 'NORTRIPTILINA', 'CLOMIPRAMINA', 'IMIPRAMINA', 'BIPERIDENO',
    'DECANOATO', 'LURASIDONA', 'ZIPRASIDONA', 'AGOMELATINA', 'VORTIOXETINA', 'FLUVOXAMINA'
  ];

  function classifyMedControlBadge(itemOrName) {
    if (!itemOrName) return null;
    // 1. Classificador canônico de Notificações A (Amarela) e B/B2 (Azul) — Portaria 344/98
    let notif = null;
    if (typeof window.classificarNotificacaoReceita === 'function') {
      notif = window.classificarNotificacaoReceita(itemOrName);
    } else if (window.App && typeof window.App.classifyControlledNotification === 'function') {
      notif = window.App.classifyControlledNotification(itemOrName);
    }
    if (notif && notif.tipo === 'A') {
      return { code: 'A', cls: 'is-ctrl-a', title: 'Portaria 344/98 · Lista A (Notificação Amarela)' };
    }
    if (notif && notif.tipo === 'B') {
      const code = notif.tipoLista === 'B2' ? 'B2' : 'B1';
      return { code, cls: 'is-ctrl-b', title: `Portaria 344/98 · Lista ${code} (Notificação Azul)` };
    }

    const rawName = typeof itemOrName === 'object' ? (itemOrName.med || itemOrName.nome || '') : String(itemOrName);
    const normUp = normalizeText(rawName).toUpperCase();
    if (!normUp) return null;

    // 2. Consulta base local do Manual de Medicamentos quando carregada
    const subs = window.PrescriptManual?.dataset?.substancias;
    if (Array.isArray(subs) && subs.length > 0) {
      const found = subs.find((s) => s?.nome && normUp.includes(normalizeText(s.nome).toUpperCase()));
      const lista = found?.flags?.controladoLista ? String(found.flags.controladoLista).trim().toUpperCase() : '';
      if (/^A/.test(lista)) return { code: 'A', cls: 'is-ctrl-a', title: `Portaria 344/98 · Lista ${lista}` };
      if (/^B2/.test(lista)) return { code: 'B2', cls: 'is-ctrl-b', title: `Portaria 344/98 · Lista ${lista}` };
      if (/^B/.test(lista)) return { code: 'B1', cls: 'is-ctrl-b', title: `Portaria 344/98 · Lista ${lista}` };
      if (/^C1/.test(lista)) return { code: 'C1', cls: 'is-ctrl-c1', title: 'Portaria 344/98 · Lista C1 (Controle Especial)' };
    }

    // 3. Fallback determinístico para psicotrópicos de Lista C1 (Receita de Controle Especial)
    if (C1_PSYCH_KEYWORDS.some((kw) => normUp.includes(kw))) {
      return { code: 'C1', cls: 'is-ctrl-c1', title: 'Portaria 344/98 · Lista C1 (Controle Especial)' };
    }
    return null;
  }

  function hasControlledMedication(items) {
    if (!Array.isArray(items) || items.length === 0) return false;
    return items.some((it) => Boolean(classifyMedControlBadge(it)));
  }

  function makeValidLocalDate(year, month, day, hours = 12, minutes = 0) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
    if (isNaN(d.getTime())) return null;
    if (d.getFullYear() !== year || d.getMonth() !== (month - 1) || d.getDate() !== day) return null;
    return d;
  }

  function parseRecordDate(dStr, isoStr) {
    // Bug #24: valida datas civis sem rollover (ex.: 31/02 -> null) e sem deslocamento UTC em ISO sem hora
    if (isoStr) {
      const isoClean = String(isoStr).trim();
      const isoDateOnly = isoClean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (isoDateOnly) {
        return makeValidLocalDate(parseInt(isoDateOnly[1], 10), parseInt(isoDateOnly[2], 10), parseInt(isoDateOnly[3], 10), 12, 0);
      }
      const d = new Date(isoClean);
      if (!isNaN(d.getTime())) return d;
    }
    if (!dStr) return null;
    const clean = String(dStr).trim();
    const br = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[^\d]+(\d{1,2}):(\d{1,2}))?/);
    if (br) {
      return makeValidLocalDate(
        parseInt(br[3], 10),
        parseInt(br[2], 10),
        parseInt(br[1], 10),
        br[4] ? parseInt(br[4], 10) : 12,
        br[5] ? parseInt(br[5], 10) : 0
      );
    }
    const isoRaw = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoRaw) {
      return makeValidLocalDate(parseInt(isoRaw[1], 10), parseInt(isoRaw[2], 10), parseInt(isoRaw[3], 10), 12, 0);
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(clean)) {
      const parsed = new Date(clean);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  }

  function formatShortDate(date) {
    if (!date || isNaN(date.getTime())) return '—';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
  }

  function formatDayMonth(date) {
    if (!date || isNaN(date.getTime())) return '';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}`;
  }

  function formatLongDateTime(date) {
    if (!date || isNaN(date.getTime())) return 'Data não registrada';
    const day = date.getDate();
    const month = MONTHS_PT[date.getMonth()];
    const year = date.getFullYear();
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${day} de ${month} de ${year}, ${hh}:${mm}`;
  }

  function formatLongDateOnly(date) {
    if (!date || isNaN(date.getTime())) return 'histórico';
    return `${date.getDate()} de ${MONTHS_PT[date.getMonth()]}`;
  }

  function getRelativeDateChip(date) {
    if (!date || isNaN(date.getTime())) return '';
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diffDays = Math.floor((startToday - startTarget) / 86400000);
    if (diffDays <= 0) return 'Hoje';
    if (diffDays === 1) return 'Ontem';
    if (diffDays < 7) return `${diffDays}d`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} sem`;
    return formatDayMonth(date);
  }

  function getPeriodBucket(date) {
    if (!date || isNaN(date.getTime())) return 'Anteriores';
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diffDays = Math.floor((startToday - startTarget) / 86400000);
    if (diffDays <= 0) return 'Hoje';
    if (diffDays <= 7) return 'Esta semana';
    return 'Anteriores';
  }

  function maskCns(raw, masked) {
    if (!raw) return 'Não informado';
    const digits = String(raw).replace(/\D/g, '');
    if (digits.length < 4) return masked ? '••••' : raw;
    if (!masked) {
      if (digits.length === 15) {
        return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7, 11)} ${digits.slice(11)}`;
      }
      if (digits.length === 11) {
        return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
      }
      return raw;
    }
    if (digits.length >= 11) {
      return `${digits.slice(0, 3)} ${digits.slice(3, 7)} •••• ${digits.slice(-4)}`;
    }
    return `•••• ${digits.slice(-4)}`;
  }

  function highlightMatch(text, query) {
    const safe = escapeHtml(text);
    const normQ = normalizeText(query);
    if (!normQ) return safe;
    const rawStr = String(text || '');
    const normStr = normalizeText(rawStr);
    const idx = normStr.indexOf(normQ);
    if (idx === -1) return safe;
    const before = escapeHtml(rawStr.slice(0, idx));
    const match = escapeHtml(rawStr.slice(idx, idx + normQ.length));
    const after = escapeHtml(rawStr.slice(idx + normQ.length));
    return `${before}<mark class="pront-mark">${match}</mark>${after}`;
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ------------------------------------------------------------------------
     CONTROLADOR PRINCIPAL: ProntuarioPanel
     ------------------------------------------------------------------------ */
  const ProntuarioPanel = {
    // Constantes expostas para auditoria e testes
    CONFIG: {
      PAGINA_PACIENTES,
      DEBOUNCE_BUSCA_MS,
      DURACAO_TROCA_MS,
      DURACAO_CARREGAR_MS,
      TEMPO_DESFAZER_MS,
      MASCARAR_CNS,
      INATIVIDADE_MIN,
      MODO_CARREGAR_PADRAO,
      VIRTUALIZAR_ACIMA_DE
    },

    activeView: 'prescricao',      // 'prescricao' | 'prontuario'
    subView: 'patients',           // 'patients' | 'detail'
    searchQuery: '',
    filterChip: 'todos',           // 'todos' | 'hoje' | '7d' | '30d' | 'fixados'
    sortBy: 'recentes',            // 'recentes' | 'nome' | 'receitas'
    visibleLimit: PAGINA_PACIENTES,
    selectedPatientId: null,
    focusedPatientIndex: 0,
    selectedRecipeId: null,
    selectedLmeId: null,
    expandedRecipeIds: new Set(),
    detailPeriodFilter: 'todos',   // 'todos' | '30d' | '90d' | 'ano'
    detailTypeFilter: 'tudo',      // 'tudo' | 'receitas' | 'lme' | 'controladas'
    detailMedQuery: '',
    inlineConfirmRecipeId: null,   // { id, type: 'load' | 'delete', mode: 'load' | 'duplicate' }
    openMoreMenuRecipeId: null,
    cnsRevealed: false,
    cnsRemaskTimer: null,
    isLoading: false,
    hasLoadError: false,
    inactivityMinutes: INATIVIDADE_MIN,
    inactivityTimer: null,
    isPrivacyLocked: false,

    // Índices em memória
    patientsCache: [],
    filteredPatients: [],
    flatRenderRows: [],
    pinnedSet: new Set(),
    rowMemo: new Map(),

    // Estado de vínculo de receita carregada & snapshot para Desfazer
    loadedHistoryMeta: null,       // { dateStr, patientName, recipeId }
    undoSnapshot: null,
    toastTimer: null,

    // Snapshot da prescrição ativa durante pré-visualização A4 somente leitura
    savedLivePrescription: null,
    isRenderingHistoryA4: false,

    // Debounce timers
    searchTimer: null,
    scrollHideTimer: null,
    detailScrollTimer: null,
    _initialized: false,

    init() {
      if (this._initialized) return;
      this._initialized = true;

      this.loadPinnedFromStorage();
      this.purgeLegacyDrawer();
      this.mountPanelDOM();
      this.mountPreviewOverlays();
      this.patchAppIntegration();
      this.bindGlobalEvents();
      this.bindInactivityWatcher();
      this.updateOfflineChip();
      this.rebuildIndex();
      this.initPrescriptionLiquidGlass();
      this.syncPrescriptionStateUI();
    },

    initPrescriptionLiquidGlass() {
      // 1. Detecta suporte Chromium a backdrop-filter com SVG <filter id="liquid">
      try {
        const isChromium = !!window.chrome || /Chrome|Chromium|Edg\//.test(navigator.userAgent);
        const svgBackdropSupported = isChromium &&
          typeof CSS !== 'undefined' &&
          typeof CSS.supports === 'function' &&
          CSS.supports('backdrop-filter', 'url(#liquid) blur(1px)');
        document.documentElement.classList.toggle('supports-svg-backdrop', !!svgBackdropSupported);
      } catch (e) {}

      // 2. Controle segmentado Lote / Frações / Data: cada botão possui estado ativo independente em CSS puro
      // (remove slider compartilhado que falhava com width:0 antes do login e reiniciava animações ao combinar opções)
      const seg = document.getElementById('pro-mode-segmented') || document.querySelector('#section-prescription-main .pro-segmented');
      if (seg) {
        seg.classList.remove('has-single-active', 'has-slider');
      }
      this._updateModeSlider = () => {};

      // 3. Scrollbar fina (aparece só ao rolar) + máscara de fade topo/base em #ui-items-list
      const uiList = document.getElementById('ui-items-list');
      if (uiList && !uiList.dataset.lgScrollBound) {
        uiList.dataset.lgScrollBound = '1';
        let hideTimer = null;
        uiList.addEventListener('scroll', () => {
          uiList.classList.add('is-scrolling');
          uiList.classList.toggle('has-top-scroll', uiList.scrollTop > 4);
          clearTimeout(hideTimer);
          hideTimer = setTimeout(() => uiList.classList.remove('is-scrolling'), 750);
        }, { passive: true });
      }
    },

    /* ----------------------------------------------------------------------
       1. REMOÇÃO DEFINITIVA DA ANTIGA GAVETA LATERAL (#prontuario-drawer)
       ---------------------------------------------------------------------- */
    purgeLegacyDrawer() {
      const legacy = document.getElementById('prontuario-drawer');
      if (legacy) {
        // Preserva o input de importação se estiver dentro da gaveta antiga
        const importInput = legacy.querySelector('#import-input');
        if (importInput && !document.querySelector('#app-interface > #import-input')) {
          const appInterface = document.getElementById('app-interface');
          if (appInterface) appInterface.appendChild(importInput);
        }
        legacy.remove();
      }
      if (window.App && window.App.DOM) {
        window.App.DOM.drawer = null;
      }
    },

    /* ----------------------------------------------------------------------
       2. MONTAGEM DO HTML INTEGRADO NO PAINEL ESQUERDO (#prescription-pro-sidebar)
       ---------------------------------------------------------------------- */
    mountPanelDOM() {
      const sidebar = document.getElementById('prescription-pro-sidebar');
      if (!sidebar || document.getElementById('panel-views-stage')) return;

      // Cabeçalho limpo com título morphing, contador e botão voltar (navegação principal pela barra lateral)
      const header = sidebar.querySelector('.pro-sidebar-header');
      if (header) {
        header.innerHTML = `
          <div class="panel-header-top-row" data-row="header">
            <div class="panel-header-title-group">
              <button type="button" class="panel-back-btn hidden" id="panel-header-back-btn" aria-label="Voltar à prescrição" title="Voltar à prescrição (Esc)">
                ${ICO.arrowLeft}
              </button>
              <div class="panel-title-stack">
                <h2 class="pro-sidebar-title" id="panel-header-title">Prescrição médica</h2>
                <span class="panel-header-counter hidden" id="panel-header-counter">0 pacientes</span>
              </div>
            </div>
            <span class="panel-header-date" id="panel-header-date"></span>
            <span class="panel-sync-chip hidden" id="panel-sync-chip" aria-live="polite" title="Modo offline — mostrando receitas salvas localmente">
              <span class="panel-sync-dot"></span>
              <span id="panel-sync-chip-text">Offline</span>
            </span>
          </div>
        `;
      }

      // Envolve o conteúdo atual da prescrição dentro de #panel-view-prescricao
      const formScrollable = document.getElementById('pro-form-scrollable');
      const footer = document.getElementById('pro-dock-container');

      const stage = document.createElement('div');
      stage.className = 'panel-views-stage';
      stage.id = 'panel-views-stage';

      const prescPane = document.createElement('div');
      prescPane.className = 'panel-view-pane';
      prescPane.id = 'panel-view-prescricao';
      prescPane.setAttribute('role', 'tabpanel');
      prescPane.setAttribute('aria-labelledby', 'tab-prescricao');

      // Faixa discreta de receita carregada do histórico
      const loadedBanner = document.createElement('div');
      loadedBanner.className = 'pront-loaded-banner hidden';
      loadedBanner.id = 'prontuario-loaded-banner';
      loadedBanner.innerHTML = `
        <div class="pront-loaded-banner-text">
          ${ICO.history}
          <span id="prontuario-loaded-banner-text">Carregada do histórico. Será salva como nova.</span>
        </div>
        <button type="button" class="pront-unlink-btn" id="pront-unlink-btn">Remover vínculo</button>
      `;
      prescPane.appendChild(loadedBanner);

      if (formScrollable) prescPane.appendChild(formScrollable);
      if (footer) prescPane.appendChild(footer);

      // Garante texto limpo sentence case em "Incluir medicamento"
      const addBtn = prescPane.querySelector('#add-btn');
      if (addBtn) {
        addBtn.innerHTML = `${ICO.plus}<span>Incluir medicamento</span>`;
      }

      // Mantém chip LME compacto no cabeçalho (sem empurrar a lixeira para fora do painel)
      const batchLme = prescPane.querySelector('#btn-batch-lme');
      if (batchLme) {
        batchLme.innerHTML = `${ICO.doc}<span class="lme-chip-prefix">Gerar </span><span>LME</span>`;
        batchLme.title = 'Gerar LMEs de alto custo';
        batchLme.setAttribute('aria-label', 'Gerar LMEs de alto custo');
      }

      // Cria visão 2 do painel: #panel-view-prontuario
      const prontPane = document.createElement('div');
      prontPane.className = 'panel-view-pane';
      prontPane.id = 'panel-view-prontuario';
      prontPane.setAttribute('role', 'tabpanel');
      prontPane.setAttribute('aria-labelledby', 'tab-prontuario');
      prontPane.hidden = true;

      prontPane.innerHTML = `
        <div class="pront-subview-stack">
          <div class="patients-protected-content" id="patients-protected-content">
          <!-- VISÃO 1: LISTA DE PACIENTES -->
          <div class="pront-subview" id="prontuario-view-patients">
            <div class="pront-controls-area">
              <div class="pront-search-box">
                <span class="pront-search-icon">${ICO.search}</span>
                <input type="text" id="pront-search-input" class="pront-search-input"
                  placeholder="Buscar paciente por nome, CNS ou data…" autocomplete="off"
                  aria-label="Buscar paciente por nome, CNS ou data">
                <button type="button" id="pront-search-clear" class="pront-search-clear hidden"
                  aria-label="Limpar busca" title="Limpar busca">${ICO.close}</button>
              </div>
              <div class="pront-filter-bar">
                <div class="pront-chips-row" id="pront-filter-chips" role="group" aria-label="Filtrar pacientes">
                  <button type="button" class="pront-chip is-active" data-filter="todos" aria-pressed="true">Todos</button>
                  <button type="button" class="pront-chip" data-filter="hoje" aria-pressed="false">Hoje</button>
                  <button type="button" class="pront-chip" data-filter="7d" aria-pressed="false">7 dias</button>
                  <button type="button" class="pront-chip" data-filter="30d" aria-pressed="false">30 dias</button>
                  <button type="button" class="pront-chip" data-filter="lme" aria-pressed="false">Alto-Custo</button>
                  <button type="button" class="pront-chip" data-filter="fixados" aria-pressed="false">Fixados</button>
                </div>
                <div class="pront-sort-wrap">
                  <button type="button" class="pront-sort-btn" id="pront-sort-btn" aria-haspopup="menu" aria-expanded="false" title="Ordenar lista">
                    ${ICO.sort}
                    <span id="pront-sort-label">Mais recentes</span>
                  </button>
                  <div class="pront-popover hidden" id="pront-sort-popover" role="menu">
                    <button type="button" class="pront-popover-item is-selected" role="menuitemradio" aria-checked="true" data-sort="recentes">
                      <span>Mais recentes</span>${ICO.check}
                    </button>
                    <button type="button" class="pront-popover-item" role="menuitemradio" aria-checked="false" data-sort="nome">
                      <span>Nome (A a Z)</span>
                    </button>
                    <button type="button" class="pront-popover-item" role="menuitemradio" aria-checked="false" data-sort="receitas">
                      <span>Mais receitas</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div class="pront-list-scroll" id="pront-patients-listbox" role="listbox" aria-label="Lista de pacientes"></div>

            <footer class="pront-footer">
              <button type="button" class="pront-ghost-btn pront-ghost-btn-full" id="pront-btn-new-patient">
                ${ICO.plus}
                <span>Novo paciente</span>
              </button>
            </footer>
          </div>

          <!-- VISÃO 2: DETALHE DO PACIENTE E RECEITAS (SIMPLIFICADA E DIRETA) -->
          <div class="pront-subview" id="prontuario-view-detail" aria-hidden="true">
            <div class="pront-detail-topbar hidden" aria-hidden="true">
              <button type="button" class="pront-detail-back-btn" id="pront-detail-back-btn" title="Voltar para Pacientes (Esc)">
                ${ICO.arrowLeft}
                <span>Pacientes</span>
              </button>
              <button type="button" class="pront-pin-btn" id="pront-detail-pin-btn" aria-pressed="false" title="Fixar paciente">
                ${ICO.pin}
                <span id="pront-detail-pin-label">Fixar</span>
              </button>
            </div>

            <div class="pront-patient-card" id="pront-patient-card"></div>

            <div class="pront-recipes-section-head" id="pront-recipes-section-head">
              <span class="pront-recipes-section-title" id="pront-recipes-section-title">Receitas salvas</span>
              <span class="pront-recipes-section-hint" id="pront-recipes-section-hint">Clique em "Usar esta receita" para preencher</span>
            </div>

            <div class="pront-detail-filters is-auto-hidden" id="pront-detail-filters">
              <div class="pront-search-box pront-detail-search-box">
                <span class="pront-search-icon">${ICO.search}</span>
                <input type="text" id="pront-detail-med-search" class="pront-search-input"
                  placeholder="Filtrar por medicamento ou CID…" autocomplete="off"
                  aria-label="Buscar medicamento ou CID no histórico deste paciente">
                <button type="button" id="pront-detail-med-clear" class="pront-search-clear hidden"
                  aria-label="Limpar filtro de medicamento">${ICO.close}</button>
              </div>
              <div class="pront-detail-chips-stack">
                <div class="pront-chips-row" id="pront-detail-period-chips" role="group" aria-label="Filtrar histórico por período">
                  <button type="button" class="pront-chip is-active" data-period="todos" aria-pressed="true">Todas</button>
                  <button type="button" class="pront-chip" data-period="30d" aria-pressed="false">30 dias</button>
                  <button type="button" class="pront-chip" data-period="90d" aria-pressed="false">90 dias</button>
                  <button type="button" class="pront-chip" data-period="ano" aria-pressed="false">Este ano</button>
                </div>
                <div class="pront-chips-row pront-type-chips-row" id="pront-detail-type-chips" role="group" aria-label="Filtrar histórico por tipo">
                  <button type="button" class="pront-chip is-active" data-type="tudo" aria-pressed="true">Tudo</button>
                  <button type="button" class="pront-chip" data-type="receitas" aria-pressed="false">Receitas</button>
                  <button type="button" class="pront-chip" data-type="lme" aria-pressed="false">LME</button>
                  <button type="button" class="pront-chip" data-type="controladas" aria-pressed="false">Controladas</button>
                </div>
              </div>
            </div>

            <div class="pront-timeline-list" id="pront-timeline-list" role="region" aria-label="Receitas salvas do paciente"></div>
          </div>
          </div><!-- /.patients-protected-content -->

          <!-- ESCUDO DE PRIVACIDADE LGPD POR INATIVIDADE (VÉU LEVE + CARD LIQUID GLASS) -->
          <div class="pront-privacy-shield hidden" id="prontuario-privacy-shield" aria-hidden="true">
            <div class="pront-privacy-veil" id="pront-privacy-veil" aria-hidden="true"></div>
            <div class="pront-privacy-card-slot">
              <div class="glass pront-privacy-card"
                id="pront-privacy-card"
                role="dialog"
                aria-modal="true"
                aria-labelledby="pront-privacy-title"
                aria-describedby="pront-privacy-desc"
                data-glass="clear"
                data-glass-appearance="dark"
                data-glass-bezel="22"
                data-glass-refraction="40"
                data-glass-dispersion="0.05"
                data-glass-magnify="1"
                data-glass-mode="backdrop">
                <span class="pront-privacy-scrim" aria-hidden="true"></span>
                <div class="pront-privacy-inner">
                  <div class="pront-privacy-emblem" aria-hidden="true">
                    <span class="pront-privacy-emblem-halo"></span>
                    <svg class="pront-privacy-shield-svg" viewBox="0 0 64 64" width="58" height="58" fill="none">
                      <defs>
                        <linearGradient id="prontShieldFill" x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.28"/>
                          <stop offset="48%" stop-color="#38BDF8" stop-opacity="0.22"/>
                          <stop offset="100%" stop-color="#1D4ED8" stop-opacity="0.34"/>
                        </linearGradient>
                        <linearGradient id="prontShieldStroke" x1="14" y1="6" x2="50" y2="58" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.92"/>
                          <stop offset="46%" stop-color="#38BDF8" stop-opacity="0.88"/>
                          <stop offset="100%" stop-color="#1D4ED8" stop-opacity="0.72"/>
                        </linearGradient>
                        <linearGradient id="prontLockGrad" x1="24" y1="22" x2="40" y2="44" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stop-color="#F8FAFC"/>
                          <stop offset="55%" stop-color="#BAE6FD"/>
                          <stop offset="100%" stop-color="#38BDF8"/>
                        </linearGradient>
                      </defs>
                      <path class="pront-shield-shell" d="M32 6L12 14.5V30.5C12 43.4 20.5 53.9 32 58C43.5 53.9 52 43.4 52 30.5V14.5L32 6Z"
                        fill="url(#prontShieldFill)" stroke="url(#prontShieldStroke)" stroke-width="1.65" stroke-linejoin="round"/>
                      <path d="M32 10.6L16 17.4V30.3C16 40.7 22.8 49.4 32 53C41.2 49.4 48 40.7 48 30.3V17.4L32 10.6Z"
                        stroke="#E0F2FE" stroke-opacity="0.16" stroke-width="1" stroke-linejoin="round"/>
                      <g class="pront-lock-group">
                        <path class="pront-lock-shackle" d="M26.5 29.5V25.5C26.5 22.46 28.96 20 32 20C35.04 20 37.5 22.46 37.5 25.5V29.5"
                          stroke="url(#prontLockGrad)" stroke-width="2.2" stroke-linecap="round"/>
                        <rect x="23" y="29" width="18" height="14" rx="4"
                          fill="url(#prontLockGrad)" fill-opacity="0.18" stroke="url(#prontLockGrad)" stroke-width="1.8"/>
                        <circle cx="32" cy="35.2" r="1.75" fill="#E0F2FE"/>
                        <path d="M32 36.8V39.2" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round"/>
                      </g>
                    </svg>
                  </div>

                  <h3 class="pront-privacy-title" id="pront-privacy-title">Prontuário oculto por inatividade</h3>
                  <p class="pront-privacy-desc" id="pront-privacy-desc">
                    Para proteger os dados sensíveis dos pacientes (LGPD), o conteúdo foi ocultado após <span id="pront-privacy-limit-min">${INATIVIDADE_MIN}</span> minutos sem uso.
                  </p>

                  <div class="pront-privacy-meta-pill" id="pront-privacy-meta-pill" role="status" aria-live="off">
                    <svg class="pront-meta-lock-ico" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="5" y="11" width="14" height="10" rx="2.5"></rect>
                      <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
                    </svg>
                    <span id="pront-privacy-meta-text">Proteção LGPD ativa • Inativo há ${INATIVIDADE_MIN} min • Sessão pausada</span>
                  </div>

                  <button type="button" class="pront-privacy-resume-btn" id="pront-privacy-resume-btn">
                    <span class="pront-resume-ico" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="4" y="11" width="16" height="10" rx="2.5"></rect>
                        <path class="pront-resume-shackle" d="M8 11V7a4 4 0 0 1 7.45-2"></path>
                      </svg>
                    </span>
                    <span class="pront-resume-label">Retomar visualização</span>
                    <kbd class="pront-resume-kbd" aria-hidden="true">Espaço</kbd>
                  </button>

                  <button type="button" class="pront-privacy-logout-btn" id="pront-privacy-logout-btn">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                      <polyline points="16 17 21 12 16 7"></polyline>
                      <line x1="21" y1="12" x2="9" y2="12"></line>
                    </svg>
                    <span id="pront-privacy-logout-label">Sair com segurança</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="pront-sr-only" id="pront-aria-live" aria-live="polite" aria-atomic="true"></div>
      `;

      stage.appendChild(prescPane);
      stage.appendChild(prontPane);
      sidebar.appendChild(stage);

      // Liga eventos internos
      this.bindPanelEvents();
    },

    /* ----------------------------------------------------------------------
       3. OVERLAYS DA FOLHA A4 (PÍLULA SOMENTE LEITURA + ESTADO VAZIO)
       ---------------------------------------------------------------------- */
    mountPreviewOverlays() {
      const previewPane = document.querySelector('.preview-pane');
      if (!previewPane) return;

      if (!document.getElementById('pront-a4-pill')) {
        const pill = document.createElement('div');
        pill.className = 'pront-a4-pill hidden';
        pill.id = 'pront-a4-pill';
        pill.setAttribute('role', 'status');
        pill.innerHTML = `
          <span class="pront-a4-pill-dot" aria-hidden="true"></span>
          <span id="pront-a4-pill-text">Pré-visualização do histórico</span>
          <button type="button" class="pront-a4-pill-close-mobile" id="pront-a4-pill-close-mobile">Fechar</button>
        `;
        previewPane.appendChild(pill);

        pill.querySelector('#pront-a4-pill-close-mobile')?.addEventListener('click', () => {
          previewPane.classList.remove('is-mobile-fullscreen-preview');
        });
      }

      if (!document.getElementById('pront-a4-empty')) {
        const empty = document.createElement('div');
        empty.className = 'pront-a4-empty hidden';
        empty.id = 'pront-a4-empty';
        empty.innerHTML = `
          <div class="pront-a4-empty-card">
            <div class="pront-a4-empty-icon">${ICO.doc}</div>
            <div class="pront-a4-empty-text">Selecione uma receita para pré-visualizar</div>
          </div>
        `;
        previewPane.appendChild(empty);
      }
    },

    /* ----------------------------------------------------------------------
       4. CONTROLE SEGMENTADO UNIFICADO "Lote / Frações / Data" COM INDICADOR
       ---------------------------------------------------------------------- */
    initModeSegmentedSlider() {
      // Desativado: Lote / Frações / Data são toggles independentes controlados diretamente via CSS (:checked)
      const seg = document.querySelector('#section-prescription-main .pro-segmented');
      if (seg) {
        seg.classList.remove('has-single-active', 'has-slider');
        const legacySlider = seg.querySelector('.pro-segmented-slider');
        if (legacySlider) legacySlider.remove();
      }
      this._updateModeSlider = () => {};
    },

    /* ----------------------------------------------------------------------
       5. INTEGRAÇÃO COM App (ESTADO ÚNICO, REDIRECIONAMENTOS E HOOKS)
       ---------------------------------------------------------------------- */
    patchAppIntegration() {
      if (!window.App) return;
      const App = window.App;

      // Redireciona TODOS os pontos que abriam a antiga gaveta lateral
      App.toggleDrawer = () => {
        if (this.activeView === 'prontuario') {
          this.switchView('prescricao');
        } else {
          this.open();
        }
      };

      App.openPatientHistory = (name) => {
        this.open({ patientName: name });
      };

      App.renderHistory = () => {
        this.rebuildIndex();
        if (this.activeView === 'prontuario') {
          this.renderPatientsList();
          if (this.subView === 'detail' && this.selectedPatientId) {
            this.renderPatientDetail();
          }
        }
      };

      // Atualiza o botão da sidebar "Prescrição" para voltar à visão de Prescrição
      const origFocusPresc = App.focusPrescription;
      App.focusPrescription = (e) => {
        if (e) e.preventDefault();
        if (this.activeView !== 'prescricao') {
          this.switchView('prescricao');
        }
        if (origFocusPresc) origFocusPresc.call(App, e);
      };

      // Remove emojis dos selos do paciente (ex: "✨ Novo" -> "Novo")
      App.updatePatientLiveBadge = (patientName) => {
        const input = document.getElementById('patient-name');
        const name = (patientName !== undefined ? patientName : (input ? input.value : '')).trim();
        const clearBtn = document.getElementById('patient-name-clear-btn');
        if (clearBtn) clearBtn.classList.toggle('hidden', !name);

        const badgeSlot = document.getElementById('patient-live-badge-slot');
        if (!badgeSlot) return;

        if (!name || name.length < 2) {
          badgeSlot.innerHTML = '';
          if (!name) {
            const pBox = document.getElementById('portal-suggestions-box');
            if (pBox) pBox.style.display = 'none';
            const sBox = document.getElementById('suggestions-box');
            if (sBox) sBox.style.display = 'none';
          }
          return;
        }

        const norm = normalizeText(name);
        if (App._finalizedPatientBadgeKey && App._finalizedPatientBadgeKey === norm) {
          badgeSlot.innerHTML = '';
          return;
        }

        const match = this.patientsCache.find((p) => p.normalizedName === norm);
        if (match) {
          const safeId = escapeHtml(match.id);
          const chipLabel = match.totalRecipes > 0
            ? `${match.totalRecipes} ${match.totalRecipes === 1 ? 'receita' : 'receitas'}`
            : 'Prontuário';
          badgeSlot.innerHTML = `<button type="button" class="patient-status-chip" title="Abrir prontuário deste paciente" onclick="ProntuarioPanel.open({ patientId: '${safeId}' })">${ICO.history}<span>${chipLabel}</span></button>`;
        } else {
          badgeSlot.innerHTML = `<span class="patient-status-chip chip-new" title="Paciente sem receitas salvas">Novo</span>`;
        }
      };

      // Enriquece addToDB para salvar como NOVA receita com metadados e data de hoje (nunca altera original)
      App.addToDB = () => {
        const nameKey = App.DOM?.patientInput?.value.trim().toUpperCase();
        if (!nameKey) return false;
        App.syncDOMToItems?.();
        if (!App.items?.length && !App.selectedExams?.size) return false;

        const now = new Date();
        const activeUnit = (App.UnitsDB && typeof App.UnitsDB.getActiveUnit === 'function')
          ? App.UnitsDB.getActiveUnit()
          : null;
        const unitName = activeUnit ? activeUnit.name : (App.currentUnitFilter && App.currentUnitFilter !== 'TODOS' ? App.currentUnitFilter : 'CAPS III');
        const unitId = activeUnit ? activeUnit.id : (localStorage.getItem('cerebrum_active_unit_id') || 'default');
        const profName = (App.currentProfile && App.currentProfile.name) || (App.config && App.config.docname) || 'Profissional';
        const profId = (App.currentProfile && (App.currentProfile.crm || App.currentProfile.id || App.currentProfile.name)) || 'default';

        // Preserva CNS se o paciente já tinha no histórico ou LME (somente se o paciente coincidir — T06.4)
        const pendingCnsValid = this._pendingLoadedCns && (
          !this._pendingLoadedPatientKey ||
          normalizeText(this._pendingLoadedPatientKey) === normalizeText(nameKey)
        );
        const lmeCnsValid = App.lmeData && App.lmeData.cns && (
          !App.lmeData.patientName ||
          normalizeText(App.lmeData.patientName) === normalizeText(nameKey)
        );
        let existingCns = (pendingCnsValid ? this._pendingLoadedCns : '') || (lmeCnsValid ? App.lmeData.cns : '') || '';
        if (!existingCns && App.db && App.db[nameKey]) {
          const withCns = App.db[nameKey].find((r) => r && r.cns);
          if (withCns) existingCns = withCns.cns;
        }

        const newRecord = {
          id: `rec_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
          d: now.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
          createdAt: now.toISOString(),
          unitId,
          unitName,
          doctorName: profName,
          professionalId: profId,
          status: 'Impressa',
          cns: existingCns || undefined,
          items: JSON.parse(JSON.stringify(App.items || [])),
          obs: App.DOM.obsInput ? App.DOM.obsInput.value : '',
          mode: {
            fast: !!(App.DOM.modeFast && App.DOM.modeFast.checked),
            fraction: !!(App.DOM.modeFraction && App.DOM.modeFraction.checked),
            date: !!(App.DOM.dateCheck && App.DOM.dateCheck.checked)
          },
          copiedFromRecipeId: this.loadedHistoryMeta ? this.loadedHistoryMeta.recipeId : undefined
        };

        return App.savePrintedRecord(nameKey, newRecord, () => {
          this.clearLoadedHistoryLink();
          this.rebuildIndex();
          if (this.activeView === 'prontuario') this.renderPatientsList();
        });
      };

      // Helper visual do visor digital médico de doses (chamado pelo oninput de #dose-m/#dose-t/#dose-n)
      if (typeof App.syncDoseOpacity !== 'function') {
        App.syncDoseOpacity = (el) => {
          if (!el) return;
          const val = parseFloat(String(el.value || '0').replace(',', '.')) || 0;
          const active = val > 0;
          el.classList.toggle('is-dose-active', active);
          const wrap = el.closest('.dose-control-wrapper');
          if (wrap) wrap.classList.toggle('is-dose-active', active);
        };
      }
      this.syncAllDoseStates = () => {
        ['dose-m', 'dose-t', 'dose-n', 'inj-qty', 'inj-days', 'pack-qty'].forEach((id) => {
          const inp = document.getElementById(id);
          if (inp && typeof App.syncDoseOpacity === 'function') {
            App.syncDoseOpacity(inp);
          }
        });
      };
      this.syncAllDoseStates();

      // Corrige resetInputs para manter "Adicionar medicamento" em sentence case com ícone SVG e sincronizar visores de dose (sem sobrescrever modo Lote)
      const origResetInputs = App.resetInputs;
      if (typeof origResetInputs === 'function') {
        App.resetInputs = function () {
          origResetInputs.apply(this, arguments);
          const addBtn = document.getElementById('add-btn');
          const fastCb = document.getElementById('mode-fast');
          if (addBtn && !(fastCb && fastCb.checked)) {
            addBtn.innerHTML = `${ICO.plus}<span>Adicionar medicamento</span>`;
          }
          if (ProntuarioPanel.syncAllDoseStates) ProntuarioPanel.syncAllDoseStates();
        };
      }

      // Garante sincronização dos visores digitais ao carregar item para edição
      const origLoadItemForEdit = App.loadItemForEdit;
      if (typeof origLoadItemForEdit === 'function') {
        App.loadItemForEdit = function () {
          const res = origLoadItemForEdit.apply(this, arguments);
          if (ProntuarioPanel.syncAllDoseStates) ProntuarioPanel.syncAllDoseStates();
          return res;
        };
      }

      // Garante botão "Imprimir e registrar" em sentence case e estado único como fonte da verdade
      App.updatePrintButton = () => {
        this.syncPrintButtonOnly();
      };

      // Instala interceptor re-entrante em App.render (resiste a todos os setTimeouts tardios de script.js sem render duplicado)
      this.ensureRenderHook();

      // Se o banco na nuvem carregar depois, atualiza índice automaticamente
      const origLoadFromCloud = App.loadFromCloud;
      if (typeof origLoadFromCloud === 'function') {
        App.loadFromCloud = async function (...args) {
          const res = await origLoadFromCloud.apply(this, args);
          ProntuarioPanel.rebuildIndex();
          if (ProntuarioPanel.activeView === 'prontuario') {
            ProntuarioPanel.renderPatientsList();
          }
          return res;
        };
      }
    },

    ensureRenderHook() {
      const App = window.App;
      if (!App) return;
      if (App.__prontRenderInterceptorInstalled) return;
      App.__prontRenderInterceptorInstalled = true;

      const panel = this;
      let currentWrapped = null;
      let renderDepth = 0;

      const wrapRenderFn = (fn) => {
        if (typeof fn !== 'function') return fn;
        if (fn.__prontWrapped) return fn;
        const wrapped = function (...args) {
          if (panel.activeView === 'prontuario' && !panel.isRenderingHistoryA4) {
            if (renderDepth === 0) panel.syncPrescriptionStateUI();
            return;
          }
          const domRef = (this && this.DOM) ? this.DOM : null;
          const savedUiList = domRef ? domRef.uiList : undefined;
          if (domRef && !panel.isRenderingHistoryA4) {
            // Desvia escritas legadas de uiList para um nó destacado, preservando o DOM de #ui-items-list sem TypeError
            if (!panel._shadowUiList) panel._shadowUiList = document.createElement('div');
            domRef.uiList = panel._shadowUiList;
          }
          renderDepth++;
          let res;
          try {
            res = fn.apply(this, args);
          } finally {
            renderDepth--;
            if (domRef && savedUiList !== undefined) {
              domRef.uiList = savedUiList;
            }
          }
          if (renderDepth === 0 && !panel.isRenderingHistoryA4) {
            panel.syncPrescriptionStateUI();
          }
          return res;
        };
        wrapped.__prontWrapped = true;
        wrapped.__origRender = fn;
        wrapped.__hasUltimateRender = Boolean(fn.__isUltimateRender || fn.__hasUltimateRender);
        return wrapped;
      };

      currentWrapped = wrapRenderFn(App.render);

      Object.defineProperty(App, 'render', {
        configurable: true,
        enumerable: true,
        get() {
          return currentWrapped;
        },
        set(newFn) {
          if (typeof newFn !== 'function') return;
          // Preserva o bloqueio de ultimateRender contra patches legados com setTimeout (2s/6s/9.5s/10s/12s),
          // permitindo apenas wrappers explícitos que delegam ao render atual.
          if (currentWrapped && currentWrapped.__hasUltimateRender && !newFn.__isUltimateRender && !newFn.__isRenderWrapper) {
            return;
          }
          const wasUltimate = Boolean(currentWrapped && currentWrapped.__hasUltimateRender);
          currentWrapped = wrapRenderFn(newFn);
          if (wasUltimate && currentWrapped) currentWrapped.__hasUltimateRender = true;
        }
      });
    },

    /* ----------------------------------------------------------------------
       6. ESTADO ÚNICO COMO FONTE DA VERDADE (Itens da receita, Lista, A4, Botão Imprimir)
       ---------------------------------------------------------------------- */
    isWardOnlyItem(it) {
      if (!it) return false;
      const t = it.data && it.data.type;
      if (t === 'SOS' || t === 'CONDUTA' || it.usage === 'SOS' || it.usage === 'CONDUTA') return true;
      const med = String(it.med || '');
      return /\b(CONTENÇÃO|CONTENCAO|MECÂNICA|MECANICA|SINAIS VITAIS|SSVV|DIETA LIVRE|GLICEMIA CAPILAR|SOS|SE APM)\b/i.test(med);
    },

    syncPrescriptionStateUI(animateCascade = false) {
      if (!window.App) return;
      const allItems = Array.isArray(window.App.items) ? window.App.items : [];
      const inWard = !!(window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive());
      const visibleEntries = allItems
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => inWard || !this.isWardOnlyItem(it));
      const count = visibleEntries.length;

      // 1) Contador "Itens da receita" (ou "Itens na folha de internamento")
      const badge = document.getElementById('items-count-badge');
      if (badge) {
        const prev = badge.textContent;
        badge.textContent = String(count);
        if (prev !== String(count) && !prefersReducedMotion()) {
          badge.classList.remove('is-popping');
          void badge.offsetWidth;
          badge.classList.add('is-popping');
        }
      }

      // 2) Lista #ui-items-list (sentence case + ícones stroke 1.6, zero emojis)
      const prevCount = typeof this._lastRenderedItemCount === 'number' ? this._lastRenderedItemCount : count;
      const shouldAnimateEnter = !animateCascade && count > prevCount && !prefersReducedMotion();
      this._lastRenderedItemCount = count;

      const itemsSig = `${inWard ? 'W' : 'R'}::` + visibleEntries.map(({ it, idx }) => `${idx}:${it.med || ''}\u0001${it.poso || it.usage || ''}`).join('\u0002');
      const uiList = document.getElementById('ui-items-list');
      const canSkipRebuild = Boolean(
        uiList &&
        !animateCascade &&
        this._lastRenderedItemsSig === itemsSig &&
        (count === 0
          ? uiList.querySelector('.empty-list-placeholder')
          : uiList.querySelectorAll(':scope > .item-row[data-item]').length === count)
      );

      if (uiList && !canSkipRebuild) {
        const AL = window.PrescriptAnimatedList;
        const useAL = Boolean(AL && !AL.isDisabled() && !uiList.classList.contains('rx-dragging'));
        const rxRowKeyFn = (el, fallbackIdx) => {
          const name = (el.querySelector('.rx-item-name')?.textContent || '').trim();
          const poso = (el.querySelector('.rx-item-poso')?.textContent || '').trim();
          return `${fallbackIdx}::${name}\u0001${poso}`;
        };
        const prevRxRects = (useAL && !animateCascade && count > prevCount)
          ? AL.capturePositions(uiList, ':scope > .item-row[data-item]', rxRowKeyFn)
          : null;

        this._lastRenderedItemsSig = itemsSig;
        if (window.RxSwipeItem && typeof window.RxSwipeItem.closeOpenRow === 'function') {
          window.RxSwipeItem.closeOpenRow(null, true);
        }
        if (count === 0) {
          uiList.innerHTML = `
            <div class="empty-list-placeholder">
              <div class="empty-list-icon" aria-hidden="true">${ICO.doc}</div>
              <span class="empty-list-title">Nenhum medicamento adicionado</span>
              <span class="empty-list-subtitle">Busque um medicamento acima para adicionar</span>
            </div>
          `;
          this.cancelClearListInline();
        } else {
          uiList.innerHTML = visibleEntries.map(({ it, idx }, visualPos) => {
            const isNewItem = shouldAnimateEnter && visualPos >= prevCount;
            const animClass = useAL
              ? ''
              : (animateCascade ? ' pront-cascade-in' : (isNewItem ? ' is-just-added' : ''));
            const delayStyle = (!useAL && animateCascade) ? ` style="animation-delay:${Math.min(visualPos, 12) * 40}ms"` : '';
            if (window.RxSwipeItem && typeof window.RxSwipeItem.renderItemHTML === 'function') {
              return window.RxSwipeItem.renderItemHTML(it, idx, count, animClass, delayStyle);
            }
            const medDisplay = escapeHtml(formatMedSentenceCase(it.med || 'Medicamento'));
            const posoDisplay = escapeHtml(it.poso || it.usage || '');
            return `
              <div class="item-row${animClass}"${delayStyle} data-item="true" data-index="${idx}" data-pose="repouso" role="listitem" tabindex="${visualPos === 0 ? '0' : '-1'}">
                <div class="rx-item-card item-row-content-v2">
                  <div class="rx-item-text">
                    <span class="rx-item-name">${medDisplay}</span>
                    ${posoDisplay ? `<span class="rx-item-poso">${posoDisplay}</span>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('');
        }
        if (window.RxSwipeItem && typeof window.RxSwipeItem.afterListRendered === 'function') {
          window.RxSwipeItem.afterListRendered();
        }

        // AnimatedList (Magic UI spring 350/40 + FLIP) ao adicionar novos medicamentos ou carregar em cascata
        if (useAL && count > 0) {
          if (animateCascade) {
            AL.revealSequence(uiList, ':scope > .item-row[data-item]', {
              delay: 58,
              maxTotalMs: 480,
              fromScale: 0.32,
              maxAnimated: 10
            });
          } else if (shouldAnimateEnter && count > prevCount) {
            const rows = Array.from(uiList.querySelectorAll(':scope > .item-row[data-item]'));
            const enterKeys = new Set();
            rows.forEach((row, visualPos) => {
              if (visualPos >= prevCount) enterKeys.add(rxRowKeyFn(row, visualPos));
            });
            AL.playFlip(uiList, prevRxRects || new Map(), ':scope > .item-row[data-item]', rxRowKeyFn, {
              enterKeys,
              staggerMs: 62,
              maxTotalMs: 460,
              fromScale: 0.28,
              markFresh: true
            });
            const newestRow = rows[rows.length - 1];
            if (newestRow && uiList.scrollHeight > uiList.clientHeight + 4) {
              try { newestRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
            }
          }
        }
      }

      // 3) Botão "Imprimir e registrar" derivado do mesmo estado único
      this.syncPrintButtonOnly();

      // Atualiza estado desabilitado nos ícones Copiar / Excluir do cabeçalho
      const copyBtn = document.getElementById('btn-copy-prescription');
      const clearBtn = document.getElementById('clear-all');
      if (copyBtn) copyBtn.disabled = count === 0;
      if (clearBtn) clearBtn.disabled = count === 0;

      // Garante "Adicionar medicamento" em sentence case sem "+" duplicado (preservando resumo do modo Lote — Bug #25)
      const addBtn = document.getElementById('add-btn');
      const fastCb = document.getElementById('mode-fast');
      if (addBtn && !(fastCb && fastCb.checked) && window.App.editingIndex === -1 && /ADICIONAR|INCLUIR/i.test(addBtn.textContent || '')) {
        addBtn.innerHTML = `${ICO.plus}<span>Adicionar medicamento</span>`;
      }
    },

    /* ----------------------------------------------------------------------
       EXCLUSÃO TÁTIL — DELEGADA AO COMPONENTE MODULAR window.RxSwipeItem
       ---------------------------------------------------------------------- */
    requestDeleteItemSlide(index, event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (window.RxSwipeItem && typeof window.RxSwipeItem.deleteItem === 'function') {
        window.RxSwipeItem.deleteItem(index);
      }
    },

    cancelDeleteItemSlide(immediate) {
      if (window.RxSwipeItem && typeof window.RxSwipeItem.closeOpenRow === 'function') {
        window.RxSwipeItem.closeOpenRow(null, Boolean(immediate));
      }
    },

    requestClearListInline(event) {
      if (event) event.stopPropagation();
      const count = (window.App && Array.isArray(window.App.items)) ? window.App.items.length : 0;
      const hasLmeData = !!(
        (window.App && window.App.lmeData && window.App.lmeData.active) ||
        (window.LmeStudio && typeof window.LmeStudio.hasAnyContent === 'function' && window.LmeStudio.hasAnyContent())
      );
      if (count === 0 && !hasLmeData) return;
      const actions = document.getElementById('items-header-actions');
      const confirmBox = document.getElementById('clear-all-inline-confirm');
      if (actions) actions.classList.add('hidden');
      if (confirmBox) confirmBox.classList.remove('hidden');
    },

    cancelClearListInline() {
      const actions = document.getElementById('items-header-actions');
      const confirmBox = document.getElementById('clear-all-inline-confirm');
      if (confirmBox) confirmBox.classList.add('hidden');
      if (actions) actions.classList.remove('hidden');
    },

    confirmClearListInline({silent=false, clearPatient=true}={}) {
      this.cancelClearListInline();
      this._pendingLoadedCns = '';
      this._pendingLoadedPatientKey = '';
      this.clearLoadedHistoryLink();
      if (window.App && Array.isArray(window.App.items)) {
        window.App.items = [];
        window.App.lmeData = null;
        window.App.lmeTempItems = [];
      }
      if (clearPatient) {
        const patInput = window.App?.DOM?.patientInput || document.getElementById('patient-name');
        if (patInput) patInput.value = '';
        document.querySelectorAll('.ward-prontuario-input').forEach((inp) => { inp.value = ''; });
        if (typeof window.App?.updatePatientLiveBadge === 'function') {
          window.App.updatePatientLiveBadge('');
        }
      }
      if (window.LmeStudio && typeof window.LmeStudio.clearFromExternalReset === 'function') {
        window.LmeStudio.clearFromExternalReset({ ignoreCurrentPatientInput: true });
      } else {
        try { localStorage.removeItem('prescript_lme_draft_v1'); } catch (_) {}
      }
      if (window.App) {
        if (typeof window.App.render === 'function') window.App.render({rxImmediate:silent});
        if (!silent && typeof window.App.notify === 'function') {
          window.App.notify('Lista de medicamentos e Alto-Custo limpos.', 'info');
        }
      }
    },

    syncPrintButtonOnly() {
      const printBtn = document.getElementById('btn-print');
      if (!printBtn || printBtn.dataset.printing === 'true') return;

      const items = (window.App && Array.isArray(window.App.items)) ? window.App.items : [];
      const inWard = !!(window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive());
      const medCount = inWard
        ? items.length
        : items.filter((it) => !this.isWardOnlyItem(it)).length;
      const examCount = (!inWard && window.App && window.App.selectedExams instanceof Set) ? window.App.selectedExams.size : 0;
      // LME/Alto-Custo fica isolado à própria aba Alto-Custo; nunca ativa impressão no gerador de receitas normais
      const totalCount = medCount + examCount;

      let countText = 'Adicione um medicamento para imprimir';
      if (totalCount > 0) {
        if (medCount > 0 && examCount > 0) {
          countText = `${medCount} ${medCount === 1 ? 'medicamento' : 'medicamentos'} + ${examCount} ${examCount === 1 ? 'exame' : 'exames'}`;
        } else if (medCount > 0) {
          countText = `${medCount} ${medCount === 1 ? 'medicamento pronto' : 'medicamentos prontos'}`;
        } else {
          countText = `${examCount} ${examCount === 1 ? 'exame pronto' : 'exames prontos'}`;
        }
      }

      const isPrintDisabled = totalCount === 0;
      printBtn.classList.toggle('is-print-disabled', isPrintDisabled);
      printBtn.setAttribute('aria-disabled', isPrintDisabled ? 'true' : 'false');

      // Em modo Internamento, preserva o rótulo e subtexto exclusivos da Folha de Internamento
      if (inWard) return;

      const titleEl = printBtn.querySelector('.btn-print-title');
      if (titleEl) titleEl.textContent = 'Imprimir e registrar';

      const countEl = printBtn.querySelector('.badge-count-text');
      if (countEl) {
        countEl.textContent = countText;
      } else {
        printBtn.innerHTML = `
          <span class="btn-shimmer-sweep"></span>
          <div class="btn-print-inner">
            <div class="btn-print-main-group">
              <span class="btn-print-icon-box">${ICO.print}</span>
              <div class="btn-print-labels">
                <span class="btn-print-title">Imprimir e registrar</span>
                <span class="badge-count-text" id="btn-print-count">${countText}</span>
              </div>
            </div>
            <div class="btn-shortcut-chip" title="Atalho de impressão rápida">
              <kbd class="kbd-key">Ctrl</kbd>
              <kbd class="kbd-key">P</kbd>
            </div>
          </div>
        `;
      }
    },

    /* ----------------------------------------------------------------------
       7. INDEXAÇÃO DE DADOS (REUTILIZA App.db + ESCOPO + HOMÔNIMOS + CACHE)
       ---------------------------------------------------------------------- */
    loadPinnedFromStorage() {
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        const nextSet = new Set();
        (window.PrescriptRealtimeSync.getPatients() || []).forEach((p) => {
          if (p && p.fixado === true) {
            if (p.id) nextSet.add(String(p.id));
            if (p.nome) nextSet.add(String(p.nome).trim().toUpperCase());
          }
        });
        this.pinnedSet = nextSet;
        return;
      }
      if (window.App && !window.App.isLoggedIn) {
        this.pinnedSet = new Set();
        return;
      }
      try {
        const raw = localStorage.getItem(PINNED_STORAGE_KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) this.pinnedSet = new Set(arr);
        }
      } catch (e) {
        this.pinnedSet = new Set();
      }
    },

    savePinnedToStorage(patientOrKey, nextPinned) {
      const patientObj = (patientOrKey && typeof patientOrKey === 'object')
        ? patientOrKey
        : this.patientsCache.find((p) => p.dbKey === patientOrKey || p.id === patientOrKey);
      const dbKey = patientObj ? patientObj.dbKey : (typeof patientOrKey === 'string' ? patientOrKey : '');

      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        if (patientObj || dbKey) {
          window.PrescriptRealtimeSync.upsertPatient({
            id: patientObj?.pacienteId || undefined,
            nome: patientObj?.name || dbKey,
            prontuario: patientObj?.prontuario || undefined,
            pinned: Boolean(nextPinned)
          });
        }
        return;
      }
      if (window.App && !window.App.isLoggedIn) return;
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(Array.from(this.pinnedSet)));
      } catch (e) {}
    },

    onRealtimeSyncUpdate() {
      this.rebuildIndex();
      if (this.activeView === 'prontuario') {
        this.renderPatientsList(false);
        if (this.subView === 'detail' && this.selectedPatientId) {
          const stillThere = this.patientsCache.find((p) => p.id === this.selectedPatientId);
          if (stillThere) {
            this.renderPatientDetail(false);
          } else {
            this.backToPatientsList();
          }
        }
      }
    },

    getRawDB() {
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        return (window.App && window.App.db && typeof window.App.db === 'object') ? window.App.db : {};
      }
      if (window.App && window.App.db && typeof window.App.db === 'object' && Object.keys(window.App.db).length > 0) {
        return window.App.db;
      }
      try {
        const saved = localStorage.getItem('caps_pro_master_db');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (window.App && (!window.App.db || Object.keys(window.App.db).length === 0)) {
            window.App.db = parsed;
          }
          return parsed;
        }
      } catch (e) {}
      return (window.App && window.App.db) ? window.App.db : {};
    },

    canUserViewRecord(rec) {
      // Escopo por unidade/profissional se houver restrição explícita; registros legados sem unidade permanecem acessíveis
      if (!rec) return false;
      const profile = window.App && window.App.currentProfile;
      if (profile && profile.role === 'assistente' && rec.restrictedToDoctor) {
        return false;
      }
      const activeUnitId = (window.App && window.App.UnitsDB && typeof window.App.UnitsDB.getActive === 'function')
        ? window.App.UnitsDB.getActive()
        : null;
      if (rec.strictUnitScope && activeUnitId && rec.unitId && rec.unitId !== activeUnitId) {
        return false;
      }
      return true;
    },

    getAllLmeRecordsFallback() {
      if (window.LmeStudio && typeof window.LmeStudio.getAllLmeRecords === 'function') {
        return window.LmeStudio.getAllLmeRecords();
      }
      const rawList = [];
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        const cloudLmes = window.PrescriptRealtimeSync.getLmes?.() || [];
        cloudLmes.forEach((l) => rawList.push(l));
      } else if (!window.App || window.App.isLoggedIn) {
        try {
          const recs = JSON.parse(localStorage.getItem('prescript_lme_records_v1') || '[]');
          if (Array.isArray(recs)) recs.forEach((r) => rawList.push(r));
        } catch (_) {}
        try {
          const hist = JSON.parse(localStorage.getItem('prescript_lme_patient_history_v1') || '{}');
          if (hist && typeof hist === 'object' && !Array.isArray(hist)) {
            Object.values(hist).forEach((r) => rawList.push(r));
          }
        } catch (_) {}
      }

      const byId = new Map();
      const now = new Date();
      const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      rawList.forEach((raw) => {
        if (!raw || typeof raw !== 'object') return;
        const st = String(raw.status || 'ativo').toLowerCase();
        if (st === 'arquivado' || st === 'cancelado' || st === 'cancelada') return;
        const pName = String(raw.patientName || raw.pacienteNome || '').trim();
        const norm = normalizeText(pName);
        if (!norm) return;
        const rawDate = raw.emitidoEmIso || raw.criadoEmIso || raw.criadoEm || raw.date || raw.atualizadoEmIso || raw.atualizadoEm;
        const dObj = parseRecordDate(typeof rawDate === 'string' ? rawDate : '', rawDate);
        const ts = dObj ? dObj.getTime() : 0;
        const id = String(raw.id || `lme_fb_${hashName(norm)}_${ts}`);
        const items = Array.isArray(raw.items) ? raw.items : (Array.isArray(raw.itens) ? raw.itens : []);
        // Fallback simples de recência (< 6 meses)
        let recency = {
          valid: false, isRecent: false, daysElapsed: 0, daysRemaining: 0,
          issuedStr: formatShortDate(dObj), expiresStr: '—',
          elapsedText: '', remainingText: 'pronto para renovação', shortBadge: 'Registrado', remainingChip: ''
        };
        if (dObj) {
          const issuedDay = new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate());
          const target = new Date(issuedDay.getFullYear(), issuedDay.getMonth() + 6, 1);
          const lastDom = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
          target.setDate(Math.min(issuedDay.getDate(), lastDom));
          const daysElapsed = Math.max(0, Math.round((todayDay - issuedDay) / 86400000));
          const daysRemaining = Math.round((target - todayDay) / 86400000);
          const isRecent = daysRemaining > 0;
          recency = {
            valid: true,
            isRecent,
            daysElapsed,
            daysRemaining: Math.max(0, daysRemaining),
            issuedDate: issuedDay,
            expiresAt: target,
            issuedStr: formatShortDate(issuedDay),
            expiresStr: formatShortDate(target),
            elapsedText: daysElapsed === 0 ? 'emitido hoje' : `há ${daysElapsed} ${daysElapsed === 1 ? 'dia' : 'dias'}`,
            remainingText: isRecent
              ? `faltam ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'} para completar 6 meses (${formatShortDate(target)})`
              : '6 meses completos · pronto para renovação',
            shortBadge: isRecent ? (daysElapsed === 0 ? 'Recente · hoje' : `Recente · ${daysElapsed}d`) : 'Pronto p/ renovar',
            remainingChip: isRecent ? `${daysRemaining}d para 6 meses` : '6 meses completos'
          };
        }
        const normalized = {
          id,
          pacienteId: String(raw.pacienteId || '').trim(),
          patientName: pName,
          normalizedName: norm,
          cns: String(raw.cns || '').trim(),
          tel: String(raw.tel || raw.telefone || '').trim(),
          cidCode: String(raw.cidCode || '').trim().toUpperCase(),
          cidDesc: String(raw.cidDesc || raw.cidName || '').trim(),
          anamnese: String(raw.anamnese || ''),
          peso: String(raw.peso || ''),
          altura: String(raw.altura || ''),
          tratamentoPrevio: raw.tratamentoPrevio === 'sim' ? 'sim' : 'nao',
          tratamentoPrevioDesc: String(raw.tratamentoPrevioDesc || ''),
          capacidadeIncapaz: raw.capacidadeIncapaz === 'sim' ? 'sim' : 'nao',
          capacidadeResponsavel: String(raw.capacidadeResponsavel || ''),
          observacoes: String(raw.observacoes || ''),
          items,
          doctorName: String(raw.medicoNome || raw.doctorName || raw.doctor || '').trim(),
          doctorCrm: String(raw.medicoCrm || raw.doctorCrm || '').trim(),
          unitName: String(raw.unidadeNome || raw.unitName || '').trim(),
          renovadoDeId: String(raw.renovadoDeId || '').trim(),
          status: 'ativo',
          dateIso: dObj ? dObj.toISOString() : '',
          dateObj: dObj,
          hasTime: hasExplicitTime(typeof rawDate === 'string' ? rawDate : '', raw.emitidoEmIso || raw.criadoEmIso || ''),
          timestamp: ts,
          medsSummary: items.map((it) => it?.med || '').filter(Boolean).join(' · ') || 'Medicação não informada',
          recency
        };
        const prev = byId.get(id);
        if (!prev || ts >= prev.timestamp) byId.set(id, normalized);
      });
      return Array.from(byId.values()).sort((a, b) => b.timestamp - a.timestamp);
    },

    rebuildIndex() {
      const db = this.getRawDB();
      const entries = Object.entries(db || {});
      const list = [];
      const activeUnit = (window.App && window.App.UnitsDB && typeof window.App.UnitsDB.getActiveUnit === 'function')
        ? window.App.UnitsDB.getActiveUnit()
        : null;
      const defaultUnitShort = activeUnit ? activeUnit.name.split(' Dr.')[0].split(' -')[0] : 'CAPS III';
      const defaultDoc = formatPrescriberDisplay('', window.App?.currentProfile);

      // Indexa todos os Alto-Custos (LME) ativos por pacienteId e por nome normalizado
      const allLmes = this.getAllLmeRecordsFallback();
      const lmesByNorm = new Map();
      const lmesByPatId = new Map();
      allLmes.forEach((lme) => {
        if (!lme || !lme.normalizedName) return;
        if (!lmesByNorm.has(lme.normalizedName)) lmesByNorm.set(lme.normalizedName, []);
        lmesByNorm.get(lme.normalizedName).push(lme);
        if (lme.pacienteId) {
          if (!lmesByPatId.has(lme.pacienteId)) lmesByPatId.set(lme.pacienteId, []);
          lmesByPatId.get(lme.pacienteId).push(lme);
        }
      });
      const consumedLmeIds = new Set();

      const collectPatientLmes = (normName, patId) => {
        const map = new Map();
        if (patId && lmesByPatId.has(patId)) {
          lmesByPatId.get(patId).forEach((l) => map.set(l.id, l));
        }
        if (normName && lmesByNorm.has(normName)) {
          lmesByNorm.get(normName).forEach((l) => map.set(l.id, l));
        }
        const arr = Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
        arr.forEach((l) => consumedLmeIds.add(l.id));
        return arr;
      };

      entries.forEach(([dbKey, records]) => {
        if (!dbKey || !Array.isArray(records)) return;
        const cleanName = dbKey.trim();
        if (!cleanName) return;

        const cloudPat = window.PrescriptRealtimeSync?.isCloudActive?.()
          ? (window.PrescriptRealtimeSync.getPatientByName(cleanName) ||
             window.PrescriptRealtimeSync.getPatientByName(cleanName.replace(/\s*\[PRONT\.[^\]]*\]\s*$/i, '').trim()))
          : null;
        let cns = cloudPat?.cns ? String(cloudPat.cns) : '';
        let prontuario = cloudPat?.prontuario ? String(cloudPat.prontuario) : '';
        const prontKeyMatch = cleanName.match(/\[PRONT\.\s*([^\]]+)\]/i);
        if (!prontuario && prontKeyMatch) prontuario = prontKeyMatch[1].trim();
        let pacienteId = cloudPat?.id ? String(cloudPat.id) : '';
        let birthDate = cloudPat?.dataNascimento ? String(cloudPat.dataNascimento) : '';
        const recipes = [];

        records.forEach((rec, rawIdx) => {
          if (!rec || typeof rec !== 'object') return;
          if (rec.status === 'cancelado' || rec.status === 'cancelada' || rec.status === 'arquivado') return;
          if (!this.canUserViewRecord(rec)) return;
          if (!cns && rec.cns) cns = String(rec.cns);
          if (!prontuario && rec.prontuario) prontuario = String(rec.prontuario);
          if (!pacienteId && rec.pacienteId) pacienteId = String(rec.pacienteId);
          if (!birthDate && (rec.birthDate || rec.nascimento)) birthDate = String(rec.birthDate || rec.nascimento);

          if (Array.isArray(rec.items) && rec.items.length > 0) {
            const parsedDate = parseRecordDate(rec.d, rec.createdAt);
            const ts = parsedDate ? parsedDate.getTime() : 0;
            const unitLabel = rec.unitName
              ? String(rec.unitName).split(' Dr.')[0].split(' -')[0]
              : defaultUnitShort;
            const rawDoctor = rec.doctor || rec.doctorName || rec.medicoNome || '';
            const docLabel = rawDoctor
              ? formatPrescriberDisplay(rawDoctor, null)
              : defaultDoc;

            recipes.push({
              id: rec.id || `${normalizeText(cleanName)}_${rawIdx}_${ts}`,
              rawIdx,
              dbKey,
              dateObj: parsedDate,
              hasTime: hasExplicitTime(rec.d, rec.createdAt),
              timestamp: ts,
              dateStr: rec.d || formatShortDate(parsedDate),
              unitName: unitLabel,
              doctorName: docLabel,
              status: rec.status || 'Impressa',
              items: rec.items,
              obs: rec.obs || '',
              mode: rec.mode || null,
              cns: rec.cns || cns
            });
          }
        });

        const hasOnlyInactiveRecords = records.length > 0 && recipes.length === 0 &&
          records.every((rec) => !rec || rec.status === 'cancelado' || rec.status === 'cancelada' || rec.status === 'arquivado');
        if (hasOnlyInactiveRecords) return;

        recipes.sort((a, b) => b.timestamp - a.timestamp);
        const lastRecipe = recipes[0] || null;
        const firstRecipe = recipes[recipes.length - 1] || null;
        const id = `pat_${hashName(cleanName)}_${cleanName.length}`;

        // Nome base sem sufixos de desambiguação (CNS / PRONT.)
        const baseName = cleanName
          .replace(/\s*\(CNS[^)]*\)\s*$/i, '')
          .replace(/\s*\[PRONT\.[^\]]*\]\s*$/i, '')
          .trim();
        const displayName = toTitleCase(baseName);
        const normBase = normalizeText(baseName);
        const patientLmes = collectPatientLmes(normBase, pacienteId);
        if (!cns && patientLmes[0]?.cns) cns = String(patientLmes[0].cns);
        const recentLme = patientLmes.find((l) => l.recency && l.recency.isRecent) || null;
        const lastLmeTs = patientLmes[0]?.timestamp || 0;
        const lastRecipeTs = lastRecipe ? lastRecipe.timestamp : 0;
        const combinedLastTs = Math.max(lastRecipeTs, lastLmeTs);
        const combinedLastAt = combinedLastTs > 0
          ? (lastLmeTs > lastRecipeTs ? patientLmes[0].dateObj : lastRecipe.dateObj)
          : null;

        list.push({
          id,
          pacienteId: pacienteId || '',
          dbKey,
          name: baseName,
          displayName,
          normalizedName: normBase,
          cns,
          prontuario,
          birthDate,
          lastRecipeAt: combinedLastAt,
          lastTimestamp: combinedLastTs,
          firstRecipeAt: firstRecipe ? firstRecipe.dateObj : (patientLmes[patientLmes.length - 1]?.dateObj || null),
          totalRecipes: recipes.length,
          lmes: patientLmes,
          totalLmes: patientLmes.length,
          recentLme,
          pinned: this.pinnedSet.has(dbKey) || (pacienteId && this.pinnedSet.has(pacienteId)) || Boolean(cloudPat?.fixado),
          recipes
        });
      });

      // Pacientes que possuem apenas Alto-Custo (LME) registrado (sem receitas comuns ainda)
      const orphanByNorm = new Map();
      allLmes.forEach((lme) => {
        if (!lme || consumedLmeIds.has(lme.id)) return;
        const key = lme.normalizedName;
        if (!key) return;
        if (!orphanByNorm.has(key)) orphanByNorm.set(key, []);
        orphanByNorm.get(key).push(lme);
      });

      orphanByNorm.forEach((lmesArr, normName) => {
        lmesArr.sort((a, b) => b.timestamp - a.timestamp);
        const latest = lmesArr[0];
        if (!latest) return;
        const baseName = String(latest.patientName || '').trim();
        const dbKey = baseName.toUpperCase();
        const cloudPat = window.PrescriptRealtimeSync?.isCloudActive?.()
          ? window.PrescriptRealtimeSync.getPatientByName(baseName)
          : null;
        const pacienteId = latest.pacienteId || cloudPat?.id || '';
        const cns = latest.cns || cloudPat?.cns || '';
        const prontuario = cloudPat?.prontuario ? String(cloudPat.prontuario) : '';
        const recentLme = lmesArr.find((l) => l.recency && l.recency.isRecent) || null;
        const displayName = toTitleCase(baseName);
        const id = `pat_${hashName(dbKey)}_${dbKey.length}`;

        list.push({
          id,
          pacienteId,
          dbKey,
          name: baseName,
          displayName,
          normalizedName: normName,
          cns,
          prontuario,
          birthDate: cloudPat?.dataNascimento ? String(cloudPat.dataNascimento) : '',
          lastRecipeAt: latest.dateObj || null,
          lastTimestamp: latest.timestamp || 0,
          firstRecipeAt: lmesArr[lmesArr.length - 1]?.dateObj || null,
          totalRecipes: 0,
          lmes: lmesArr,
          totalLmes: lmesArr.length,
          recentLme,
          pinned: this.pinnedSet.has(dbKey) || (pacienteId && this.pinnedSet.has(pacienteId)) || Boolean(cloudPat?.fixado),
          recipes: []
        });
      });

      // Detectar homônimos (mesmo nome normalizado) para desambiguação
      const nameCounts = new Map();
      list.forEach((p) => {
        nameCounts.set(p.normalizedName, (nameCounts.get(p.normalizedName) || 0) + 1);
      });
      list.forEach((p) => {
        p.isHomonym = (nameCounts.get(p.normalizedName) || 0) > 1;
        if (p.isHomonym) {
          const digits = String(p.cns || '').replace(/\D/g, '');
          if (p.prontuario) {
            p.disambigLabel = `Pront. ${p.prontuario}`;
          } else if (digits.length >= 4) {
            p.disambigLabel = `CNS ••${digits.slice(-4)}`;
          } else if (p.birthDate) {
            p.disambigLabel = `Nasc. ${p.birthDate}`;
          } else {
            p.disambigLabel = `${p.totalRecipes} rec.`;
          }
        } else {
          p.disambigLabel = '';
        }
      });

      this.patientsCache = list;
      this.rowMemo.clear();
      this.updateHeaderCounters();
    },

    updateHeaderCounters() {
      const total = this.patientsCache.length;
      const tabBadge = document.getElementById('tab-prontuario-count');
      if (tabBadge) tabBadge.textContent = String(total);

      const headerCounter = document.getElementById('panel-header-counter');
      if (headerCounter) {
        headerCounter.textContent = `${total} ${total === 1 ? 'paciente' : 'pacientes'}`;
      }
    },

    updateOfflineChip() {
      const chip = document.getElementById('panel-sync-chip');
      const text = document.getElementById('panel-sync-chip-text');
      if (!chip || !text) return;
      const isOffline = !navigator.onLine || (window.App && (!window.App.userUID || window.App.isAnonymous));
      const netLabel = isOffline ? 'Offline' : 'Online';

      if (this.isPrivacyLocked && this.activeView === 'prontuario') {
        chip.classList.add('is-protected');
        chip.classList.remove('hidden');
        chip.setAttribute('title', `Proteção LGPD ativa — prontuário oculto por inatividade (${netLabel})`);
        text.innerHTML = `<svg class="panel-sync-lock-ico" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg><span>Sessão Protegida • ${netLabel}</span>`;
        return;
      }

      chip.classList.remove('is-protected');
      if (isOffline && this.activeView === 'prontuario') {
        chip.setAttribute('title', 'Modo offline — mostrando receitas salvas localmente');
        text.textContent = 'Offline';
        chip.classList.remove('hidden');
      } else {
        chip.classList.add('hidden');
      }
    },

    /* ----------------------------------------------------------------------
       8. TROCA DE VISÕES (Prescrição <-> Prontuário) + A4 SOMENTE LEITURA
       ---------------------------------------------------------------------- */
    open(options = {}) {
      // Fecha módulos concorrentes sincronamente no mesmo tick (sem expor Prescrição)
      try { if (window.LmeStudio?.isActive?.()) window.LmeStudio.exitMode({ silent: true, keepPreviewUntilReplaced: true }); } catch (_) {}
      try { if (window.PrescriptInternamento?.isActive?.()) window.PrescriptInternamento.exitMode(true); } catch (_) {}
      try { if (window.PrescriptAgenda?.ui?.close) window.PrescriptAgenda.ui.close(); } catch (_) {}
      try { if (window.PrescriptManual?.close) window.PrescriptManual.close(); } catch (_) {}
      try { if (window.PrescriptRT?.active || document.body.classList.contains('rt-mode-active')) window.PrescriptRT?.close?.(); } catch (_) {}
      document.body.classList.remove('rt-mode-active', 'manual-mode-active', 'agenda-mode-active');

      this.rebuildIndex();
      this.switchView('prontuario');

      if (options.patientId) {
        this.openPatient(options.patientId);
      } else if (options.patientName) {
        const norm = normalizeText(options.patientName);
        const exact = this.patientsCache.find((p) => p.normalizedName === norm);
        if (exact) {
          this.openPatient(exact.id);
        } else {
          this.setSearchQuery(options.patientName);
        }
      }
    },

    // T06.1: método close() explícito para módulos irmãos (ex.: Residências Terapêuticas)
    close() {
      if (this.activeView !== 'prescricao') {
        this.isRenderingHistoryA4 = false;
        this.switchView('prescricao');
      } else {
        document.querySelector('.preview-pane')?.classList.remove('is-history-preview', 'is-history-empty', 'is-mobile-fullscreen-preview');
      }
    },

    // T06.6: limpeza integral de RAM, DOM e timers no logout (LGPD)
    resetForLogout() {
      clearTimeout(this.inactivityTimer);
      clearTimeout(this.cnsRemaskTimer);
      clearInterval(this.privacyElapsedTimer);
      clearTimeout(this.searchTimer);
      clearTimeout(this.scrollHideTimer);
      clearTimeout(this.detailScrollTimer);
      clearInterval(this._typeTimer);
      this.inactivityTimer = null;
      this.cnsRemaskTimer = null;
      this.privacyElapsedTimer = null;
      this._typeTimer = null;
      this.isPrivacyLocked = false;
      this.isRenderingHistoryA4 = false;
      this.patientsCache = [];
      this.filteredPatients = [];
      this.flatRenderRows = [];
      this.rowMemo?.clear?.();
      this.pinnedSet?.clear?.();
      this.undoSnapshot = null;
      this.savedLivePrescription = null;
      this.loadedHistoryMeta = null;
      this._pendingLoadedCns = '';
      this._pendingLoadedPatientKey = '';
      this.selectedPatientId = null;
      this.selectedRecipeId = null;
      this.selectedLmeId = null;
      this.subView = 'patients';
      this.searchQuery = '';
      this.detailMedQuery = '';
      this.clearLoadedHistoryLink();
      ['pront-patients-listbox', 'pront-patient-card', 'pront-timeline-list'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '';
      });
      document.body.classList.remove('pront-privacy-locked', 'prontuario-mobile-open');
      this.close();
      try { localStorage.removeItem(PINNED_STORAGE_KEY); } catch (_) {}
    },

    switchView(targetView) {
      if (targetView !== 'prescricao' && targetView !== 'prontuario') return;
      const prevView = this.activeView;
      this.activeView = targetView;

      const sidebar = document.getElementById('prescription-pro-sidebar');
      const seg = document.getElementById('panel-mode-segmented');
      const tabPresc = document.getElementById('tab-prescricao');
      const tabPront = document.getElementById('tab-prontuario');
      const panePresc = document.getElementById('panel-view-prescricao');
      const panePront = document.getElementById('panel-view-prontuario');
      const backBtn = document.getElementById('panel-header-back-btn');
      const counter = document.getElementById('panel-header-counter');

      if (seg) seg.setAttribute('data-active', targetView);
      if (tabPresc) {
        tabPresc.setAttribute('aria-selected', targetView === 'prescricao' ? 'true' : 'false');
        tabPresc.tabIndex = targetView === 'prescricao' ? 0 : -1;
      }
      if (tabPront) {
        tabPront.setAttribute('aria-selected', targetView === 'prontuario' ? 'true' : 'false');
        tabPront.tabIndex = targetView === 'prontuario' ? 0 : -1;
      }
      if (sidebar) {
        sidebar.classList.toggle('is-prontuario-active', targetView === 'prontuario');
      }
      document.body.classList.toggle('prontuario-mobile-open', targetView === 'prontuario');

      // Morph do título do cabeçalho
      this.morphHeaderTitle(targetView === 'prontuario' ? (this.subView === 'detail' ? 'Receitas do paciente' : 'Pacientes') : 'Prescrição médica');
      if (sidebar) {
        sidebar.setAttribute('data-pront-subview', targetView === 'prontuario' ? this.subView : 'prescricao');
      }
      if (backBtn) backBtn.classList.toggle('hidden', targetView !== 'prontuario');
      if (counter) counter.classList.toggle('hidden', targetView !== 'prontuario' || this.subView === 'detail');

      // Atualiza barra lateral de navegação (Prescrição vs Pacientes)
      const navPresc = document.getElementById('nav-item-prescription');
      const navPat = document.getElementById('nav-item-patients');
      if (navPresc && navPat) {
        document.querySelectorAll('.sidebar-nav-item').forEach((el) => el.classList.remove('active'));
        if (targetView === 'prontuario') {
          navPat.classList.add('active');
        } else {
          navPresc.classList.add('active');
        }
      }

      if (targetView === 'prontuario') {
        // Salva estado vivo da prescrição para restaurar ao sair da pré-visualização A4
        if (prevView === 'prescricao') {
          this.savedLivePrescription = this.captureCurrentPrescriptionSnapshot();
        }
        if (panePresc) panePresc.hidden = true;
        if (panePront) {
          panePront.hidden = false;
          panePront.classList.remove('view-enter-from-left', 'view-enter-from-right');
        }
        this.rebuildIndex();
        this.updateOfflineChip();
        this.syncFilterPill(true, 'pront-filter-chips');
        this.renderPatientsList(false);
        this.updateA4PreviewState();
        this.resetInactivityTimer();

        // Foco acessível vai para a busca (ou permanece no botão Retomar se bloqueado por LGPD)
        setTimeout(() => {
          if (this.isPrivacyLocked) {
            document.body.classList.add('pront-privacy-locked');
            document.getElementById('pront-privacy-resume-btn')?.focus({ preventScroll: true });
            return;
          }
          if (this.subView === 'patients') {
            document.getElementById('pront-search-input')?.focus();
          }
        }, 60);
      } else {
        // Voltando à Prescrição
        document.body.classList.remove('pront-privacy-locked');
        this.closeAllPopovers();
        this.exitHistoryA4Preview();
        if (panePront) panePront.hidden = true;
        if (panePresc) {
          panePresc.hidden = false;
          panePresc.classList.remove('view-enter-from-left', 'view-enter-from-right');
          void panePresc.offsetWidth;
          panePresc.classList.add('view-enter-from-left');
        }
        this.updateOfflineChip();
        this.syncPrescriptionStateUI();

        setTimeout(() => {
          document.getElementById('patient-name')?.focus();
        }, 60);
      }
    },

    morphHeaderTitle(newTitle) {
      const el = document.getElementById('panel-header-title');
      if (!el) return;
      if (this._titleMorphTimer) {
        clearTimeout(this._titleMorphTimer);
        this._titleMorphTimer = null;
      }
      el.classList.remove('is-morphing');
      if (el.textContent !== newTitle) {
        el.textContent = newTitle;
      }
    },

    announce(msg) {
      const live = document.getElementById('pront-aria-live');
      if (!live) return;
      live.textContent = '';
      setTimeout(() => { live.textContent = msg; }, 20);
    },

    /* ----------------------------------------------------------------------
       9. FILTRAGEM, ORDENAÇÃO, AGRUPAMENTO E VIRTUALIZAÇÃO (VISÃO 1)
       ---------------------------------------------------------------------- */
    applyFiltersAndSort() {
      const q = normalizeText(this.searchQuery);
      const now = Date.now();
      const startToday = new Date();
      startToday.setHours(0, 0, 0, 0);
      const todayMs = startToday.getTime();

      let list = this.patientsCache.filter((p) => {
        if (this.filterChip === 'hoje') {
          if (!p.lastTimestamp || p.lastTimestamp < todayMs) return false;
        } else if (this.filterChip === '7d') {
          if (!p.lastTimestamp || (now - p.lastTimestamp) > 7 * 86400000) return false;
        } else if (this.filterChip === '30d') {
          if (!p.lastTimestamp || (now - p.lastTimestamp) > 30 * 86400000) return false;
        } else if (this.filterChip === 'lme') {
          if (!p.totalLmes || p.totalLmes <= 0) return false;
        } else if (this.filterChip === 'fixados') {
          if (!p.pinned) return false;
        }

        if (q) {
          // Bug #24: separa pesquisa textual de numérica para que "NOME ERRADO 111" não case só por "111" no CNS
          const isNumericQuery = /^[0-9.\-/\s]+$/.test(q);
          const qDigits = q.replace(/\D/g, '');
          const cnsNorm = p.cns ? normalizeText(p.cns) : '';
          const cnsDigits = cnsNorm.replace(/\D/g, '');
          const prontNorm = p.prontuario ? normalizeText(p.prontuario) : '';

          const matchName = p.normalizedName.includes(q);
          const matchCns = isNumericQuery
            ? Boolean(qDigits && cnsDigits && cnsDigits.includes(qDigits))
            : Boolean(cnsNorm && cnsNorm.includes(q));
          const matchPront = Boolean(prontNorm && prontNorm.includes(q));
          const matchDate = Boolean(p.lastRecipeAt && normalizeText(formatShortDate(p.lastRecipeAt)).includes(q));
          const matchMed = p.recipes.some((r) =>
            r.items.some((it) => normalizeText(it.med).includes(q))
          );
          const matchLme = (p.lmes || []).some((l) =>
            normalizeText(l.cidCode).includes(q) ||
            (l.items || []).some((it) => normalizeText(it.med).includes(q))
          );
          if (!matchName && !matchCns && !matchPront && !matchDate && !matchMed && !matchLme) return false;
        }
        return true;
      });

      list = list.slice();
      if (this.sortBy === 'nome') {
        list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
      } else if (this.sortBy === 'receitas') {
        list.sort((a, b) => (b.totalRecipes - a.totalRecipes) || (b.lastTimestamp - a.lastTimestamp));
      } else {
        // Mais recentes (padrão) — fixados mantêm destaque natural quando filtrados
        list.sort((a, b) => (b.lastTimestamp - a.lastTimestamp) || a.displayName.localeCompare(b.displayName, 'pt-BR'));
      }

      this.filteredPatients = list;
      return list;
    },

    renderPatientsList(withStagger = false) {
      const container = document.getElementById('pront-patients-listbox');
      if (!container) return;

      if (this.isLoading) {
        this._lastPatientsListSig = null;
        container.innerHTML = Array.from({ length: 6 }, () => '<div class="pront-skeleton-row" aria-hidden="true"></div>').join('');
        return;
      }

      if (this.hasLoadError) {
        this._lastPatientsListSig = null;
        container.innerHTML = `
          <div class="pront-state-box is-error" role="alert">
            <div class="pront-state-icon">${ICO.alert}</div>
            <h3 class="pront-state-title">Não foi possível carregar o prontuário</h3>
            <p class="pront-state-desc">Verifique sua conexão ou tente recarregar os dados salvos localmente.</p>
            <button type="button" class="pront-confirm-btn is-danger" id="pront-retry-btn">Tentar novamente</button>
          </div>
        `;
        container.querySelector('#pront-retry-btn')?.addEventListener('click', () => {
          this.hasLoadError = false;
          this.rebuildIndex();
          this.renderPatientsList(true);
        });
        return;
      }

      const list = this.applyFiltersAndSort();

      if (this.patientsCache.length === 0) {
        this._lastPatientsListSig = null;
        container.innerHTML = `
          <div class="pront-state-box">
            <div class="pront-state-icon">${ICO.doc}</div>
            <h3 class="pront-state-title">Nenhuma receita salva</h3>
            <p class="pront-state-desc">Nenhuma receita salva. As receitas impressas aparecem aqui.</p>
          </div>
        `;
        return;
      }

      if (list.length === 0) {
        this._lastPatientsListSig = null;
        const safeQ = escapeHtml(this.searchQuery.trim());
        const msg = safeQ
          ? `Nenhum paciente encontrado para '${safeQ}'`
          : 'Nenhum paciente corresponde a este filtro';
        container.innerHTML = `
          <div class="pront-state-box">
            <div class="pront-state-icon">${ICO.search}</div>
            <h3 class="pront-state-title">${msg}</h3>
            <button type="button" class="pront-ghost-btn" id="pront-clear-empty-btn" style="height:36px !important;">Limpar busca</button>
          </div>
        `;
        container.querySelector('#pront-clear-empty-btn')?.addEventListener('click', () => {
          this.setSearchQuery('');
          this.setFilterChip('todos');
        });
        return;
      }

      // Se houver > VIRTUALIZAR_ACIMA_DE linhas, usa windowing virtualizado a 60fps
      if (list.length > VIRTUALIZAR_ACIMA_DE) {
        this.renderVirtualizedPatientsList(container, list);
        return;
      }

      // Paginação incremental (PAGINA_PACIENTES por vez)
      const slice = list.slice(0, this.visibleLimit);
      const renderSig = [
        this.sortBy,
        this.filterChip,
        this.searchQuery,
        this.visibleLimit,
        list.length,
        slice.map((p) => `${p.id}:${p.pinned ? 1 : 0}:${p.totalRecipes}:${p.lastRecipeAt || 0}:${p.id === this.selectedPatientId ? 1 : 0}`).join('|')
      ].join('::');

      // Se a lista já está idêntica no DOM e não é abertura com stagger, evita re-render/flicker
      if (!withStagger && this._lastPatientsListSig === renderSig && container.querySelector('.pront-patient-row')) {
        return;
      }
      this._lastPatientsListSig = renderSig;

      // Captura nós existentes e posições para reconciliação sem piscar (FLIP suave só em linhas que mudam)
      const existingRowsMap = new Map();
      const prevTopMap = new Map();
      if (!withStagger) {
        container.querySelectorAll(':scope > .pront-patient-row[data-patient-id]').forEach((row) => {
          const pid = row.dataset.patientId;
          if (!pid) return;
          existingRowsMap.set(pid, row);
          prevTopMap.set(pid, row.getBoundingClientRect().top);
        });
      }

      const canReconcile = !withStagger && existingRowsMap.size > 0;
      const cleanupAnimClass = (el, cls, fallbackMs) => {
        if (!el) return;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          el.classList.remove(cls);
          el.style.removeProperty('animation-delay');
        };
        el.addEventListener('animationend', finish, { once: true });
        setTimeout(finish, fallbackMs);
      };

      if (canReconcile) {
        const frag = document.createDocumentFragment();
        const parser = document.createElement('div');
        const reusedRows = [];
        const newRows = [];
        let currentBucket = null;

        slice.forEach((p, idx) => {
          if (this.sortBy === 'recentes') {
            const bucket = getPeriodBucket(p.lastRecipeAt);
            if (bucket !== currentBucket) {
              currentBucket = bucket;
              const hdr = document.createElement('div');
              hdr.className = 'pront-group-header';
              hdr.setAttribute('role', 'presentation');
              hdr.textContent = bucket;
              frag.appendChild(hdr);
            }
          }

          const existing = existingRowsMap.get(p.id);
          if (existing) {
            // Reutiliza o mesmo elemento DOM (nunca reseta animação CSS!)
            const isSelected = p.id === this.selectedPatientId;
            const isFocused = idx === this.focusedPatientIndex;
            existing.classList.remove('is-stagger-in', 'is-soft-enter');
            existing.style.removeProperty('animation-delay');
            existing.classList.toggle('is-selected', isSelected);
            existing.setAttribute('aria-selected', isSelected ? 'true' : 'false');
            existing.dataset.index = String(idx);
            existing.tabIndex = isFocused ? 0 : -1;

            // Atualiza apenas conteúdo interno se busca/pin/contagem mudou
            const nameEl = existing.querySelector('.pront-patient-name');
            if (nameEl) nameEl.innerHTML = highlightMatch(p.displayName, this.searchQuery);
            const metaEl = existing.querySelector('.pront-patient-meta');
            if (metaEl) {
              metaEl.textContent = this.formatPatientRowMeta(p);
            }
            const nameLine = existing.querySelector('.pront-patient-name-line');
            if (nameLine) {
              let lmePill = nameLine.querySelector('.pront-lme-pill');
              if (p.totalLmes > 0) {
                if (!lmePill) {
                  lmePill = document.createElement('span');
                  nameLine.appendChild(lmePill);
                }
                lmePill.className = `pront-lme-pill${p.recentLme ? ' is-recent' : ''}`;
                lmePill.textContent = p.recentLme ? 'LME <6m' : 'LME';
                lmePill.title = p.recentLme
                  ? `Alto-Custo recente gerado em ${p.recentLme.recency.issuedStr} (${p.recentLme.recency.remainingText})`
                  : `${p.totalLmes} Alto-Custo (LME) registrado · pronto para renovação`;
              } else if (lmePill) {
                lmePill.remove();
              }

              let pinIcon = nameLine.querySelector('.pront-patient-pin-icon');
              if (p.pinned && !pinIcon) {
                pinIcon = document.createElement('span');
                pinIcon.className = 'pront-patient-pin-icon';
                pinIcon.title = 'Paciente fixado';
                pinIcon.innerHTML = ICO.pin;
                nameLine.appendChild(pinIcon);
              } else if (!p.pinned && pinIcon) {
                pinIcon.remove();
              }
            }
            frag.appendChild(existing);
            reusedRows.push({ el: existing, pid: p.id });
          } else {
            parser.innerHTML = this.renderPatientRowHTML(p, idx, -1).trim();
            const freshRow = parser.firstElementChild;
            if (freshRow) {
              frag.appendChild(freshRow);
            }
          }
        });

        if (list.length > slice.length) {
          const remaining = list.length - slice.length;
          const moreBtn = document.createElement('button');
          moreBtn.type = 'button';
          moreBtn.className = 'pront-load-more-btn';
          moreBtn.id = 'pront-load-more-btn';
          moreBtn.textContent = `Carregar mais pacientes (${remaining} restantes)`;
          frag.appendChild(moreBtn);
        }

        container.replaceChildren(frag);

        // FLIP suave apenas para linhas que realmente mudaram de posição vertical
        if (!prefersReducedMotion() && reusedRows.length > 0 && reusedRows.length <= 40) {
          const moves = [];
          reusedRows.forEach(({ el, pid }) => {
            const oldTop = prevTopMap.get(pid);
            if (oldTop == null) return;
            const newTop = el.getBoundingClientRect().top;
            const dy = Math.round(oldTop - newTop);
            if (Math.abs(dy) >= 2 && Math.abs(dy) <= 420) {
              moves.push({ el, dy });
            }
          });
          if (moves.length > 0) {
            moves.forEach(({ el, dy }) => {
              el.style.transition = 'none';
              el.style.transform = `translate3d(0, ${dy}px, 0)`;
            });
            requestAnimationFrame(() => {
              moves.forEach(({ el }) => {
                el.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
                el.style.transform = 'translate3d(0, 0, 0)';
              });
              setTimeout(() => {
                moves.forEach(({ el }) => {
                  el.style.transition = '';
                  el.style.transform = '';
                });
              }, 230);
            });
          }
        }
        newRows.forEach((row) => cleanupAnimClass(row, 'is-soft-enter', 220));
      } else {
        const htmlParts = [];
        let currentBucket = null;
        let animIdx = 0;
        const allowStagger = withStagger && !prefersReducedMotion();

        slice.forEach((p, idx) => {
          if (this.sortBy === 'recentes') {
            const bucket = getPeriodBucket(p.lastRecipeAt);
            if (bucket !== currentBucket) {
              currentBucket = bucket;
              htmlParts.push(`<div class="pront-group-header" role="presentation">${bucket}</div>`);
            }
          }
          htmlParts.push(this.renderPatientRowHTML(p, idx, allowStagger ? animIdx++ : -1));
        });

        if (list.length > slice.length) {
          const remaining = list.length - slice.length;
          htmlParts.push(`
            <button type="button" class="pront-load-more-btn" id="pront-load-more-btn">
              Carregar mais pacientes (${remaining} restantes)
            </button>
          `);
        }

        container.innerHTML = htmlParts.join('');

        // Limpa .is-stagger-in após a entrada única (evita re-disparo futuro e conflito com :hover)
        if (allowStagger) {
          container.querySelectorAll('.pront-patient-row.is-stagger-in').forEach((row, i) => {
            cleanupAnimClass(row, 'is-stagger-in', 320 + i * 24);
          });
        }
      }

      container.querySelector('#pront-load-more-btn')?.addEventListener('click', () => {
        this.visibleLimit += PAGINA_PACIENTES;
        this.renderPatientsList(false);
      });

      if (this.searchQuery.trim()) {
        this.announce(`${list.length} ${list.length === 1 ? 'paciente encontrado' : 'pacientes encontrados'}`);
      }
    },

    formatPatientRowMeta(p) {
      const parts = [];
      if (p.totalRecipes > 0) {
        parts.push(`${p.totalRecipes} ${p.totalRecipes === 1 ? 'receita' : 'receitas'}`);
      }
      if (p.totalLmes > 0) {
        parts.push(
          p.totalRecipes === 0
            ? `${p.totalLmes} ${p.totalLmes === 1 ? 'Alto-Custo (LME)' : 'Alto-Custos (LME)'}`
            : `${p.totalLmes} LME`
        );
      }
      if (parts.length === 0) return 'Sem registros salvos';
      const dtStr = p.lastRecipeAt ? formatShortDate(p.lastRecipeAt) : '';
      return dtStr ? `${parts.join(' · ')} · ${p.totalRecipes === 0 ? 'último' : 'última'} em ${dtStr}` : parts.join(' · ');
    },

    renderPatientRowHTML(p, idx, staggerIdx = -1) {
      const isSelected = p.id === this.selectedPatientId;
      const isFocused = idx === this.focusedPatientIndex;
      const grad = getAvatarGradient(p.displayName);
      const inits = escapeHtml(getInitials(p.displayName));
      const nameHtml = highlightMatch(p.displayName, this.searchQuery);
      const metaText = this.formatPatientRowMeta(p);
      const relChip = p.lastRecipeAt ? getRelativeDateChip(p.lastRecipeAt) : '';
      const lmePillHtml = p.totalLmes > 0
        ? `<span class="pront-lme-pill${p.recentLme ? ' is-recent' : ''}" title="${escapeHtml(p.recentLme ? `Alto-Custo recente gerado em ${p.recentLme.recency.issuedStr} (${p.recentLme.recency.remainingText})` : `${p.totalLmes} Alto-Custo (LME) registrado · pronto para renovação`)}">${p.recentLme ? 'LME &lt;6m' : 'LME'}</span>`
        : '';
      const quickActionHtml = p.totalRecipes > 0
        ? `<button type="button" class="pront-quick-use-btn" data-quick-patient-id="${escapeHtml(p.id)}" title="Carregar última receita deste paciente em 1 clique">Usar última</button>`
        : (p.totalLmes > 0
          ? `<button type="button" class="pront-quick-use-btn is-lme" data-quick-lme-patient-id="${escapeHtml(p.id)}" title="Renovar último Alto-Custo (LME) deste paciente">Renovar</button>`
          : '');
      // Sem stagger individual por linha (evita buraco preto no meio da lista)
      const staggerClass = '';
      const staggerStyle = '';

      return `
        <div class="pront-patient-row${isSelected ? ' is-selected' : ''}${staggerClass}"${staggerStyle}
          role="option"
          id="pront-opt-${escapeHtml(p.id)}"
          data-patient-id="${escapeHtml(p.id)}"
          data-index="${idx}"
          aria-selected="${isSelected ? 'true' : 'false'}"
          tabindex="${isFocused ? '0' : '-1'}">
          <div class="pront-avatar" style="background:${grad};" aria-hidden="true">${inits}</div>
          <div class="pront-patient-info">
            <div class="pront-patient-name-line">
              <span class="pront-patient-name" title="${escapeHtml(p.displayName)}">${nameHtml}</span>
              ${lmePillHtml}
              ${p.disambigLabel ? `<span class="pront-patient-disambig">${escapeHtml(p.disambigLabel)}</span>` : ''}
              ${p.pinned ? `<span class="pront-patient-pin-icon" title="Paciente fixado">${ICO.pin}</span>` : ''}
            </div>
            <div class="pront-patient-meta">${escapeHtml(metaText)}</div>
          </div>
          <div class="pront-patient-right">
            ${quickActionHtml}
            ${relChip ? `<span class="pront-date-chip">${escapeHtml(relChip)}</span>` : ''}
            <span class="pront-row-chevron">${ICO.chevronRight}</span>
          </div>
        </div>
      `;
    },

    /* Virtualização (windowing) para listas > 100 linhas — mantém 60fps mesmo com 500+ pacientes */
    renderVirtualizedPatientsList(container, list) {
      const ROW_H = 68;
      const HEADER_H = 34;
      const flat = [];
      let currentBucket = null;
      let y = 0;

      list.forEach((p, idx) => {
        if (this.sortBy === 'recentes') {
          const bucket = getPeriodBucket(p.lastRecipeAt);
          if (bucket !== currentBucket) {
            currentBucket = bucket;
            flat.push({ type: 'header', label: bucket, top: y, height: HEADER_H });
            y += HEADER_H;
          }
        }
        flat.push({ type: 'row', patient: p, idx, top: y, height: ROW_H });
        y += ROW_H;
      });

      this.flatRenderRows = flat;
      const totalHeight = y;

      let viewport = container.querySelector('.pront-virtual-canvas');
      if (!viewport) {
        container.innerHTML = `<div class="pront-virtual-canvas" style="position:relative; width:100%;"></div>`;
        viewport = container.querySelector('.pront-virtual-canvas');
      }
      viewport.style.height = `${totalHeight}px`;

      const renderWindow = () => {
        const activeRow = document.activeElement && viewport.contains(document.activeElement)
          ? document.activeElement.closest('.pront-patient-row[data-patient-id]')
          : null;
        const focusedPid = activeRow ? activeRow.dataset.patientId : null;

        const scrollTop = container.scrollTop;
        const viewH = container.clientHeight || 520;
        const overscan = 240;
        const minY = Math.max(0, scrollTop - overscan);
        const maxY = scrollTop + viewH + overscan;

        const visibleHtml = [];
        for (let i = 0; i < flat.length; i++) {
          const item = flat[i];
          if (item.top + item.height < minY) continue;
          if (item.top > maxY) break;
          if (item.type === 'header') {
            visibleHtml.push(`<div class="pront-group-header" style="position:absolute !important; top:${item.top}px; left:0; right:0;" role="presentation">${item.label}</div>`);
          } else {
            const rowHtml = this.renderPatientRowHTML(item.patient, item.idx, -1)
              .replace('<div class="pront-patient-row', `<div style="position:absolute; top:${item.top}px; left:0; right:0;" class="pront-patient-row`);
            visibleHtml.push(rowHtml);
          }
        }
        viewport.innerHTML = visibleHtml.join('');

        if (focusedPid) {
          const restored = viewport.querySelector(`.pront-patient-row[data-patient-id="${CSS.escape(focusedPid)}"]`);
          if (restored) restored.focus({ preventScroll: true });
        }
      };

      this._virtualRenderFn = renderWindow;
      renderWindow();
    },

    /* Atualiza seleção de linha SEM re-renderizar a lista inteira (compatível com lista virtualizada > 100) */
    updateRowSelectionInPlace(newIdx) {
      const container = document.getElementById('pront-patients-listbox');
      if (!container) return;
      this.focusedPatientIndex = Math.max(0, Math.min(newIdx, this.filteredPatients.length - 1));
      const p = this.filteredPatients[this.focusedPatientIndex];
      if (!p) return;
      this.selectedPatientId = p.id;

      // Se a lista está virtualizada e a linha-alvo saiu do overscan, rola até ela e remonta a janela antes de focar
      if (this.filteredPatients.length > VIRTUALIZAR_ACIMA_DE && Array.isArray(this.flatRenderRows)) {
        let targetRow = container.querySelector(`.pront-patient-row[data-patient-id="${CSS.escape(p.id)}"]`);
        if (!targetRow) {
          const flatEntry = this.flatRenderRows.find((it) => it.type === 'row' && it.patient && it.patient.id === p.id);
          if (flatEntry) {
            const viewH = container.clientHeight || 520;
            if (flatEntry.top < container.scrollTop) {
              container.scrollTop = flatEntry.top;
            } else if (flatEntry.top + flatEntry.height > container.scrollTop + viewH) {
              container.scrollTop = Math.max(0, flatEntry.top + flatEntry.height - viewH);
            }
            if (typeof this._virtualRenderFn === 'function') this._virtualRenderFn();
          }
        }
      }

      container.querySelectorAll('.pront-patient-row').forEach((row) => {
        const match = row.dataset.patientId === p.id;
        row.classList.toggle('is-selected', match);
        row.setAttribute('aria-selected', match ? 'true' : 'false');
        row.tabIndex = match ? 0 : -1;
        if (match) {
          row.focus({ preventScroll: false });
          row.scrollIntoView({ block: 'nearest' });
        }
      });
    },

    /* ----------------------------------------------------------------------
       10. VISÃO 2: DETALHE DO PACIENTE E LINHA DO TEMPO DE RECEITAS
       ---------------------------------------------------------------------- */
    openPatient(patientId) {
      const patient = this.patientsCache.find((p) => p.id === patientId);
      if (!patient) return;

      this.selectedPatientId = patient.id;
      this.subView = 'detail';
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        window.PrescriptRealtimeSync.subscribePatientPrescriptions(patient.pacienteId || patient.dbKey, { pageSize: 50 });
      }
      if (window.PrescriptAudit && typeof window.PrescriptAudit.log === 'function') {
        window.PrescriptAudit.log('visualizou_prontuario', {
          entidade: 'paciente',
          entidadeId: patient.id,
          detalhesResumidos: 'Abertura de histórico clínico na aba Pacientes'
        });
      }
      this.detailPeriodFilter = 'todos';
      this.detailTypeFilter = 'tudo';
      this.detailMedQuery = '';
      this.inlineConfirmRecipeId = null;
      this.openMoreMenuRecipeId = null;
      this.cnsRevealed = !MASCARAR_CNS;
      if (this.cnsRemaskTimer) clearTimeout(this.cnsRemaskTimer);

      const medInput = document.getElementById('pront-detail-med-search');
      if (medInput) medInput.value = '';
      document.getElementById('pront-detail-med-clear')?.classList.add('hidden');
      document.querySelectorAll('#pront-detail-period-chips .pront-chip').forEach((c) => {
        const isAll = c.dataset.period === 'todos';
        c.classList.toggle('is-active', isAll);
        c.setAttribute('aria-pressed', isAll ? 'true' : 'false');
      });
      document.querySelectorAll('#pront-detail-type-chips .pront-chip').forEach((c) => {
        const isAll = c.dataset.type === 'tudo';
        c.classList.toggle('is-active', isAll);
        c.setAttribute('aria-pressed', isAll ? 'true' : 'false');
      });

      // Seleciona a receita mais recente (ou o LME mais recente caso só tenha Alto-Custo) para pré-visualização A4
      if (patient.recipes.length > 0) {
        this.selectedRecipeId = patient.recipes[0].id;
        this.selectedLmeId = null;
      } else if (patient.lmes && patient.lmes.length > 0) {
        this.selectedRecipeId = null;
        this.selectedLmeId = patient.lmes[0].id;
      } else {
        this.selectedRecipeId = null;
        this.selectedLmeId = null;
      }

      const listView = document.getElementById('prontuario-view-patients');
      const detailView = document.getElementById('prontuario-view-detail');
      const sidebar = document.getElementById('prescription-pro-sidebar');
      const counter = document.getElementById('panel-header-counter');
      if (listView) listView.classList.add('is-pushed-behind');
      if (detailView) {
        detailView.classList.add('is-active');
        detailView.setAttribute('aria-hidden', 'false');
      }
      if (sidebar) sidebar.setAttribute('data-pront-subview', 'detail');
      if (counter) counter.classList.add('hidden');
      this.morphHeaderTitle(patient.totalLmes > 0 ? 'Histórico do paciente' : 'Receitas do paciente');

      this.renderPatientDetail(true);
      this.updateA4PreviewState();
      requestAnimationFrame(() => {
        this.syncFilterPill(true, 'pront-detail-period-chips');
        this.syncFilterPill(true, 'pront-detail-type-chips');
      });
    },

    backToPatientsList() {
      this.subView = 'patients';
      this.selectedRecipeId = null;
      this.selectedLmeId = null;
      this.inlineConfirmRecipeId = null;
      this.openMoreMenuRecipeId = null;
      if (window.PrescriptRealtimeSync?.unregisterListener) {
        window.PrescriptRealtimeSync.unregisterListener('patient:prescricoes_detail');
      }
      if (this.cnsRemaskTimer) clearTimeout(this.cnsRemaskTimer);

      const listView = document.getElementById('prontuario-view-patients');
      const detailView = document.getElementById('prontuario-view-detail');
      const sidebar = document.getElementById('prescription-pro-sidebar');
      const counter = document.getElementById('panel-header-counter');
      if (listView) listView.classList.remove('is-pushed-behind');
      if (detailView) {
        detailView.classList.remove('is-active');
        detailView.setAttribute('aria-hidden', 'true');
      }
      if (sidebar) sidebar.setAttribute('data-pront-subview', 'patients');
      if (counter && this.activeView === 'prontuario') counter.classList.remove('hidden');
      if (this.activeView === 'prontuario') this.morphHeaderTitle('Pacientes');
      document.querySelector('.preview-pane')?.classList.remove('is-mobile-fullscreen-preview');

      this.updateA4PreviewState();
      setTimeout(() => {
        document.getElementById('pront-search-input')?.focus();
      }, 60);
    },

    renderPatientDetail(withStagger = false) {
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient) return;

      // Mantém estado do botão legado sincronizado
      const pinBtn = document.getElementById('pront-detail-pin-btn');
      const pinLabel = document.getElementById('pront-detail-pin-label');
      if (pinBtn) {
        pinBtn.classList.toggle('is-pinned', patient.pinned);
        pinBtn.setAttribute('aria-pressed', patient.pinned ? 'true' : 'false');
      }
      if (pinLabel) pinLabel.textContent = patient.pinned ? 'Fixado' : 'Fixar';

      // Revelação progressiva: exibe filtros/busca quando há 2+ registros (receitas + LMEs) ou filtro ativo
      const totalRecords = patient.recipes.length + (Array.isArray(patient.lmes) ? patient.lmes.length : 0);
      const hasActiveDetailFilter = this.detailPeriodFilter !== 'todos' || this.detailTypeFilter !== 'tudo' || Boolean(this.detailMedQuery.trim());
      const filtersWrap = document.getElementById('pront-detail-filters');
      if (filtersWrap) {
        filtersWrap.classList.toggle('is-auto-hidden', totalRecords < 2 && !hasActiveDetailFilter);
      }

      const secHead = document.getElementById('pront-recipes-section-head');
      const secTitle = document.getElementById('pront-recipes-section-title');
      const secHint = document.getElementById('pront-recipes-section-hint');
      const hasLmes = Array.isArray(patient.lmes) && patient.lmes.length > 0;
      if (secHead) {
        secHead.classList.toggle('hidden', hasLmes || this.detailTypeFilter === 'lme');
      }
      if (secTitle) {
        secTitle.textContent = patient.totalRecipes === 1
          ? '1 receita salva'
          : `${patient.totalRecipes} receitas salvas`;
      }
      if (secHint) {
        secHint.textContent = '';
        secHint.classList.add('hidden');
      }

      // Cartão limpo e acionável do paciente (avatar, resumo tabular, micro-tags reais, Fixar claro e slot inferior p/ Agendar)
      const cardEl = document.getElementById('pront-patient-card');
      if (cardEl) {
        const grad = getAvatarGradient(patient.displayName);
        const inits = escapeHtml(getInitials(patient.displayName));
        const hasCns = Boolean(patient.cns && String(patient.cns).trim());
        const cnsDisplay = hasCns ? maskCns(patient.cns, !this.cnsRevealed) : '';
        const statsStr = this.formatPatientRowMeta(patient);
        const age = computePatientAge(patient.birthDate);
        const rtHouse = getPatientRtHouse(patient);
        const hasPront = Boolean(patient.prontuario && String(patient.prontuario).trim());

        const metaTags = [];
        if (age !== null) {
          metaTags.push(`<span class="pront-patient-meta-tag">${escapeHtml(`${age} ${age === 1 ? 'ano' : 'anos'}`)}</span>`);
        }
        if (hasPront) {
          metaTags.push(`<span class="pront-patient-meta-tag">Pront. ${escapeHtml(patient.prontuario)}</span>`);
        }
        if (rtHouse) {
          metaTags.push(`<span class="pront-patient-meta-tag is-rt" title="Vinculado à Residência Terapêutica">${escapeHtml(rtHouse)}</span>`);
        }
        if (hasCns) {
          metaTags.push(`
            <span class="pront-patient-meta-tag is-cns">
              <span>CNS ${escapeHtml(cnsDisplay)}</span>
              <button type="button" class="pront-cns-action" id="pront-cns-toggle" title="${this.cnsRevealed ? 'Ocultar CNS' : 'Revelar CNS por 10 segundos'}" aria-label="${this.cnsRevealed ? 'Ocultar CNS' : 'Revelar CNS'}">
                ${this.cnsRevealed ? ICO.eyeOff : ICO.eye}
              </button>
              <button type="button" class="pront-cns-action" id="pront-cns-copy" title="Copiar CNS" aria-label="Copiar CNS">
                ${ICO.copy}
              </button>
            </span>
          `);
        }

        const pinLabelText = patient.pinned ? 'Desafixar paciente' : 'Fixar paciente no topo';

        cardEl.innerHTML = `
          <div class="pront-patient-card-top">
            <div class="pront-avatar pront-avatar-md" style="background:${grad};" aria-hidden="true">${inits}</div>
            <div class="pront-patient-card-body">
              <h3 class="pront-patient-card-name" title="${escapeHtml(patient.displayName)}">${escapeHtml(patient.displayName)}</h3>
              <div class="pront-patient-card-stats">${escapeHtml(statsStr)}</div>
              ${metaTags.length > 0 ? `<div class="pront-patient-meta-tags">${metaTags.join('')}</div>` : ''}
            </div>
            <button type="button" class="pront-pin-icon-btn${patient.pinned ? ' is-pinned' : ''}" id="pront-card-pin-btn" aria-pressed="${patient.pinned ? 'true' : 'false'}" aria-label="${pinLabelText}" title="${pinLabelText}">
              ${patient.pinned ? ICO.pinDiagFilled : ICO.pinDiag}
            </button>
          </div>
          <div class="pront-patient-card-footer" id="pront-patient-card-footer"></div>
        `;

        cardEl.querySelector('#pront-cns-toggle')?.addEventListener('click', () => this.toggleRevealCns());
        cardEl.querySelector('#pront-cns-copy')?.addEventListener('click', () => {
          if (patient.cns && navigator.clipboard) {
            navigator.clipboard.writeText(patient.cns).catch(() => {});
            this.showToast('CNS copiado para a área de transferência', null);
          }
        });
        cardEl.querySelector('#pront-card-pin-btn')?.addEventListener('click', () => {
          const nextPinned = !(this.pinnedSet.has(patient.dbKey) || (patient.pacienteId && this.pinnedSet.has(patient.pacienteId)));
          if (nextPinned) {
            this.pinnedSet.add(patient.dbKey);
            if (patient.pacienteId) this.pinnedSet.add(patient.pacienteId);
          } else {
            this.pinnedSet.delete(patient.dbKey);
            if (patient.pacienteId) this.pinnedSet.delete(patient.pacienteId);
          }
          this.savePinnedToStorage(patient, nextPinned);
          this.rebuildIndex();
          this.renderPatientDetail();
          this.renderPatientsList(false);
        });
      }

      this.renderRecipesTimeline(patient, withStagger);
      requestAnimationFrame(() => {
        this.syncFilterPill(true, 'pront-detail-period-chips');
        this.syncFilterPill(true, 'pront-detail-type-chips');
      });
    },

    toggleRevealCns() {
      if (this.cnsRemaskTimer) clearTimeout(this.cnsRemaskTimer);
      this.cnsRevealed = !this.cnsRevealed;
      this.renderPatientDetail();
      if (this.cnsRevealed && MASCARAR_CNS) {
        this.cnsRemaskTimer = setTimeout(() => {
          this.cnsRevealed = false;
          if (this.subView === 'detail') this.renderPatientDetail();
        }, 10000);
      }
    },

    getFilteredPatientLmes(patient) {
      if (this.detailTypeFilter === 'receitas') return [];
      const lmes = Array.isArray(patient.lmes) ? patient.lmes : [];
      if (lmes.length === 0) return [];
      const now = Date.now();
      const q = normalizeText(this.detailMedQuery);
      return lmes.filter((l) => {
        if (this.detailPeriodFilter === '30d' && l.timestamp && (now - l.timestamp) > 30 * 86400000) return false;
        if (this.detailPeriodFilter === '90d' && l.timestamp && (now - l.timestamp) > 90 * 86400000) return false;
        if (this.detailPeriodFilter === 'ano') {
          const year = new Date().getFullYear();
          if (!l.dateObj || l.dateObj.getFullYear() !== year) return false;
        }
        if (this.detailTypeFilter === 'controladas' && !hasControlledMedication(l.items)) {
          return false;
        }
        if (q) {
          const items = Array.isArray(l.items) ? l.items : [];
          const hasMed = items.some((it) =>
            normalizeText(it?.med).includes(q) || normalizeText(it?.poso).includes(q)
          );
          const hasCid = normalizeText(l.cidCode).includes(q) || normalizeText(l.cidDesc).includes(q);
          if (!hasMed && !hasCid) return false;
        }
        return true;
      });
    },

    getFilteredPatientRecipes(patient) {
      if (this.detailTypeFilter === 'lme') return [];
      const now = Date.now();
      const q = normalizeText(this.detailMedQuery);
      return patient.recipes.filter((r) => {
        if (this.detailPeriodFilter === '30d' && (now - r.timestamp) > 30 * 86400000) return false;
        if (this.detailPeriodFilter === '90d' && (now - r.timestamp) > 90 * 86400000) return false;
        if (this.detailPeriodFilter === 'ano') {
          const year = new Date().getFullYear();
          if (!r.dateObj || r.dateObj.getFullYear() !== year) return false;
        }
        if (this.detailTypeFilter === 'controladas' && !hasControlledMedication(r.items)) {
          return false;
        }
        if (q) {
          const hasMed = r.items.some((it) =>
            normalizeText(it.med).includes(q) || normalizeText(it.poso).includes(q)
          );
          if (!hasMed) return false;
        }
        return true;
      });
    },

    buildPatientLmesSectionHTML(patient, filteredLmes) {
      const lmes = Array.isArray(filteredLmes) ? filteredLmes : (Array.isArray(patient.lmes) ? patient.lmes : []);
      if (lmes.length === 0) return '';

      const newestLmeId = patient.lmes?.[0]?.id || lmes[0]?.id;

      const cardsHtml = lmes.map((lme) => {
        const isSel = lme.id === this.selectedLmeId;
        const isNewest = lme.id === newestLmeId;
        const rec = lme.recency || null;
        const isRec = Boolean(rec && rec.isRecent);
        const daysRem = rec ? Math.max(0, Number(rec.daysRemaining) || 0) : 0;
        const daysElap = rec ? Math.max(0, Number(rec.daysElapsed) || 0) : 0;
        const totalWindow = Math.max(1, daysElap + daysRem);
        const progressPct = isRec ? Math.max(3, Math.min(100, Math.round((daysElap / totalWindow) * 100))) : 100;
        const isEarlyFriction = isRec && daysRem > 30;
        const barStateCls = isEarlyFriction ? 'is-amber' : 'is-ready';

        // Bloco compacto de vigência integrado dentro do card do LME mais recente (elimina banner duplicado)
        let validityBlockHtml = '';
        if (rec && rec.valid && (isNewest || isRec)) {
          const validityCopy = isRec
            ? `Vigência 6 meses · faltam ${daysRem} ${daysRem === 1 ? 'dia' : 'dias'} (até ${rec.expiresStr})`
            : `Vigência 6 meses concluída · pronto para renovação`;
          validityBlockHtml = `
            <div class="pront-lme-validity ${barStateCls}" role="status">
              <div class="pront-lme-validity-line">
                <span class="pront-lme-validity-dot" aria-hidden="true"></span>
                <span class="pront-lme-validity-text">${escapeHtml(validityCopy)}</span>
              </div>
              <div class="pront-lme-progress-track" aria-hidden="true">
                <div class="pront-lme-progress-fill ${barStateCls}" style="width:${progressPct}%;"></div>
              </div>
            </div>
          `;
        }

        const items = Array.isArray(lme.items) ? lme.items : [];
        const medsHtml = items.length > 0
          ? items.map((it) => {
              const qArr = Array.isArray(it.monthlyQtys) && it.monthlyQtys.length === 6 ? it.monthlyQtys : null;
              const qtyLabel = qArr
                ? (qArr.every((v) => v === qArr[0]) ? `${qArr[0]}/mês × 6m` : `Total ${qArr.reduce((a, b) => a + (parseInt(b, 10) || 0), 0)} em 6m`)
                : '';
              const medLabel = formatMedSentenceCase(it.med || 'Medicação');
              const posoClean = stripUsoPrefix(it.poso || '');
              const ctrl = classifyMedControlBadge(it);
              return `
                <div class="pront-simple-med-row">
                  <div class="pront-simple-med-text">
                    <div class="pront-med-headline">
                      <span class="pront-simple-med-name">${highlightMatch(medLabel, this.detailMedQuery)}</span>
                      <div class="pront-med-inline-tags">
                        ${ctrl ? `<span class="pront-ctrl-badge ${ctrl.cls}" title="${escapeHtml(ctrl.title)}">${escapeHtml(ctrl.code)}</span>` : ''}
                        ${qtyLabel ? `<span class="pront-lme-qty-tag">${escapeHtml(qtyLabel)}</span>` : ''}
                      </div>
                    </div>
                    ${posoClean ? `<span class="pront-simple-med-poso">${highlightMatch(posoClean, this.detailMedQuery)}</span>` : ''}
                  </div>
                </div>
              `;
            }).join('')
          : `<div class="pront-simple-med-poso">Medicação não registrada</div>`;

        const docDisplay = lme.doctorName ? formatPrescriberDisplay(lme.doctorName, null) : '';
        const unitShort = lme.unitName ? String(lme.unitName).split(' Dr.')[0].split(' -')[0] : '';
        const metaText = [docDisplay, unitShort].filter(Boolean).join(' · ');

        const lmeHasTime = Boolean(lme.hasTime || (lme.dateIso && /T\d{2}:\d{2}/.test(lme.dateIso) && lme.dateObj && !(lme.dateObj.getHours() === 12 && lme.dateObj.getMinutes() === 0 && lme.dateObj.getSeconds() === 0)));
        const dateDisplay = lme.dateObj
          ? formatCompactDateTime(lme.dateObj, lmeHasTime)
          : (rec?.issuedStr || 'Data não registrada');

        const renewLabel = isEarlyFriction ? 'Antecipar / Duplicar LME' : 'Renovar Alto-Custo';
        const renewTitle = isEarlyFriction
          ? 'LME ainda dentro da vigência de 6 meses — abrir preenchido para antecipar ou duplicar laudo'
          : 'Abrir no Alto-Custo com todos os dados preenchidos para renovação';

        return `
          <article class="pront-lme-card${isSel ? ' is-selected' : ''}${isRec ? ' is-recent' : ''}"
            data-lme-id="${escapeHtml(lme.id)}"
            role="option"
            aria-selected="${isSel ? 'true' : 'false'}"
            tabindex="0">
            <div class="pront-lme-card-head">
              <div class="pront-lme-head-left">
                <div class="pront-lme-date-line">
                  <span class="pront-recipe-date">${escapeHtml(dateDisplay)}</span>
                  ${isNewest ? '<span class="pront-newest-pill">Mais recente</span>' : ''}
                </div>
                ${(metaText || lme.cidCode) ? `
                  <div class="pront-lme-meta-row">
                    ${metaText ? `<span class="pront-lme-meta-line">${escapeHtml(metaText)}</span>` : ''}
                    ${lme.cidCode ? `<span class="pront-lme-cid-chip" title="${escapeHtml(lme.cidDesc || '')}">CID ${escapeHtml(lme.cidCode)}</span>` : ''}
                  </div>
                ` : ''}
              </div>
              <span class="pront-card-chevron" aria-hidden="true">${ICO.chevronRight}</span>
            </div>

            ${validityBlockHtml}

            <div class="pront-simple-meds-list pront-lme-meds-list">
              ${medsHtml}
            </div>

            <div class="pront-recipe-actions pront-lme-actions" data-stop-card="1">
              <button type="button" class="pront-btn-lme-renew ${isEarlyFriction ? 'is-early-friction' : 'is-primary-renew'}" data-lme-action="renew-lme" data-lme-id="${escapeHtml(lme.id)}" title="${escapeHtml(renewTitle)}">
                ${ICO.repeat}
                <span>${escapeHtml(renewLabel)}</span>
              </button>
              <button type="button" class="pront-btn-dup-ghost pront-mobile-preview-btn" data-lme-action="preview-lme" data-lme-id="${escapeHtml(lme.id)}" title="Pré-visualizar laudo LME em A4">
                Ver LME
              </button>
            </div>
          </article>
        `;
      }).join('');

      return `
        <div class="pront-lme-group" id="pront-lme-section" role="region" aria-label="Alto-Custos (LME) do paciente">
          <div class="pront-inline-sec-head">
            <span class="pront-recipes-section-title">Alto-Custo (LME)</span>
            <span class="pront-sec-count-badge">${lmes.length}</span>
          </div>
          <div class="pront-lme-cards-stack">
            ${cardsHtml}
          </div>
        </div>
      `;
    },

    renderRecipesTimeline(patient, withStagger = false) {
      const listEl = document.getElementById('pront-timeline-list');
      if (!listEl) return;

      const AL = window.PrescriptAnimatedList;
      const useAL = Boolean(AL && !AL.isDisabled());
      const samePatient = this._lastTimelinePatientKey === patient.dbKey;
      const prevTimelineRects = (useAL && !withStagger && samePatient)
        ? AL.capturePositions(listEl, ':scope > .pront-recipe-card', (el) => el.getAttribute('data-recipe-id'))
        : null;
      this._lastTimelinePatientKey = patient.dbKey;

      const filteredLmes = this.getFilteredPatientLmes(patient);
      const hasLmes = filteredLmes.length > 0;
      const recipes = this.getFilteredPatientRecipes(patient);
      const hasActiveFilter = this.detailPeriodFilter !== 'todos' || this.detailTypeFilter !== 'tudo' || Boolean(this.detailMedQuery.trim());

      if (recipes.length === 0 && !hasLmes) {
        const msg = (patient.recipes.length === 0 && (!patient.lmes || patient.lmes.length === 0))
          ? 'Este paciente ainda não possui registros salvos.'
          : 'Nenhum registro encontrado para este filtro.';
        listEl.innerHTML = `
          <div class="pront-state-box">
            <div class="pront-state-icon">${ICO.doc}</div>
            <h3 class="pront-state-title">${msg}</h3>
            ${hasActiveFilter ? `<button type="button" class="pront-clear-filters-btn" data-action="reset-detail-filters">Limpar filtros</button>` : ''}
          </div>
        `;
        return;
      }

      if (recipes.length === 0 && hasLmes) {
        if (!this.selectedLmeId || !filteredLmes.some((l) => l.id === this.selectedLmeId)) {
          this.selectedLmeId = filteredLmes[0].id;
          this.selectedRecipeId = null;
        }
        const emptyRecipesNote = this.detailTypeFilter === 'lme'
          ? ''
          : (patient.recipes.length === 0
              ? `<div class="pront-lme-only-note">Nenhuma receita comum salva para este paciente.</div>`
              : `<div class="pront-lme-only-note">Nenhuma receita corresponde ao filtro atual.</div>`);
        listEl.innerHTML = `${this.buildPatientLmesSectionHTML(patient, filteredLmes)}${emptyRecipesNote}`;
        this.updateA4PreviewState();
        return;
      }

      // Garante que algum item visível esteja selecionado para o preview lateral
      const hasValidLmeSel = Boolean(this.selectedLmeId && hasLmes && filteredLmes.some((l) => l.id === this.selectedLmeId));
      if (!hasValidLmeSel && !recipes.some((r) => r.id === this.selectedRecipeId)) {
        this.selectedRecipeId = recipes[0].id;
        this.selectedLmeId = null;
        this.updateA4PreviewState();
      }

      const lmesSectionHtml = hasLmes ? this.buildPatientLmesSectionHTML(patient, filteredLmes) : '';

      const recipesDividerHtml = hasLmes ? `
        <div class="pront-inline-sec-head pront-inline-sec-head--recipes">
          <span class="pront-recipes-section-title">${recipes.length === 1 ? 'Receita salva' : 'Receitas salvas'}</span>
          <span class="pront-sec-count-badge">${recipes.length}</span>
        </div>
      ` : '';

      const newestRecipeId = patient.recipes[0]?.id || null;

      const recipesCardsHtml = recipes.map((r) => {
        const isSel = r.id === this.selectedRecipeId;
        const isExp = this.expandedRecipeIds.has(r.id);
        const medCount = r.items.length;
        const visibleItems = isExp ? r.items : r.items.slice(0, 3);
        const overflow = medCount - 3;
        const isNewest = r.id === newestRecipeId;

        const visibleMedsHtml = visibleItems.map((it) => {
          const medLabel = formatMedSentenceCase(it.med || 'Medicamento');
          const posoText = stripUsoPrefix(it.poso || it.usage || '');
          const ctrl = classifyMedControlBadge(it);
          return `
            <div class="pront-simple-med-row">
              <div class="pront-simple-med-text">
                <div class="pront-med-headline">
                  <span class="pront-simple-med-name">${highlightMatch(medLabel, this.detailMedQuery)}</span>
                  ${ctrl ? `<span class="pront-ctrl-badge ${ctrl.cls}" title="${escapeHtml(ctrl.title)}">${escapeHtml(ctrl.code)}</span>` : ''}
                </div>
                ${posoText ? `<span class="pront-simple-med-poso">${highlightMatch(posoText, this.detailMedQuery)}</span>` : ''}
              </div>
            </div>
          `;
        }).join('');

        const moreToggleHtml = overflow > 0 ? `
          <button type="button" class="pront-simple-more-meds" data-action="toggle-expand" data-recipe-id="${escapeHtml(r.id)}" aria-expanded="${isExp ? 'true' : 'false'}">
            ${isExp ? 'Mostrar menos' : `Ver mais ${overflow} ${overflow === 1 ? 'medicamento' : 'medicamentos'}`}
          </button>
        ` : '';

        const obsHtml = r.obs ? `<div class="pront-simple-obs">Obs.: ${escapeHtml(r.obs)}</div>` : '';

        const confirmState = (this.inlineConfirmRecipeId && this.inlineConfirmRecipeId.id === r.id)
          ? this.inlineConfirmRecipeId
          : null;

        let inlineConfirmHtml = '';
        if (confirmState && confirmState.type === 'load') {
          const curCount = (window.App && window.App.items) ? window.App.items.length : 0;
          inlineConfirmHtml = `
            <div class="pront-inline-confirm" data-stop-card="1">
              <div class="pront-inline-confirm-title">Você já tem ${curCount} ${curCount === 1 ? 'item' : 'itens'} na receita atual. O que deseja fazer?</div>
              <div class="pront-inline-confirm-actions">
                <button type="button" class="pront-confirm-btn ${MODO_CARREGAR_PADRAO === 'substituir' ? 'is-primary' : ''}" data-action="confirm-replace" data-recipe-id="${escapeHtml(r.id)}">Substituir tudo</button>
                <button type="button" class="pront-confirm-btn ${MODO_CARREGAR_PADRAO === 'adicionar' ? 'is-primary' : ''}" data-action="confirm-append" data-recipe-id="${escapeHtml(r.id)}">Somar itens</button>
                <button type="button" class="pront-confirm-btn" data-action="confirm-cancel" data-recipe-id="${escapeHtml(r.id)}">Cancelar</button>
              </div>
            </div>
          `;
        } else if (confirmState && confirmState.type === 'delete') {
          inlineConfirmHtml = `
            <div class="pront-inline-confirm is-danger" data-stop-card="1">
              <div class="pront-inline-confirm-title">Excluir esta receita do histórico?</div>
              <div class="pront-inline-confirm-actions">
                <button type="button" class="pront-confirm-btn is-danger" data-action="confirm-delete" data-recipe-id="${escapeHtml(r.id)}">Excluir</button>
                <button type="button" class="pront-confirm-btn" data-action="confirm-cancel" data-recipe-id="${escapeHtml(r.id)}">Cancelar</button>
              </div>
            </div>
          `;
        }

        const isMoreOpen = this.openMoreMenuRecipeId === r.id;
        const dateFormatted = formatCompactDateTime(r.dateObj, r.hasTime !== false);
        const docFormatted = formatPrescriberDisplay(r.doctorName, null);

        return `
          <article class="pront-recipe-card pront-recipe-card--simple${isSel ? ' is-selected' : ''}${isExp ? ' is-expanded' : ''}"
            data-recipe-id="${escapeHtml(r.id)}" tabindex="0" aria-selected="${isSel ? 'true' : 'false'}">
            <div class="pront-recipe-head">
              <div class="pront-recipe-date-block">
                <div class="pront-recipe-date-line">
                  <span class="pront-recipe-date">${escapeHtml(dateFormatted)}</span>
                  ${isNewest ? '<span class="pront-newest-pill">Mais recente</span>' : ''}
                </div>
                <span class="pront-recipe-meta">${escapeHtml(docFormatted)}${r.unitName ? ` · ${escapeHtml(r.unitName)}` : ''}</span>
              </div>
              <div class="pront-recipe-head-right" data-stop-card="1">
                <div class="pront-more-wrap">
                  <button type="button" class="pront-more-btn" data-action="toggle-more" data-recipe-id="${escapeHtml(r.id)}"
                    aria-haspopup="menu" aria-expanded="${isMoreOpen ? 'true' : 'false'}" title="Mais opções da receita" aria-label="Mais opções da receita">
                    ${ICO.more}
                  </button>
                  <div class="pront-popover${isMoreOpen ? '' : ' hidden'}" role="menu">
                    <button type="button" class="pront-popover-item" role="menuitem" data-action="duplicate-recipe" data-recipe-id="${escapeHtml(r.id)}">
                      <span>Duplicar como nova</span>${ICO.copy}
                    </button>
                    <button type="button" class="pront-popover-item" role="menuitem" data-action="reprint-recipe" data-recipe-id="${escapeHtml(r.id)}">
                      <span>Imprimir novamente</span>${ICO.print}
                    </button>
                    <button type="button" class="pront-popover-item" role="menuitem" data-action="copy-recipe" data-recipe-id="${escapeHtml(r.id)}">
                      <span>Copiar texto</span>${ICO.copy}
                    </button>
                    <div class="pront-popover-divider"></div>
                    <button type="button" class="pront-popover-item is-danger" role="menuitem" data-action="ask-delete" data-recipe-id="${escapeHtml(r.id)}">
                      <span>Excluir receita</span>${ICO.trash}
                    </button>
                  </div>
                </div>
                <span class="pront-card-chevron" aria-hidden="true">${ICO.chevronRight}</span>
              </div>
            </div>

            <div class="pront-simple-meds-list">
              ${visibleMedsHtml}
              ${moreToggleHtml}
              ${obsHtml}
            </div>

            <div class="pront-recipe-actions pront-recipe-actions--single" data-stop-card="1">
              <button type="button" class="pront-btn-load-primary" data-action="load-recipe" data-recipe-id="${escapeHtml(r.id)}" title="Usar esta receita na prescrição (ou clique duplo no cartão)">
                ${ICO.load}
                <span>Usar esta receita</span>
              </button>
              <button type="button" class="pront-btn-dup-ghost pront-mobile-preview-btn" data-action="mobile-preview" data-recipe-id="${escapeHtml(r.id)}" title="Pré-visualizar folha A4">
                Ver A4
              </button>
            </div>

            ${inlineConfirmHtml}
          </article>
        `;
      }).join('');

      listEl.innerHTML = `${lmesSectionHtml}${recipesDividerHtml}${recipesCardsHtml}`;

      // Paginação sob demanda Firestore (limit(50) + startAfter) para prontuários extensos
      const cloudPatientRef = patient.pacienteId || patient.dbKey;
      const histMeta = window.PrescriptRealtimeSync?.isCloudActive?.()
        ? window.PrescriptRealtimeSync.getPatientHistoryMeta(cloudPatientRef)
        : null;
      if (histMeta && histMeta.hasMore) {
        const loadMoreBtn = document.createElement('button');
        loadMoreBtn.type = 'button';
        loadMoreBtn.className = 'pront-load-more-btn';
        loadMoreBtn.textContent = histMeta.loadingMore ? 'Carregando prescrições…' : 'Carregar mais prescrições';
        loadMoreBtn.disabled = Boolean(histMeta.loadingMore);
        loadMoreBtn.addEventListener('click', async () => {
          loadMoreBtn.disabled = true;
          loadMoreBtn.textContent = 'Carregando prescrições…';
          await window.PrescriptRealtimeSync.loadMorePatientPrescriptions(cloudPatientRef, 50);
        });
        listEl.appendChild(loadMoreBtn);
      }

      if (useAL) {
        if (withStagger) {
          AL.revealSequence(listEl, ':scope > .pront-recipe-card', {
            delay: 55,
            maxTotalMs: 460,
            fromScale: 0.34,
            maxAnimated: 8
          });
        } else if (prevTimelineRects && prevTimelineRects.size > 0) {
          AL.playFlip(
            listEl,
            prevTimelineRects,
            ':scope > .pront-recipe-card',
            (el) => el.getAttribute('data-recipe-id'),
            { staggerMs: 55, maxTotalMs: 420, fromScale: 0.28 }
          );
        }
      } else if (withStagger && !prefersReducedMotion()) {
        listEl.querySelectorAll('.pront-recipe-card.is-stagger-in').forEach((card, i) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            card.classList.remove('is-stagger-in');
            card.style.removeProperty('animation-delay');
          };
          card.addEventListener('animationend', finish, { once: true });
          setTimeout(finish, 320 + i * 26);
        });
      }
    },

    /* ----------------------------------------------------------------------
       11. FOLHA A4 COMO PRÉ-VISUALIZAÇÃO SOMENTE LEITURA (CROSSFADE 200ms)
       ---------------------------------------------------------------------- */
    captureCurrentPrescriptionSnapshot() {
      const App = window.App;
      if (!App) return null;
      return {
        patientName: App.DOM && App.DOM.patientInput ? App.DOM.patientInput.value : '',
        items: JSON.parse(JSON.stringify(App.items || [])),
        obs: App.DOM && App.DOM.obsInput ? App.DOM.obsInput.value : '',
        modeFast: !!(App.DOM && App.DOM.modeFast && App.DOM.modeFast.checked),
        modeFraction: !!(App.DOM && App.DOM.modeFraction && App.DOM.modeFraction.checked),
        dateCheck: !!(App.DOM && App.DOM.dateCheck && App.DOM.dateCheck.checked),
        loadedHistoryMeta: this.loadedHistoryMeta ? { ...this.loadedHistoryMeta } : null,
        cns: this._pendingLoadedCns || ''
      };
    },

    restorePrescriptionSnapshot(snap) {
      const App = window.App;
      if (!App || !snap) return;
      App.items = JSON.parse(JSON.stringify(snap.items || []));
      if (App.DOM && App.DOM.patientInput) App.DOM.patientInput.value = snap.patientName || '';
      if (App.DOM && App.DOM.obsInput) App.DOM.obsInput.value = snap.obs || '';
      if (App.DOM && App.DOM.modeFast) {
        App.DOM.modeFast.checked = !!snap.modeFast;
        const fastUi = document.getElementById('fast-ui');
        const manualUi = document.getElementById('manual-ui');
        if (fastUi) fastUi.classList.toggle('hidden', !snap.modeFast);
        if (manualUi) manualUi.classList.toggle('hidden', !!snap.modeFast);
      }
      if (App.DOM && App.DOM.modeFraction) App.DOM.modeFraction.checked = !!snap.modeFraction;
      if (App.DOM && App.DOM.dateCheck) App.DOM.dateCheck.checked = !!snap.dateCheck;
      this._pendingLoadedCns = snap.cns || '';

      if (snap.loadedHistoryMeta) {
        this.setLoadedHistoryLink(snap.loadedHistoryMeta);
      } else {
        this.clearLoadedHistoryLink();
      }
      if (typeof App.updatePatientLiveBadge === 'function') App.updatePatientLiveBadge(snap.patientName || '');
      if (typeof this._updateModeSlider === 'function') this._updateModeSlider();
      this.ensureRenderHook();
      if (typeof App.render === 'function') App.render();
      this.syncPrescriptionStateUI();
    },

    getSelectedRecipeObject() {
      if (this.subView !== 'detail' || !this.selectedPatientId || !this.selectedRecipeId) return null;
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient) return null;
      const recipe = patient.recipes.find((r) => r.id === this.selectedRecipeId);
      return recipe ? { patient, recipe } : null;
    },

    getSelectedLmeObject() {
      if (this.subView !== 'detail' || !this.selectedPatientId || !this.selectedLmeId) return null;
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient || !Array.isArray(patient.lmes)) return null;
      const lme = patient.lmes.find((l) => l.id === this.selectedLmeId);
      return lme ? { patient, lme } : null;
    },

    renderLmeInA4ReadOnly(patient, lme) {
      const container = document.getElementById('preview-container');
      if (!container) return;
      if (!window.LmeStudio || typeof window.LmeStudio.buildOfficialLmeMarkup !== 'function') return;

      this.isRenderingHistoryA4 = true;
      try {
        const pageHtml = window.LmeStudio.buildOfficialLmeMarkup({
          items: Array.isArray(lme.items) ? lme.items : [],
          patientName: lme.patientName || patient.displayName || '',
          cidCode: lme.cidCode || '',
          cidDesc: lme.cidDesc || '',
          anamnese: lme.anamnese || '',
          cns: lme.cns || patient.cns || '',
          tel: lme.tel || '',
          peso: lme.peso || '',
          altura: lme.altura || '',
          tratamentoPrevio: lme.tratamentoPrevio || 'nao',
          tratamentoPrevioDesc: lme.tratamentoPrevioDesc || '',
          capacidadeIncapaz: lme.capacidadeIncapaz || 'nao',
          capacidadeResponsavel: lme.capacidadeResponsavel || '',
          showDate: true
        });
        container.innerHTML = pageHtml;
        const pageInd = document.getElementById('page-indicator');
        if (pageInd) pageInd.innerText = 'Página 1 de 1';
        const prevBtn = document.getElementById('prev-page');
        if (prevBtn) prevBtn.disabled = true;
        const nextBtn = document.getElementById('next-page');
        if (nextBtn) nextBtn.disabled = true;
        if (typeof window.updatePageNavPills === 'function') window.updatePageNavPills();
        if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
          window.PreviewZoom.syncVisibleLayout(true);
        }
      } finally {
        this.isRenderingHistoryA4 = false;
      }
    },

    updateA4PreviewState() {
      const previewPane = document.querySelector('.preview-pane');
      const container = document.getElementById('preview-container');
      const pill = document.getElementById('pront-a4-pill');
      const pillText = document.getElementById('pront-a4-pill-text');
      const emptyEl = document.getElementById('pront-a4-empty');

      if (!previewPane || !container) return;

      if (this.activeView !== 'prontuario') {
        this.exitHistoryA4Preview();
        return;
      }

      previewPane.classList.add('is-history-preview');
      const selLme = this.getSelectedLmeObject();
      if (selLme) {
        previewPane.classList.remove('is-history-empty');
        if (emptyEl) emptyEl.classList.add('hidden');
        if (pill) {
          pill.classList.remove('hidden');
          if (pillText) {
            pillText.textContent = `Alto-Custo (LME) · ${selLme.lme.recency?.issuedStr || formatShortDate(selLme.lme.dateObj)}`;
          }
        }
        container.classList.remove('is-crossfading');
        this.renderLmeInA4ReadOnly(selLme.patient, selLme.lme);
        return;
      }

      const sel = this.getSelectedRecipeObject();

      if (!sel) {
        previewPane.classList.add('is-history-empty');
        if (pill) pill.classList.add('hidden');
        if (emptyEl) emptyEl.classList.remove('hidden');
        return;
      }

      previewPane.classList.remove('is-history-empty');
      if (emptyEl) emptyEl.classList.add('hidden');
      if (pill) {
        pill.classList.remove('hidden');
        if (pillText) {
          pillText.textContent = `Pré-visualização do histórico · ${formatShortDate(sel.recipe.dateObj)}`;
        }
      }

      // Renderização síncrona direta (elimina atraso de 100ms e flash preto na folha A4)
      container.classList.remove('is-crossfading');
      this.renderRecipeInA4ReadOnly(sel.patient, sel.recipe);
    },

    renderRecipeInA4ReadOnly(patient, recipe) {
      const App = window.App;
      if (!App) return;

      this.ensureRenderHook();

      const container = document.getElementById('preview-container');
      if (!container) return;

      // Salva referências temporariamente para renderizar a folha A4 sincronamente (sem afetar a prescrição ativa)
      const prevItems = App.items;
      const prevLastCount = App._lastItemCount;
      const prevPatient = App.DOM && App.DOM.patientInput ? App.DOM.patientInput.value : '';
      const prevObs = App.DOM && App.DOM.obsInput ? App.DOM.obsInput.value : '';
      const prevExams = App.selectedExams;
      const prevExamJust = App.examJustification;
      const prevLmeData = App.lmeData;
      const prevIncludeWard = App.includeWardSheet;
      const prevPage = App.currentPage;

      this.isRenderingHistoryA4 = true;
      try {
        const cloned = JSON.parse(JSON.stringify(recipe.items || []));
        const normals = cloned.filter((it) => !(
          it && (
            (it.data && (it.data.type === 'SOS' || it.data.type === 'CONDUTA')) ||
            it.usage === 'CONDUTA' ||
            it.usage === 'SOS' ||
            (it.med && /\b(SOS|CONTENÇÃO|CONTENCAO|SE APM|MECÂNICA|MECANICA|SINAIS VITAIS|SSVV|DIETA LIVRE|GLICEMIA CAPILAR)\b/i.test(it.med))
          )
        ));
        App.items = normals;
        App._lastItemCount = normals.length;
        App.selectedExams = new Set();
        App.examJustification = '';
        App.lmeData = null;
        App.includeWardSheet = false;
        if (App.DOM && App.DOM.patientInput) App.DOM.patientInput.value = patient.displayName;
        if (App.DOM && App.DOM.obsInput) App.DOM.obsInput.value = recipe.obs || '';
        App.currentPage = 0;

        let limit = parseInt(localStorage.getItem('cerebrum_meds_limit'), 10);
        if (isNaN(limit) || limit < 1 || limit > 8) limit = 5;
        const totalPages = Math.max(1, Math.ceil(normals.length / limit));

        container.innerHTML = '';
        if (typeof App.renderPrescriptionPage === 'function') {
          for (let p = 0; p < totalPages; p++) {
            App.renderPrescriptionPage.call(App, p, totalPages, true);
          }
        } else if (typeof App.render === 'function') {
          App.render();
        }

        // Atualiza paginação da barra A4 para a receita pré-visualizada
        const pageInd = document.getElementById('page-indicator');
        if (pageInd) pageInd.innerText = `Página 1 de ${totalPages}`;
        const prevBtn = document.getElementById('prev-page');
        if (prevBtn) prevBtn.disabled = true;
        const nextBtn = document.getElementById('next-page');
        if (nextBtn) nextBtn.disabled = totalPages <= 1;
        if (typeof window.updatePageNavPills === 'function') window.updatePageNavPills();

        // Bloqueia edição na folha A4 (somente leitura) preservando zoom/pan
        container.querySelectorAll('[contenteditable]').forEach((el) => {
          el.setAttribute('data-prev-editable', el.getAttribute('contenteditable'));
          el.setAttribute('contenteditable', 'false');
        });
      } finally {
        // Restaura imediatamente os dados da prescrição ativa em memória!
        App.items = prevItems;
        App._lastItemCount = prevLastCount;
        App.selectedExams = prevExams;
        App.examJustification = prevExamJust;
        App.lmeData = prevLmeData;
        App.includeWardSheet = prevIncludeWard;
        if (App.DOM && App.DOM.patientInput) App.DOM.patientInput.value = prevPatient;
        if (App.DOM && App.DOM.obsInput) App.DOM.obsInput.value = prevObs;
        App.currentPage = prevPage;
        this.isRenderingHistoryA4 = false;
      }
    },

    exitHistoryA4Preview() {
      const previewPane = document.querySelector('.preview-pane');
      const pill = document.getElementById('pront-a4-pill');
      const emptyEl = document.getElementById('pront-a4-empty');
      if (previewPane) {
        previewPane.classList.remove('is-history-preview', 'is-history-empty', 'is-mobile-fullscreen-preview');
      }
      if (pill) pill.classList.add('hidden');
      if (emptyEl) emptyEl.classList.add('hidden');

      if (window.App && typeof window.App.render === 'function') {
        window.App.render({ rxImmediate: true });
      }
      if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
        window.PreviewZoom.syncVisibleLayout(true);
      }
    },

    /* ----------------------------------------------------------------------
       12. FLUXO DE CARREGAR RECEITA (CÓPIA SEGURA + COREOGRAFIA ~900ms + DESFAZER)
       ---------------------------------------------------------------------- */
    requestLoadRecipe(recipeId, asDuplicate = false, triggerBtn = null) {
      const App = window.App;
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient) return;
      const recipe = patient.recipes.find((r) => r.id === recipeId);
      if (!recipe) return;

      const currentItemsCount = (App && Array.isArray(App.items)) ? App.items.length : 0;
      if (currentItemsCount > 0) {
        // Confirmação INLINE (sem modal!) com Substituir / Adicionar / Cancelar
        this.inlineConfirmRecipeId = { id: recipeId, type: 'load', mode: asDuplicate ? 'duplicate' : 'load' };
        this.renderRecipesTimeline(patient);
        return;
      }

      this.executeLoadRecipe(patient, recipe, 'substituir', asDuplicate, triggerBtn);
    },

    executeLoadRecipe(patient, recipe, strategy = MODO_CARREGAR_PADRAO, asDuplicate = false, triggerEl = null) {
      const App = window.App;
      if (!App) return;

      // Salva snapshot para o botão "Desfazer" (6 segundos)
      this.undoSnapshot = this.captureCurrentPrescriptionSnapshot();
      this.inlineConfirmRecipeId = null;

      // Deep clone dos itens (receita original NUNCA é modificada)
      const clonedItems = JSON.parse(JSON.stringify(recipe.items || []));
      const nextItems = strategy === 'adicionar'
        ? [...JSON.parse(JSON.stringify(App.items || [])), ...clonedItems]
        : clonedItems;

      const reduced = prefersReducedMotion();
      const cardEl = document.querySelector(`.pront-recipe-card[data-recipe-id="${CSS.escape(recipe.id)}"]`);
      const startRect = cardEl ? cardEl.getBoundingClientRect() : null;

      if (triggerEl && !reduced) {
        triggerEl.classList.add('is-pressing');
      }

      const applyLoadedState = () => {
        App.items = nextItems;
        this._pendingLoadedCns = recipe.cns || patient.cns || '';
        this._pendingLoadedPatientKey = patient.displayName || patient.name || '';

        if (App.DOM && App.DOM.obsInput) {
          if (strategy === 'adicionar' && App.DOM.obsInput.value.trim() && recipe.obs) {
            App.DOM.obsInput.value = `${App.DOM.obsInput.value.trim()}\n${recipe.obs}`;
          } else if (strategy === 'substituir') {
            App.DOM.obsInput.value = recipe.obs || '';
          }
        }

        // Restaura modo (Lote / Frações / Data) — data da prescrição passa a ser HOJE
        if (recipe.mode) {
          if (App.DOM && App.DOM.modeFast) {
            App.DOM.modeFast.checked = !!recipe.mode.fast;
            document.getElementById('fast-ui')?.classList.toggle('hidden', !recipe.mode.fast);
            document.getElementById('manual-ui')?.classList.toggle('hidden', !!recipe.mode.fast);
          }
          if (App.DOM && App.DOM.modeFraction) App.DOM.modeFraction.checked = !!recipe.mode.fraction;
        }
        if (App.DOM && App.DOM.dateCheck) {
          App.DOM.dateCheck.checked = true;
          if (App.pageDateStates) App.pageDateStates[0] = true;
        }
        if (typeof this._updateModeSlider === 'function') this._updateModeSlider();

        // Faixa discreta de vínculo com histórico (exceto "Duplicar como nova")
        if (!asDuplicate) {
          this.setLoadedHistoryLink({
            dateStr: formatShortDate(recipe.dateObj),
            patientName: patient.displayName,
            recipeId: recipe.id
          });
        } else {
          this.clearLoadedHistoryLink();
        }

        // Volta à tela de Prescrição e garante nome completo na A4 antes do efeito digitado no input
        App._finalizedPatientBadgeKey = '';
        this.ensureRenderHook();
        const patInput = document.getElementById('patient-name');
        if (patInput) patInput.value = patient.displayName;

        this.switchView('prescricao');

        // Renderiza folha A4 com nome completo e cascata de itens (40ms) + contador sincronizado
        App.currentPage = 0;
        if (typeof App.render === 'function') App.render();
        this.syncPrescriptionStateUI(!reduced);

        // Animação "digitada" visual do nome do paciente no input, e ao concluir re-renderiza A4 com nome completo
        if (patInput) {
          if (reduced) {
            patInput.value = patient.displayName;
            if (typeof App.updatePatientLiveBadge === 'function') App.updatePatientLiveBadge(patient.displayName);
            if (typeof App.render === 'function') App.render();
          } else {
            this.animatePatientNameType(patInput, patient.displayName, () => {
              if (typeof App.updatePatientLiveBadge === 'function') App.updatePatientLiveBadge(patient.displayName);
              if (typeof App.render === 'function') App.render();
            });
          }
        }

        // FLIP: voar clone do cartão até "Itens da receita"
        if (startRect && !reduced) {
          const targetBox = document.getElementById('card-items');
          if (targetBox) this.playFlipFlyAnimation(startRect, targetBox.getBoundingClientRect());
        }

        // Toast de vidro com Desfazer (6s) + anúncio acessível
        const dayMonth = formatDayMonth(recipe.dateObj) || recipe.dateStr;
        const longDay = formatLongDateOnly(recipe.dateObj);
        const toastMsg = asDuplicate
          ? `Receita de ${dayMonth} duplicada como nova`
          : `Receita de ${dayMonth} carregada`;
        this.showToast(toastMsg, () => this.undoLastLoad());
        this.announce(`Receita de ${longDay} carregada`);

        setTimeout(() => {
          document.getElementById('patient-name')?.focus();
        }, 100);
      };

      if (reduced) {
        applyLoadedState();
      } else {
        setTimeout(applyLoadedState, 160);
      }
    },

    animatePatientNameType(input, fullName, onDone) {
      if (this._typeTimer) clearInterval(this._typeTimer);
      const chars = Array.from(fullName);
      // Limita duração total da digitação para caber dentro da coreografia ~900ms
      const stepMs = Math.max(8, Math.min(20, Math.floor(420 / Math.max(1, chars.length))));
      let i = 0;
      input.value = '';
      this._typeTimer = setInterval(() => {
        i++;
        input.value = chars.slice(0, i).join('');
        if (i >= chars.length) {
          clearInterval(this._typeTimer);
          this._typeTimer = null;
          if (onDone) onDone();
        }
      }, stepMs);
    },

    playFlipFlyAnimation(fromRect, toRect) {
      const ghost = document.createElement('div');
      ghost.className = 'pront-flip-ghost';
      ghost.style.left = `${fromRect.left}px`;
      ghost.style.top = `${fromRect.top}px`;
      ghost.style.width = `${fromRect.width}px`;
      ghost.style.height = `${Math.min(fromRect.height, 120)}px`;
      document.body.appendChild(ghost);

      const dx = toRect.left - fromRect.left;
      const dy = toRect.top - fromRect.top;
      const sx = Math.max(0.4, toRect.width / Math.max(1, fromRect.width));
      const sy = Math.max(0.35, Math.min(1, toRect.height / Math.max(1, fromRect.height)));

      const anim = ghost.animate([
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 0.92 },
        { transform: `translate3d(${dx * 0.5}px, ${dy * 0.5 - 14}px, 0) scale(${(1 + sx) / 2}, ${(1 + sy) / 2})`, opacity: 0.72, offset: 0.55 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`, opacity: 0 }
      ], {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      });

      anim.onfinish = () => ghost.remove();
    },

    undoLastLoad() {
      if (!this.undoSnapshot) return;
      const snap = this.undoSnapshot;
      this.undoSnapshot = null;
      this.restorePrescriptionSnapshot(snap);
      this.dismissToast();
      this.announce('Carregamento desfeito. Estado anterior restaurado.');
    },

    setLoadedHistoryLink(meta) {
      this.loadedHistoryMeta = meta;
      const banner = document.getElementById('prontuario-loaded-banner');
      const text = document.getElementById('prontuario-loaded-banner-text');
      if (banner && text) {
        text.textContent = `Carregada do histórico (${meta.dateStr}). Será salva como nova.`;
        banner.classList.remove('hidden');
      }
    },

    clearLoadedHistoryLink() {
      this.loadedHistoryMeta = null;
      this._pendingLoadedCns = '';
      this._pendingLoadedPatientKey = '';
      document.getElementById('prontuario-loaded-banner')?.classList.add('hidden');
    },

    /* ----------------------------------------------------------------------
       13. AÇÕES SECUNDÁRIAS DO CARTÃO (Reimprimir, Copiar texto, Excluir com Auditoria)
       ---------------------------------------------------------------------- */
    reprintRecipe(recipeId) {
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient) return;
      const recipe = patient.recipes.find((r) => r.id === recipeId);
      if (!recipe) return;

      this.selectedRecipeId = recipe.id;
      this.renderRecipeInA4ReadOnly(patient, recipe);
      setTimeout(() => window.print(), 120);
    },

    copyRecipeText(recipeId) {
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient) return;
      const recipe = patient.recipes.find((r) => r.id === recipeId);
      if (!recipe) return;

      const items = recipe.items || [];
      let text = '';
      if (window.App && typeof App.formatItemForCopy === 'function') {
        text = items.map((it) => App.formatItemForCopy(it)).filter(Boolean).join('\n');
      }
      if (!text) {
        text = items.map((it) => `${formatMedSentenceCase(it.med)} — ${it.poso || it.usage || ''}`).join('\n');
      }

      if (window.App && typeof App.copyToClipboard === 'function') {
        App.copyToClipboard(text);
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      this.showToast('Prescrição copiada', null);
    },

    async confirmDeleteRecipe(recipeId, _authorized = false) {
      const App = window.App;
      const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (!patient || !App || !App.db) return;
      const recipe = patient.recipes.find((r) => r.id === recipeId);
      if (!recipe) return;

      if (!_authorized && window.PrescriptAdminGuard && typeof window.PrescriptAdminGuard.requireAuth === 'function') {
        window.PrescriptAdminGuard.requireAuth(
          `Excluir receita salva de ${patient.displayName || 'paciente'}`,
          () => this.confirmDeleteRecipe(recipeId, true)
        );
        return;
      }

      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        const res = await window.PrescriptRealtimeSync.cancelPrescription(
          recipe.id,
          'Cancelado pelo profissional no painel de pacientes'
        );
        if (!res || !res.ok) return;
        this.inlineConfirmRecipeId = null;
        this.showToast('Receita cancelada no histórico (auditoria preservada)', null);
        return;
      }

      const records = App.db[patient.dbKey];
      if (Array.isArray(records) && records[recipe.rawIdx]) {
        // Soft Delete obrigatório (LGPD/CFM): preserva registro histórico com status cancelado
        if (window.PrescriptSecurity && typeof window.PrescriptSecurity.markRecordCancelled === 'function') {
          window.PrescriptSecurity.markRecordCancelled(records[recipe.rawIdx], 'Cancelado pelo profissional no prontuário');
        } else {
          records[recipe.rawIdx].status = 'cancelado';
          records[recipe.rawIdx].canceladoEm = new Date().toISOString();
        }
        if (!window.PrescriptRealtimeSync?.isCloudActive?.() && !(window.App && !window.App.isLoggedIn)) {
          try {
            localStorage.setItem('caps_pro_master_db', JSON.stringify(App.db));
          } catch (e) {}
        }
        if (typeof App.syncToCloud === 'function') App.syncToCloud();
        window.PrescriptAudit?.log('cancelou_receita', {
          entidade: 'prescricao',
          entidadeId: String(recipe.id || recipe.rawIdx),
          detalhesResumidos: 'Receita cancelada via Soft Delete no painel de pacientes'
        });

        // Log de auditoria LGPD (quem excluiu e quando — sem registrar nome do paciente, apenas em modo local autenticado)
        if (!window.PrescriptRealtimeSync?.isCloudActive?.() && !(window.App && !window.App.isLoggedIn)) {
          try {
            const auditRaw = localStorage.getItem(AUDIT_STORAGE_KEY);
            const audit = auditRaw ? JSON.parse(auditRaw) : [];
            audit.unshift({
              recipeId: recipe.id,
              patientHash: patient.id,
              deletedBy: (App.currentProfile && (App.currentProfile.crm || App.currentProfile.name)) || 'local',
              deletedAt: new Date().toISOString()
            });
            localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(audit.slice(0, 200)));
          } catch (e) {}
        }
      }

      this.inlineConfirmRecipeId = null;
      this.rebuildIndex();

      const stillExists = this.patientsCache.find((p) => p.id === this.selectedPatientId);
      if (stillExists) {
        this.selectedRecipeId = stillExists.recipes[0] ? stillExists.recipes[0].id : null;
        this.renderPatientDetail();
      } else {
        this.backToPatientsList();
        this.renderPatientsList(false);
      }
      this.updateA4PreviewState();
      this.showToast('Receita excluída do histórico', null);
    },

    /* ----------------------------------------------------------------------
       14. TOAST DE VIDRO (CANTO SUPERIOR DIREITO, ATÉ 380PX, COM DESFAZER)
       ---------------------------------------------------------------------- */
    showToast(message, onUndo, customDurationMs) {
      this.dismissToast();
      const notify = window.PrescriptNotify || window.App?.showNotification;
      if (typeof notify === 'function') {
        const duration = typeof customDurationMs === 'number'
          ? customDurationMs
          : (typeof onUndo === 'function' ? TEMPO_DESFAZER_MS : 3600);
        notify(
          message,
          'info',
          typeof onUndo === 'function'
            ? { actionLabel: 'Desfazer', onAction: onUndo, duration }
            : { duration }
        );
      }
    },

    dismissToast(fast = false) {
      if (this.toastTimer) {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
      }
      const existing = document.getElementById('pront-active-toast');
      if (existing && !existing.classList.contains('is-hiding')) {
        existing.style.pointerEvents = 'none';
        existing.classList.add('is-hiding');
        if (fast) existing.classList.add('is-fast-exit');
        setTimeout(() => { if (existing.parentNode) existing.remove(); }, fast ? 150 : 220);
      }
    },

    /* ----------------------------------------------------------------------
       15. LGPD — INATIVIDADE (VÉU FOSCO REAL + CARD APPLE LIQUID GLASS)
       ---------------------------------------------------------------------- */
    privacyLockedAt: 0,
    privacyElapsedTimer: null,
    privacyUnlockTimer: null,
    privacyExitTimer: null,
    privacyGlassApplied: false,

    setInactivityMinutes(minutes) {
      this.inactivityMinutes = Number(minutes) || 0;
      const limEl = document.getElementById('pront-privacy-limit-min');
      if (limEl && this.inactivityMinutes > 0) {
        limEl.textContent = String(this.inactivityMinutes);
      }
      this.resetInactivityTimer();
    },

    bindInactivityWatcher() {
      const reset = () => {
        if (this.activeView === 'prontuario' && !this.isPrivacyLocked) {
          this.resetInactivityTimer();
        }
      };
      ['pointerdown', 'keydown', 'wheel'].forEach((evt) => {
        document.addEventListener(evt, reset, { passive: true });
      });

      // Mantém data-glass-appearance do card sincronizado com Obsidian Dark / Classic Light
      if (typeof MutationObserver !== 'undefined') {
        const themeObs = new MutationObserver(() => {
          const card = document.getElementById('pront-privacy-card');
          if (!card) return;
          const isLight = ['classic-light', 'light'].includes(document.documentElement.getAttribute('data-theme'));
          card.setAttribute('data-glass-appearance', isLight ? 'light' : 'dark');
          if (this.isPrivacyLocked && window.LiquidGlass && typeof window.LiquidGlass.apply === 'function') {
            try {
              window.LiquidGlass.apply(card, {
                variant: 'clear',
                bezel: 22,
                refraction: 40,
                dispersion: 0.05,
                magnify: 1,
                mode: 'backdrop'
              });
            } catch (_) {}
          }
        });
        themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      }
    },

    resetInactivityTimer() {
      if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
      if (!this.inactivityMinutes || this.inactivityMinutes <= 0) return;
      this.inactivityTimer = setTimeout(() => {
        if (this.activeView === 'prontuario') {
          this.lockPrivacyShield();
        }
      }, this.inactivityMinutes * 60 * 1000);
    },

    setUnderlyingPatientsInert(locked) {
      const protectedWrap = document.getElementById('patients-protected-content');
      if (protectedWrap) {
        protectedWrap.inert = !!locked;
        protectedWrap.classList.toggle('is-privacy-locked', !!locked);
        if (locked) {
          protectedWrap.setAttribute('aria-hidden', 'true');
        } else {
          protectedWrap.removeAttribute('aria-hidden');
        }
      }
      const targets = [
        document.getElementById('prontuario-view-patients'),
        document.getElementById('prontuario-view-detail')
      ];
      targets.forEach((el) => {
        if (!el) return;
        el.inert = !!locked;
        if (locked) {
          el.setAttribute('aria-hidden', 'true');
          el.classList.add('is-lgpd-obscured');
        } else {
          el.classList.remove('is-lgpd-obscured');
          const shouldHide = (el.id === 'prontuario-view-detail' && this.subView !== 'detail')
            || (el.id === 'prontuario-view-patients' && this.subView === 'detail');
          el.setAttribute('aria-hidden', shouldHide ? 'true' : 'false');
        }
      });

      const previewContainer = document.getElementById('preview-container');
      const previewPane = document.querySelector('.preview-pane');
      if (previewContainer && previewPane) {
        const isHistPreview = previewPane.classList.contains('is-history-preview');
        if (locked && isHistPreview) {
          previewContainer.inert = true;
          previewContainer.setAttribute('aria-hidden', 'true');
        } else if (!locked) {
          previewContainer.inert = false;
          previewContainer.removeAttribute('aria-hidden');
        }
      }
    },

    updatePrivacyElapsedText() {
      const metaEl = document.getElementById('pront-privacy-meta-text');
      const limEl = document.getElementById('pront-privacy-limit-min');
      const baseMin = Math.max(1, Math.round(this.inactivityMinutes || INATIVIDADE_MIN));
      if (limEl) limEl.textContent = String(baseMin);
      if (!metaEl) return;
      const elapsedExtra = this.privacyLockedAt
        ? Math.max(0, Math.floor((Date.now() - this.privacyLockedAt) / 60000))
        : 0;
      const totalMin = baseMin + elapsedExtra;
      metaEl.textContent = `Proteção LGPD ativa • Inativo há ${totalMin} min • Sessão pausada`;
    },

    applyPrivacyCardLiquidGlass() {
      const card = document.getElementById('pront-privacy-card');
      if (!card || !window.LiquidGlass) return;
      const isLight = ['classic-light', 'light'].includes(document.documentElement.getAttribute('data-theme'));
      card.setAttribute('data-glass-appearance', isLight ? 'light' : 'dark');
      try {
        if (typeof window.LiquidGlass.apply === 'function') {
          window.LiquidGlass.apply(card, {
            variant: 'clear',
            bezel: 22,
            refraction: 40,
            dispersion: 0.05,
            magnify: 1,
            mode: 'backdrop'
          });
          this.privacyGlassApplied = true;
        }
        if (typeof window.LiquidGlass.refresh === 'function') {
          window.LiquidGlass.refresh(card);
        }
      } catch (_) {}
    },

    syncPrivacyLogoutAction() {
      const logoutBtn = document.getElementById('pront-privacy-logout-btn');
      const logoutLabel = document.getElementById('pront-privacy-logout-label');
      if (!logoutBtn) return;
      const app = window.App;
      const hasSession = !!(app && typeof app.logout === 'function' && (app.userUID || app.currentProfile));
      if (!hasSession) {
        logoutBtn.classList.add('hidden');
        return;
      }
      logoutBtn.classList.remove('hidden');
      if (logoutLabel) {
        logoutLabel.textContent = 'Sair com segurança';
      }
    },

    lockPrivacyShield() {
      const shield = document.getElementById('prontuario-privacy-shield');
      const card = document.getElementById('pront-privacy-card');
      if (!shield) return;

      if (this.privacyUnlockTimer) { clearTimeout(this.privacyUnlockTimer); this.privacyUnlockTimer = null; }
      if (this.privacyExitTimer) { clearTimeout(this.privacyExitTimer); this.privacyExitTimer = null; }
      this._unlockingPrivacy = false;

      this.closeAllPopovers();
      this.isPrivacyLocked = true;
      this.privacyLockedAt = Date.now();

      document.body.classList.add('pront-privacy-locked');
      this.setUnderlyingPatientsInert(true);
      this.updatePrivacyElapsedText();
      this.syncPrivacyLogoutAction();
      this.updateOfflineChip();

      shield.classList.remove('hidden', 'is-exiting');
      shield.setAttribute('aria-hidden', 'false');
      if (card) card.classList.remove('is-unlocking');

      // Reflow limpo para entrada fluida GPU (véu 260ms + card +50ms em 280ms)
      void shield.offsetWidth;
      shield.classList.add('is-open');

      requestAnimationFrame(() => {
        this.applyPrivacyCardLiquidGlass();
        document.getElementById('pront-privacy-resume-btn')?.focus({ preventScroll: true });
      });

      if (this.privacyElapsedTimer) clearInterval(this.privacyElapsedTimer);
      this.privacyElapsedTimer = setInterval(() => {
        if (!this.isPrivacyLocked) {
          clearInterval(this.privacyElapsedTimer);
          this.privacyElapsedTimer = null;
          return;
        }
        this.updatePrivacyElapsedText();
      }, 15000);
    },

    unlockPrivacyShield() {
      if (!this.isPrivacyLocked || this._unlockingPrivacy) return;
      const shield = document.getElementById('prontuario-privacy-shield');
      const card = document.getElementById('pront-privacy-card');
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this._unlockingPrivacy = true;
      if (this.privacyElapsedTimer) {
        clearInterval(this.privacyElapsedTimer);
        this.privacyElapsedTimer = null;
      }

      const finishUnlock = () => {
        this.isPrivacyLocked = false;
        this._unlockingPrivacy = false;
        this.privacyLockedAt = 0;
        document.body.classList.remove('pront-privacy-locked');
        if (shield) {
          shield.classList.remove('is-open', 'is-exiting');
          shield.classList.add('hidden');
          shield.setAttribute('aria-hidden', 'true');
        }
        if (card) card.classList.remove('is-unlocking');
        this.setUnderlyingPatientsInert(false);
        this.updateOfflineChip();
        this.resetInactivityTimer();
        if (this.activeView === 'prontuario' && this.subView === 'patients') {
          document.getElementById('pront-search-input')?.focus({ preventScroll: true });
        }
      };

      if (reduced || !shield) {
        finishUnlock();
        return;
      }

      // Fase 1 (0–100ms): micro-confirmação tátil no botão + destrava da haste do cadeado
      if (card) card.classList.add('is-unlocking');
      this.privacyUnlockTimer = setTimeout(() => {
        this.privacyUnlockTimer = null;
        // Fase 2 (100–300ms): recolhimento do card (180ms) + dissipação do véu (200ms) + foco suave da lista
        document.getElementById('patients-protected-content')?.classList.remove('is-privacy-locked');
        shield.classList.add('is-exiting');
        shield.classList.remove('is-open');
        this.privacyExitTimer = setTimeout(() => {
          this.privacyExitTimer = null;
          finishUnlock();
        }, 210);
      }, 105);
    },

    /* ----------------------------------------------------------------------
       16. EVENTOS DO PAINEL, BUSCA, TECLADO E ACESSIBILIDADE
       ---------------------------------------------------------------------- */
    setSearchQuery(q) {
      this.searchQuery = String(q || '');
      const inp = document.getElementById('pront-search-input');
      if (inp && inp.value !== this.searchQuery) inp.value = this.searchQuery;
      document.getElementById('pront-search-clear')?.classList.toggle('hidden', !this.searchQuery);
      this.visibleLimit = PAGINA_PACIENTES;
      this.focusedPatientIndex = 0;
      this.renderPatientsList(false);
    },

    ensureFilterPill(containerId) {
      const row = document.getElementById(containerId);
      if (!row) return null;
      row.classList.add('has-sliding-pill');
      let slider = row.querySelector(':scope > .pront-chip-slider');
      if (!slider) {
        slider = document.createElement('span');
        slider.className = 'pront-chip-slider';
        slider.setAttribute('aria-hidden', 'true');
        row.insertBefore(slider, row.firstChild);
        if (typeof ResizeObserver === 'function' && !row.__prontPillRO) {
          row.__prontPillRO = new ResizeObserver(() => this.syncFilterPill(true, containerId));
          row.__prontPillRO.observe(row);
        }
      }
      return slider;
    },

    syncFilterPill(immediate = false, containerId = 'pront-filter-chips') {
      const row = document.getElementById(containerId);
      if (!row || row.offsetWidth === 0) return;
      const slider = this.ensureFilterPill(containerId);
      if (!slider) return;
      const activeChip = row.querySelector('.pront-chip.is-active, .pront-chip[aria-pressed="true"]');
      if (!activeChip || activeChip.offsetWidth === 0) {
        slider.classList.remove('is-ready');
        return;
      }
      const x = activeChip.offsetLeft;
      const w = activeChip.offsetWidth;
      const h = activeChip.offsetHeight;
      const top = activeChip.offsetTop;
      const instant = immediate || prefersReducedMotion() || !slider.classList.contains('is-ready');
      if (instant) {
        slider.classList.add('is-instant');
      } else {
        slider.classList.remove('is-instant');
      }
      slider.style.top = `${top}px`;
      slider.style.height = `${h}px`;
      slider.style.width = `${w}px`;
      slider.style.transform = `translate3d(${x}px, 0, 0)`;
      slider.classList.add('is-ready');
      if (instant) {
        requestAnimationFrame(() => slider.classList.remove('is-instant'));
      }
    },

    setFilterChip(chip) {
      this.filterChip = chip || 'todos';
      this.visibleLimit = PAGINA_PACIENTES;
      this.focusedPatientIndex = 0;
      document.querySelectorAll('#pront-filter-chips .pront-chip').forEach((el) => {
        const active = el.dataset.filter === this.filterChip;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      this.syncFilterPill(false, 'pront-filter-chips');
      this.renderPatientsList(false);
    },

    setSortBy(sort) {
      this.sortBy = sort || 'recentes';
      const labels = { recentes: 'Mais recentes', nome: 'Nome (A a Z)', receitas: 'Mais receitas' };
      const labelEl = document.getElementById('pront-sort-label');
      if (labelEl) labelEl.textContent = labels[this.sortBy] || 'Mais recentes';

      document.querySelectorAll('#pront-sort-popover .pront-popover-item').forEach((item) => {
        const sel = item.dataset.sort === this.sortBy;
        item.classList.toggle('is-selected', sel);
        item.setAttribute('aria-checked', sel ? 'true' : 'false');
        const label = labels[item.dataset.sort];
        item.innerHTML = `<span>${label}</span>${sel ? ICO.check : ''}`;
      });

      document.getElementById('pront-sort-popover')?.classList.add('hidden');
      document.getElementById('pront-sort-btn')?.setAttribute('aria-expanded', 'false');
      this.renderPatientsList(false);
    },

    closeAllPopovers() {
      document.getElementById('pront-sort-popover')?.classList.add('hidden');
      document.getElementById('pront-sort-btn')?.setAttribute('aria-expanded', 'false');
      if (this.openMoreMenuRecipeId) {
        this.openMoreMenuRecipeId = null;
        if (this.subView === 'detail') {
          const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
          if (patient) this.renderRecipesTimeline(patient);
        }
      }
    },

    bindPanelEvents() {
      // Abas do controle segmentado
      document.getElementById('tab-prescricao')?.addEventListener('click', () => this.switchView('prescricao'));
      document.getElementById('tab-prontuario')?.addEventListener('click', () => this.switchView('prontuario'));

      // Botão voltar no cabeçalho
      document.getElementById('panel-header-back-btn')?.addEventListener('click', () => {
        if (this.subView === 'detail') {
          this.backToPatientsList();
        } else {
          this.switchView('prescricao');
        }
      });

      // Remover vínculo da receita carregada
      document.getElementById('pront-unlink-btn')?.addEventListener('click', () => {
        this.clearLoadedHistoryLink();
      });

      // Busca de pacientes (debounce 150ms)
      const searchInput = document.getElementById('pront-search-input');
      searchInput?.addEventListener('input', (e) => {
        const val = e.target.value;
        document.getElementById('pront-search-clear')?.classList.toggle('hidden', !val);
        if (this.searchTimer) clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => {
          this.searchQuery = val;
          this.visibleLimit = PAGINA_PACIENTES;
          this.focusedPatientIndex = 0;
          this.renderPatientsList(false);
        }, DEBOUNCE_BUSCA_MS);
      });

      document.getElementById('pront-search-clear')?.addEventListener('click', () => {
        this.setSearchQuery('');
        searchInput?.focus();
      });

      // Chips de filtro
      document.getElementById('pront-filter-chips')?.addEventListener('click', (e) => {
        const chip = e.target.closest('.pront-chip');
        if (chip && chip.dataset.filter) {
          this.setFilterChip(chip.dataset.filter);
        }
      });

      // Menu de ordenação
      const sortBtn = document.getElementById('pront-sort-btn');
      const sortPop = document.getElementById('pront-sort-popover');
      sortBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !sortPop.classList.contains('hidden');
        sortPop.classList.toggle('hidden', isOpen);
        sortBtn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      });
      sortPop?.addEventListener('click', (e) => {
        const item = e.target.closest('.pront-popover-item');
        if (item && item.dataset.sort) this.setSortBy(item.dataset.sort);
      });

      // Lista de pacientes: delegação de clique (suporta atalho 1-clique "Usar última" / "Renovar LME" + abrir histórico)
      const listbox = document.getElementById('pront-patients-listbox');
      listbox?.addEventListener('click', (e) => {
        const quickLmeBtn = e.target.closest('[data-quick-lme-patient-id]');
        if (quickLmeBtn) {
          e.stopPropagation();
          const pid = quickLmeBtn.dataset.quickLmePatientId;
          const patient = this.patientsCache.find((p) => p.id === pid);
          if (patient && patient.lmes && patient.lmes.length > 0 && window.LmeStudio?.openForRenewal) {
            window.LmeStudio.openForRenewal(patient.lmes[0]);
          }
          return;
        }
        const quickBtn = e.target.closest('[data-quick-patient-id]');
        if (quickBtn) {
          e.stopPropagation();
          const pid = quickBtn.dataset.quickPatientId;
          const patient = this.patientsCache.find((p) => p.id === pid);
          if (patient && patient.recipes && patient.recipes.length > 0) {
            this.selectedPatientId = patient.id;
            this.selectedRecipeId = patient.recipes[0].id;
            this.selectedLmeId = null;
            this.requestLoadRecipe(patient.recipes[0].id, false, quickBtn);
          }
          return;
        }
        const row = e.target.closest('.pront-patient-row');
        if (row && row.dataset.patientId) {
          this.openPatient(row.dataset.patientId);
        }
      });

      listbox?.addEventListener('scroll', () => {
        listbox.classList.add('is-scrolling');
        if (this.scrollHideTimer) clearTimeout(this.scrollHideTimer);
        this.scrollHideTimer = setTimeout(() => listbox.classList.remove('is-scrolling'), 700);

        if (this.filteredPatients.length > VIRTUALIZAR_ACIMA_DE && this._virtualRenderFn) {
          requestAnimationFrame(() => this._virtualRenderFn());
        } else if (listbox.scrollTop + listbox.clientHeight >= listbox.scrollHeight - 120) {
          if (this.visibleLimit < this.filteredPatients.length) {
            this.visibleLimit += PAGINA_PACIENTES;
            this.renderPatientsList(false);
          }
        }
      }, { passive: true });

      // Navegação por teclado no listbox (↑ / ↓ / Enter)
      listbox?.addEventListener('keydown', (e) => {
        if (this.filteredPatients.length === 0) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.updateRowSelectionInPlace(this.focusedPatientIndex + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.updateRowSelectionInPlace(this.focusedPatientIndex - 1);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const p = this.filteredPatients[this.focusedPatientIndex];
          if (p) this.openPatient(p.id);
        }
      });

      // Rodapé "Novo paciente"
      document.getElementById('pront-btn-new-patient')?.addEventListener('click', () => {
        this._pendingLoadedCns = '';
        this._pendingLoadedPatientKey = '';
        this.clearLoadedHistoryLink();
        if (window.App) {
          window.App.items = [];
          if (window.App.DOM && window.App.DOM.patientInput) window.App.DOM.patientInput.value = '';
          if (window.App.DOM && window.App.DOM.obsInput) window.App.DOM.obsInput.value = '';
          if (typeof window.App.updatePatientLiveBadge === 'function') window.App.updatePatientLiveBadge('');
        }
        this.switchView('prescricao');
        setTimeout(() => document.getElementById('patient-name')?.focus(), 80);
      });

      // Limpa _pendingLoadedCns sempre que o médico digitar/trocar manualmente o nome do paciente (T06.4)
      const mainPatInput = document.getElementById('patient-name');
      if (mainPatInput && !mainPatInput.__prontCnsClearBound) {
        mainPatInput.__prontCnsClearBound = true;
        const onPatManualEdit = () => {
          if (this.isRenderingHistoryA4) return;
          if (this._pendingLoadedPatientKey && normalizeText(mainPatInput.value) !== normalizeText(this._pendingLoadedPatientKey)) {
            this._pendingLoadedCns = '';
            this._pendingLoadedPatientKey = '';
          }
        };
        mainPatInput.addEventListener('input', onPatManualEdit);
        mainPatInput.addEventListener('change', onPatManualEdit);
      }

      // Tela do paciente: voltar e fixar
      document.getElementById('pront-detail-back-btn')?.addEventListener('click', () => this.backToPatientsList());
      document.getElementById('pront-detail-pin-btn')?.addEventListener('click', () => {
        const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
        if (!patient) return;
        const nextPinned = !(this.pinnedSet.has(patient.dbKey) || (patient.pacienteId && this.pinnedSet.has(patient.pacienteId)));
        if (nextPinned) {
          this.pinnedSet.add(patient.dbKey);
          if (patient.pacienteId) this.pinnedSet.add(patient.pacienteId);
        } else {
          this.pinnedSet.delete(patient.dbKey);
          if (patient.pacienteId) this.pinnedSet.delete(patient.pacienteId);
        }
        this.savePinnedToStorage(patient, nextPinned);
        this.rebuildIndex();
        this.renderPatientDetail();
        this.renderPatientsList(false);
      });

      // Filtros internos da tela do paciente (período + tipo + busca)
      document.getElementById('pront-detail-period-chips')?.addEventListener('click', (e) => {
        const chip = e.target.closest('.pront-chip');
        if (!chip || !chip.dataset.period) return;
        this.detailPeriodFilter = chip.dataset.period;
        document.querySelectorAll('#pront-detail-period-chips .pront-chip').forEach((c) => {
          const act = c.dataset.period === this.detailPeriodFilter;
          c.classList.toggle('is-active', act);
          c.setAttribute('aria-pressed', act ? 'true' : 'false');
        });
        this.syncFilterPill(false, 'pront-detail-period-chips');
        const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
        if (patient) this.renderRecipesTimeline(patient);
      });

      document.getElementById('pront-detail-type-chips')?.addEventListener('click', (e) => {
        const chip = e.target.closest('.pront-chip');
        if (!chip || !chip.dataset.type) return;
        this.detailTypeFilter = chip.dataset.type;
        document.querySelectorAll('#pront-detail-type-chips .pront-chip').forEach((c) => {
          const act = c.dataset.type === this.detailTypeFilter;
          c.classList.toggle('is-active', act);
          c.setAttribute('aria-pressed', act ? 'true' : 'false');
        });
        this.syncFilterPill(false, 'pront-detail-type-chips');
        const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
        if (patient) {
          const secHead = document.getElementById('pront-recipes-section-head');
          if (secHead) secHead.classList.toggle('hidden', (patient.lmes?.length || 0) > 0 || this.detailTypeFilter === 'lme');
          this.renderRecipesTimeline(patient);
        }
      });

      const detailSearch = document.getElementById('pront-detail-med-search');
      detailSearch?.addEventListener('input', (e) => {
        this.detailMedQuery = e.target.value;
        document.getElementById('pront-detail-med-clear')?.classList.toggle('hidden', !this.detailMedQuery);
        const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
        if (patient) this.renderRecipesTimeline(patient);
      });

      document.getElementById('pront-detail-med-clear')?.addEventListener('click', () => {
        this.detailMedQuery = '';
        if (detailSearch) detailSearch.value = '';
        document.getElementById('pront-detail-med-clear')?.classList.add('hidden');
        const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
        if (patient) this.renderRecipesTimeline(patient);
      });

      // Delegação de eventos na linha do tempo de receitas
      const timeline = document.getElementById('pront-timeline-list');
      timeline?.addEventListener('scroll', () => {
        timeline.classList.add('is-scrolling');
        if (this.detailScrollTimer) clearTimeout(this.detailScrollTimer);
        this.detailScrollTimer = setTimeout(() => timeline.classList.remove('is-scrolling'), 700);
      }, { passive: true });

      timeline?.addEventListener('click', (e) => {
        const lmeActionBtn = e.target.closest('[data-lme-action]');
        const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);

        if (lmeActionBtn && patient) {
          e.stopPropagation();
          const lmeAct = lmeActionBtn.dataset.lmeAction;
          const lmeId = lmeActionBtn.dataset.lmeId;
          const lme = (patient.lmes || []).find((l) => l.id === lmeId);
          if (!lme) return;

          if (lmeAct === 'renew-lme' && window.LmeStudio?.openForRenewal) {
            window.LmeStudio.openForRenewal(lme);
            return;
          }
          if (lmeAct === 'preview-lme') {
            this.selectedLmeId = lme.id;
            this.selectedRecipeId = null;
            timeline.querySelectorAll('.pront-lme-card').forEach((c) => {
              const sel = c.dataset.lmeId === lme.id;
              c.classList.toggle('is-selected', sel);
              c.setAttribute('aria-selected', sel ? 'true' : 'false');
            });
            timeline.querySelectorAll('.pront-recipe-card').forEach((c) => {
              c.classList.remove('is-selected');
              c.setAttribute('aria-selected', 'false');
            });
            this.updateA4PreviewState();
            document.querySelector('.preview-pane')?.classList.add('is-mobile-fullscreen-preview');
            return;
          }
        }

        const lmeCard = e.target.closest('.pront-lme-card');
        if (lmeCard && lmeCard.dataset.lmeId && !e.target.closest('[data-stop-card]')) {
          const lmeId = lmeCard.dataset.lmeId;
          if (this.selectedLmeId !== lmeId) {
            this.selectedLmeId = lmeId;
            this.selectedRecipeId = null;
            timeline.querySelectorAll('.pront-lme-card').forEach((c) => {
              const sel = c.dataset.lmeId === lmeId;
              c.classList.toggle('is-selected', sel);
              c.setAttribute('aria-selected', sel ? 'true' : 'false');
            });
            timeline.querySelectorAll('.pront-recipe-card').forEach((c) => {
              c.classList.remove('is-selected');
              c.setAttribute('aria-selected', 'false');
            });
            this.updateA4PreviewState();
          }
          return;
        }

        const actionBtn = e.target.closest('[data-action]');

        if (actionBtn && patient) {
          e.stopPropagation();
          const act = actionBtn.dataset.action;
          const rid = actionBtn.dataset.recipeId;
          const recipe = patient.recipes.find((r) => r.id === rid);

          if (act === 'reset-detail-filters') {
            this.detailPeriodFilter = 'todos';
            this.detailTypeFilter = 'tudo';
            this.detailMedQuery = '';
            const medIn = document.getElementById('pront-detail-med-search');
            if (medIn) medIn.value = '';
            document.getElementById('pront-detail-med-clear')?.classList.add('hidden');
            document.querySelectorAll('#pront-detail-period-chips .pront-chip').forEach((c) => {
              const isAll = c.dataset.period === 'todos';
              c.classList.toggle('is-active', isAll);
              c.setAttribute('aria-pressed', isAll ? 'true' : 'false');
            });
            document.querySelectorAll('#pront-detail-type-chips .pront-chip').forEach((c) => {
              const isAll = c.dataset.type === 'tudo';
              c.classList.toggle('is-active', isAll);
              c.setAttribute('aria-pressed', isAll ? 'true' : 'false');
            });
            this.syncFilterPill(false, 'pront-detail-period-chips');
            this.syncFilterPill(false, 'pront-detail-type-chips');
            this.renderRecipesTimeline(patient);
            return;
          }

          if (act === 'toggle-expand') {
            if (this.expandedRecipeIds.has(rid)) this.expandedRecipeIds.delete(rid);
            else this.expandedRecipeIds.add(rid);
            this.renderRecipesTimeline(patient);
            return;
          }
          if (act === 'load-recipe') {
            this.requestLoadRecipe(rid, false, actionBtn);
            return;
          }
          if (act === 'duplicate-recipe') {
            this.requestLoadRecipe(rid, true, actionBtn);
            return;
          }
          if (act === 'mobile-preview' && recipe) {
            this.selectedRecipeId = rid;
            this.updateA4PreviewState();
            document.querySelector('.preview-pane')?.classList.add('is-mobile-fullscreen-preview');
            return;
          }
          if (act === 'toggle-more') {
            this.openMoreMenuRecipeId = this.openMoreMenuRecipeId === rid ? null : rid;
            this.renderRecipesTimeline(patient);
            return;
          }
          if (act === 'reprint-recipe') {
            this.openMoreMenuRecipeId = null;
            this.renderRecipesTimeline(patient);
            this.reprintRecipe(rid);
            return;
          }
          if (act === 'copy-recipe') {
            this.openMoreMenuRecipeId = null;
            this.renderRecipesTimeline(patient);
            this.copyRecipeText(rid);
            return;
          }
          if (act === 'ask-delete') {
            this.openMoreMenuRecipeId = null;
            this.inlineConfirmRecipeId = { id: rid, type: 'delete' };
            this.renderRecipesTimeline(patient);
            return;
          }
          if (act === 'confirm-replace' && recipe) {
            const asDup = this.inlineConfirmRecipeId?.mode === 'duplicate';
            this.executeLoadRecipe(patient, recipe, 'substituir', asDup, actionBtn);
            return;
          }
          if (act === 'confirm-append' && recipe) {
            const asDup = this.inlineConfirmRecipeId?.mode === 'duplicate';
            this.executeLoadRecipe(patient, recipe, 'adicionar', asDup, actionBtn);
            return;
          }
          if (act === 'confirm-delete') {
            this.confirmDeleteRecipe(rid);
            return;
          }
          if (act === 'confirm-cancel') {
            this.inlineConfirmRecipeId = null;
            this.renderRecipesTimeline(patient);
            return;
          }
        }

        // Clique no cartão seleciona a receita e atualiza a folha A4
        const card = e.target.closest('.pront-recipe-card');
        if (card && card.dataset.recipeId && !e.target.closest('[data-stop-card]')) {
          const rid = card.dataset.recipeId;
          if (this.selectedRecipeId !== rid || this.selectedLmeId !== null) {
            this.selectedRecipeId = rid;
            this.selectedLmeId = null;
            timeline.querySelectorAll('.pront-lme-card').forEach((c) => {
              c.classList.remove('is-selected');
              c.setAttribute('aria-selected', 'false');
            });
            timeline.querySelectorAll('.pront-recipe-card').forEach((c) => {
              const sel = c.dataset.recipeId === rid;
              c.classList.toggle('is-selected', sel);
              c.setAttribute('aria-selected', sel ? 'true' : 'false');
            });
            this.updateA4PreviewState();
          }
        }
      });

      // Duplo clique em qualquer receita carrega na prescrição; duplo clique em LME renova Alto-Custo
      timeline?.addEventListener('dblclick', (e) => {
        if (e.target.closest('[data-stop-card]')) return;
        const lmeCard = e.target.closest('.pront-lme-card');
        if (lmeCard && lmeCard.dataset.lmeId && window.LmeStudio?.openForRenewal) {
          const patient = this.patientsCache.find((p) => p.id === this.selectedPatientId);
          const lme = patient?.lmes?.find((l) => l.id === lmeCard.dataset.lmeId);
          if (lme) window.LmeStudio.openForRenewal(lme);
          return;
        }
        const card = e.target.closest('.pront-recipe-card');
        if (card && card.dataset.recipeId) {
          this.requestLoadRecipe(card.dataset.recipeId, false, card.querySelector('.pront-btn-load-primary'));
        }
      });

      // Botão retomar do escudo LGPD
      document.getElementById('pront-privacy-resume-btn')?.addEventListener('click', () => {
        this.unlockPrivacyShield();
      });

      // Ação secundária discreta: Sair com segurança (fluxo real de logout do Prescript)
      document.getElementById('pront-privacy-logout-btn')?.addEventListener('click', () => {
        if (this.privacyElapsedTimer) {
          clearInterval(this.privacyElapsedTimer);
          this.privacyElapsedTimer = null;
        }
        if (window.PrescriptSecurity && typeof window.PrescriptSecurity.secureLogout === 'function') {
          window.PrescriptSecurity.secureLogout({ reason: 'bloqueio_prontuario' });
        } else if (window.App && typeof window.App.logout === 'function') {
          window.App.logout();
        }
      });
    },

    bindGlobalEvents() {
      // Fechar popovers ao clicar fora
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.pront-sort-wrap') && !e.target.closest('.pront-more-wrap')) {
          this.closeAllPopovers();
        }
      });

      // Status online/offline e sincronização de Alto-Custo (LME)
      window.addEventListener('online', () => this.updateOfflineChip());
      window.addEventListener('offline', () => this.updateOfflineChip());
      window.addEventListener('prescript:sync-lmes', () => this.onRealtimeSyncUpdate());
      window.addEventListener('prescript:lme-saved', () => this.onRealtimeSyncUpdate());

      // Atalhos de teclado: bloqueio LGPD (Espaço/Enter/Focus Trap) + Ctrl+H, "/", Esc, Alt+ArrowLeft, Ctrl+Enter
      document.addEventListener('keydown', (e) => {
        // Apenas quando logado / interface visível
        const appUi = document.getElementById('app-interface');
        if (!appUi || appUi.classList.contains('hidden')) return;

        // Enquanto o escudo LGPD estiver ativo na aba Pacientes:
        // - Tab fica confinado exclusivamente aos controles do card (impede foco atrás do véu)
        // - Espaço ou Enter retomam a visualização com micro-confirmação tátil (sem rolar a página)
        if (this.activeView === 'prontuario' && this.isPrivacyLocked) {
          const card = document.getElementById('pront-privacy-card');
          if (e.key === 'Tab' && card) {
            const focusables = Array.from(card.querySelectorAll('button:not(.hidden):not(:disabled), [tabindex="0"]'))
              .filter((el) => el.offsetParent !== null);
            if (focusables.length > 0) {
              const first = focusables[0];
              const last = focusables[focusables.length - 1];
              const idx = focusables.indexOf(document.activeElement);
              e.preventDefault();
              e.stopImmediatePropagation();
              if (idx === -1) {
                first.focus();
              } else if (e.shiftKey) {
                (document.activeElement === first ? last : focusables[idx - 1]).focus();
              } else {
                (document.activeElement === last ? first : focusables[idx + 1]).focus();
              }
            }
            return;
          }

          const isSpace = e.key === ' ' || e.code === 'Space' || e.key === 'Spacebar';
          const isEnter = e.key === 'Enter';
          if ((isSpace || isEnter) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const logoutBtn = document.getElementById('pront-privacy-logout-btn');
            if (logoutBtn && document.activeElement === logoutBtn) {
              return;
            }
            e.preventDefault();
            e.stopImmediatePropagation();
            this.unlockPrivacyShield();
            return;
          }

          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
          }
          return;
        }

        // Ctrl+H: abrir/alternar Prontuário
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (this.activeView === 'prontuario') {
            this.switchView('prescricao');
          } else {
            this.open();
          }
          return;
        }

        // Ctrl+K: abre Prontuário com foco na busca (preserva atalho existente sem duplo disparo)
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (this.activeView !== 'prontuario') {
            this.open();
          } else {
            this.backToPatientsList();
            document.getElementById('pront-search-input')?.focus();
          }
          return;
        }

        // Alt+R: abre Relatórios (preserva atalho existente exibido na barra lateral)
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'r') {
          e.preventDefault();
          if (window.App && typeof window.App.openStats === 'function') {
            window.App.openStats();
          }
          return;
        }

        if (this.activeView !== 'prontuario') return;

        // "/" foca a busca se não estiver digitando em um input
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const tag = (document.activeElement && document.activeElement.tagName) || '';
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !document.activeElement?.isContentEditable) {
            e.preventDefault();
            if (this.subView === 'detail') {
              document.getElementById('pront-detail-med-search')?.focus();
            } else {
              document.getElementById('pront-search-input')?.focus();
            }
            return;
          }
        }

        // Ctrl+Enter carrega a receita selecionada
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && this.subView === 'detail' && this.selectedRecipeId) {
          e.preventDefault();
          this.requestLoadRecipe(this.selectedRecipeId, false, null);
          return;
        }

        // Alt+Seta esquerda volta do detalhe para a lista de pacientes
        if (e.altKey && e.key === 'ArrowLeft' && this.subView === 'detail') {
          e.preventDefault();
          this.backToPatientsList();
          return;
        }

        // Esc: fecha confirmação/popover -> volta do detalhe para lista -> volta para Prescrição
        if (e.key === 'Escape') {
          if (this.openMoreMenuRecipeId) {
            e.preventDefault();
            this.closeAllPopovers();
            return;
          }
          if (this.inlineConfirmRecipeId) {
            e.preventDefault();
            this.inlineConfirmRecipeId = null;
            const p = this.patientsCache.find((x) => x.id === this.selectedPatientId);
            if (p) this.renderRecipesTimeline(p);
            return;
          }
          if (this.subView === 'detail') {
            e.preventDefault();
            this.backToPatientsList();
            return;
          }
          e.preventDefault();
          this.switchView('prescricao');
        }
      }, true);
    }
  };

  window.ProntuarioPanel = ProntuarioPanel;

  /* --------------------------------------------------------------------------
     BLINDAGEM DO DROPDOWN DE PACIENTE SALVO (#portal-suggestions-box)
     - Só abre quando #patient-name está com foco real do usuário e visível
     - Nunca abre/sobrepõe quando há modal, overlay, Alto-Custo ou Prontuário aberto
     - Fecha automaticamente ao perder foco, clicar fora ou trocar de tela/modal
     -------------------------------------------------------------------------- */
  function closePatientSuggestions() {
    const portal = document.getElementById('portal-suggestions-box');
    if (portal) portal.style.display = 'none';
    const legacy = document.getElementById('suggestions-box');
    if (legacy) legacy.style.display = 'none';
  }
  window.PrescriptClosePatientSuggestions = closePatientSuggestions;

  function hasBlockingOverlayForPatientSuggest() {
    if (document.body.classList.contains('lme-mode-active')) return true;
    const sb = document.getElementById('prescription-pro-sidebar');
    if (sb && sb.classList.contains('is-prontuario-active')) return true;
    const blockingSelectors = [
      '#custom-meds-backdrop:not(.hidden)',
      '#custom-meds-backdrop.is-open',
      '#settings-pro-overlay.is-open',
      '#print-hub-modal.is-open',
      '#prescript-radial-wheel.is-open',
      '#ward-sos-modal-backdrop',
      '#agenda-overlay.is-open',
      '#rt-overlay.is-open',
      '#manual-meds-overlay.is-open',
      '#stats-report-modal.is-open'
    ];
    for (const sel of blockingSelectors) {
      if (document.querySelector(sel)) return true;
    }
    return false;
  }

  function installPatientSuggestGuard() {
    const App = window.App;
    if (!App || typeof App.handleAutocomplete !== 'function') return;
    // Só envolve após V2100 (#portal-suggestions-box) estar instalado — nunca carimba isPortalV2100 na função legada #suggestions-box
    if (!App.handleAutocomplete.isPortalV2100) return;
    if (App.handleAutocomplete.__patientPortalGuarded) return;

    const orig = App.handleAutocomplete;
    const guarded = function (query) {
      const input = document.getElementById('patient-name');
      if (!input || document.activeElement !== input || hasBlockingOverlayForPatientSuggest()) {
        closePatientSuggestions();
        return;
      }
      const rect = input.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        closePatientSuggestions();
        return;
      }
      return orig.call(this, query);
    };
    guarded.isPortalV2100 = true;
    guarded.__patientPortalGuarded = true;
    App.handleAutocomplete = guarded;

    if (!window.__patientSuggestGlobalDismissBound) {
      window.__patientSuggestGlobalDismissBound = true;
      document.addEventListener('pointerdown', (e) => {
        const portal = document.getElementById('portal-suggestions-box');
        if (!portal || portal.style.display === 'none') return;
        const input = document.getElementById('patient-name');
        if (e.target !== input && !portal.contains(e.target)) {
          closePatientSuggestions();
        }
      }, true);

      document.addEventListener('focusin', (e) => {
        const portal = document.getElementById('portal-suggestions-box');
        if (!portal || portal.style.display === 'none') return;
        const input = document.getElementById('patient-name');
        if (e.target !== input && !portal.contains(e.target)) {
          closePatientSuggestions();
        }
      }, true);

      window.addEventListener('blur', closePatientSuggestions, { passive: true });
    }
  }

  // Boot automático assim que DOM e App estiverem prontos
  function bootProntuario() {
    if (window.App && document.getElementById('prescription-pro-sidebar')) {
      ProntuarioPanel.init();
      installPatientSuggestGuard();
      [600, 1400, 2400, 4200].forEach((ms) => setTimeout(installPatientSuggestGuard, ms));
    } else {
      setTimeout(bootProntuario, 60);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootProntuario, { once: true });
  } else {
    bootProntuario();
  }
})();
