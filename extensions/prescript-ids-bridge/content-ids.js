/* ============================================================================
   IDS SAÚDE CONTENT BRIDGE (v1.5.0) — ULTRA-RÁPIDO (O(N), ZERO TRAVAMENTO)
   Injetado exclusivamente em https://feira.voipy.com.br/* (all_frames: true).
   Garantias clínicas e de performance (IDSSaude.dll — Delphi UniGUI / ExtJS):
     1. Zero travamento/crash em DOMs gigantes (30.000+ nós / 25+ FATs):
        - NÃO chama innerText nem getComputedStyle/elementFromPoint em loops de
          milhares de elementos (zero forced-reflow em massa).
        - Usa TreeWalker filtrado por texto bruto + querySelectorAll direto em
          controles de formulário (~30 nós), com orçamento máximo de 180ms.
     2. Prioridade ABSOLUTA ao modal "Histórico de Atendimentos de Consultas"
        em primeiro plano (campo "Usuário: CODIGO - NOME - DD/MM/AAAA" +
        atendimento visível), NUNCA sendo sobrescrito por paciente ao fundo.
     3. Lê value, placeholder, title, aria-valuetext, <select>, TreeWalker e
        vizinho geométrico à direita de "Usuário:" / à esquerda de "X Anos".
     4. Normaliza CID-10 com ou sem ponto (ex.: "Principal: F314" -> "F31.4").
     5. Evita revarredura duplicada de iframes same-origin via postMessage.
   100% local (zero servidores externos, LGPD-safe).
   ============================================================================ */
(() => {
  'use strict';

  const IS_TOP = window === window.top;
  const VERSION = (typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.().version) || '1.5.0';
  const FRAME_MSG_CH = 'prescript-ids-frame-collect-v1';
  const TIME_BUDGET_MS = 180;

  let lastFocusedEditable = null;
  let currentExport = null;
  let isExtracting = false;

  // Assinatura inequívoca do paciente no IDS Saúde:
  // "499593 - DANIELA DE OLIVEIRA - 29/09/1983"
  // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês"
  const IDS_PATIENT_BANNER_RE = /(?:^|[^\d])(\d{1,14})\s*[-–—]\s*([\p{L}][\p{L}\s'.]{3,90}?)\s*[-–—]\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s*[-–—]\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}))?/u;
  const IDS_PATIENT_BANNER_RE_G = /(?:^|[^\d])(\d{1,14})\s*[-–—]\s*([\p{L}][\p{L}\s'.]{3,90}?)\s*[-–—]\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s*[-–—]\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}))?/gu;

  const MED_LINE_HINT_RE = /(?:\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG|MCG|µG|UG|G|UI|%|ML)\b|\b\d{1,2}\s*[-xX]\s*\d{1,2}\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b)/i;

  const NON_PATIENT_VALUES_RE = /^(?:dr|dra|dr\(a\)|caps|ubs|hospital|secretaria|prefeitura|ids|sistema|paciente|nome|usu[aá]rio|evolu[cç][aã]o|m[eé]dico|psiquiatra|enfermeir|psic[oó]log|assistente|consulta|relat[oó]rio|renova[cç][aã]o|atendimento|todas|nenhuma|eletivo|urg[eê]ncia|adulto|feminino|masculino|data|hor[aá]rio|per[ií]odo|situa[cç][aã]o|interna[cç][aã]o|fat|setor|digite\s+o\s+filtro)/i;

  const EXCLUDED_LABEL_RE = /(?:m[aã]e|pai|profissional|m[eé]dico|especialidade|unidade|un\.\s*sa[uú]de|setor|motivo|car[aá]ter|procedimento|conv[eê]nio|natureza|estratif|login|usu[aá]rio\s+do\s+sistema|respons[aá]vel\s+t[eé]cnico)/i;

  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const safeTopDoc = () => { try { return window.top?.document || document; } catch (_) { return document; } };
  const seenFrameReqs = new Set();

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (isEditableField(el)) {
      lastFocusedEditable = el;
      try { window.top.__prescriptLastIdsEditable = el; } catch (_) {}
    }
  }, true);

  function isEditableField(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function isInsideOwnWidget(el) {
    if (!el || !el.closest) return false;
    return Boolean(el.closest('#prescript-ids-dock, #prescript-ids-mini-toast'));
  }

  // Checagem rápida de visibilidade: só chama getComputedStyle quando o elemento realmente tem caixa renderizada
  function isVisible(el, minW = 8, minH = 8) {
    if (!el || !el.getBoundingClientRect || isInsideOwnWidget(el)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < minW || rect.height < minH) return false;
    try {
      const view = el.ownerDocument?.defaultView || window;
      const st = view.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.05) return false;
    } catch (_) {}
    return true;
  }

  // Verifica se o elemento NÃO está coberto por modal/backdrop — chamar APENAS nos poucos candidatos vencedores!
  function isUncoveredAtCenter(el) {
    if (!el || !el.getBoundingClientRect || !el.ownerDocument?.elementFromPoint) return true;
    try {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      const view = el.ownerDocument.defaultView || window;
      const vw = view.innerWidth || 1920;
      const vh = view.innerHeight || 1080;
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return false;
      const cx = Math.max(1, Math.min(vw - 2, r.left + r.width / 2));
      const cy = Math.max(1, Math.min(vh - 2, r.top + r.height / 2));
      const hit = el.ownerDocument.elementFromPoint(cx, cy);
      if (!hit) return true;
      return hit === el || el.contains(hit) || hit.contains(el);
    } catch (_) {
      return true;
    }
  }

  function normalizeCidCode(raw) {
    const clean = String(raw || '').trim().toUpperCase();
    const m = clean.match(/^([A-Z]\d{2})\.?(\d)?$/);
    if (!m) return '';
    return m[2] ? `${m[1]}.${m[2]}` : m[1];
  }

  function collectAccessibleDocs(rootWin) {
    const docs = [];
    const seen = new Set();
    let hasCrossOriginFrames = false;

    const visitDoc = (doc) => {
      if (!doc || seen.has(doc) || docs.length >= 24) return;
      seen.add(doc);
      docs.push(doc);
      try {
        const frames = doc.querySelectorAll('iframe, frame');
        for (let i = 0; i < frames.length; i++) {
          const f = frames[i];
          try {
            if (f.contentDocument) {
              visitDoc(f.contentDocument);
            } else {
              hasCrossOriginFrames = true;
            }
          } catch (_) {
            hasCrossOriginFrames = true;
          }
        }
      } catch (_) {}
    };

    try {
      if (rootWin && rootWin.document) visitDoc(rootWin.document);
    } catch (_) {}
    return { docs, hasCrossOriginFrames };
  }

  function getSelectedTextAcrossDocs(docs) {
    for (const doc of docs) {
      try {
        const sel = doc.defaultView?.getSelection?.()?.toString?.() || '';
        if (sel.trim().length >= 4) return sel.trim();
      } catch (_) {}
    }
    return '';
  }

  function cleanName(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    const bannerM = s.match(IDS_PATIENT_BANNER_RE);
    if (bannerM && bannerM[2]) {
      s = bannerM[2].trim();
    } else {
      s = s.replace(/^\d{1,14}\s*[-–—]\s*/, '').trim();
      s = s.replace(/\s*(?:[-–—|•]|\b(?:cns|cpf|rg|idade|data\s+de\s+nasc(?:imento)?|dt\.?\s*nasc\.?|nasc\.?|prontu[aá]rio|sexo)\s*[:\-]|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b).*$/i, '').trim();
    }
    s = s.replace(/[^\p{L}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length < 4 || s.length > 90 || /\d/.test(s)) return '';
    if (s.split(/\s+/).length < 2) return '';
    if (NON_PATIENT_VALUES_RE.test(s)) return '';
    return s;
  }

  function extractBannerName(raw, preferLast = false) {
    const str = String(raw || '');
    if (!str || str.length < 14) return '';
    if (preferLast) {
      let lastValid = '';
      IDS_PATIENT_BANNER_RE_G.lastIndex = 0;
      let m;
      while ((m = IDS_PATIENT_BANNER_RE_G.exec(str)) !== null) {
        const c = cleanName(m[2]);
        if (c) lastValid = c;
      }
      return lastValid;
    }
    const m = str.match(IDS_PATIENT_BANNER_RE);
    if (!m || !m[2]) return '';
    return cleanName(m[2]);
  }

  function readControlCandidates(el) {
    if (!el) return [];
    const list = [];
    if (el.tagName === 'SELECT') {
      const opt = el.options?.[el.selectedIndex];
      if (opt?.text) list.push(opt.text);
      if (el.value) list.push(el.value);
    } else {
      if (el.value) list.push(el.value);
      const attrVal = el.getAttribute?.('value');
      if (attrVal && attrVal !== el.value) list.push(attrVal);
      if (el.placeholder) list.push(el.placeholder);
      const attrPh = el.getAttribute?.('placeholder');
      if (attrPh && attrPh !== el.placeholder) list.push(attrPh);
      if (el.title) list.push(el.title);
      const aria = el.getAttribute?.('aria-label');
      if (aria) list.push(aria);
      const ariaVal = el.getAttribute?.('aria-valuetext');
      if (ariaVal) list.push(ariaVal);
      const dataVal = el.getAttribute?.('data-value');
      if (dataVal) list.push(dataVal);
      const qtip = el.getAttribute?.('data-qtip') || el.getAttribute?.('data-original-title');
      if (qtip) list.push(qtip);
    }
    return list
      .map((s) => String(s || '').trim())
      .filter((s) => s && !/^digite\s+o\s+filtro/i.test(s));
  }

  function getFieldLabelText(el) {
    if (!el || !el.ownerDocument) return '';
    const parts = [];
    if (el.id) {
      try {
        const safeId = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(el.id) : el.id;
        const lbl = el.ownerDocument.querySelector(`label[for="${safeId}"]`);
        if (lbl?.textContent) parts.push(lbl.textContent);
      } catch (_) {}
    }
    const xField = el.closest?.('.x-field, .x-form-item, .x-form-fieldcontainer, .form-group, .field');
    if (xField) {
      const xLbl = xField.querySelector('label, .x-form-item-label, .x-form-item-label-text, .x-form-item-label-inner');
      if (xLbl?.textContent) parts.push(xLbl.textContent);
    }
    const td = el.closest?.('td');
    if (td && td.previousElementSibling?.textContent) {
      parts.push(td.previousElementSibling.textContent);
    }
    if (el.previousElementSibling?.textContent) {
      parts.push(el.previousElementSibling.textContent);
    }
    if (el.getAttribute?.('aria-label')) parts.push(el.getAttribute('aria-label'));
    if (el.name) parts.push(el.name);
    if (el.id) parts.push(el.id);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  // Sobe no máximo 14 níveis para evitar percorrer árvores profundas desnecessariamente
  function getZIndex(el) {
    let cur = el;
    let maxZ = 0;
    let steps = 0;
    while (cur && cur.nodeType === 1 && steps < 14) {
      steps++;
      try {
        const inlineZ = cur.style?.zIndex;
        const z = inlineZ
          ? parseInt(inlineZ, 10)
          : parseInt((cur.ownerDocument?.defaultView || window).getComputedStyle(cur).zIndex, 10);
        if (!isNaN(z) && z > maxZ) maxZ = z;
      } catch (_) {}
      cur = cur.parentElement;
    }
    return maxZ;
  }

  // Extrai texto com quebras de linha SEM chamar innerText em massa (0 layout reflow!)
  const BLOCK_TAGS = new Set(['DIV', 'P', 'BR', 'LI', 'TR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'TABLE', 'PRE']);
  function extractStructuredTextFast(rootEl, maxChars = 60000) {
    if (!rootEl) return '';
    // Para nós pequenos (< 180 elementos), innerText é instantâneo (< 0.5ms) e preserva formatação exata
    try {
      const approxNodes = rootEl.getElementsByTagName ? rootEl.getElementsByTagName('*').length : 0;
      if (approxNodes <= 180 && typeof rootEl.innerText === 'string') {
        return rootEl.innerText.slice(0, maxChars);
      }
    } catch (_) {}

    const parts = [];
    let totalLen = 0;
    const stack = [rootEl];
    while (stack.length > 0 && totalLen < maxChars) {
      const node = stack.pop();
      if (!node) continue;
      if (node.nodeType === 3) {
        const txt = String(node.nodeValue || '').replace(/[ \t\r\n]+/g, ' ').trim();
        if (txt) {
          parts.push(txt);
          totalLen += txt.length + 1;
        }
      } else if (node.nodeType === 1) {
        const tag = node.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
        if (tag === 'BR') {
          parts.push('\n');
          continue;
        }
        if (BLOCK_TAGS.has(tag)) {
          parts.push('\n');
        }
        const children = node.childNodes;
        for (let i = children.length - 1; i >= 0; i--) {
          stack.push(children[i]);
        }
      }
    }
    return parts.join(' ').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ──────────────────────────────────────────────────────────────────────────
     1. LOCALIZAÇÃO ULTRA-RÁPIDA DO MODAL "HISTÓRICO DE ATENDIMENTOS"
        Usa TreeWalker (0 reflows nos 99,9% nós que não têm o título!)
     ────────────────────────────────────────────────────────────────────────── */

  function findTopmostHistoryModal(docs, deadline) {
    let bestOuterModal = null;
    let bestOuterScore = -1;
    let bestIframeTimeline = null;
    let bestIframeScore = -1;

    for (const doc of docs) {
      if (nowMs() > deadline) break;
      if (!doc || !doc.body) continue;

      // 1a. TreeWalker só em nós de texto: testa substring barata ANTES de tocar em layout!
      if (doc.createTreeWalker) {
        try {
          const walker = doc.createTreeWalker(doc.body, 4 /* SHOW_TEXT */);
          let node;
          let steps = 0;
          while ((node = walker.nextNode())) {
            if ((++steps & 255) === 0 && nowMs() > deadline) break;
            const raw = node.nodeValue;
            if (!raw || raw.length < 18 || raw.length > 95) continue;
            // Filtro barato O(1) antes de regex
            const lower = raw.toLowerCase();
            if (lower.indexOf('hist') === -1 || lower.indexOf('atendimento') === -1) continue;
            if (!/hist[oó]rico\s+de\s+atendimentos/i.test(raw)) continue;

            const el = node.parentElement;
            if (!el || isInsideOwnWidget(el)) continue;
            const tag = el.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TITLE') continue;
            if (!isVisible(el, 60, 10)) continue;

            // Sobe até o container do modal (no máximo 12 níveis, usando textContent sem reflow!)
            let cur = el.parentElement;
            let depth = 0;
            while (cur && cur !== doc.body && cur !== doc.documentElement && depth < 12) {
              depth++;
              const r = cur.getBoundingClientRect();
              if (r.width >= 480 && r.height >= 260) {
                const cTxt = String(cur.textContent || '').slice(0, 6000);
                const hasFilterBar = /usu[aá]rio\s*:|unid\.\s*sa[uú]de\s*:|per[ií]odo\s+de\s*:/i.test(cTxt);
                const hasHistoryContent = /(?:anamnese|conduta|profissional\s*:|queixas?\s+principais?|resumo\s+dos\s+atendimentos|todas\s+as\s+fats|em\s+exibi[cç][aã]o\s+as\s+[uú]ltimas)/i.test(cTxt)
                  || Boolean(cur.querySelector('iframe, frame'));
                if (hasFilterBar || hasHistoryContent) {
                  const z = getZIndex(cur);
                  const uncovered = isUncoveredAtCenter(el) ? 500000 : 0;
                  const sc = 1000000 + uncovered + (hasFilterBar ? 400000 : 0) + z * 50;
                  if (sc > bestOuterScore) {
                    bestOuterScore = sc;
                    bestOuterModal = cur;
                  }
                  break;
                }
              }
              cur = cur.parentElement;
            }
          }
        } catch (_) {}
      }

      // 1b. Caso um iframe inteiro seja o documento do Histórico
      const isChildDoc = doc !== safeTopDoc();
      if (isChildDoc && !bestOuterModal) {
        const sample = String(doc.body.textContent || '').slice(0, 5000);
        const hasFilterBar = /usu[aá]rio\s*:|per[ií]odo\s+de\s*:/i.test(sample);
        const hasHistory = /(?:hist[oó]rico\s+de\s+atendimentos|resumo\s+dos\s+atendimentos|queixas?\s+principais?|anamnese|conduta|prescri[cç][oõ]es)/i.test(sample);
        if (hasFilterBar && hasHistory) {
          const sc = 900000;
          if (sc > bestOuterScore) {
            bestOuterScore = sc;
            bestOuterModal = doc.body;
          }
        } else if (hasHistory) {
          const sc = 80000;
          if (sc > bestIframeScore) {
            bestIframeScore = sc;
            bestIframeTimeline = doc.body;
          }
        }
      }
    }

    return {
      modalEl: bestOuterModal,
      fallbackTimelineEl: bestIframeTimeline
    };
  }

  /* ──────────────────────────────────────────────────────────────────────────
     2. EXTRAÇÃO ULTRA-RÁPIDA DE PACIENTE, C.N.S. E CID
        - Pass A: apenas input/textarea/select (~15-50 nós, < 0.5ms)
        - Pass B: TreeWalker filtrado por '-' e dígito (0 reflow em nós comuns)
        - Pass C: vizinho geométrico só entre labels achados (1-3) x inputs (~30)
     ────────────────────────────────────────────────────────────────────────── */

  function findSpatialNeighborInput(scopeEl, labelRegex, direction = 'right', deadline = Infinity) {
    if (!scopeEl || !scopeEl.ownerDocument?.createTreeWalker) return '';

    // 1. Encontra os 1-3 nós de texto que casam com o rótulo via TreeWalker (0 reflows nos demais!)
    const matchedLabels = [];
    try {
      const walker = scopeEl.ownerDocument.createTreeWalker(scopeEl, 4 /* SHOW_TEXT */);
      let node;
      let steps = 0;
      while ((node = walker.nextNode())) {
        if ((++steps & 255) === 0 && nowMs() > deadline) break;
        const t = String(node.nodeValue || '').trim();
        if (t.length < 3 || t.length > 42) continue;
        if (!labelRegex.test(t)) continue;
        const parent = node.parentElement;
        if (!parent || isInsideOwnWidget(parent) || !isVisible(parent, 18, 8)) continue;
        matchedLabels.push({ el: parent, rect: parent.getBoundingClientRect() });
        if (matchedLabels.length >= 4) break;
      }
    } catch (_) {}

    // Também suporta âncora em <input> (ex.: campo "43 Anos, 3 Meses e 3 Dias")
    if (matchedLabels.length === 0 && direction === 'left') {
      const inputs = scopeEl.querySelectorAll('input');
      for (let i = 0; i < inputs.length && matchedLabels.length < 3; i++) {
        const inp = inputs[i];
        const v = readControlCandidates(inp)[0] || '';
        if (v && v.length <= 42 && labelRegex.test(v) && isVisible(inp, 30, 8)) {
          matchedLabels.push({ el: inp, rect: inp.getBoundingClientRect() });
        }
      }
    }

    if (matchedLabels.length === 0) return '';

    // 2. Compara APENAS contra inputs/selects/textareas do escopo (~15-60 elementos, nunca 20.000 divs!)
    const controls = scopeEl.querySelectorAll('input, select, textarea');
    const visibleControls = [];
    for (let i = 0; i < controls.length && i < 200; i++) {
      const ctrl = controls[i];
      if (isInsideOwnWidget(ctrl)) continue;
      const val = readControlCandidates(ctrl)[0] || '';
      if (!val) continue;
      if (!isVisible(ctrl, 30, 8)) continue;
      visibleControls.push({ ctrl, val, rect: ctrl.getBoundingClientRect() });
    }

    for (const lbl of matchedLabels) {
      const lr = lbl.rect;
      let bestVal = '';
      let bestDist = Infinity;

      for (const item of visibleControls) {
        if (item.ctrl === lbl.el) continue;
        const cr = item.rect;
        const verticalDelta = Math.abs((cr.top + cr.height / 2) - (lr.top + lr.height / 2));
        if (verticalDelta > 18) continue;

        const horizGap = direction === 'left'
          ? (lr.left - cr.right)
          : (cr.left - lr.right);
        if (horizGap < -12 || horizGap > 190) continue;

        const dist = Math.abs(horizGap) + verticalDelta * 3;
        if (dist < bestDist) {
          bestDist = dist;
          bestVal = item.val;
        }
      }
      if (bestVal) return bestVal;
    }
    return '';
  }

  function scanTreeWalkerForBanner(scopeEl, requireUncovered = false, deadline = Infinity) {
    if (!scopeEl || !scopeEl.ownerDocument?.createTreeWalker) return '';
    const matches = [];
    try {
      const walker = scopeEl.ownerDocument.createTreeWalker(scopeEl, 4 /* SHOW_TEXT */);
      let node;
      let steps = 0;
      while ((node = walker.nextNode())) {
        if ((++steps & 255) === 0 && nowMs() > deadline) break;
        const raw = node.nodeValue;
        if (!raw || raw.length < 16 || raw.length > 220) continue;
        // Pré-filtro ultra-barato: precisa ter '-' e '/' (data dd/mm/aaaa)
        if (raw.indexOf('-') === -1 || raw.indexOf('/') === -1) continue;
        const name = extractBannerName(raw, true);
        if (!name) continue;
        const parent = node.parentElement;
        if (!parent || isInsideOwnWidget(parent)) continue;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
        if (!isVisible(parent, 12, 6)) continue;
        matches.push({ name, parent, idx: steps });
        if (matches.length >= 16) break;
      }
    } catch (_) {}

    if (matches.length === 0) return '';
    let bestName = '';
    let bestScore = -1;
    for (const m of matches) {
      const uncovered = isUncoveredAtCenter(m.parent);
      if (requireUncovered && !uncovered) continue;
      const sc = (uncovered ? 5000000 : 0) + getZIndex(m.parent) * 100 + m.idx;
      if (sc >= bestScore) {
        bestScore = sc;
        bestName = m.name;
      }
    }
    return bestName;
  }

  function extractPatientFromScope(scopeEl, opts = {}, deadline = Infinity) {
    if (!scopeEl) return { patientName: '', cns: '', cidCode: '' };
    const allowHiddenFallback = Boolean(opts.allowHiddenFallback);
    const preferUncoveredOnly = Boolean(opts.preferUncoveredOnly);

    const bannerCandidates = [];
    const labeledCandidates = [];
    let cns = '';
    let cidCode = '';

    // PASSO A (instantâneo): apenas controles de formulário do escopo
    const controls = scopeEl.querySelectorAll('input, textarea, select');
    const limit = Math.min(controls.length, 350);
    for (let idx = 0; idx < limit; idx++) {
      if ((idx & 63) === 0 && nowMs() > deadline) break;
      const inp = controls[idx];
      if (isInsideOwnWidget(inp)) continue;
      const candidates = readControlCandidates(inp);
      if (candidates.length === 0) continue;

      let matchedBanner = '';
      for (const cand of candidates) {
        if (cand.indexOf('-') !== -1 && cand.indexOf('/') !== -1) {
          const fromBanner = extractBannerName(cand, true);
          if (fromBanner) { matchedBanner = fromBanner; break; }
        }
      }

      if (matchedBanner) {
        const vis = isVisible(inp, 8, 6);
        if (vis || allowHiddenFallback) {
          bannerCandidates.push({ name: matchedBanner, el: inp, vis, idx });
        }
        continue;
      }

      // Só lê label/CNS/CID para campos relevantes
      const firstVal = candidates[0];
      if (!cns && firstVal.length >= 15 && firstVal.length <= 22) {
        const digits = firstVal.replace(/\D/g, '');
        if (digits.length === 15 && /^[12789]/.test(digits)) {
          const lbl = getFieldLabelText(inp);
          if (/(?:c\.?n\.?s\.?|cart[aã]o\s+(?:nacional|sus))/i.test(lbl) && isVisible(inp, 8, 6)) {
            cns = digits;
          }
        }
      }

      if (!cidCode && firstVal.length >= 3 && firstVal.length <= 90) {
        const m = firstVal.match(/\b([A-Z]\d{2}(?:\.?\d)?)\b/i);
        if (m) {
          const lbl = getFieldLabelText(inp);
          if (/\bcid\b/i.test(lbl) && isVisible(inp, 8, 6)) {
            cidCode = normalizeCidCode(m[1]);
          }
        }
      }

      if (bannerCandidates.length === 0 && firstVal.length >= 5 && firstVal.length <= 120) {
        const lbl = getFieldLabelText(inp);
        if (/(?:^|\b)(?:usu[aá]ri[oa]|paciente|nome\s+do\s+(?:usu[aá]rio|paciente)|cidad[aã]o)\b/i.test(lbl) && !EXCLUDED_LABEL_RE.test(lbl)) {
          const c = cleanName(firstVal);
          if (c && isVisible(inp, 8, 6)) {
            labeledCandidates.push({ name: c, el: inp, idx });
          }
        }
      }
    }

    // Avalia elementFromPoint e z-index APENAS nos 1-5 candidatos que realmente bateram!
    let bestBannerName = '';
    let bestBannerScore = -1;
    for (const item of bannerCandidates) {
      const uncovered = item.vis ? isUncoveredAtCenter(item.el) : false;
      if (preferUncoveredOnly && !uncovered) continue;
      const sc = (uncovered ? 5000000 : 0) + (item.vis ? 1000000 : 0) + getZIndex(item.el) * 100 + item.idx;
      if (sc >= bestBannerScore) {
        bestBannerScore = sc;
        bestBannerName = item.name;
      }
    }

    let labeledName = '';
    if (!bestBannerName) {
      let bestLabeledScore = -1;
      for (const item of labeledCandidates) {
        const uncovered = isUncoveredAtCenter(item.el);
        if (preferUncoveredOnly && !uncovered) continue;
        const sc = (uncovered ? 5000000 : 0) + getZIndex(item.el) * 100 + item.idx;
        if (sc >= bestLabeledScore) {
          bestLabeledScore = sc;
          labeledName = item.name;
        }
      }
    }

    // PASSO B: TreeWalker rápido em nós de texto (só se Pass A não achou banner!)
    if (!bestBannerName && nowMs() < deadline) {
      const twName = scanTreeWalkerForBanner(scopeEl, preferUncoveredOnly, deadline);
      if (twName) bestBannerName = twName;
    }

    // PASSO C: Vizinho geométrico à direita de "Usuário:" ou à esquerda de "43 Anos, 3 Meses..." (só se Pass A e B não acharam!)
    if (!bestBannerName && !labeledName && nowMs() < deadline) {
      const spatialRight = findSpatialNeighborInput(scopeEl, /^usu[aá]ri[oa]\s*:?$|^paciente\s*:?$/i, 'right', deadline);
      if (spatialRight) {
        const c = extractBannerName(spatialRight, true) || cleanName(spatialRight);
        if (c) bestBannerName = c;
      }
    }
    if (!bestBannerName && !labeledName && nowMs() < deadline) {
      const spatialLeft = findSpatialNeighborInput(scopeEl, /^\d{1,3}\s+anos?,\s*\d{1,2}\s+m[eê]s/i, 'left', deadline);
      if (spatialLeft) {
        const c = extractBannerName(spatialLeft, true) || cleanName(spatialLeft);
        if (c) bestBannerName = c;
      }
    }

    // PASSO D: C.N.S. geométrico apenas quando não achou no Pass A e ainda há folga
    if (!cns && !opts.skipSecondarySpatial && nowMs() < deadline) {
      const spatialCns = findSpatialNeighborInput(scopeEl, /^c\.?n\.?s\.?\s*:?$/i, 'right', deadline);
      if (spatialCns) {
        const d = spatialCns.replace(/\D/g, '');
        if (d.length === 15 && /^[12789]/.test(d)) cns = d;
      }
    }

    let finalName = bestBannerName || labeledName;

    // PASSO E: Se scopeEl (ex.: modal externo) contém iframes same-origin, verifica dentro deles
    if (!finalName && !opts._insideNestedFrame && nowMs() < deadline) {
      try {
        const nestedFrames = scopeEl.querySelectorAll('iframe, frame');
        for (let i = 0; i < nestedFrames.length; i++) {
          const fr = nestedFrames[i];
          if (!isVisible(fr, 100, 40)) continue;
          try {
            const fBody = fr.contentDocument?.body;
            if (!fBody) continue;
            const nested = extractPatientFromScope(fBody, { ...opts, _insideNestedFrame: true }, deadline);
            if (nested.patientName) {
              finalName = nested.patientName;
              if (!cns && nested.cns) cns = nested.cns;
              if (!cidCode && nested.cidCode) cidCode = nested.cidCode;
              break;
            }
          } catch (_) {}
        }
      } catch (_) {}
    }

    return {
      patientName: finalName,
      cns,
      cidCode
    };
  }

  /* ──────────────────────────────────────────────────────────────────────────
     3. LEITURA DAS SEÇÕES CLÍNICAS DO ATENDIMENTO VISÍVEL (O(N), 0 REFLOW)
     ────────────────────────────────────────────────────────────────────────── */

  function extractClinicalSectionsFromAttendance(rawBlock) {
    const text = String(rawBlock || '').replace(/\r\n/g, '\n').trim();
    if (!text) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    // Suporta CID com ou sem ponto: "CID\nPrincipal: F314 - TRANSTORNO AFETIVO BIPOLAR..." -> "F31.4"
    let cidCode = '';
    const cidM = text.match(/\b(?:cid(?:-?10)?|principal)[ \t]*[:\-]?[ \t]*([A-Z]\d{2}(?:\.?\d)?)\b/i)
      || text.match(/(?:hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico)[\s\S]{0,120}?\b([FG]\d{2}(?:\.?\d)?)\b/i)
      || text.match(/\b([FG]\d{2}\.\d)\b/);
    if (cidM) cidCode = normalizeCidCode(cidM[1]);

    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const sections = {};
    let currentSection = '_head';
    const HEADING_MAP = [
      { key: 'prescricoes', re: /^(?:prescri[cç][oõ]es?(?:\s+de)?\s+medicamentos?|prescri[cç][aã]o\s+m[eé]dica|receitu[aá]rio|medicamentos?\s+prescritos?)\s*:?$/i },
      { key: 'conduta', re: /^(?:condutas?|plano\s+terap[eê]utico|orienta[cç][oõ]es?)\s*:?$/i },
      { key: 'anamnese', re: /^(?:anamnese(?:s)?(?:\/hda'?s?)?|evolu[cç][aã]o(?:\s+m[eé]dica|\s+cl[ií]nica)?|hda|hist[oó]ria\s+da\s+doen[cç]a)\s*:?$/i },
      { key: 'queixas', re: /^(?:queixas?\s+principais?|motivo\s+da\s+consulta)\s*:?$/i },
      { key: 'exame', re: /^(?:exame\s+f[ií]sico|exame\s+ps[ií]quico|sinais\s+vitais|triagem|informa[cç][oõ]es\s+da\s+triagem|antropometria|exames\s+solicitados|ciap)\s*:?$/i },
      { key: 'hipotese', re: /^(?:hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico|cid(?:-?10)?|avalia[cç][aã]o)\s*:?$/i },
      { key: 'observacoes', re: /^(?:observa[cç][oõ]es?)\s*:?$/i }
    ];

    for (const line of lines) {
      if (/^(?:profissional(?:\s+da\s+triagem)?|especialidade|unidade\s+de\s+sa[uú]de(?:\s+de\s+atendimento)?|setor|sem\s+queixas\s+informadas|sem\s+conduta\s+informada|sem\s+medicamentos?\s+prescritos?|sem\s+ciap\s+informada|sem\s+exames\s+solicitados|n[aã]o\s+informad[oa]|sem\s+informa[cç][aã]o)\s*[:.]?/i.test(line)) {
        continue;
      }
      const matchedHeading = HEADING_MAP.find((h) => h.re.test(line));
      if (matchedHeading) {
        currentSection = matchedHeading.key;
        if (!sections[currentSection]) sections[currentSection] = [];
        continue;
      }
      if (!sections[currentSection]) sections[currentSection] = [];
      sections[currentSection].push(line);
    }

    const priorityKeys = ['prescricoes', 'conduta', 'anamnese', 'observacoes'];
    const collected = [];
    for (const k of priorityKeys) {
      if (sections[k] && sections[k].length > 0) collected.push(...sections[k]);
    }

    const finalLines = collected.length > 0
      ? collected
      : lines.filter((l) => !/^(?:profissional|especialidade|unidade\s+de\s+sa[uú]de|setor)\s*:/i.test(l));
    const medHintCount = finalLines.filter((l) => MED_LINE_HINT_RE.test(l)).length;

    return {
      clinicalText: finalLines.join('\n').trim(),
      cidCode,
      medHintCount
    };
  }

  function pickActiveAttendanceFromTimelineText(fullText, scrollRatio = 0) {
    const clean = String(fullText || '').replace(/\r\n/g, '\n').trim();
    if (!clean) return '';

    const chunks = clean
      .split(/(?=(?:^|\n)\s*Profissional\s*:)/i)
      .map((c) => c.trim())
      .filter((c) => c.length >= 20 && /profissional\s*:|anamnese|conduta|prescri/i.test(c));

    if (chunks.length <= 1) return chunks[0] || clean;

    const startIdx = scrollRatio > 0.08
      ? Math.min(chunks.length - 1, Math.floor(scrollRatio * chunks.length))
      : 0;

    const active = chunks[startIdx];
    if (MED_LINE_HINT_RE.test(active)) return active;
    if (startIdx === 0) {
      const firstWithMeds = chunks.find((c) => MED_LINE_HINT_RE.test(c));
      if (firstWithMeds) return firstWithMeds;
    }
    return active;
  }

  // Encontra o container da linha do tempo e o card visível SEM chamar innerText em loop!
  function extractAttendanceFromContainer(scopeEl, deadline = Infinity) {
    if (!scopeEl) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    // 1. Se houver iframe visível dentro do modal (muito comum no IDS Saúde), lê direto dele!
    let targetRoot = null;
    try {
      const iframes = scopeEl.querySelectorAll('iframe, frame');
      for (let i = 0; i < iframes.length; i++) {
        const fr = iframes[i];
        if (!isVisible(fr, 140, 100)) continue;
        try {
          const b = fr.contentDocument?.body;
          if (b && /(?:anamnese|conduta|prescri|profissional\s*:|queixas)/i.test(String(b.textContent || '').slice(0, 12000))) {
            targetRoot = b;
            break;
          }
        } catch (_) {}
      }
    } catch (_) {}

    const rootForWalk = targetRoot || scopeEl;
    const ownerDoc = rootForWalk.ownerDocument || document;

    // 2. Usa TreeWalker para localizar os cabeçalhos "Profissional:" dos cards de atendimento (0 reflows!)
    const profAnchors = [];
    if (ownerDoc.createTreeWalker) {
      try {
        const walker = ownerDoc.createTreeWalker(rootForWalk, 4 /* SHOW_TEXT */);
        let node;
        let steps = 0;
        while ((node = walker.nextNode())) {
          if ((++steps & 255) === 0 && nowMs() > deadline) break;
          const v = node.nodeValue;
          if (!v || v.length < 12 || v.length > 140) continue;
          if (v.indexOf('Profissional') === -1 && v.indexOf('PROFISSIONAL') === -1) continue;
          if (!/^\s*profissional\s*:/i.test(v)) continue;
          const parent = node.parentElement;
          if (!parent || isInsideOwnWidget(parent)) continue;
          profAnchors.push(parent);
          if (profAnchors.length >= 35) break;
        }
      } catch (_) {}
    }

    // 3. Se achou múltiplos cards ("Profissional:"), encontra o card que está VISÍVEL na área rolável
    if (profAnchors.length >= 1) {
      // Sobe a partir do 1º "Profissional:" até encontrar o container rolável da timeline
      let scrollContainer = targetRoot || null;
      if (!scrollContainer) {
        let p = profAnchors[0].parentElement;
        let depth = 0;
        while (p && p !== scopeEl && p !== ownerDoc.body && depth < 10) {
          depth++;
          if (p.scrollHeight > p.clientHeight + 20 && p.clientHeight >= 140) {
            scrollContainer = p;
            break;
          }
          p = p.parentElement;
        }
        if (!scrollContainer) scrollContainer = scopeEl;
      }

      const containerRect = scrollContainer.getBoundingClientRect
        ? scrollContainer.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight || 900 };

      // Para cada âncora "Profissional:", sobe até o bloco individual daquele atendimento (contendo exatamente 1 "Profissional:")
      const cards = [];
      const seenCards = new Set();
      for (const anchor of profAnchors) {
        if (nowMs() > deadline) break;
        let card = anchor.parentElement;
        let bestCardForAnchor = anchor.parentElement;
        let depth = 0;
        while (card && card !== scrollContainer && card !== rootForWalk && depth < 6) {
          depth++;
          const txt = String(card.textContent || '').slice(0, 30000);
          const countProf = (txt.match(/profissional\s*:/gi) || []).length;
          if (countProf === 1) {
            bestCardForAnchor = card;
            if (/(?:anamnese|conduta|prescri|queixas|exame\s+f[ií]sico|cid)/i.test(txt)) {
              // Continua subindo 1 nível se o pai também tiver só 1 Profissional: (pega o card completo!)
              const parentTxt = card.parentElement && card.parentElement !== scrollContainer
                ? String(card.parentElement.textContent || '').slice(0, 30000)
                : '';
              if (parentTxt && (parentTxt.match(/profissional\s*:/gi) || []).length === 1) {
                card = card.parentElement;
                continue;
              }
              break;
            }
          } else if (countProf > 1) {
            break;
          }
          card = card.parentElement;
        }
        if (bestCardForAnchor && !seenCards.has(bestCardForAnchor)) {
          seenCards.add(bestCardForAnchor);
          const cr = bestCardForAnchor.getBoundingClientRect();
          const overlap = Math.max(0, Math.min(cr.bottom, containerRect.bottom) - Math.max(cr.top, containerRect.top));
          cards.push({ el: bestCardForAnchor, overlap });
        }
      }

      if (cards.length > 0) {
        // Escolhe o card com maior área visível na tela (no máximo 1 único card extraído!)
        cards.sort((a, b) => b.overlap - a.overlap);
        const topCard = cards[0];
        const parsedTop = extractClinicalSectionsFromAttendance(extractStructuredTextFast(topCard.el, 25000));
        if (parsedTop.medHintCount > 0 || cards.length === 1) {
          return parsedTop;
        }
        // Se o card do topo (sem rolagem) não tem medicações, checa os 3 cards mais próximos na tela
        const scrollTop = scrollContainer.scrollTop || 0;
        if (scrollTop < 30) {
          for (let i = 1; i < Math.min(cards.length, 4); i++) {
            const candidate = extractClinicalSectionsFromAttendance(extractStructuredTextFast(cards[i].el, 25000));
            if (candidate.medHintCount > 0) {
              if (!candidate.cidCode && parsedTop.cidCode) candidate.cidCode = parsedTop.cidCode;
              return candidate;
            }
          }
        }
        return parsedTop;
      }
    }

    // 4. Fallback seguro O(N): extrai texto estruturado apenas do container principal (sem loop de divs!)
    const rawTimeline = extractStructuredTextFast(rootForWalk, 45000);
    const activeBlock = pickActiveAttendanceFromTimelineText(rawTimeline, 0);
    return extractClinicalSectionsFromAttendance(activeBlock);
  }

  /* ──────────────────────────────────────────────────────────────────────────
     4. GRADE DE USUÁRIOS (PRINT 01 — LINHA SELECIONADA)
     ────────────────────────────────────────────────────────────────────────── */

  function extractSelectedRowPatientFromGrid(docs) {
    for (let dIdx = docs.length - 1; dIdx >= 0; dIdx--) {
      const doc = docs[dIdx];
      const selectedRows = doc.querySelectorAll('.x-grid-item-selected, .x-grid-row-selected, tr[aria-selected="true"], tr.selected, tr.active');
      for (let r = 0; r < selectedRows.length && r < 10; r++) {
        const row = selectedRows[r];
        if (!isVisible(row, 120, 14) || !isUncoveredAtCenter(row)) continue;
        const cells = Array.from(row.querySelectorAll('td, .x-grid-cell')).map((c) => String(c.textContent || '').trim());
        if (cells.length < 3) continue;

        const grid = row.closest('.x-grid, .x-panel, table');
        if (grid) {
          const headers = Array.from(grid.querySelectorAll('.x-column-header-text, th')).map((h) => String(h.textContent || '').trim());
          const nameColIdx = headers.findIndex((h) => /nome\s+do\s+usu[aá]rio|nome\s+do\s+paciente|^paciente$/i.test(h));
          if (nameColIdx >= 0 && cells[nameColIdx]) {
            const c = cleanName(cells[nameColIdx]);
            if (c) return c;
          }
        }

        for (let i = 0; i < cells.length - 1; i++) {
          if (/^\d{4,12}$/.test(cells[i])) {
            const next = cleanName(cells[i + 1]);
            if (next) return next;
          }
        }
      }
    }
    return '';
  }

  /* ──────────────────────────────────────────────────────────────────────────
     5. ORQUESTRADOR COM PRIORIDADE ABSOLUTA AO MODAL EM PRIMEIRO PLANO
        E ORÇAMENTO DE TEMPO RÍGIDO (< 180ms — ZERO TRAVAMENTO!)
     ────────────────────────────────────────────────────────────────────────── */

  function extractFromIdsDom(rootWin = window.top) {
    const deadline = nowMs() + TIME_BUDGET_MS;
    const { docs } = collectAccessibleDocs(rootWin);
    const selectedText = getSelectedTextAcrossDocs(docs);

    let patientName = '';
    let patientFromModal = false;
    let cns = '';
    let cidCode = '';
    let historyText = '';
    let bestTextareaText = '';
    let bestTextareaScore = 0;
    let sourceScreen = 'ids_generic';
    let medHintCount = 0;

    // PASSO 1 (Prints 03 e 04): Modal EXTERNO "Histórico de Atendimentos de Consultas"
    const { modalEl, fallbackTimelineEl } = findTopmostHistoryModal(docs, deadline);
    if (modalEl) {
      sourceScreen = 'ids_history_modal';
      const modalMeta = extractPatientFromScope(
        modalEl,
        { allowHiddenFallback: true, preferUncoveredOnly: false, skipSecondarySpatial: true },
        deadline
      );
      if (modalMeta.patientName) {
        patientName = modalMeta.patientName;
        patientFromModal = true;
      }
      if (modalMeta.cns) cns = modalMeta.cns;
      if (modalMeta.cidCode) cidCode = modalMeta.cidCode;

      if (!selectedText) {
        const att = extractAttendanceFromContainer(modalEl, deadline);
        if (att.clinicalText) historyText = att.clinicalText;
        if (!cidCode && att.cidCode) cidCode = att.cidCode;
        medHintCount = att.medHintCount;
      }

      // ATALHO DE PERFORMANCE + SEGURANÇA: modal ativo já forneceu o paciente (e nunca deve ler abas ao fundo!)
      if (patientFromModal && (selectedText || historyText)) {
        const evolutionText = selectedText || historyText || '';
        if (!medHintCount && evolutionText) {
          medHintCount = evolutionText.split('\n').filter((l) => MED_LINE_HINT_RE.test(l)).length;
        }
        return {
          patientName,
          patientFromModal: true,
          cns,
          cidCode,
          medsText: selectedText || '',
          evolutionText,
          sourceScreen,
          medHintCount,
          autoFillPrescription: true
        };
      }
    } else if (fallbackTimelineEl) {
      sourceScreen = 'ids_history_iframe';
      if (!selectedText) {
        const att = extractAttendanceFromContainer(fallbackTimelineEl, deadline);
        if (att.clinicalText) historyText = att.clinicalText;
        if (!cidCode && att.cidCode) cidCode = att.cidCode;
        medHintCount = att.medHintCount;
      }
    }

    // PASSO 2: Demais documentos (APENAS quando NÃO há modal com paciente completo — nunca lê aba tapada!)
    if (!modalEl) {
      for (let i = docs.length - 1; i >= 0; i--) {
        if (nowMs() > deadline) break;
        const doc = docs[i];
        if (!doc.body) continue;

        const docMeta = extractPatientFromScope(
          doc.body,
          { allowHiddenFallback: false, preferUncoveredOnly: true },
          deadline
        );
        if (!patientName && docMeta.patientName) {
          patientName = docMeta.patientName;
          if (sourceScreen === 'ids_generic') sourceScreen = 'ids_consultation';
        }
        if (!cns && docMeta.cns) cns = docMeta.cns;
        if (!cidCode && docMeta.cidCode) cidCode = docMeta.cidCode;

        if (!historyText && !selectedText && nowMs() < deadline) {
          const areas = doc.querySelectorAll('textarea');
          for (let a = 0; a < areas.length && a < 40; a++) {
            const ta = areas[a];
            const val = String(ta.value || '').trim();
            if (val.length < 8) continue;
            if (!isVisible(ta, 60, 24)) continue;
            const meta = getFieldLabelText(ta).toLowerCase();
            const rect = ta.getBoundingClientRect();
            let score = rect.width * rect.height + val.length * 40;
            if (/(?:anamnese|evolu|conduta|prescri|receit|medic|observa|hist)/i.test(meta)) score += 100000;
            if (MED_LINE_HINT_RE.test(val)) score += 160000;
            if (ta === window.__prescriptLastIdsEditable) score += 250000;
            if (score > bestTextareaScore) {
              bestTextareaScore = score;
              bestTextareaText = val;
            }
          }
        }
      }

      // PASSO 3 (Print 01): Grade de Usuários em Atendimento (linha selecionada e descoberta)
      if (!patientName && nowMs() < deadline) {
        const fromGrid = extractSelectedRowPatientFromGrid(docs);
        if (fromGrid) {
          patientName = fromGrid;
          sourceScreen = 'ids_queue_grid';
        }
      }
    }

    // PASSO 4: Fallback textual rápido (usa textContent sem reflow — restrito ao modal se ele estiver aberto!)
    if ((!patientName || !cidCode) && nowMs() < deadline) {
      const textSources = modalEl ? [modalEl] : docs.slice().reverse().map((d) => d.body).filter(Boolean);
      for (const srcEl of textSources) {
        const bodyText = String(srcEl.textContent || '').slice(0, 60000);
        if (!patientName) {
          const bName = extractBannerName(bodyText, true);
          if (bName) patientName = bName;
        }
        if (!patientName) {
          const pm = bodyText.match(/(?:^|\n)[ \t]*(?:paciente|nome\s+do\s+(?:paciente|usu[aá]rio)|usu[aá]ri[oa])[ \t]*[:\-][ \t]*([^\n]{5,100})/i);
          if (pm) {
            const c = cleanName(pm[1]);
            if (c) patientName = c;
          }
        }
        if (!cidCode) {
          const cidM = bodyText.match(/\b(?:cid(?:-?10)?|principal)[ \t]*[:\-]?[ \t]*([A-Z]\d{2}(?:\.?\d)?)\b/i);
          if (cidM) cidCode = normalizeCidCode(cidM[1]);
        }
      }
    }

    const evolutionText = selectedText || historyText || bestTextareaText || '';
    if (!medHintCount && evolutionText) {
      medHintCount = evolutionText.split('\n').filter((l) => MED_LINE_HINT_RE.test(l)).length;
    }

    return {
      patientName,
      patientFromModal,
      cns,
      cidCode,
      medsText: selectedText || '',
      evolutionText,
      sourceScreen,
      medHintCount,
      autoFillPrescription: true
    };
  }

  // Só usa postMessage se existirem iframes CROSS-ORIGIN (evita revarredura duplicada na mesma thread!)
  async function extractAcrossAllFrames() {
    const base = extractFromIdsDom(window.top);
    if (base.patientFromModal && base.patientName && base.medHintCount > 0) return base;

    const { hasCrossOriginFrames } = collectAccessibleDocs(window.top);
    if (!hasCrossOriginFrames) return base;

    const reqId = 'f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const replies = [];

    return new Promise((resolve) => {
      const onMsg = (ev) => {
        const d = ev.data;
        if (!d || d.channel !== FRAME_MSG_CH || d.type !== 'RES' || d.reqId !== reqId) return;
        if (d.payload) replies.push(d.payload);
      };
      window.addEventListener('message', onMsg);

      try {
        for (let i = 0; i < window.top.frames.length; i++) {
          try {
            // Pula frames same-origin (já foram varridos em base!)
            if (window.top.frames[i]?.document) continue;
          } catch (_) {
            try { window.top.frames[i].postMessage({ channel: FRAME_MSG_CH, type: 'REQ', reqId }, '*'); } catch (__) {}
          }
        }
      } catch (_) {}

      setTimeout(() => {
        window.removeEventListener('message', onMsg);
        const merged = { ...base };
        for (const r of replies) {
          if (r.patientName && (r.patientFromModal || r.sourceScreen === 'ids_history_modal')) {
            merged.patientName = r.patientName;
            merged.patientFromModal = true;
            if (r.cns) merged.cns = r.cns;
            else if (base.patientName && base.patientName.toUpperCase() !== r.patientName.toUpperCase()) merged.cns = '';
          } else if (!merged.patientName && r.patientName) {
            merged.patientName = r.patientName;
          }
          if (!merged.cns && r.cns && (!merged.patientName || !r.patientName || merged.patientName.toUpperCase() === r.patientName.toUpperCase())) {
            merged.cns = r.cns;
          }
          if (r.cidCode && (r.patientFromModal || !merged.cidCode)) {
            merged.cidCode = r.cidCode;
          }
          if ((r.medHintCount || 0) > (merged.medHintCount || 0) && r.evolutionText) {
            merged.evolutionText = r.evolutionText;
            merged.medHintCount = r.medHintCount;
            merged.sourceScreen = r.sourceScreen || merged.sourceScreen;
          } else if (!merged.evolutionText && r.evolutionText) {
            merged.evolutionText = r.evolutionText;
            merged.medHintCount = r.medHintCount || 0;
          }
        }
        resolve(merged);
      }, 220);
    });
  }

  if (!IS_TOP) {
    window.addEventListener('message', (ev) => {
      const d = ev.data;
      if (!d || d.channel !== FRAME_MSG_CH || d.type !== 'REQ' || !d.reqId) return;
      if (seenFrameReqs.has(d.reqId)) return;
      seenFrameReqs.add(d.reqId);
      if (seenFrameReqs.size > 40) seenFrameReqs.clear();
      try {
        const local = extractFromIdsDom(window);
        window.top.postMessage({ channel: FRAME_MSG_CH, type: 'RES', reqId: d.reqId, payload: local }, '*');
      } catch (_) {}
      try {
        for (let i = 0; i < window.frames.length; i++) {
          try {
            if (window.frames[i] === window) continue;
            window.frames[i].postMessage(d, '*');
          } catch (_) {}
        }
      } catch (_) {}
    });
  }

  function findBestTargetEditable() {
    const remembered = (() => { try { return window.top.__prescriptLastIdsEditable; } catch (_) { return null; } })() || lastFocusedEditable;
    if (remembered && remembered.isConnected && isEditableField(remembered) && isVisible(remembered, 40, 24)) {
      return remembered;
    }

    const { docs } = collectAccessibleDocs(window.top);
    let best = null;
    let bestScore = 0;

    for (const doc of docs) {
      const fields = doc.querySelectorAll('textarea, [contenteditable="true"]');
      for (let i = 0; i < fields.length && i < 60; i++) {
        const el = fields[i];
        if (!isEditableField(el) || !isVisible(el, 40, 24)) continue;
        const rect = el.getBoundingClientRect();
        const meta = getFieldLabelText(el).toLowerCase();
        let score = rect.width * rect.height;
        if (/(?:anamnese|evolu|conduta|prescri|descricao|descri[cç][aã]o|observa|prontu|atend)/i.test(meta)) score += 120000;
        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }
    }
    return best;
  }

  function insertTextIntoField(el, text) {
    if (!el || !text) return false;
    try {
      el.focus();
      if (el.tagName === 'TEXTAREA') {
        const cur = el.value || '';
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : cur.length;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : cur.length;
        const needsLead = start > 0 && !cur.slice(0, start).endsWith('\n\n') && cur.slice(0, start).trim().length > 0;
        const prefix = needsLead ? (cur.slice(0, start).endsWith('\n') ? '\n' : '\n\n') : '';
        const nextVal = cur.slice(0, start) + prefix + text + cur.slice(end);
        el.value = nextVal;
        const caret = start + prefix.length + text.length;
        try { el.setSelectionRange(caret, caret); } catch (_) {}
      } else if (el.isContentEditable) {
        const cur = el.innerText || '';
        el.innerText = cur.trim() ? `${cur.trimEnd()}\n\n${text}` : text;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.classList.add('prescript-ids-flash-ok');
      setTimeout(() => el.classList.remove('prescript-ids-flash-ok'), 900);
      return true;
    } catch (_) {
      return false;
    }
  }

  window.__PrescriptIdsDomExtractor = {
    VERSION,
    extractFromIdsDom,
    extractAcrossAllFrames,
    extractBannerName,
    extractClinicalSectionsFromAttendance,
    pickActiveAttendanceFromTimelineText,
    readControlCandidates,
    normalizeCidCode,
    cleanName
  };

  if (!IS_TOP) return;

  function showWidgetToast(msg, tone = 'info') {
    const old = document.getElementById('prescript-ids-mini-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'prescript-ids-mini-toast';
    t.className = `prescript-ids-toast is-${tone}`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => {
      t.classList.add('is-out');
      setTimeout(() => t.remove(), 220);
    }, 3800);
  }

  function updatePasteButtonUI() {
    const pasteBtn = document.getElementById('pids-btn-paste');
    const pasteLabel = document.getElementById('pids-paste-label');
    const dot = document.getElementById('pids-live-dot');
    const clearBtn = document.getElementById('pids-btn-clear');
    if (!pasteBtn || !pasteLabel) return;

    if (currentExport && currentExport.pepText) {
      const shortName = currentExport.patientName
        ? currentExport.patientName.split(/\s+/).slice(0, 2).join(' ')
        : 'Receita pronta';
      const badge = currentExport.medsCount > 0 ? ` (${currentExport.medsCount})` : '';
      pasteLabel.textContent = `Colar · ${shortName}${badge}`;
      pasteBtn.title = `Colar evolução de ${currentExport.patientName || 'paciente'} no campo de evolução do IDS Saúde`;
      pasteBtn.disabled = false;
      pasteBtn.classList.add('has-data');
      if (dot) dot.classList.add('is-ready');
      if (clearBtn) clearBtn.hidden = false;
    } else {
      pasteLabel.textContent = 'Colar evolução';
      pasteBtn.title = 'Nenhuma receita recente na memória do Prescript';
      pasteBtn.disabled = true;
      pasteBtn.classList.remove('has-data');
      if (dot) dot.classList.remove('is-ready');
      if (clearBtn) clearBtn.hidden = true;
    }
  }

  function mountFloatingDock() {
    if (document.getElementById('prescript-ids-dock')) return;
    const dock = document.createElement('aside');
    dock.id = 'prescript-ids-dock';
    dock.className = 'prescript-ids-dock';
    dock.setAttribute('aria-label', 'Ponte Prescript para IDS Saúde');

    const collapsedSaved = (() => {
      try { return sessionStorage.getItem('prescript_ids_dock_min') === '1'; } catch (_) { return false; }
    })();
    if (collapsedSaved) dock.classList.add('is-collapsed');

    dock.innerHTML = `
      <button type="button" class="pids-brand-pill" id="pids-btn-toggle" title="Prescript ↔ IDS Saúde v${VERSION} (clique para expandir/recolher)">
        <span class="pids-dot" id="pids-live-dot" aria-hidden="true"></span>
        <span class="pids-brand-txt">Px</span>
      </button>
      <div class="pids-actions">
        <button type="button" class="pids-btn pids-btn-send" id="pids-btn-send" title="Lê automaticamente paciente e medicações do histórico/consulta na tela e preenche o Prescript em 1 clique">
          <span>Enviar p/ Prescript</span>
        </button>
        <button type="button" class="pids-btn pids-btn-paste" id="pids-btn-paste" disabled>
          <span id="pids-paste-label">Colar evolução</span>
        </button>
        <button type="button" class="pids-btn-icon" id="pids-btn-clear" title="Limpar memória da ponte (LGPD)" aria-label="Limpar memória" hidden>×</button>
      </div>
    `;
    document.body.appendChild(dock);

    dock.querySelector('#pids-btn-toggle')?.addEventListener('click', () => {
      const next = dock.classList.toggle('is-collapsed');
      try { sessionStorage.setItem('prescript_ids_dock_min', next ? '1' : '0'); } catch (_) {}
    });

    dock.querySelector('#pids-btn-send')?.addEventListener('click', async () => {
      if (isExtracting) return;
      isExtracting = true;
      const sendBtn = dock.querySelector('#pids-btn-send');
      if (sendBtn) sendBtn.disabled = true;
      try {
        const extracted = await extractAcrossAllFrames();
        if (!extracted.patientName && !extracted.evolutionText) {
          showWidgetToast('Abra um paciente ou o Histórico de Atendimentos antes de enviar.', 'warning');
          return;
        }
        const res = await chrome.runtime.sendMessage({ type: 'SEND_IDS_TO_PRESCRIPT', payload: extracted }).catch(() => null);
        if (res && res.ok) {
          const medsPart = extracted.medHintCount > 0
            ? ` · ${extracted.medHintCount} ${extracted.medHintCount === 1 ? 'medicação' : 'medicações'}`
            : '';
          const info = extracted.patientName
            ? `Enviado "${extracted.patientName}"${medsPart} para o Prescript.`
            : `Histórico enviado${medsPart} (nome não detectado — confira no Prescript).`;
          showWidgetToast(info, extracted.patientName ? 'success' : 'warning');
        } else {
          showWidgetToast('Não foi possível comunicar com o Prescript.', 'warning');
        }
      } catch (_) {
        showWidgetToast('Não foi possível ler a tela do IDS Saúde. Tente novamente.', 'warning');
      } finally {
        isExtracting = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    });

    dock.querySelector('#pids-btn-paste')?.addEventListener('click', async () => {
      const fresh = await chrome.runtime.sendMessage({ type: 'GET_PRESCRIPT_EXPORT' }).catch(() => null);
      const data = fresh?.payload || currentExport;
      if (!data || !data.pepText) {
        currentExport = null;
        updatePasteButtonUI();
        showWidgetToast('Nenhuma prescrição pronta na memória do Prescript.', 'warning');
        return;
      }

      const target = findBestTargetEditable();
      if (target && insertTextIntoField(target, data.pepText)) {
        showWidgetToast(`Evolução inserida (${data.medsCount || 1} item/ns).`, 'success');
        return;
      }

      try {
        await navigator.clipboard.writeText(data.pepText);
        showWidgetToast('Copiado! Clique no campo de evolução do IDS e pressione Ctrl+V.', 'info');
      } catch (_) {
        showWidgetToast('Abra o campo de evolução do IDS Saúde antes de colar.', 'warning');
      }
    });

    dock.querySelector('#pids-btn-clear')?.addEventListener('click', async () => {
      await chrome.runtime.sendMessage({ type: 'CLEAR_BRIDGE_MEMORY' }).catch(() => {});
      currentExport = null;
      updatePasteButtonUI();
      showWidgetToast('Memória da ponte limpa (LGPD).', 'info');
    });

    updatePasteButtonUI();
  }

  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage?.addListener((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'PRESCRIPT_EXPORT_UPDATED') {
        currentExport = msg.payload || null;
        updatePasteButtonUI();
      }
    });

    const refreshExportState = () => {
      chrome.runtime.sendMessage({ type: 'GET_PRESCRIPT_EXPORT' })
        .then((res) => {
          currentExport = res?.payload || null;
          updatePasteButtonUI();
        })
        .catch(() => {});
    };

    mountFloatingDock();
    refreshExportState();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshExportState();
    });
  }
})();
