/* ============================================================================
   IDS SAÚDE CONTENT BRIDGE (v1.6.1) — MOTOR CONFIÁVEL + ZERO TRAVAMENTO
   Injetado exclusivamente em https://feira.voipy.com.br/* (all_frames: true).
   Baseado no motor validado da v1.3.0 com correções cirúrgicas:
     1. Zero travamento/crash em DOMs gigantes (30.000+ nós / 25+ FATs):
        - Sem querySelectorAll('*') e sem el.innerText em loops (usa textContent
          nos filtros e lê innerText 1 única vez no bloco vencedor).
        - Busca espacial restrita a rótulo (TreeWalker) x controles de formulário
          (zero loop O(N²) em divs/tds de doc.body).
     2. Prioridade ABSOLUTA ao modal "Histórico de Atendimentos de Consultas"
        em primeiro plano (campo "Usuário: CODIGO - NOME - DD/MM/AAAA" +
        vizinho à esquerda de "X Anos, Y Meses"), NUNCA puxando o paciente
        anterior (ex.: Grace) que ficou em consulta/grade coberta ao fundo.
     3. Mantém 100% da cobertura de frames (querySelectorAll + win.frames +
        postMessage para iframes), value/placeholder/title/<select>/TreeWalker,
        CID sem ponto (F314 -> F31.4) e colagem 1-clique da evolução no IDS.
   100% local (zero servidores externos, LGPD-safe).
   ============================================================================ */
(() => {
  'use strict';

  const IS_TOP = window === window.top;
  const VERSION = (typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.().version) || '2.5.0';
  const FRAME_MSG_CH = 'prescript-ids-frame-collect-v1';
  const DOCK_POS_KEY = 'prescript_ids_dock_pos_v1';

  // Equipe médica do CAPS (Critério 1 da busca automática da última receita no Histórico)
  const CAPS_DOCTORS = [
    { full: 'GILBERTO JULIEN CERQUEIRA DE FREITAS', short: 'Dr. Gilberto Freitas' },
    { full: 'SARA QUEZIA LOPES DOS SANTOS', short: 'Dra. Sara Santos' },
    { full: 'GUSTAVO NOVAIS DE JESUS OLIVEIRA SILVA', short: 'Dr. Gustavo Silva' },
    { full: 'PAULO BARRETO GUIMARÃES', short: 'Dr. Paulo Guimarães' },
    { full: 'MARCELO ROCHA DE ABREU', short: 'Dr. Marcelo Abreu' }
  ];

  const CAPS_POSOLOGY_SCHEDULE_RE = /\b(?:0?\d|1\/2|1\/4|3\/4)\s*[-xX]\s*(?:0?\d|1\/2|1\/4|3\/4)\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b/;
  const CAPS_CONCENTRATION_RE = /\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG|MCG|µG|UG|UI|%)\b/i;
  const CAPS_FREQ_FORM_RE = /\b(?:tomar|usar|aplicar|comp(?:rimido)?s?|c[aá]ps(?:ula)?s?|cp\b|gotas?|gts\b|amp(?:ola)?s?|frasco|manh[ãa]|tarde|noite|ao\s+deitar|ao\s+dormir|12\/12|8\/8|6\/6|24\/24|30\/30|15\/15|21\/21|im\b|intramuscular|via\s+oral|uso\s+cont[ií]nuo|s\.?o\.?s\.?|se\s+necess[aá]rio|\d+\s*(?:x|ve(?:z|zes|az))\s*(?:ao|por)\s*(?:dia|semana|m[eê]s)|ao\s+dia|por\s+semana|semanal(?:mente)?|diariamente)\b/i;
  const CAPS_VITALS_OR_HEADER_RE = /^(?:cid(?:-?10)?|sd|hd|cd|conduta|pa|p\.?a\.?|fc|fr|temp|peso|altura|imc|sat|spo2|hgt|glicemia|cns|cpf|profissional|especialidade|unidade|setor|queixas?|exame|triagem|ciap|anamnese|sem\s+|n[aã]o\s+informad|retorno|agendad|encaminh|relat[oó]rio|atestado|laudo|lme\b|observa[cç][oõ]es?|plano\b|alta\b|solicito\b|introduzo\b|mantenho\b|insisto\b|oriento\b|realizada\b|paciente\b)\b/i;
  const CAPS_LAB_RESULT_RE = /(?:^|[\s(\/])(?:hb|ht|hgb|hct|leuco(?:citos)?|plaq(?:uetas)?|tgo|tgp|ast|alt|ggt|tsh|t3|t4|t4l|na|k|calcio|c[aá]lcio|ureia|ur[eé]ia|creat(?:inina)?|glic(?:emia)?|hba1c|colest|hdl|ldl|trig|pcr|vhs|vit\.?\s*(?:d|b12))\s*[:=]\s*\d/i;
  const CAPS_PURE_NARRATIVE_RE = /\b(?:comparece|acompanhamento\s+com|acompanham?ento|neurologista|reumatologista|relata|refere|nega\s+(?:idea|alucina|del[ií]rio|queixa|uso\s+de)|consciente|orientad[oa]|discurso\s+organizad|quadro\s+est[aá]vel|genitores|idosos|melhora\s+(?:das|ansiedade|com\b)|solicita\s+renova|renova[cç][aã]o\s+(?:de\s+)?receita|relat[oó]rio\s+multidisciplinar|solicitado\s+pela|oficina|grupo\s+terap[eê]utico|emiti(?:do|da)|forne[cç]o\b|mant[eé]m\s+estabilidade|sem\s+intercorr[eê]ncias|vem\s+[aà]\s+consulta|resultado\s+de\s+exames|aderir\s+ao\s+tratamento|n[aã]o\s+iniciou\s+o\s+uso|reposi[cç][aã]o)\b/i;
  const CAPS_KNOWN_DRUG_RE = /\b(?:CLONAZEPAM|RIVOTRIL|ESCITALOPRAM|LEXAPRO|RECONTER|AMYTRIL|AMITRIL|AMITRIPTILINA|TRYPTANOL|PREGABALINA|GABAPENTINA|FLUOXETINA|PROZAC|SERTRALINA|ZOLOFT|CITALOPRAM|PAROXETINA|PONDERA|VENLAFAXINA|EFEXOR|DESVENLAFAXINA|DULOXETINA|MIRTAZAPINA|TRAZODONA|DONAREN|BUPROPIONA|WELLBUTRIN|NORTRIPTILINA|PAMELOR|IMIPRAMINA|TOFRANIL|CLOMIPRAMINA|ANAFRANIL|OLANZAPINA|ZYPREXA|QUETIAPINA|SEROQUEL|RISPERIDONA|RISPERDAL|HALOPERIDOL|HALDOL|DECANOATO|CLORPROMAZINA|AMPLICTIL|LEVOMEPROMAZINA|NEOZINE|CLOZAPINA|ARIPIPRAZOL|ZIPRASIDONA|PALIPERIDONA|ZUCLOPENTIXOL|FLUFENAZINA|LITIO|L[IÍ]TIO|CARBOLITIUM|CARBONATO\s+DE\s+L[IÍ]TIO|VALPROATO|DIVALPROATO|ACIDO\s+VALPROICO|[AÁ]CIDO\s+VALPR[OÓ]ICO|DEPAKENE|DEPAKOTE|CARBAMAZEPINA|TEGRETOL|OXCARBAZEPINA|LAMOTRIGINA|TOPIRAMATO|FENOBARBITAL|GARDENAL|FENITOINA|FENITO[IÍ]NA|PROMETAZINA|FENERGAN|BIPERIDENO|AKINETON|DIAZEPAM|LORAZEPAM|ALPRAZOLAM|BROMAZEPAM|NITRAZEPAM|MIDAZOLAM|ZOLPIDEM|METILFENIDATO|RITALINA|LISDEXANFETAMINA|VENVANSE|DONEPEZILA|RIVASTIGMINA|MEMANTINA|PROPRANOLOL|ATENOLOL|LOSARTANA|METFORMINA|OMEPRAZOL|SINVASTATINA|LEVOTIROXINA|ANLODIPINO|HIDROCLOROTIAZIDA|DIPIRONA|PARACETAMOL|VITAMINA|VITMINA|COLECALCIFEROL|CIANOCOBALAMINA|COMPLEXO\s+B|ACIDO\s+FOLICO|[AÁ]CIDO\s+F[OÓ]LICO|SULFATO\s+FERROSO|MELATONINA)\b/i;

  let lastFocusedEditable = null;
  let currentExport = null;
  let isExtracting = false;
  let autoFindRxEnabled = true;
  let lastAutoScannedKey = '';
  let activeRxSearchState = null;
  let dismissedRxSearchState = null;
  const seenFrameReqs = new Set();

  // Assinatura inequívoca do paciente no IDS Saúde:
  // "499593 - DANIELA DE OLIVEIRA - 29/09/1983"
  // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês"
  const IDS_PATIENT_BANNER_RE = /(?:^|[^\d])(\d{1,14})\s*[-–—]\s*([\p{L}][\p{L}\s'.]{3,90}?)\s*[-–—]\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s*[-–—]\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}))?/u;
  const IDS_PATIENT_BANNER_RE_G = /(?:^|[^\d])(\d{1,14})\s*[-–—]\s*([\p{L}][\p{L}\s'.]{3,90}?)\s*[-–—]\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s*[-–—]\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}))?/gu;

  const MED_LINE_HINT_RE = /(?:\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG|MCG|µG|UG|G|UI|%|ML)\b|\b\d{1,2}\s*[-xX]\s*\d{1,2}\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b)/i;

  const NON_PATIENT_VALUES_RE = /^(?:dr|dra|dr\(a\)|caps|ubs|hospital|secretaria|prefeitura|ids|sistema|paciente|nome|usu[aá]rio|evolu[cç][aã]o|m[eé]dico|psiquiatra|enfermeir|psic[oó]log|assistente|consulta|relat[oó]rio|renova[cç][aã]o|atendimento|todas|nenhuma|eletivo|urg[eê]ncia|adulto|feminino|masculino|data|hor[aá]rio|per[ií]odo|situa[cç][aã]o|interna[cç][aã]o|fat|setor|digite\s+o\s+filtro)/i;

  const EXCLUDED_LABEL_RE = /(?:m[aã]e|pai|profissional|m[eé]dico|especialidade|unidade|un\.\s*sa[uú]de|setor|motivo|car[aá]ter|procedimento|conv[eê]nio|natureza|estratif|login|usu[aá]rio\s+do\s+sistema|respons[aá]vel\s+t[eé]cnico)/i;

  const safeTopDoc = () => { try { return window.top?.document || document; } catch (_) { return document; } };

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
    return Boolean(el.closest('#prescript-ids-dock, #prescript-ids-mini-toast, #prescript-ids-rx-card, #prescript-ids-rx-reopen, #prescript-ids-swish-svg'));
  }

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

  // Só chamar nos poucos candidatos vencedores (nunca em loops de milhares de elementos!)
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

  // Coleta TODOS os documentos same-origin acessíveis (iframe/frame tags + win.frames — igual v1.3.0, sem querySelectorAll('*'))
  function collectAccessibleDocs(rootWin) {
    const docs = [];
    const seen = new Set();
    const visitDoc = (doc) => {
      if (!doc || seen.has(doc) || docs.length >= 30) return;
      seen.add(doc);
      docs.push(doc);
      try {
        const frames = doc.querySelectorAll('iframe, frame');
        for (let i = 0; i < frames.length; i++) {
          try {
            if (frames[i].contentDocument) visitDoc(frames[i].contentDocument);
          } catch (_) {}
        }
      } catch (_) {}
      try {
        const win = doc.defaultView;
        if (win && win.frames) {
          for (let i = 0; i < win.frames.length; i++) {
            try {
              if (win.frames[i]?.document) visitDoc(win.frames[i].document);
            } catch (_) {}
          }
        }
      } catch (_) {}
    };
    try {
      if (rootWin && rootWin.document) visitDoc(rootWin.document);
    } catch (_) {}
    return docs;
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

  function getZIndex(el) {
    let cur = el;
    let maxZ = 0;
    let steps = 0;
    while (cur && cur.nodeType === 1 && steps < 22) {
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

  /* ──────────────────────────────────────────────────────────────────────────
     1. LOCALIZAÇÃO DO MODAL EXTERNO "HISTÓRICO DE ATENDIMENTOS DE CONSULTAS"
        - Usa TreeWalker (0 reflow nos 99,9% nós que não têm o título!)
        - Sem corte prematuro de profundidade (sobe até 32 níveis até o .x-window)
        - Modal externo com barra "Usuário:" SEMPRE vence iframe interno!
     ────────────────────────────────────────────────────────────────────────── */

  function findTopmostHistoryModal(docs) {
    let bestOuterModal = null;
    let bestOuterScore = -1;
    let bestIframeTimeline = null;
    let bestIframeScore = -1;
    const topDoc = safeTopDoc();

    for (const doc of docs) {
      if (!doc || !doc.body) continue;

      // 1a. Procura o título visível "Histórico de Atendimentos" via TreeWalker (0 reflow na varredura!)
      if (doc.createTreeWalker) {
        try {
          const walker = doc.createTreeWalker(doc.body, 4 /* SHOW_TEXT */);
          let node;
          while ((node = walker.nextNode())) {
            const raw = node.nodeValue;
            if (!raw || raw.length < 18 || raw.length > 100) continue;
            const lower = raw.toLowerCase();
            if (lower.indexOf('hist') === -1 || lower.indexOf('atendimento') === -1) continue;
            if (!/hist[oó]rico\s+de\s+atendimentos/i.test(raw)) continue;

            const el = node.parentElement;
            if (!el || isInsideOwnWidget(el)) continue;
            const tag = el.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TITLE') continue;
            if (!isVisible(el, 60, 10)) continue;

            // Sobe até o container completo do modal (até 32 níveis — suporta ExtJS 4/6 profundo!)
            let cur = el.parentElement;
            let depth = 0;
            while (cur && cur !== doc.body && cur !== doc.documentElement && depth < 32) {
              depth++;
              const r = cur.getBoundingClientRect();
              if (r.width >= 480 && r.height >= 260) {
                const cTxt = String(cur.textContent || '');
                const hasFilterBar = /usu[aá]rio\s*:|unid\.\s*sa[uú]de\s*:|per[ií]odo\s+de\s*:/i.test(cTxt);
                const hasHistoryContent = /(?:anamnese|conduta|profissional\s*:|queixas?\s+principais?|resumo\s+dos\s+atendimentos|todas\s+as\s+fats|em\s+exibi[cç][aã]o\s+as\s+[uú]ltimas)/i.test(cTxt)
                  || Boolean(cur.querySelector('iframe, frame'));
                if (hasFilterBar || hasHistoryContent) {
                  const z = getZIndex(cur);
                  const uncovered = isUncoveredAtCenter(el) ? 500000 : 0;
                  const sc = 1000000 + uncovered + (hasFilterBar ? 400000 : 0) + z * 50 + (MED_LINE_HINT_RE.test(cTxt) ? 20000 : 0);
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

      // 1b. Caso um iframe contenha o Histórico inteiro (ou só a timeline clínica)
      if (doc !== topDoc) {
        const docBodyTxt = String(doc.body.textContent || '');
        const hasFilterBar = /usu[aá]rio\s*:|per[ií]odo\s+de\s*:/i.test(docBodyTxt);
        const hasHistory = /(?:hist[oó]rico\s+de\s+atendimentos|resumo\s+dos\s+atendimentos|queixas?\s+principais?|anamnese|conduta|prescri[cç][oõ]es)/i.test(docBodyTxt);
        if (hasFilterBar && hasHistory) {
          const sc = 900000 + (MED_LINE_HINT_RE.test(docBodyTxt) ? 30000 : 0);
          if (sc > bestOuterScore) {
            bestOuterScore = sc;
            bestOuterModal = doc.body;
          }
        } else if (hasHistory) {
          const sc = 80000 + (MED_LINE_HINT_RE.test(docBodyTxt) ? 30000 : 0);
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
     2. EXTRAÇÃO MULTICAMADA RÁPIDA DE PACIENTE, C.N.S. E CID
        - Sem limite arbitrário que corta o final do DOM (onde o modal mora!)
        - Sem loop O(N²) em divs/tds (apenas controles de formulário + TreeWalker)
     ────────────────────────────────────────────────────────────────────────── */

  function findSpatialNeighborControl(scopeEl, labelRegex, direction = 'right') {
    if (!scopeEl || !scopeEl.ownerDocument?.createTreeWalker) return '';

    // 1. Encontra os rótulos correspondentes via TreeWalker (0 reflow nos nós comuns)
    const matchedLabels = [];
    try {
      const walker = scopeEl.ownerDocument.createTreeWalker(scopeEl, 4 /* SHOW_TEXT */);
      let node;
      while ((node = walker.nextNode())) {
        const t = String(node.nodeValue || '').trim();
        if (t.length < 3 || t.length > 42) continue;
        if (!labelRegex.test(t)) continue;
        const parent = node.parentElement;
        if (!parent || isInsideOwnWidget(parent) || !isVisible(parent, 18, 8)) continue;
        matchedLabels.push({ el: parent, rect: parent.getBoundingClientRect(), z: getZIndex(parent) });
      }
    } catch (_) {}

    // Também suporta âncora em <input> (ex.: "43 Anos, 3 Meses e 3 Dias" ao lado do campo Usuário)
    if (direction === 'left') {
      const inputs = scopeEl.querySelectorAll('input');
      for (let i = 0; i < inputs.length; i++) {
        const inp = inputs[i];
        const v = readControlCandidates(inp)[0] || '';
        if (v && v.length <= 42 && labelRegex.test(v) && isVisible(inp, 30, 8)) {
          matchedLabels.push({ el: inp, rect: inp.getBoundingClientRect(), z: getZIndex(inp) });
        }
      }
    }

    if (matchedLabels.length === 0) return '';
    matchedLabels.sort((a, b) => b.z - a.z);

    // 2. Compara APENAS contra inputs/selects/textareas do escopo (nunca contra 20.000 divs!)
    const controls = scopeEl.querySelectorAll('input, select, textarea');
    const visibleControls = [];
    for (let i = 0; i < controls.length; i++) {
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

  function scanTreeWalkerForBanner(scopeEl, requireUncovered = false) {
    if (!scopeEl || !scopeEl.ownerDocument?.createTreeWalker) return '';
    const matches = [];
    try {
      const walker = scopeEl.ownerDocument.createTreeWalker(scopeEl, 4 /* SHOW_TEXT */);
      let node;
      let idx = 0;
      while ((node = walker.nextNode())) {
        idx++;
        const raw = node.nodeValue;
        if (!raw || raw.length < 16 || raw.length > 240) continue;
        // Pré-filtro O(1) antes de regex: precisa ter '-' e '/' (data dd/mm/aaaa)
        if (raw.indexOf('-') === -1 || raw.indexOf('/') === -1) continue;
        const name = extractBannerName(raw, true);
        if (!name) continue;
        const parent = node.parentElement;
        if (!parent || isInsideOwnWidget(parent)) continue;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
        if (!isVisible(parent, 12, 6)) continue;
        matches.push({ name, parent, idx });
      }
    } catch (_) {}

    if (matches.length === 0) return '';
    let bestName = '';
    let bestScore = -1;
    // Avalia os últimos 20 banners encontrados (mais recentes no DOM = modal/aba ativa!)
    const slice = matches.length > 20 ? matches.slice(-20) : matches;
    for (const m of slice) {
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

  function extractPatientFromScope(scopeEl, opts = {}) {
    if (!scopeEl) return { patientName: '', cns: '', cidCode: '' };
    const allowHiddenFallback = Boolean(opts.allowHiddenFallback);
    const preferUncoveredOnly = Boolean(opts.preferUncoveredOnly);
    const allowSpatial = opts.allowSpatial !== false;

    const bannerCandidates = [];
    const labeledCandidates = [];
    let cns = '';
    let cidCode = '';

    // 1. TODOS os inputs, textareas e selects (sem corte — lê propriedades em RAM, 0 reflow nos não-candidatos!)
    const controls = scopeEl.querySelectorAll('input, textarea, select');
    for (let idx = 0; idx < controls.length; idx++) {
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

      if (firstVal.length >= 5 && firstVal.length <= 140) {
        const lbl = getFieldLabelText(inp);
        if (/(?:^|\b)(?:usu[aá]ri[oa]|paciente|nome\s+do\s+(?:usu[aá]rio|paciente)|cidad[aã]o)\b/i.test(lbl) && !EXCLUDED_LABEL_RE.test(lbl)) {
          const c = cleanName(firstVal);
          if (c && isVisible(inp, 8, 6)) {
            labeledCandidates.push({ name: c, el: inp, idx });
          }
        }
      }
    }

    // Avalia cobertura e z-index APENAS nos candidatos que realmente casaram (1–5 nós!)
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

    // 2. TreeWalker rápido em nós de texto (encontra banner fora de <input>, inclusive em <div>/<span> com ×)
    if (!bestBannerName) {
      const twName = scanTreeWalkerForBanner(scopeEl, preferUncoveredOnly);
      if (twName) bestBannerName = twName;
    }

    // 3. Vizinho geométrico rápido (TreeWalker -> inputs): direita de "Usuário:" ou esquerda de "43 Anos, 3 Meses..."
    if (allowSpatial && !bestBannerName && !labeledName) {
      const spatialRight = findSpatialNeighborControl(scopeEl, /^usu[aá]ri[oa]\s*:?$|^paciente\s*:?$/i, 'right');
      if (spatialRight) {
        const c = extractBannerName(spatialRight, true) || cleanName(spatialRight);
        if (c) bestBannerName = c;
      }
    }
    if (allowSpatial && !bestBannerName && !labeledName) {
      const spatialLeft = findSpatialNeighborControl(scopeEl, /^\d{1,3}\s+anos?,\s*\d{1,2}\s+m[eê]s/i, 'left');
      if (spatialLeft) {
        const c = extractBannerName(spatialLeft, true) || cleanName(spatialLeft);
        if (c) bestBannerName = c;
      }
    }

    // 4. C.N.S. geométrico rápido
    if (allowSpatial && !cns && !opts.skipSecondarySpatial) {
      const spatialCns = findSpatialNeighborControl(scopeEl, /^c\.?n\.?s\.?\s*:?$/i, 'right');
      if (spatialCns) {
        const d = spatialCns.replace(/\D/g, '');
        if (d.length === 15 && /^[12789]/.test(d)) cns = d;
      }
    }

    let finalName = bestBannerName || labeledName;

    // 5. Se o modal contém iframes same-origin aninhados, lê dentro deles também
    if (!finalName && !opts._insideNestedFrame) {
      try {
        const nestedFrames = scopeEl.querySelectorAll('iframe, frame');
        for (let i = 0; i < nestedFrames.length; i++) {
          const fr = nestedFrames[i];
          if (!isVisible(fr, 100, 40)) continue;
          try {
            const fBody = fr.contentDocument?.body;
            if (!fBody) continue;
            const nested = extractPatientFromScope(fBody, { ...opts, _insideNestedFrame: true });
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
     3. LEITURA DAS SEÇÕES CLÍNICAS DO ATENDIMENTO VISÍVEL (MOTOR DA v1.3.0
        OTIMIZADO COM textContent NOS FILTROS — ZERO REFLOW EM LOOP!)
     ────────────────────────────────────────────────────────────────────────── */

  function extractCidCodesFromText(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return [];
    const found = [];
    const seen = new Set();
    const pushCid = (raw) => {
      const norm = normalizeCidCode(raw);
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      found.push(norm);
    };

    const lines = text.split('\n');
    let insideCidSection = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (/^(?:cids?(?:-?10)?|hip[oó]tese\s+diagn[oó]stica|diagn[oó]sticos?)\s*:?$/i.test(line)) {
        insideCidSection = true;
        continue;
      }
      if (insideCidSection && /^(?:ciap|exames?|prescri|anamnese|conduta|queixas?|triagem|observa|profissional|setor|sem\s+)/i.test(line)) {
        insideCidSection = false;
      }

      const labelMatch = line.match(/(?:\b(?:sd|h\.?d\.?)\s*[:\-–—]|\b(?:cids?(?:-?10)?|principal|secund[aá]ri[oa]s?|hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico)\b\s*[:\-–—]?)\s*(.+)$/i);
      if (labelMatch && labelMatch[1]) {
        const tail = labelMatch[1];
        const matches = tail.match(/\b[A-TV-Z]\d{2}(?:\.\d|\d)?\b/gi) || [];
        for (const m of matches) {
          if (/^B12$/i.test(m) && /\bvit(?:a?mina)?\.?\s*b12\b/i.test(tail)) continue;
          pushCid(m);
        }
        continue;
      }

      if (insideCidSection) {
        const matches = line.match(/\b[A-TV-Z]\d{2}(?:\.\d|\d)?\b/gi) || [];
        for (const m of matches) pushCid(m);
        continue;
      }

      const explicitDotMatches = line.match(/\b[FG]\d{2}\.\d\b/g) || [];
      for (const m of explicitDotMatches) pushCid(m);
    }

    // Evita exibir categoria pai redundante (ex.: F41) quando subcódigo específico (F41.2) já está presente
    return found.filter((code) => {
      if (code.includes('.')) return true;
      return !found.some((other) => other !== code && other.startsWith(`${code}.`));
    });
  }

  function extractClinicalSectionsFromAttendance(rawBlock) {
    const text = String(rawBlock || '').replace(/\r\n/g, '\n').trim();
    if (!text) return { clinicalText: '', cidCode: '', cidCodes: [], medHintCount: 0 };

    // Suporta múltiplos CIDs com ou sem ponto: "CID: F41.2 + M79.7", "Principal: F314", etc.
    const cidCodes = extractCidCodesFromText(text);
    const cidCode = cidCodes[0] || '';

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
      cidCodes,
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

  // Motor da v1.3.0 (que leu 100% das medicações no IDS real!) usando textContent nos loops e innerText 1x no vencedor
  function extractAttendanceFromContainer(scopeEl) {
    if (!scopeEl) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    const subRoots = [];
    try {
      const iframes = scopeEl.querySelectorAll('iframe, frame');
      for (let i = 0; i < iframes.length; i++) {
        const fr = iframes[i];
        if (!isVisible(fr, 140, 100)) continue;
        try {
          if (fr.contentDocument?.body) subRoots.push(fr.contentDocument.body);
        } catch (_) {}
      }
    } catch (_) {}

    let bestContainer = null;
    let bestScore = -1;
    const scopeRect = scopeEl.getBoundingClientRect ? scopeEl.getBoundingClientRect() : { left: 0, width: 1000 };

    const checkList = subRoots.length > 0
      ? subRoots
      : [scopeEl, ...scopeEl.querySelectorAll('div, section, article, td, main')];

    for (let i = 0; i < checkList.length; i++) {
      const el = checkList[i];
      if (el !== scopeEl && subRoots.length === 0 && el.childElementCount === 0) continue;
      // Usa textContent (0 layout reflow!) antes de qualquer medição geométrica!
      const txt = String(el.textContent || '');
      if (txt.length < 30) continue;
      if (!/(?:anamnese|conduta|prescri[cç][oõ]es?|queixas?\s+principais?|exame\s+f[ií]sico|informa[cç][oõ]es\s+da\s+triagem)/i.test(txt)) continue;
      if (subRoots.length === 0 && el !== scopeEl && !isVisible(el, 180, 100)) continue;

      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : scopeRect;
      const includesLeftNav = /carregar\s+mais\s+25|resumo\s+dos\s+atendimentos|todas\s+as\s+fats|em\s+exibi[cç][aã]o\s+as\s+[uú]ltimas/i.test(txt);
      const isRightSide = subRoots.length > 0 || (r.left >= scopeRect.left + scopeRect.width * 0.20);
      const isScrollable = el.scrollHeight > el.clientHeight + 10;

      let score = 10000;
      if (isRightSide) score += 20000;
      if (!includesLeftNav) score += 40000;
      if (isScrollable) score += 8000;
      if (MED_LINE_HINT_RE.test(txt)) score += 18000;
      score -= Math.min(9000, txt.length / 4);

      if (score > bestScore) {
        bestScore = score;
        bestContainer = el;
      }
    }

    if (!bestContainer) {
      const block = pickActiveAttendanceFromTimelineText(scopeEl.innerText || scopeEl.textContent || '', 0);
      return extractClinicalSectionsFromAttendance(block);
    }

    // Viewport real do container (para iframe.body usa innerHeight do iframe, não a altura total do scroll!)
    const ownerWin = bestContainer.ownerDocument?.defaultView || window;
    const isIframeBody = bestContainer.tagName === 'BODY';
    const containerRect = isIframeBody
      ? { top: 0, bottom: ownerWin.innerHeight || 600 }
      : bestContainer.getBoundingClientRect();

    // Localiza os cards de atendimento individuais usando textContent (0 reflow no filtro!)
    const rawChildren = bestContainer.querySelectorAll('div, section, article, table, li');
    const cardCandidates = [];
    for (let i = 0; i < rawChildren.length; i++) {
      const child = rawChildren[i];
      if (child === bestContainer || child.childElementCount === 0) continue;
      const t = String(child.textContent || '');
      if (t.length < 35) continue;
      const profMatches = t.match(/profissional\s*:/gi);
      if (!profMatches || profMatches.length !== 1) continue;
      if (!/(?:anamnese|conduta|prescri|queixas)/i.test(t)) continue;
      if (!isVisible(child, 160, 50)) continue;
      cardCandidates.push(child);
    }
    const topLevelCards = cardCandidates.filter((card) => !cardCandidates.some((other) => other !== card && other.contains(card)));

    if (topLevelCards.length > 1) {
      let bestCard = null;
      let bestOverlap = -1;
      for (const card of topLevelCards) {
        const cr = card.getBoundingClientRect();
        const overlap = Math.max(0, Math.min(cr.bottom, containerRect.bottom) - Math.max(cr.top, containerRect.top));
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestCard = card;
        }
      }
      if (bestCard) {
        // Chama innerText 1 ÚNICA VEZ no card vencedor!
        const res = extractClinicalSectionsFromAttendance(bestCard.innerText || bestCard.textContent || '');
        if (res.clinicalText) return res;
      }
    }

    const scrollTop = isIframeBody ? (ownerWin.scrollY || bestContainer.ownerDocument?.documentElement?.scrollTop || bestContainer.scrollTop || 0) : (bestContainer.scrollTop || 0);
    const maxScroll = Math.max(1, (bestContainer.scrollHeight || 0) - (isIframeBody ? (ownerWin.innerHeight || 600) : (bestContainer.clientHeight || 0)));
    const scrollRatio = scrollTop ? Math.min(1, scrollTop / maxScroll) : 0;
    const rawTimeline = String(bestContainer.innerText || bestContainer.textContent || '');
    const activeBlock = pickActiveAttendanceFromTimelineText(rawTimeline, scrollRatio);
    return extractClinicalSectionsFromAttendance(activeBlock);
  }

  /* ──────────────────────────────────────────────────────────────────────────
     4. GRADE DE USUÁRIOS (PRINT 01 — LINHA SELECIONADA)
     ────────────────────────────────────────────────────────────────────────── */

  function extractSelectedRowPatientFromGrid(docs) {
    for (let dIdx = docs.length - 1; dIdx >= 0; dIdx--) {
      const doc = docs[dIdx];
      const selectedRows = doc.querySelectorAll('.x-grid-item-selected, .x-grid-row-selected, tr[aria-selected="true"], tr.selected, tr.active');
      for (let r = 0; r < selectedRows.length; r++) {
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
     5. ORQUESTRADOR: PRIORIDADE ABSOLUTA AO MODAL ATIVO + COBERTURA COMPLETA
     ────────────────────────────────────────────────────────────────────────── */

  function extractFromIdsDom(rootWin = window.top) {
    const docs = collectAccessibleDocs(rootWin);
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
    const { modalEl, fallbackTimelineEl } = findTopmostHistoryModal(docs);
    if (modalEl) {
      sourceScreen = 'ids_history_modal';
      const modalMeta = extractPatientFromScope(modalEl, {
        allowHiddenFallback: true,
        preferUncoveredOnly: false,
        allowSpatial: true,
        skipSecondarySpatial: true
      });
      if (modalMeta.patientName) {
        patientName = modalMeta.patientName;
        patientFromModal = true;
      }
      if (modalMeta.cns) cns = modalMeta.cns;
      if (modalMeta.cidCode) cidCode = modalMeta.cidCode;

      if (!selectedText) {
        const att = extractAttendanceFromContainer(modalEl);
        if (att.clinicalText) historyText = att.clinicalText;
        if (!cidCode && att.cidCode) cidCode = att.cidCode;
        medHintCount = att.medHintCount;
      }

      // Se modal ativo já entregou paciente E medicações, retorna na hora (não toca no fundo!)
      if (patientFromModal && (selectedText || (historyText && medHintCount > 0))) {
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
        const att = extractAttendanceFromContainer(fallbackTimelineEl);
        if (att.clinicalText) historyText = att.clinicalText;
        if (!cidCode && att.cidCode) cidCode = att.cidCode;
        medHintCount = att.medHintCount;
      }
    }

    // PASSO 2: Demais documentos acessíveis (mais recente -> mais antigo)
    // - Se modalEl já existe, NUNCA sobrescreve patientName com consulta/grade coberta ao fundo!
    // - Mas ainda permite capturar historyText / textarea se o histórico estiver em iframe irmão!
    for (let i = docs.length - 1; i >= 0; i--) {
      const doc = docs[i];
      if (!doc.body) continue;

      if (!modalEl) {
        const docMeta = extractPatientFromScope(doc.body, {
          allowHiddenFallback: false,
          preferUncoveredOnly: true,
          allowSpatial: true
        });
        if (!patientName && docMeta.patientName) {
          patientName = docMeta.patientName;
          if (sourceScreen === 'ids_generic') sourceScreen = 'ids_consultation';
        }
        if (!cns && docMeta.cns) cns = docMeta.cns;
        if (!cidCode && docMeta.cidCode) cidCode = docMeta.cidCode;
      }

      if (!historyText && !selectedText) {
        const bodyTxt = String(doc.body.textContent || '');
        if (/profissional\s*:/i.test(bodyTxt) && /(?:anamnese|conduta|prescri[cç][oõ]es?)/i.test(bodyTxt)) {
          const att = extractAttendanceFromContainer(doc.body);
          if (att.clinicalText && att.medHintCount > 0) {
            historyText = att.clinicalText;
            medHintCount = att.medHintCount;
            if (!cidCode && att.cidCode) cidCode = att.cidCode;
            if (sourceScreen === 'ids_generic') sourceScreen = 'ids_history_body';
          }
        }
      }

      if (!historyText && !selectedText) {
        const areas = doc.querySelectorAll('textarea');
        for (let a = 0; a < areas.length; a++) {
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

    // PASSO 3 (Print 01): Grade de Usuários em Atendimento (somente quando não há modal aberto!)
    if (!patientName && !modalEl) {
      const fromGrid = extractSelectedRowPatientFromGrid(docs);
      if (fromGrid) {
        patientName = fromGrid;
        sourceScreen = 'ids_queue_grid';
      }
    }

    // PASSO 4: Fallback textual rápido (usa textContent sem reflow — restrito ao modal se aberto!)
    if (!patientName || !cidCode || (!cns && !modalEl)) {
      const textSources = modalEl ? [modalEl] : docs.slice().reverse().map((d) => d.body).filter(Boolean);
      for (const srcEl of textSources) {
        const bodyText = String(srcEl.textContent || '').slice(0, 200000);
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
        if (!cns && !modalEl) {
          const cm = bodyText.match(/(?:c\.?n\.?s\.?|cart[aã]o\s+(?:nacional|sus))[ \t]*[:\-]?[ \t]*([12789][\d .\-]{13,20})/i);
          if (cm) {
            const d = cm[1].replace(/\D/g, '');
            if (d.length === 15) cns = d;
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

  /* ──────────────────────────────────────────────────────────────────────────
     5B. BUSCADOR AUTOMÁTICO DA ÚLTIMA PRESCRIÇÃO MÉDICA DO CAPS NO HISTÓRICO
         - Critério 1: "Profissional:" pertence à lista dos médicos do CAPS
         - Critério 2: "Anamnese" (ou Prescrições/Conduta) contém medicação
           prescrita (ex.: CLONAZEPAM 00-00-01, ESCITALOPRAM 10 MG 01-00-00)
         - Percorre a timeline em O(N) via TreeWalker (0 reflow em loop!),
           rola suavemente até a evolução encontrada e oferece 1 clique para
           levar a prescrição ao Prescript.
     ────────────────────────────────────────────────────────────────────────── */

  const MONTH_PT_MAP = {
    jan: '01', fev: '02', mar: '03', abr: '04', mai: '05', jun: '06',
    jul: '07', ago: '08', set: '09', out: '10', nov: '11', dez: '12'
  };

  function stripAccentsUpper(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  }

  function normalizeDoctorName(raw) {
    return stripAccentsUpper(raw)
      .replace(/^\d+\s*[-–—]\s*/, '')
      .replace(/^(?:DR\.?\(A\)?|DRA\.?|DR\.?)\s+/, '')
      .replace(/[^A-Z\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getSignificantNameWords(norm) {
    return String(norm || '')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !/^(?:DE|DA|DO|DOS|DAS|E)$/.test(w));
  }

  function matchCapsDoctor(rawDoctorName) {
    const norm = normalizeDoctorName(rawDoctorName);
    if (!norm || norm.length < 6) return null;
    const nWords = getSignificantNameWords(norm);
    if (nWords.length < 2) return null;

    for (const doc of CAPS_DOCTORS) {
      const targetNorm = normalizeDoctorName(doc.full);
      if (norm === targetNorm || norm.includes(targetNorm)) {
        return { ...doc, matchedRaw: String(rawDoctorName || '').trim() };
      }
      const tWords = getSignificantNameWords(targetNorm);
      if (tWords.length < 2) continue;
      const firstMatch = nWords[0] === tWords[0];
      const lastMatch = nWords.includes(tWords[tWords.length - 1]);
      if (!firstMatch || !lastMatch) continue;
      if (tWords.length <= 3) {
        // Ex.: PAULO BARRETO GUIMARAES / MARCELO ROCHA ABREU (aceita completo ou 1º + 2º/último)
        const midMatch = tWords.length === 2 || nWords.includes(tWords[1]) || nWords.length === 2;
        if (midMatch) return { ...doc, matchedRaw: String(rawDoctorName || '').trim() };
      } else {
        // Nomes longos (4+ palavras): exige 1º nome + último sobrenome + pelo menos 1 nome do meio
        const middleWords = tWords.slice(1, -1);
        const midHits = middleWords.filter((mw) => nWords.includes(mw)).length;
        if (midHits >= 1) return { ...doc, matchedRaw: String(rawDoctorName || '').trim() };
      }
    }
    return null;
  }

  function extractDoctorNameFromProfLine(text) {
    const clean = String(text || '').replace(/\r\n/g, '\n');
    // Ignora "Profissional da Triagem:" — aceita apenas "Profissional:" do atendimento
    const m = clean.match(/(?:^|\n)\s*Profissional\s*:\s*([^\n]{4,120})/i);
    if (!m || !m[1]) return '';
    return m[1]
      .replace(/\s*(?:Especialidade|Unidade\s+de\s+Sa[uú]de|Setor|Queixas|Anamnese)\s*:.*$/i, '')
      .trim();
  }

  function isCapsPrescriptionMedLine(rawLine) {
    let line = String(rawLine || '').trim();
    if (!line || line.length < 5 || line.length > 190) return false;
    line = line.replace(/^(?:item\s*\d+[\s:.\-]*|\d{1,2}[\s:.\-\)]+|[•*\-–—]+\s*)/i, '').trim();
    if (!line || line.length < 5) return false;
    if (CAPS_VITALS_OR_HEADER_RE.test(line)) return false;
    if (CAPS_LAB_RESULT_RE.test(line)) return false;
    if (parseLeadingEvolutionDate(line)) return false;

    const hasSchedule = CAPS_POSOLOGY_SCHEDULE_RE.test(line);
    const hasConc = CAPS_CONCENTRATION_RE.test(line);
    const hasFreqForm = CAPS_FREQ_FORM_RE.test(line);
    const hasKnownDrug = CAPS_KNOWN_DRUG_RE.test(line)
      || Boolean(window.PrescriptMedAutocorrect && window.PrescriptMedAutocorrect.isKnownOrTypoDrugHead(line));
    const startsWithWord = /^[A-ZÀ-Ýa-zà-ý]{3,}/.test(line);
    const wordCount = line.split(/\s+/).length;

    // Narrativa clínica longa é rejeitada, salvo se começa por fármaco conhecido + (posologia ou concentração)
    if (CAPS_PURE_NARRATIVE_RE.test(line)) {
      const firstWord = line.split(/\s+/)[0] || '';
      if (!(CAPS_KNOWN_DRUG_RE.test(firstWord) && (hasSchedule || hasConc))) return false;
    }

    // 1. Padrão mais comum no CAPS: "CLONAZEPAM 00-00-01" ou "ESCITALOPRAM 10 MG 01-00-00" ou "RIVOTRIL 2MG 00-00-11/2"
    if (startsWithWord && hasSchedule && wordCount <= 14) return true;
    // 2. Fármaco conhecido do CAPS com concentração ou forma/frequência (ex.: "CLONAZEPAM 2,5 MG/ML 10 GOTAS A NOITE", "VITAMINA D 1 VEZ POR SEMANA")
    if (hasKnownDrug && (hasConc || hasFreqForm) && wordCount <= 16) return true;
    // 3. Linha curta com concentração farmacológica + forma/posologia (ex.: "MEDICAMENTO 50 MG 1 CP A NOITE")
    if (startsWithWord && hasConc && hasFreqForm && wordCount <= 12 && !/[?]/.test(line)) return true;
    // 4. Linha enxuta "NOME 50 MG" (<= 6 palavras, sem verbo narrativo)
    if (startsWithWord && hasConc && wordCount <= 6 && !/[?!]/.test(line)) return true;

    return false;
  }

  // Detecta sub-evoluções cumulativas marcadas por data no início da linha:
  // Ex.: "20/8/2025 PACIENTE...", "24/9/25 PACIENTE...", "28/01/26: PACIENTE..."
  const DATED_SUB_EVOLUTION_START_RE = /^(?:(?:data(?:\s+da\s+consulta)?\s*[:\-–—]\s*)|[\[\(•*\-–—]\s*)?(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{2}|\d{4})(?:[\]\)]|\s*(?:[:\-–—|•]+|$|\s+(?=[A-ZÀ-Ýa-zà-ý(])))/;

  function parseLeadingEvolutionDate(rawLine) {
    const line = String(rawLine || '').trim();
    if (!line) return null;
    if (/^\d{3,14}\s*[-–—]/.test(line)) return null; // banner de código de paciente
    if (/^(?:nasc|nascimento|dn\b|data\s+de\s+nasc|validade)/i.test(line)) return null;
    const m = line.match(DATED_SUB_EVOLUTION_START_RE);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    let year = parseInt(m[3], 10);
    if (m[3].length === 2) year = year <= 79 ? 2000 + year : 1900 + year;
    if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2000 || year > 2099) return null;
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
    const dd = String(day).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    return {
      dateLabel: `${dd}/${mm}/${year}`,
      sortKey: year * 10000 + month * 100 + day
    };
  }

  function splitDatedSubEvolutions(clinicalText) {
    const text = String(clinicalText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return { preamble: '', entries: [] };
    const lines = text.split('\n');
    const preambleLines = [];
    const entries = [];
    let current = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const parsedDate = parseLeadingEvolutionDate(line);
      if (parsedDate) {
        current = {
          dateLabel: parsedDate.dateLabel,
          sortKey: parsedDate.sortKey,
          orderIndex: entries.length,
          lines: [line]
        };
        entries.push(current);
      } else if (current) {
        current.lines.push(line);
      } else {
        preambleLines.push(line);
      }
    }

    return {
      preamble: preambleLines.join('\n').trim(),
      entries: entries.map((e) => ({
        ...e,
        text: e.lines.join('\n').trim()
      }))
    };
  }

  function extractLatestPrescriptionFromClinicalText(clinicalText, fallbackDateLabel = '', fallbackCidCodes = []) {
    const fullText = String(clinicalText || '').replace(/\r\n/g, '\n').trim();
    const baseCids = Array.isArray(fallbackCidCodes) ? fallbackCidCodes : [];
    const { entries } = splitDatedSubEvolutions(fullText);

    // Se o médico colou múltiplas evoluções datadas dentro do mesmo atendimento,
    // seleciona a receita da sub-evolução de data MAIS RECENTE (ex.: 28/01/26 sobre 20/8/2025 e 24/9/25).
    if (entries.length >= 2) {
      const ordered = entries.slice().sort((a, b) => (b.sortKey - a.sortKey) || (b.orderIndex - a.orderIndex));
      for (const entry of ordered) {
        const extracted = extractCapsPrescriptionWithCorrections(entry.text);
        if (extracted.medLines.length > 0) {
          const entryCids = extractCidCodesFromText(entry.text);
          const cidCodes = entryCids.length > 0 ? entryCids : baseCids;
          return {
            medLines: extracted.medLines,
            corrections: extracted.corrections,
            dateLabel: entry.dateLabel || fallbackDateLabel || '',
            cidCode: cidCodes[0] || '',
            cidCodes,
            clinicalText: entry.text,
            datedEntriesCount: entries.length
          };
        }
      }
    }

    const extracted = extractCapsPrescriptionWithCorrections(fullText);
    return {
      medLines: extracted.medLines,
      corrections: extracted.corrections,
      dateLabel: fallbackDateLabel || (entries.length === 1 ? entries[0].dateLabel : ''),
      cidCode: baseCids[0] || '',
      cidCodes: baseCids,
      clinicalText: fullText,
      datedEntriesCount: entries.length
    };
  }

  function extractCapsPrescriptionWithCorrections(clinicalText) {
    const text = String(clinicalText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return { medLines: [], corrections: {} };
    const out = [];
    const corrections = {};
    const seen = new Set();
    const autocorrect = window.PrescriptMedAutocorrect || null;
    const rawLines = text.split('\n');
    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      // Suporta prefixo inline como "CD: CLONAZEPAM 2MG 00-00-01; FLUOXETINA 20MG 01-00-00"
      const strippedInline = trimmed.replace(/^(?:cd|conduta|prescri[cç][aã]o|medica[cç][oõ]es?(?:\s+em\s+uso)?|uso\s+atual|em\s+uso\s+de|receita|r\/|rp\/|forne[cç]o|mantenho|prescrevo|renovo)\s*[:\-–—]?\s*/i, '').trim();
      const parts = strippedInline.includes(';')
        ? strippedInline.split(';').map((p) => p.trim()).filter(Boolean)
        : [trimmed];
      for (const part of parts) {
        if (!isCapsPrescriptionMedLine(part)) continue;
        let cleanMed = part.replace(/^(?:[•*\-–—]+\s*)/, '').replace(/\s+/g, ' ').trim();
        if (!cleanMed) continue;

        let corrInfo = null;
        if (autocorrect && typeof autocorrect.correctMedLine === 'function') {
          const res = autocorrect.correctMedLine(cleanMed);
          if (res && res.corrected && res.line) {
            cleanMed = res.line;
            corrInfo = { fromName: res.fromName, toName: res.toName, matchedBy: res.matchedBy };
          }
        }

        const dedupeKey = stripAccentsUpper(cleanMed);
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          out.push(cleanMed);
          if (corrInfo) corrections[dedupeKey] = corrInfo;
        }
      }
    }
    return { medLines: out, corrections };
  }

  function extractCapsPrescriptionLines(clinicalText) {
    return extractCapsPrescriptionWithCorrections(clinicalText).medLines;
  }

  function extractDateLabelFromCardOrSibling(cardEl) {
    const parseDateFromText = (txt) => {
      const s = String(txt || '');
      const dmy = s.match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
      if (dmy) return dmy[1];
      const badge = s.match(/\b(\d{1,2})\s*(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?\s*(20\d{2})\b/i);
      if (badge) {
        const dd = badge[1].padStart(2, '0');
        const mm = MONTH_PT_MAP[badge[2].toLowerCase().slice(0, 3)] || badge[2];
        return `${dd}/${mm}/${badge[3]}`;
      }
      return '';
    };
    if (!cardEl) return '';
    const direct = parseDateFromText(cardEl.textContent);
    if (direct) return direct;
    let prev = cardEl.previousElementSibling;
    for (let i = 0; i < 3 && prev; i++) {
      const d = parseDateFromText(prev.textContent);
      if (d) return d;
      prev = prev.previousElementSibling;
    }
    if (cardEl.parentElement) {
      const pTxt = String(cardEl.parentElement.textContent || '');
      // Só lê do pai imediato se o pai pertence exclusivamente a este atendimento
      const profHits = pTxt.match(/profissional\s*:/gi) || [];
      if (profHits.length <= 2) {
        const d = parseDateFromText(pTxt.slice(0, 120));
        if (d) return d;
      }
    }
    return '';
  }

  function countAttendanceProfOccurrences(text) {
    const clean = String(text || '').replace(/profissional\s+da\s+triagem\s*:/gi, '');
    const m = clean.match(/profissional\s*:/gi);
    return m ? m.length : 0;
  }

  function findLoadMore25Button(modalEl) {
    if (!modalEl || !modalEl.querySelectorAll) return null;
    const candidates = modalEl.querySelectorAll('a, button, span, div[role="button"]');
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (isInsideOwnWidget(el)) continue;
      const t = String(el.textContent || '').trim();
      if (/^carregar\s+mais\s+25$/i.test(t) && isVisible(el, 40, 14)) {
        return el.closest('a, button, .x-btn') || el;
      }
    }
    return null;
  }

  function analyzeAttendanceBlockText(rawBlockText, dateLabel = '') {
    const rawDoctor = extractDoctorNameFromProfLine(rawBlockText);
    const doctor = matchCapsDoctor(rawDoctor);
    if (!doctor) return null;

    const sec = extractClinicalSectionsFromAttendance(rawBlockText);
    const baseCids = Array.isArray(sec.cidCodes) ? sec.cidCodes : (sec.cidCode ? [sec.cidCode] : []);
    const latest = extractLatestPrescriptionFromClinicalText(sec.clinicalText, dateLabel, baseCids);
    if (latest.medLines.length === 0) return null;

    return {
      doctor,
      rawDoctorName: rawDoctor,
      dateLabel: latest.dateLabel || '',
      cidCode: latest.cidCode || '',
      cidCodes: latest.cidCodes,
      medLines: latest.medLines,
      corrections: latest.corrections || {},
      clinicalText: latest.clinicalText,
      evolutionText: latest.medLines.join('\n'),
      datedEntriesCount: latest.datedEntriesCount
    };
  }

  function scanTimelineRootForCapsPrescriptions(rootEl) {
    const matches = [];
    if (!rootEl || !rootEl.ownerDocument?.createTreeWalker) return { matches, totalAttendances: 0 };

    const seenCards = new Set();
    let totalAttendances = 0;

    try {
      const walker = rootEl.ownerDocument.createTreeWalker(rootEl, 4 /* SHOW_TEXT */);
      let node;
      while ((node = walker.nextNode())) {
        const val = node.nodeValue;
        if (!val || val.length < 12) continue;
        // Pré-filtro O(1) antes de qualquer regex
        const lower = val.toLowerCase();
        if (lower.indexOf('profissional') === -1 || lower.indexOf(':') === -1) continue;
        if (lower.indexOf('triagem') !== -1) continue;
        if (!/profissional\s*:/i.test(val)) continue;

        const baseEl = node.parentElement;
        if (!baseEl || isInsideOwnWidget(baseEl)) continue;
        const tag = baseEl.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;

        totalAttendances++;

        // Lê a linha do Profissional (pode estar no mesmo elemento ou no pai imediato quando "Profissional:" está em <b>)
        let profLineText = '';
        let probe = baseEl;
        for (let step = 0; step < 3 && probe && probe !== rootEl; step++) {
          const txt = String(probe.textContent || '').trim();
          const candidate = extractDoctorNameFromProfLine(txt);
          if (candidate) {
            profLineText = candidate;
            break;
          }
          probe = probe.parentElement;
        }
        if (!profLineText) continue;

        // CRITÉRIO 1: é um dos 5 médicos do CAPS? (Se não for, pula em O(1) sem ler innerText nem layout!)
        const doctor = matchCapsDoctor(profLineText);
        if (!doctor) continue;

        // Sobe até o card individual completo deste atendimento (exatamente 1 "Profissional:")
        let cardEl = probe || baseEl;
        let cur = cardEl.parentElement;
        for (let d = 0; d < 12 && cur && cur !== rootEl && cur !== rootEl.ownerDocument.body; d++) {
          const cTxt = String(cur.textContent || '');
          const profCount = countAttendanceProfOccurrences(cTxt);
          if (profCount === 1) {
            cardEl = cur;
            cur = cur.parentElement;
          } else {
            break;
          }
        }

        if (!cardEl || seenCards.has(cardEl)) continue;
        seenCards.add(cardEl);

        // CRITÉRIO 2: lê o bloco 1 única vez e procura medicações prescritas na Anamnese/Conduta/Prescrições
        // (resolvendo automaticamente evoluções cumulativas datadas pela data mais recente!)
        const rawBlock = String(cardEl.innerText || cardEl.textContent || '');
        const sec = extractClinicalSectionsFromAttendance(rawBlock);
        const baseCids = Array.isArray(sec.cidCodes) ? sec.cidCodes : (sec.cidCode ? [sec.cidCode] : []);
        const rawCardDate = extractDateLabelFromCardOrSibling(cardEl);
        const latest = extractLatestPrescriptionFromClinicalText(sec.clinicalText, rawCardDate, baseCids);
        if (latest.medLines.length === 0) continue;

        matches.push({
          cardEl,
          anchorEl: probe || baseEl,
          doctor,
          rawDoctorName: profLineText,
          dateLabel: latest.dateLabel || rawCardDate,
          cidCode: latest.cidCode || '',
          cidCodes: latest.cidCodes,
          medLines: latest.medLines,
          corrections: latest.corrections || {},
          clinicalText: latest.clinicalText,
          evolutionText: latest.medLines.join('\n'),
          datedEntriesCount: latest.datedEntriesCount
        });
      }
    } catch (_) {}

    return { matches, totalAttendances };
  }

  function scanHistoryModalForCapsPrescriptions(rootWin = window.top) {
    const docs = collectAccessibleDocs(rootWin);
    const { modalEl, fallbackTimelineEl } = findTopmostHistoryModal(docs);
    if (!modalEl && !fallbackTimelineEl) {
      return { modalOpen: false, patientName: '', cns: '', matches: [], totalAttendances: 0, loadMoreBtn: null };
    }

    const meta = modalEl
      ? extractPatientFromScope(modalEl, { allowHiddenFallback: true, preferUncoveredOnly: false, allowSpatial: true, skipSecondarySpatial: true })
      : { patientName: '', cns: '', cidCode: '' };

    const timelineRoots = [];
    if (modalEl) {
      try {
        const iframes = modalEl.querySelectorAll('iframe, frame');
        for (let i = 0; i < iframes.length; i++) {
          const fr = iframes[i];
          if (!isVisible(fr, 140, 100)) continue;
          try {
            if (fr.contentDocument?.body) timelineRoots.push(fr.contentDocument.body);
          } catch (_) {}
        }
      } catch (_) {}
      timelineRoots.push(modalEl);
    } else if (fallbackTimelineEl) {
      timelineRoots.push(fallbackTimelineEl);
    }

    let bestMatches = [];
    let bestTotal = 0;
    for (const root of timelineRoots) {
      const res = scanTimelineRootForCapsPrescriptions(root);
      if (res.totalAttendances > bestTotal) bestTotal = res.totalAttendances;
      if (res.matches.length > bestMatches.length) {
        bestMatches = res.matches;
        break;
      }
    }

    // Fallback textual caso a timeline não tenha nós individuais distinguíveis no TreeWalker
    if (bestMatches.length === 0 && modalEl) {
      const rawAll = String(modalEl.innerText || modalEl.textContent || '');
      const chunks = rawAll
        .split(/(?=(?:^|\n)\s*Profissional\s*:)/i)
        .map((c) => c.trim())
        .filter((c) => /^profissional\s*:/i.test(c));
      if (chunks.length > bestTotal) bestTotal = chunks.length;
      for (const chunk of chunks) {
        const analyzed = analyzeAttendanceBlockText(chunk, '');
        if (analyzed) {
          bestMatches.push({ cardEl: null, anchorEl: null, ...analyzed });
        }
      }
    }

    return {
      modalOpen: true,
      modalEl,
      patientName: meta.patientName || '',
      cns: meta.cns || '',
      matches: bestMatches,
      totalAttendances: bestTotal,
      loadMoreBtn: modalEl ? findLoadMore25Button(modalEl) : null
    };
  }

  // Coleta também em iframes isolados/aninhados (se base não completou ambos paciente+meds)
  async function extractAcrossAllFrames() {
    const base = extractFromIdsDom(window.top);
    if (base.patientFromModal && base.patientName && base.medHintCount > 0) return base;

    const frameCount = (() => {
      try { return window.top.frames.length; } catch (_) { return 0; }
    })();
    if (frameCount === 0) return base;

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
            if (window.top.frames[i] === window.top) continue;
            window.top.frames[i].postMessage({ channel: FRAME_MSG_CH, type: 'REQ', reqId }, '*');
          } catch (_) {}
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

    const docs = collectAccessibleDocs(window.top);
    let best = null;
    let bestScore = 0;

    for (const doc of docs) {
      const fields = doc.querySelectorAll('textarea, [contenteditable="true"]');
      for (let i = 0; i < fields.length; i++) {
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
    CAPS_DOCTORS,
    extractFromIdsDom,
    extractAcrossAllFrames,
    extractBannerName,
    extractClinicalSectionsFromAttendance,
    pickActiveAttendanceFromTimelineText,
    readControlCandidates,
    normalizeCidCode,
    extractCidCodesFromText,
    cleanName,
    matchCapsDoctor,
    isCapsPrescriptionMedLine,
    extractCapsPrescriptionLines,
    splitDatedSubEvolutions,
    extractLatestPrescriptionFromClinicalText,
    analyzeAttendanceBlockText,
    scanHistoryModalForCapsPrescriptions
  };

  // Atalho global configurável Alt + <tecla> (padrão Alt+S) dentro do IDS Saúde
  // (funciona no frame principal e em todos os iframes): retorna imediatamente ao Prescript!
  let idsShortcutKey = 's';
  function applyIdsShortcutKey(raw) {
    const clean = String(raw || '').trim().toLowerCase().replace(/[^a-z]/g, '').slice(0, 1);
    idsShortcutKey = (clean && clean !== 'l') ? clean : 's';
    const toggleBtn = typeof document.getElementById === 'function' ? document.getElementById('pids-btn-toggle') : null;
    if (toggleBtn) {
      toggleBtn.title = `Prescript ↔ IDS Saúde v${VERSION} · Alt+${idsShortcutKey.toUpperCase()} volta ao Prescript · arraste para mover`;
    }
  }
  if (typeof chrome !== 'undefined' && chrome.storage?.local?.get) {
    try {
      const p = chrome.storage.local.get(['prescript_ids_shortcut_key', 'prescript_ids_autofind_rx']);
      if (p && typeof p.then === 'function') {
        p.then((obj) => {
          if (obj && obj.prescript_ids_shortcut_key) applyIdsShortcutKey(obj.prescript_ids_shortcut_key);
          if (obj && typeof obj.prescript_ids_autofind_rx === 'boolean') autoFindRxEnabled = obj.prescript_ids_autofind_rx;
        }).catch(() => {});
      }
    } catch (_) {}
    try {
      chrome.storage.onChanged?.addListener((changes, area) => {
        if (area === 'local' && changes && changes.prescript_ids_shortcut_key?.newValue) {
          applyIdsShortcutKey(changes.prescript_ids_shortcut_key.newValue);
        }
        if (area === 'local' && changes && typeof changes.prescript_ids_autofind_rx?.newValue === 'boolean') {
          autoFindRxEnabled = changes.prescript_ids_autofind_rx.newValue;
        }
      });
    } catch (_) {}
  }
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const p = chrome.runtime.sendMessage({ type: 'GET_IDS_SHORTCUT' });
      if (p && typeof p.then === 'function') {
        p.then((res) => { if (res && res.key) applyIdsShortcutKey(res.key); }).catch(() => {});
      }
    } catch (_) {}
    try {
      chrome.runtime.onMessage?.addListener((msg) => {
        if (msg && msg.type === 'IDS_SHORTCUT_UPDATED' && msg.key) {
          applyIdsShortcutKey(msg.key);
        }
      });
    } catch (_) {}
  }

  let lastAltSAt = 0;
  function handleIdsReturnShortcut(e) {
    if (!e || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const key = String(e.key || '').toLowerCase();
    if (key !== idsShortcutKey && e.code !== `Key${idsShortcutKey.toUpperCase()}`) return;
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    const now = Date.now();
    if (now - lastAltSAt < 220) return;
    lastAltSAt = now;
    e.preventDefault();
    e.stopPropagation();
    try {
      const maybePromise = chrome.runtime.sendMessage({ type: 'FOCUS_PRESCRIPT_TAB' });
      if (maybePromise && typeof maybePromise.catch === 'function') maybePromise.catch(() => {});
    } catch (_) {}
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', handleIdsReturnShortcut, true);
  }
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', handleIdsReturnShortcut, true);
  }

  if (!IS_TOP) return;

  function showWidgetToast(msg, tone = 'info') {
    const old = document.getElementById('prescript-ids-mini-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'prescript-ids-mini-toast';
    t.className = `prescript-ids-toast is-${tone}`;
    t.textContent = msg;
    document.body.appendChild(t);

    // Ancora o toast próximo à posição atual da barra (acima ou abaixo conforme espaço)
    const dock = document.getElementById('prescript-ids-dock');
    if (dock) {
      const dr = dock.getBoundingClientRect();
      const tr = t.getBoundingClientRect();
      const margin = 10;
      const vw = window.innerWidth || 1366;
      const vh = window.innerHeight || 768;
      const left = Math.max(margin, Math.min(vw - tr.width - margin, dr.right - tr.width));
      const preferTop = dr.top - tr.height - 8;
      const top = preferTop >= margin ? preferTop : Math.min(vh - tr.height - margin, dr.bottom + 8);
      t.style.left = `${Math.round(left)}px`;
      t.style.top = `${Math.round(top)}px`;
      t.style.right = 'auto';
      t.style.bottom = 'auto';
    }

    setTimeout(() => {
      t.classList.add('is-out');
      setTimeout(() => t.remove(), 220);
    }, 4200);
  }

  function refreshDockGlass() {
    const dock = document.getElementById('prescript-ids-dock');
    if (!dock || !window.LiquidGlass) return;
    requestAnimationFrame(() => {
      try { window.LiquidGlass.refresh(dock); } catch (_) {}
    });
  }

  function updatePasteButtonUI() {
    const pasteBtn = document.getElementById('pids-btn-paste');
    const pasteLabel = document.getElementById('pids-paste-label');
    const dot = document.getElementById('pids-live-dot');
    const clearBtn = document.getElementById('pids-btn-clear');
    if (!pasteBtn || !pasteLabel) return;

    if (currentExport && currentExport.pepText) {
      const shortName = currentExport.patientName
        ? currentExport.patientName.split(/\s+/).slice(0, 1).join(' ')
        : 'Pronta';
      const badge = currentExport.medsCount > 0 ? ` (${currentExport.medsCount})` : '';
      pasteLabel.textContent = `Colar · ${shortName}${badge}`;
      pasteBtn.title = `Colar evolução de ${currentExport.patientName || 'paciente'} no campo de evolução do IDS Saúde`;
      pasteBtn.disabled = false;
      pasteBtn.classList.add('has-data');
      if (dot) dot.classList.add('is-ready');
      if (clearBtn) clearBtn.hidden = false;
    } else {
      pasteLabel.textContent = 'Colar';
      pasteBtn.title = 'Colar evolução (nenhuma receita recente na memória do Prescript)';
      pasteBtn.disabled = true;
      pasteBtn.classList.remove('has-data');
      if (dot) dot.classList.remove('is-ready');
      if (clearBtn) clearBtn.hidden = true;
    }
    refreshDockGlass();
  }

  function enableDockDrag(dock) {
    const MARGIN = 8;
    let suppressNextClick = false;
    let dragState = null;

    const clampPos = (x, y) => {
      const r = dock.getBoundingClientRect();
      const vw = window.innerWidth || 1366;
      const vh = window.innerHeight || 768;
      const maxX = Math.max(MARGIN, vw - r.width - MARGIN);
      const maxY = Math.max(MARGIN, vh - r.height - MARGIN);
      return {
        x: Math.round(Math.max(MARGIN, Math.min(maxX, x))),
        y: Math.round(Math.max(MARGIN, Math.min(maxY, y)))
      };
    };

    const applyPos = (x, y) => {
      const p = clampPos(x, y);
      dock.style.left = `${p.x}px`;
      dock.style.top = `${p.y}px`;
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
      return p;
    };

    // Restaura posição salva na última sessão (se existir)
    try {
      const raw = localStorage.getItem(DOCK_POS_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
          requestAnimationFrame(() => applyPos(saved.x, saved.y));
        }
      }
    } catch (_) {}

    // Impede clique acidental no botão logo após terminar um arraste
    dock.addEventListener('click', (e) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);

    dock.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const rect = dock.getBoundingClientRect();
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        moved: false,
        rafId: 0,
        nextX: rect.left,
        nextY: rect.top
      };
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (!dragState.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        dragState.moved = true;
        dock.classList.add('is-dragging');
        try { dock.setPointerCapture(e.pointerId); } catch (_) {}
      }
      e.preventDefault();
      dragState.nextX = dragState.origLeft + dx;
      dragState.nextY = dragState.origTop + dy;
      if (!dragState.rafId) {
        dragState.rafId = requestAnimationFrame(() => {
          if (!dragState) return;
          dragState.rafId = 0;
          applyPos(dragState.nextX, dragState.nextY);
        });
      }
    }, { passive: false });

    const finishDrag = (e) => {
      if (!dragState || (e && e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
      const st = dragState;
      dragState = null;
      if (st.rafId) cancelAnimationFrame(st.rafId);
      if (st.moved) {
        const finalPos = applyPos(st.nextX, st.nextY);
        dock.classList.remove('is-dragging');
        try { dock.releasePointerCapture(st.pointerId); } catch (_) {}
        suppressNextClick = true;
        setTimeout(() => { suppressNextClick = false; }, 120);
        try { localStorage.setItem(DOCK_POS_KEY, JSON.stringify(finalPos)); } catch (_) {}
      }
    };

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);

    // Mantém a barra dentro da tela ao redimensionar a janela
    window.addEventListener('resize', () => {
      if (dock.style.left && dock.style.left !== 'auto') {
        const r = dock.getBoundingClientRect();
        applyPos(r.left, r.top);
      }
    });
  }

  let dockGlassApplied = false;

  function applyDockGlassOnce(dock) {
    if (!dock || dockGlassApplied) return;
    if (dock.classList.contains('is-outside-history')) return;
    const glass = window.LiquidGlass;
    if (!glass || !window.CSSScopeRule) return;
    dockGlassApplied = true;
    Object.assign(dock.dataset, {
      glass: 'clear',
      glassMode: 'backdrop',
      glassAppearance: 'dark',
      glassBezel: '12',
      glassRefraction: '22',
      glassDispersion: '0.30',
      glassMagnify: '1.09',
      glassInteractive: ''
    });
    try {
      glass.apply(dock);
      const preferences = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
      preferences.addEventListener('change', () => glass.refresh(dock));
    } catch {
      dock.classList.remove('lg-ready');
      dock.querySelector('.lg-layers')?.remove();
    }
  }

  function setExtensionUiVisibleForHistory(isHistoryOpen) {
    // Barra flutuante removida: exibe exclusivamente o card azul centralizado na faixa direita do Histórico
    const oldDock = document.getElementById('prescript-ids-dock');
    if (oldDock) oldDock.remove();
    if (!isHistoryOpen) {
      dismissedRxSearchState = null;
      removeRxReopenTab({ immediate: true });
      if (document.getElementById('prescript-ids-rx-card')) {
        closeFoundRxCard({ showReopenTab: false });
      }
      const toast = document.getElementById('prescript-ids-mini-toast');
      if (toast) toast.remove();
    }
  }

  function mountFloatingDock() {
    if (document.getElementById('prescript-ids-dock')) return;
    const dock = document.createElement('aside');
    dock.id = 'prescript-ids-dock';
    // Inicia oculto fora do Histórico de Atendimentos de Consultas
    dock.className = 'prescript-ids-dock is-outside-history';
    dock.setAttribute('aria-label', 'Ponte Prescript para IDS Saúde (arraste para mover)');

    const collapsedSaved = (() => {
      try { return sessionStorage.getItem('prescript_ids_dock_min') === '1'; } catch (_) { return false; }
    })();
    if (collapsedSaved) dock.classList.add('is-collapsed');

    dock.innerHTML = `
      <span class="pids-grip" aria-hidden="true" title="Clique, segure e arraste para mover">
        <svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor"><circle cx="2" cy="3" r="1.15"/><circle cx="6" cy="3" r="1.15"/><circle cx="2" cy="7" r="1.15"/><circle cx="6" cy="7" r="1.15"/><circle cx="2" cy="11" r="1.15"/><circle cx="6" cy="11" r="1.15"/></svg>
      </span>
      <button type="button" class="pids-brand-pill" id="pids-btn-toggle" title="Prescript ↔ IDS Saúde v${VERSION} · Alt+${idsShortcutKey.toUpperCase()} volta ao Prescript · arraste para mover">
        <span class="pids-dot" id="pids-live-dot" aria-hidden="true"></span>
        <span class="pids-brand-txt">Px</span>
      </button>
      <div class="pids-actions">
        <button type="button" class="pids-btn pids-btn-find" id="pids-btn-find-rx" title="Procurar e rolar até a última receita de um médico do CAPS no Histórico">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <span>Última Rx</span>
        </button>
        <button type="button" class="pids-btn pids-btn-send" id="pids-btn-send" title="Enviar paciente e medicações da tela para o Prescript em 1 clique">
          <span>Enviar</span>
        </button>
        <button type="button" class="pids-btn pids-btn-paste" id="pids-btn-paste" disabled>
          <span id="pids-paste-label">Colar</span>
        </button>
        <button type="button" class="pids-btn-icon" id="pids-btn-clear" title="Limpar memória da ponte (LGPD)" aria-label="Limpar memória" hidden>×</button>
      </div>
    `;
    document.body.appendChild(dock);
    enableDockDrag(dock);

    const toggle = dock.querySelector('#pids-btn-toggle');
    toggle.setAttribute('aria-expanded', String(!collapsedSaved));
    toggle.setAttribute('aria-label', 'Ações do Prescript');
    toggle.addEventListener('click', () => {
      const next = dock.classList.toggle('is-collapsed');
      toggle.setAttribute('aria-expanded', String(!next));
      try { sessionStorage.setItem('prescript_ids_dock_min', next ? '1' : '0'); } catch (_) {}
      refreshDockGlass();
      // Garante que ao expandir perto da borda direita não saia da tela
      if (dock.style.left && dock.style.left !== 'auto') {
        requestAnimationFrame(() => {
          const r = dock.getBoundingClientRect();
          const vw = window.innerWidth || 1366;
          if (r.right > vw - 8) {
            dock.style.left = `${Math.max(8, Math.round(vw - r.width - 8))}px`;
          }
        });
      }
    });

    dock.querySelector('#pids-btn-find-rx')?.addEventListener('click', () => {
      runCapsRxFinder({ manual: true });
    });

    dock.querySelector('#pids-btn-send')?.addEventListener('click', async () => {
      if (isExtracting) return;
      if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
        showWidgetToast('Extensão atualizada! Aperte F5 nesta aba do IDS Saúde para reconectar.', 'warning');
        return;
      }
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
          if (!res.deliveredToTab && !res.openedNewTab) {
            showWidgetToast('Enviado! Aperte F5 na aba do Prescript uma vez para reconectar a extensão.', 'info');
          } else {
            const info = extracted.patientName
              ? `Enviado "${extracted.patientName}"${medsPart} para o Prescript.`
              : `Histórico enviado${medsPart} (nome não detectado — confira no Prescript).`;
            showWidgetToast(info, extracted.patientName ? 'success' : 'warning');
          }
        } else {
          showWidgetToast('Extensão desconectada — aperte F5 no IDS Saúde e no Prescript.', 'warning');
        }
      } catch (_) {
        showWidgetToast('Erro ao ler a tela do IDS Saúde. Aperte F5 e tente novamente.', 'warning');
      } finally {
        isExtracting = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    });

    dock.querySelector('#pids-btn-paste')?.addEventListener('click', async () => {
      if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
        showWidgetToast('Extensão atualizada! Aperte F5 nesta aba do IDS Saúde para reconectar.', 'warning');
        return;
      }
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
    // Só exibe e aplica refração Liquid Glass quando o modal do Histórico estiver aberto
    const docs = collectAccessibleDocs(window.top);
    const { modalEl, fallbackTimelineEl } = findTopmostHistoryModal(docs);
    setExtensionUiVisibleForHistory(Boolean(modalEl || fallbackTimelineEl));
  }

  /* ──────────────────────────────────────────────────────────────────────────
     6. INTERFACE DO BUSCADOR DE ÚLTIMA RECEITA MÉDICA DO CAPS + AUTO-DETECÇÃO
     ────────────────────────────────────────────────────────────────────────── */

  let highlightedCardEl = null;

  function clearHighlightedCard() {
    if (!highlightedCardEl) return;
    try {
      highlightedCardEl.classList.remove('prescript-ids-found-card');
      highlightedCardEl.style.removeProperty('outline');
      highlightedCardEl.style.removeProperty('outline-offset');
      highlightedCardEl.style.removeProperty('box-shadow');
      highlightedCardEl.style.removeProperty('border-radius');
    } catch (_) {}
    highlightedCardEl = null;
  }

  let rxCardHeightTimer = null;
  let rxCardCloseTimer = null;
  let rxCardResizeCleanup = null;
  let rxReopenShowTimer = null;
  let rxReopenResizeHandler = null;
  const activeSwishAnims = new WeakMap();

  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  // Filtros SVG dedicados de desfoque de movimento horizontal (stdDeviation="blurX 0") para Swish Pan real
  function getSwishBlurNode(channel) {
    const filterId = channel === 'rail' ? 'pids-swish-blur-rail' : 'pids-swish-blur-card';
    const blurId = `${filterId}-fe`;
    let svg = document.getElementById('prescript-ids-swish-svg');
    if (!svg && document.body && typeof document.createElementNS === 'function') {
      const NS = 'http://www.w3.org/2000/svg';
      svg = document.createElementNS(NS, 'svg');
      svg.id = 'prescript-ids-swish-svg';
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;left:-9999px;top:-9999px;';
      const defs = document.createElementNS(NS, 'defs');
      for (const id of ['pids-swish-blur-card', 'pids-swish-blur-rail']) {
        const f = document.createElementNS(NS, 'filter');
        f.setAttribute('id', id);
        f.setAttribute('x', '-35%');
        f.setAttribute('y', '-12%');
        f.setAttribute('width', '170%');
        f.setAttribute('height', '124%');
        f.setAttribute('color-interpolation-filters', 'sRGB');
        const fe = document.createElementNS(NS, 'feGaussianBlur');
        fe.setAttribute('id', `${id}-fe`);
        fe.setAttribute('in', 'SourceGraphic');
        fe.setAttribute('stdDeviation', '0 0');
        f.appendChild(fe);
        defs.appendChild(f);
      }
      svg.appendChild(defs);
      document.body.appendChild(svg);
    }
    const feNode = document.getElementById(blurId);
    return { filterId, feNode };
  }

  function cancelSwishPan(el) {
    if (!el) return;
    const active = activeSwishAnims.get(el);
    if (active) {
      active.cancelled = true;
      if (active.rafId) cancelAnimationFrame(active.rafId);
      if (active.fallbackTimer) clearTimeout(active.fallbackTimer);
      activeSwishAnims.delete(el);
    }
    el.classList.remove('is-swishing');
    el.style.removeProperty('filter');
    el.style.removeProperty('transform');
  }

  // Swish Pan lateral cinematográfico com curva ease-in-out (quártica) e motion blur horizontal proporcional à velocidade
  function runSwishPan(el, opts = {}) {
    if (!el || !el.isConnected) {
      if (typeof opts.onComplete === 'function') opts.onComplete();
      return;
    }
    cancelSwishPan(el);

    const {
      fromX = 0,
      toX = 0,
      duration = 440,
      peakBlur = 18,
      peakStretch = 0.055,
      channel = 'card',
      keepEndTransform = false,
      onComplete = null
    } = opts;

    if (prefersReducedMotion() || duration <= 0) {
      el.classList.remove('is-swishing');
      el.style.removeProperty('filter');
      if (keepEndTransform) {
        el.style.setProperty('transform', `translate3d(${toX}px, 0, 0)`, 'important');
      } else {
        el.style.removeProperty('transform');
      }
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    const { filterId, feNode } = getSwishBlurNode(channel);
    const state = { cancelled: false, done: false, rafId: 0, fallbackTimer: 0 };
    activeSwishAnims.set(el, state);

    el.classList.add('is-swishing');
    el.style.setProperty('transform', `translate3d(${fromX}px, 0, 0)`, 'important');

    let startTime = null;

    const finish = () => {
      if (state.done || state.cancelled) return;
      state.done = true;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      if (state.fallbackTimer) clearTimeout(state.fallbackTimer);
      activeSwishAnims.delete(el);
      if (feNode) feNode.setAttribute('stdDeviation', '0 0');
      el.style.removeProperty('filter');
      if (keepEndTransform) {
        el.style.setProperty('transform', `translate3d(${toX}px, 0, 0)`, 'important');
        void el.offsetWidth;
        el.classList.remove('is-swishing');
      } else {
        // Confirma posição final com transition: none antes de liberar .is-swishing (evita replay de CSS transition se rAF pausou)
        el.style.removeProperty('transform');
        void el.offsetWidth;
        el.classList.remove('is-swishing');
      }
      if (typeof onComplete === 'function') onComplete();
    };

    const step = (now) => {
      if (state.cancelled || state.done || !el.isConnected) {
        finish();
        return;
      }
      if (startTime === null) startTime = now;
      const rawT = Math.max(0, Math.min(1, (now - startTime) / duration));
      // Ease-in-out quártico suave (acelera organicamente, swish veloz no meio, freia macio no pouso)
      const eased = rawT < 0.5
        ? 8 * rawT * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 4) / 2;
      // Derivada normalizada [0..1] da curva ease-in-out: 0 nas pontas, pico 1.0 exatamente no meio (rawT = 0.5)
      const velNorm = rawT < 0.5
        ? 8 * rawT * rawT * rawT
        : 8 * Math.pow(1 - rawT, 3);

      const curX = fromX + (toX - fromX) * eased;
      const sx = 1 + peakStretch * velNorm;
      const sy = 1 - peakStretch * 0.34 * velNorm;
      const blurX = peakBlur * velNorm;

      el.style.setProperty('transform', `translate3d(${curX.toFixed(2)}px, 0, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`, 'important');

      if (feNode && blurX > 0.35) {
        feNode.setAttribute('stdDeviation', `${blurX.toFixed(2)} 0`);
        const ref = `url(#${filterId})`;
        if (el.style.filter !== ref) el.style.setProperty('filter', ref, 'important');
      } else {
        if (feNode) feNode.setAttribute('stdDeviation', '0 0');
        if (el.style.filter) el.style.removeProperty('filter');
      }

      if (rawT >= 1) {
        finish();
      } else {
        state.rafId = requestAnimationFrame(step);
      }
    };

    state.rafId = requestAnimationFrame(step);
    // Fallback de segurança caso a aba esteja em segundo plano com rAF suspenso
    state.fallbackTimer = setTimeout(finish, duration + 95);
  }

  function applyRxRailLiquidGlass(rail) {
    if (!rail || !rail.isConnected) return;
    const glass = window.LiquidGlass;
    if (!glass || !window.CSSScopeRule) return;
    Object.assign(rail.dataset, {
      glass: 'clear',
      glassMode: 'backdrop',
      glassAppearance: 'dark',
      glassBezel: '14',
      glassRefraction: '20',
      glassDispersion: '0.32',
      glassMagnify: '1.06',
      glassInteractive: ''
    });
    try {
      glass.apply(rail);
      const prefs = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
      prefs.addEventListener('change', () => {
        if (rail.isConnected) glass.refresh(rail);
      });
    } catch (_) {
      rail.classList.remove('lg-ready');
      rail.querySelector('.lg-layers')?.remove();
    }
  }

  function positionRxReopenTab(tab, modalEl) {
    if (!tab) return;
    const vh = window.innerHeight || 768;
    const tabH = tab.offsetHeight || 152;
    let top = Math.round((vh - tabH) / 2);
    if (modalEl && modalEl.isConnected && typeof modalEl.getBoundingClientRect === 'function') {
      const mr = getRectInTopViewport(modalEl);
      if (mr.width >= 360 && mr.height >= 240) {
        top = Math.round(mr.top + (mr.height - tabH) / 2);
      }
    }
    const clampedTop = Math.max(24, Math.min(vh - tabH - 24, top));
    tab.style.top = `${clampedTop}px`;
  }

  function destroyReopenTabNode(tab) {
    if (!tab) return;
    cancelSwishPan(tab);
    if (window.LiquidGlass && tab.classList.contains('lg-ready')) {
      try { window.LiquidGlass.destroy(tab); } catch (_) {}
    }
    if (tab.isConnected) tab.remove();
  }

  function removeRxReopenTab(opts = {}) {
    if (rxReopenShowTimer) {
      clearTimeout(rxReopenShowTimer);
      rxReopenShowTimer = null;
    }
    if (rxReopenResizeHandler) {
      window.removeEventListener('resize', rxReopenResizeHandler);
      rxReopenResizeHandler = null;
    }
    const tab = document.getElementById('prescript-ids-rx-reopen');
    if (!tab) return;
    if (opts.immediate || prefersReducedMotion()) {
      destroyReopenTabNode(tab);
      return;
    }
    tab.classList.remove('is-entering');
    tab.classList.add('is-leaving');
    runSwishPan(tab, {
      fromX: 0,
      toX: 76,
      duration: 240,
      peakBlur: 11,
      peakStretch: 0.08,
      channel: 'rail',
      keepEndTransform: true,
      onComplete: () => destroyReopenTabNode(tab)
    });
  }

  function reopenFoundRxCard() {
    const saved = dismissedRxSearchState;
    dismissedRxSearchState = null;

    const launchCard = () => {
      if (saved && saved.modalEl && saved.modalEl.isConnected) {
        const validMatches = Array.isArray(saved.matches)
          ? saved.matches.filter((m) => !m.cardEl || m.cardEl.isConnected)
          : [];
        if (validMatches.length > 0) {
          const safeIdx = Math.max(0, Math.min(validMatches.length - 1, saved.currentIndex || 0));
          activeRxSearchState = { ...saved, matches: validMatches, currentIndex: safeIdx };
          scrollAndHighlightMatch(activeRxSearchState.matches[safeIdx]);
          renderFoundRxCard(activeRxSearchState);
          return;
        }
      }
      runCapsRxFinder({ manual: true });
    };

    const existingRail = document.getElementById('prescript-ids-rx-reopen');
    if (existingRail && !prefersReducedMotion()) {
      // Barra lateral desliza para fora em swish pan enquanto o card já inicia sua entrada sobreposta
      removeRxReopenTab({ immediate: false });
      setTimeout(() => {
        if (!document.getElementById('prescript-ids-rx-card')) launchCard();
      }, 75);
      return;
    }
    removeRxReopenTab({ immediate: true });
    launchCard();
  }

  function mountRxReopenTab(savedState) {
    removeRxReopenTab({ immediate: true });
    if (!document.body) return;
    const docs = collectAccessibleDocs(window.top);
    const currentHist = findTopmostHistoryModal(docs);
    if (!currentHist.modalEl && !currentHist.fallbackTimelineEl) return;

    const modalRef = (savedState && savedState.modalEl && savedState.modalEl.isConnected)
      ? savedState.modalEl
      : (currentHist.modalEl || currentHist.fallbackTimelineEl);
    const matchesCount = Array.isArray(savedState?.matches) ? savedState.matches.length : 0;
    const activeMatch = matchesCount > 0
      ? savedState.matches[Math.max(0, Math.min(matchesCount - 1, savedState.currentIndex || 0))]
      : null;
    const medsCount = activeMatch?.medLines?.length || 0;

    const tab = document.createElement('button');
    tab.id = 'prescript-ids-rx-reopen';
    tab.type = 'button';
    tab.className = prefersReducedMotion()
      ? 'prescript-ids-rx-reopen'
      : 'prescript-ids-rx-reopen is-entering';
    const titleDesc = medsCount > 0
      ? `Reabrir painel Prescript — Última receita (${medsCount} ${medsCount === 1 ? 'medicação' : 'medicações'})`
      : 'Reabrir painel Prescript — Última receita do CAPS';
    tab.setAttribute('aria-label', titleDesc);
    tab.title = titleDesc;

    const logo = document.createElement('span');
    logo.className = 'pids-reopen-logo';
    logo.setAttribute('aria-hidden', 'true');
    logo.textContent = 'Px';

    const center = document.createElement('span');
    center.className = 'pids-reopen-center';
    center.setAttribute('aria-hidden', 'true');

    const chev = document.createElement('span');
    chev.className = 'pids-reopen-chevron';
    const chevSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevSvg.setAttribute('width', '12');
    chevSvg.setAttribute('height', '12');
    chevSvg.setAttribute('viewBox', '0 0 12 12');
    chevSvg.setAttribute('fill', 'none');
    const chevPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    chevPath.setAttribute('d', 'M7.5 2.5L4 6L7.5 9.5');
    chevPath.setAttribute('stroke', 'currentColor');
    chevPath.setAttribute('stroke-width', '1.8');
    chevPath.setAttribute('stroke-linecap', 'round');
    chevPath.setAttribute('stroke-linejoin', 'round');
    chevSvg.appendChild(chevPath);
    chev.appendChild(chevSvg);

    const handle = document.createElement('span');
    handle.className = 'pids-reopen-handle';

    center.appendChild(chev);
    center.appendChild(handle);

    const dot = document.createElement('span');
    dot.className = matchesCount > 0 ? 'pids-reopen-dot' : 'pids-reopen-dot is-warn';
    dot.setAttribute('aria-hidden', 'true');

    const tooltip = document.createElement('span');
    tooltip.className = 'pids-reopen-tooltip';
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.textContent = medsCount > 0
      ? `Reabrir · ${medsCount} ${medsCount === 1 ? 'medicação' : 'medicações'}`
      : 'Reabrir receita';

    tab.appendChild(logo);
    tab.appendChild(center);
    tab.appendChild(dot);
    tab.appendChild(tooltip);
    tab.addEventListener('click', reopenFoundRxCard);

    document.body.appendChild(tab);
    positionRxReopenTab(tab, modalRef);
    applyRxRailLiquidGlass(tab);

    if (!prefersReducedMotion()) {
      tab.classList.remove('is-entering');
      runSwishPan(tab, {
        fromX: 76,
        toX: 0,
        duration: 340,
        peakBlur: 11,
        peakStretch: 0.08,
        channel: 'rail',
        onComplete: () => {
          if (tab.isConnected && window.LiquidGlass && tab.classList.contains('lg-ready')) {
            try { window.LiquidGlass.refresh(tab); } catch (_) {}
          }
        }
      });
    }

    rxReopenResizeHandler = () => {
      if (!tab.isConnected) return;
      positionRxReopenTab(tab, modalRef);
      if (window.LiquidGlass && tab.classList.contains('lg-ready')) {
        try { window.LiquidGlass.refresh(tab); } catch (_) {}
      }
    };
    window.addEventListener('resize', rxReopenResizeHandler);
  }

  function finishActiveRxCardResize(card, { refreshGlass = false } = {}) {
    if (rxCardHeightTimer) {
      clearTimeout(rxCardHeightTimer);
      rxCardHeightTimer = null;
    }
    if (rxCardResizeCleanup) {
      const fn = rxCardResizeCleanup;
      rxCardResizeCleanup = null;
      fn();
    }
    const target = card || document.getElementById('prescript-ids-rx-card');
    if (!target) return;
    const slot = target.querySelector('.pids-rx-body-slot');
    if (slot) slot.style.height = '';
    target.classList.remove('is-resizing');
    if (refreshGlass && target.isConnected && window.LiquidGlass && target.classList.contains('lg-ready')) {
      try { window.LiquidGlass.refresh(target); } catch (_) {}
    }
  }

  function closeFoundRxCard(opts = {}) {
    const immediate = Boolean(opts && opts.immediate) || prefersReducedMotion();
    const showReopenTab = Boolean(opts && opts.showReopenTab);
    const old = document.getElementById('prescript-ids-rx-card');
    const prevState = activeRxSearchState;

    if (rxCardCloseTimer) {
      clearTimeout(rxCardCloseTimer);
      rxCardCloseTimer = null;
    }
    if (rxReopenShowTimer) {
      clearTimeout(rxReopenShowTimer);
      rxReopenShowTimer = null;
    }
    finishActiveRxCardResize(old, { refreshGlass: false });
    if (rxCardResizeHandler) {
      window.removeEventListener('resize', rxCardResizeHandler);
      rxCardResizeHandler = null;
    }
    clearHighlightedCard();
    activeRxSearchState = null;

    if (showReopenTab) {
      dismissedRxSearchState = prevState;
    } else {
      dismissedRxSearchState = null;
      removeRxReopenTab({ immediate: true });
    }

    const scheduleReopen = () => {
      if (!showReopenTab) return;
      if (immediate) {
        mountRxReopenTab(prevState);
      } else {
        rxReopenShowTimer = setTimeout(() => {
          rxReopenShowTimer = null;
          const currentCard = document.getElementById('prescript-ids-rx-card');
          if (!currentCard || currentCard.classList.contains('is-leaving')) {
            mountRxReopenTab(prevState);
          }
        }, 170);
      }
    };

    if (!old) {
      scheduleReopen();
      return;
    }

    const removeNow = () => {
      rxCardCloseTimer = null;
      cancelSwishPan(old);
      if (window.LiquidGlass && old.classList.contains('lg-ready')) {
        try { window.LiquidGlass.destroy(old); } catch (_) {}
      }
      if (old.isConnected) old.remove();
    };

    if (immediate) {
      removeNow();
      scheduleReopen();
      return;
    }

    const rect = old.getBoundingClientRect();
    const offscreenX = Math.max(380, Math.round((window.innerWidth || 1920) - rect.left + 44));
    old.classList.remove('is-entering', 'is-entered');
    old.classList.add('is-leaving');
    scheduleReopen();
    runSwishPan(old, {
      fromX: 0,
      toX: offscreenX,
      duration: 360,
      peakBlur: 18,
      peakStretch: 0.06,
      channel: 'card',
      keepEndTransform: true,
      onComplete: removeNow
    });
  }

  function scrollAndHighlightMatch(match) {
    clearHighlightedCard();
    if (!match) return;
    const target = match.cardEl || match.anchorEl;
    if (!target || !target.isConnected) return;

    highlightedCardEl = target;
    try {
      target.classList.add('prescript-ids-found-card');
      target.style.outline = '2px solid rgba(56, 189, 248, 0.85)';
      target.style.outlineOffset = '2px';
      target.style.boxShadow = '0 0 0 5px rgba(56, 189, 248, 0.18)';
      target.style.borderRadius = '8px';
      const scrollEl = match.anchorEl && match.anchorEl.isConnected ? match.anchorEl : target;
      scrollEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (_) {}
  }

  function formatPatientTitleCase(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    const lowerWords = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
    return clean
      .toLowerCase()
      .split(/\s+/)
      .map((w, i) => (i > 0 && lowerWords.has(w) ? w : (w.charAt(0).toUpperCase() + w.slice(1))))
      .join(' ');
  }

  function formatMedNameForDisplay(rawName) {
    const clean = String(rawName || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    // Só suaviza caixa-alta integral para Sentence/Title Case clínico legível (nunca altera o payload enviado)
    if (clean !== clean.toUpperCase()) return clean;
    const keepUpper = new Set(['IM', 'IV', 'EV', 'VO', 'SL', 'SC', 'UI', 'XR', 'SR', 'CR', 'LA', 'OD', 'LP', 'DR', 'HCL', 'B1', 'B6', 'B12', 'C', 'D', 'E', 'K']);
    const lowerWords = new Set(['de', 'da', 'do', 'dos', 'das', 'em', 'com', 'para', 'por', 'a', 'e', 'ou', 'ao', 'à', 'mg', 'mcg', 'ml', 'mg/ml', 'mcg/ml', 'mg/5ml', 'mg/2ml', 'g/2ml', 'g', 'cp', 'comp', 'gotas', 'gts', 'amp', 'frasco', 'noite', 'manhã', 'tarde', 'vez', 'vezes', 'veaz', 'semana', 'dia', 'mês', 'mes']);
    return clean
      .split(' ')
      .map((tok, i) => {
        const up = tok.toUpperCase();
        if (keepUpper.has(up)) return up;
        const low = tok.toLowerCase();
        if (lowerWords.has(low)) return i === 0 ? (low.charAt(0).toUpperCase() + low.slice(1)) : low;
        if (/^\d+(?:[.,]\d+)?(?:mg|mcg|ml|g|ui|%)$/i.test(low)) {
          return low.replace(/(mg|mcg|ml|g|ui|%)$/i, (u) => (u === 'ui' ? 'UI' : u === 'ml' ? 'mL' : u));
        }
        return low.charAt(0).toUpperCase() + low.slice(1);
      })
      .join(' ');
  }

  function applyRxCardLiquidGlass(card) {
    if (!card || !card.isConnected) return;
    const glass = window.LiquidGlass;
    if (!glass || !window.CSSScopeRule) return;
    Object.assign(card.dataset, {
      glass: 'clear',
      glassMode: 'backdrop',
      glassAppearance: 'dark',
      glassBezel: '22',
      glassRefraction: '28',
      glassDispersion: '0.34',
      glassMagnify: '1.03',
      glassInteractive: ''
    });
    try {
      glass.apply(card);
      const prefs = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
      prefs.addEventListener('change', () => {
        if (card.isConnected) glass.refresh(card);
      });
    } catch (_) {
      card.classList.remove('lg-ready');
      card.querySelector('.lg-layers')?.remove();
    }
  }

  function splitMedLineForDisplay(rawLine) {
    const clean = String(rawLine || '').trim();
    const schedMatch = clean.match(/\s+((?:0?\d|1\/2|1\/4|3\/4)\s*[-xX]\s*(?:0?\d|1\/2|1\/4|3\/4)\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4))(.*)$/);
    if (schedMatch && schedMatch.index > 2) {
      const namePart = clean.slice(0, schedMatch.index).trim();
      const schedPart = schedMatch[1].replace(/\s+/g, '');
      const extraPart = (schedMatch[2] || '').trim();
      return {
        name: formatMedNameForDisplay(extraPart ? `${namePart} ${extraPart}` : namePart),
        schedule: schedPart
      };
    }
    return { name: formatMedNameForDisplay(clean), schedule: '' };
  }

  let rxCardResizeHandler = null;

  function getRectInTopViewport(el) {
    const r = el.getBoundingClientRect();
    let left = r.left;
    let top = r.top;
    try {
      let win = el.ownerDocument?.defaultView;
      while (win && win !== window && win.frameElement) {
        const fr = win.frameElement.getBoundingClientRect();
        left += fr.left;
        top += fr.top;
        win = win.parent;
      }
    } catch (_) {}
    return { left, top, right: left + r.width, bottom: top + r.height, width: r.width, height: r.height };
  }

  function computeRxCardGutterPlacement(card, modalEl, targetHeightOverride) {
    const margin = 16;
    const vw = window.innerWidth || 1366;
    const vh = window.innerHeight || 768;

    if (modalEl && modalEl.isConnected && typeof modalEl.getBoundingClientRect === 'function') {
      const mr = getRectInTopViewport(modalEl);
      if (mr.width >= 360 && mr.height >= 240) {
        const gutterLeft = mr.right + 14;
        const gutterWidth = vw - gutterLeft - 14;
        if (gutterWidth >= 250) {
          const idealW = Math.round(Math.min(344, Math.max(250, gutterWidth - 24)));
          const measuredH = typeof targetHeightOverride === 'number' && targetHeightOverride > 0
            ? targetHeightOverride
            : (card.offsetHeight || card.getBoundingClientRect().height || 360);
          const left = Math.round(gutterLeft + (gutterWidth - idealW) / 2);
          const rawTop = mr.top + (mr.height - measuredH) / 2;
          const top = Math.round(Math.max(margin, Math.min(vh - measuredH - margin, rawTop)));
          return { placedInGutter: true, width: idealW, left, top };
        }
      }
    }

    return { placedInGutter: false, width: 324, right: 16, bottom: 58 };
  }

  function applyRxCardGutterPlacement(card, placement) {
    if (!card || !placement) return;
    if (placement.placedInGutter) {
      card.style.width = `${placement.width}px`;
      card.style.left = `${placement.left}px`;
      card.style.top = `${placement.top}px`;
      card.style.right = 'auto';
      card.style.bottom = 'auto';
      card.classList.add('is-gutter-docked');
    } else {
      card.style.width = `${placement.width}px`;
      card.style.left = 'auto';
      card.style.top = 'auto';
      card.style.right = `${placement.right}px`;
      card.style.bottom = `${placement.bottom}px`;
      card.classList.remove('is-gutter-docked');
    }
  }

  function positionRxCardInRightGutter(card, modalEl, targetHeightOverride) {
    if (!card) return null;
    // Primeiro ajusta largura se couber no gutter para que offsetHeight reflita quebras de linha reais
    const preliminary = computeRxCardGutterPlacement(card, modalEl, targetHeightOverride);
    if (preliminary.placedInGutter) {
      card.style.width = `${preliminary.width}px`;
    } else {
      card.style.width = `${preliminary.width}px`;
    }
    const placement = computeRxCardGutterPlacement(card, modalEl, targetHeightOverride);
    applyRxCardGutterPlacement(card, placement);
    return placement;
  }

  function enableRxCardHeaderDrag(card, handleEl) {
    if (!card || !handleEl) return;
    let drag = null;
    handleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      finishActiveRxCardResize(card, { refreshGlass: false });
      const r = card.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        ox: r.left,
        oy: r.top,
        moved: false
      };
      try { handleEl.setPointerCapture(e.pointerId); } catch (_) {}
    });
    handleEl.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      card.dataset.userDragged = '1';
      const vw = window.innerWidth || 1366;
      const vh = window.innerHeight || 768;
      const r = card.getBoundingClientRect();
      const nx = Math.max(8, Math.min(vw - r.width - 8, Math.round(drag.ox + dx)));
      const ny = Math.max(8, Math.min(vh - r.height - 8, Math.round(drag.oy + dy)));
      card.style.left = `${nx}px`;
      card.style.top = `${ny}px`;
      card.style.right = 'auto';
      card.style.bottom = 'auto';
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      try { handleEl.releasePointerCapture(drag.id); } catch (_) {}
      drag = null;
    };
    handleEl.addEventListener('pointerup', endDrag);
    handleEl.addEventListener('pointercancel', endDrag);
  }

  async function sendFoundCapsMatchToPrescript(searchState, match, triggerBtn) {
    if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
      showWidgetToast('Extensão atualizada! Aperte F5 nesta aba do IDS Saúde para reconectar.', 'warning');
      if (triggerBtn && triggerBtn.isConnected) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = 'Levar p/ Prescript';
      }
      return false;
    }
    const cidList = Array.isArray(match.cidCodes) && match.cidCodes.length > 0
      ? match.cidCodes
      : (match.cidCode ? [match.cidCode] : []);
    const payload = {
      patientName: searchState.patientName || '',
      patientFromModal: true,
      cns: searchState.cns || '',
      cidCode: cidList[0] || '',
      cidCodes: cidList,
      medsText: '',
      evolutionText: match.evolutionText || match.medLines.join('\n'),
      sourceScreen: 'ids_caps_rx_finder',
      medHintCount: match.medLines.length,
      autoFillPrescription: true
    };
    const res = await chrome.runtime.sendMessage({ type: 'SEND_IDS_TO_PRESCRIPT', payload }).catch(() => null);
    if (res && res.ok) {
      // Mantém o card aberto no Histórico após enviar, com feedback visual limpo no botão
      if (triggerBtn && triggerBtn.isConnected) {
        triggerBtn.classList.add('is-sent');
        triggerBtn.textContent = '✓ Levado ao Prescript';
        triggerBtn.disabled = false;
        setTimeout(() => {
          if (triggerBtn && triggerBtn.isConnected) {
            triggerBtn.classList.remove('is-sent');
            triggerBtn.textContent = 'Levar p/ Prescript';
          }
        }, 1800);
      }
      const medsWord = match.medLines.length === 1 ? 'medicação' : 'medicações';
      const msg = searchState.patientName
        ? `Levado para o Prescript: ${searchState.patientName} · ${match.medLines.length} ${medsWord}.`
        : `Prescrição levada para o Prescript (${match.medLines.length} ${medsWord}).`;
      showWidgetToast(msg, 'success');
      return true;
    } else {
      if (triggerBtn && triggerBtn.isConnected) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = 'Levar p/ Prescript';
      }
      showWidgetToast('Extensão desconectada — aperte F5 no IDS Saúde e no Prescript.', 'warning');
      return false;
    }
  }

  function buildRxCardBody(searchState, animateSwap) {
    const body = document.createElement('div');
    body.className = animateSwap ? 'pids-rx-body is-swapping' : 'pids-rx-body';

    if (searchState.patientName) {
      const patientBanner = document.createElement('div');
      patientBanner.className = 'pids-rx-patient';
      const pLbl = document.createElement('span');
      pLbl.className = 'pids-rx-patient-label';
      pLbl.textContent = 'Paciente';
      const pVal = document.createElement('span');
      pVal.className = 'pids-rx-patient-name';
      pVal.textContent = formatPatientTitleCase(searchState.patientName);
      pVal.title = searchState.patientName;
      patientBanner.appendChild(pLbl);
      patientBanner.appendChild(pVal);
      body.appendChild(patientBanner);
    }

    if (searchState.matches.length === 0) {
      const desc = document.createElement('p');
      desc.className = 'pids-rx-empty';
      desc.textContent = searchState.loadMoreBtn
        ? `Nenhuma evolução de médico do CAPS com prescrição foi encontrada nas ${searchState.totalAttendances || 25} FATs exibidas.`
        : 'Nenhuma evolução de médico do CAPS com medicação prescrita foi encontrada neste histórico.';
      body.appendChild(desc);

      const foot = document.createElement('div');
      foot.className = 'pids-rx-actions';
      if (searchState.loadMoreBtn && searchState.loadMoreBtn.isConnected) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'pids-rx-btn is-primary';
        moreBtn.textContent = 'Carregar mais 25 e buscar';
        moreBtn.addEventListener('click', () => {
          moreBtn.disabled = true;
          moreBtn.textContent = 'Carregando...';
          try { searchState.loadMoreBtn.click(); } catch (_) {}
          const prevCount = searchState.totalAttendances;
          let tries = 0;
          const poll = setInterval(() => {
            tries++;
            const next = scanHistoryModalForCapsPrescriptions(window.top);
            if ((next.totalAttendances > prevCount && tries >= 2) || tries >= 14) {
              clearInterval(poll);
              runCapsRxFinder({ manual: true });
            }
          }, 450);
        });
        foot.appendChild(moreBtn);
      }
      body.appendChild(foot);
      return {
        body,
        titleText: 'Sem receita neste lote',
        isWarn: true
      };
    }

    const idx = Math.max(0, Math.min(searchState.matches.length - 1, searchState.currentIndex || 0));
    searchState.currentIndex = idx;
    const match = searchState.matches[idx];
    const total = searchState.matches.length;
    const medsCount = match.medLines.length;

    const titleText = idx === 0
      ? 'Última receita'
      : `Receita anterior (${idx + 1}/${total})`;

    // Bloco de metadados do atendimento encontrado
    const metaRow = document.createElement('div');
    metaRow.className = 'pids-rx-meta';

    const docSpan = document.createElement('span');
    docSpan.className = 'pids-rx-doc';
    docSpan.textContent = match.doctor.short;
    docSpan.title = match.rawDoctorName || match.doctor.full;
    metaRow.appendChild(docSpan);

    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'pids-rx-chips';

    if (match.dateLabel) {
      const dateChip = document.createElement('span');
      dateChip.className = 'pids-rx-chip';
      dateChip.textContent = match.dateLabel;
      chipsWrap.appendChild(dateChip);
    }
    const cidList = Array.isArray(match.cidCodes) && match.cidCodes.length > 0
      ? match.cidCodes
      : (match.cidCode ? [match.cidCode] : []);
    for (const cid of cidList) {
      const cidChip = document.createElement('span');
      cidChip.className = 'pids-rx-chip is-cid';
      cidChip.textContent = `CID ${cid}`;
      chipsWrap.appendChild(cidChip);
    }
    const countChip = document.createElement('span');
    countChip.className = 'pids-rx-chip is-count';
    countChip.textContent = `${medsCount} ${medsCount === 1 ? 'medicação' : 'medicações'}`;
    chipsWrap.appendChild(countChip);

    metaRow.appendChild(chipsWrap);
    body.appendChild(metaRow);

    // Lista formatada de medicações (nome + nota discreta se corrigida pelo banco + chip de posologia à direita)
    const list = document.createElement('ul');
    list.className = 'pids-rx-meds';
    const corrMap = (match.corrections && typeof match.corrections === 'object') ? match.corrections : {};
    for (let i = 0; i < match.medLines.length; i++) {
      const line = match.medLines[i];
      const li = document.createElement('li');
      li.className = 'pids-rx-med-item';
      li.style.setProperty('--item-delay', `${Math.min(i, 6) * 32}ms`);
      const parts = splitMedLineForDisplay(line);
      const corrInfo = corrMap[stripAccentsUpper(line)] || null;

      if (corrInfo && corrInfo.fromName) {
        const nameCol = document.createElement('div');
        nameCol.className = 'pids-rx-med-col';
        const nameEl = document.createElement('span');
        nameEl.className = 'pids-rx-med-name';
        nameEl.textContent = parts.name;
        const noteEl = document.createElement('span');
        noteEl.className = 'pids-rx-med-corrected';
        const origLabel = formatMedNameForDisplay(corrInfo.fromName);
        noteEl.textContent = `✦ Corrigido de "${origLabel}"`;
        noteEl.title = `Corrigido automaticamente pelo banco de medicamentos do Prescript (original: ${corrInfo.fromName})`;
        nameCol.appendChild(nameEl);
        nameCol.appendChild(noteEl);
        li.appendChild(nameCol);
      } else {
        const nameEl = document.createElement('span');
        nameEl.className = 'pids-rx-med-name';
        nameEl.textContent = parts.name;
        li.appendChild(nameEl);
      }

      if (parts.schedule) {
        const schedEl = document.createElement('span');
        schedEl.className = 'pids-rx-med-sched';
        schedEl.textContent = parts.schedule;
        li.appendChild(schedEl);
      }
      list.appendChild(li);
    }
    body.appendChild(list);

    // Botão principal + navegação entre receitas
    const foot = document.createElement('div');
    foot.className = 'pids-rx-actions';

    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'pids-rx-btn is-primary';
    sendBtn.textContent = 'Levar p/ Prescript';
    sendBtn.addEventListener('click', () => {
      sendBtn.disabled = true;
      sendBtn.classList.remove('is-sent');
      sendBtn.textContent = 'Enviando...';
      sendFoundCapsMatchToPrescript(searchState, match, sendBtn);
    });
    foot.appendChild(sendBtn);

    if (total > 1) {
      const navRow = document.createElement('div');
      navRow.className = 'pids-rx-nav';

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'pids-rx-nav-btn';
      prevBtn.textContent = '‹ Mais recente';
      prevBtn.disabled = idx === 0;
      prevBtn.addEventListener('click', () => {
        if (idx <= 0) return;
        searchState.currentIndex = idx - 1;
        scrollAndHighlightMatch(searchState.matches[searchState.currentIndex]);
        renderFoundRxCard(searchState);
      });

      const counter = document.createElement('span');
      counter.className = 'pids-rx-nav-count';
      counter.textContent = `${idx + 1} / ${total}`;

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'pids-rx-nav-btn';
      nextBtn.textContent = 'Anterior ›';
      nextBtn.disabled = idx >= total - 1;
      nextBtn.addEventListener('click', () => {
        if (idx >= total - 1) return;
        searchState.currentIndex = idx + 1;
        scrollAndHighlightMatch(searchState.matches[searchState.currentIndex]);
        renderFoundRxCard(searchState);
      });

      navRow.appendChild(prevBtn);
      navRow.appendChild(counter);
      navRow.appendChild(nextBtn);
      foot.appendChild(navRow);
    }

    body.appendChild(foot);
    return { body, titleText, isWarn: false };
  }

  function renderFoundRxCard(searchState) {
    dismissedRxSearchState = null;
    const staleRail = document.getElementById('prescript-ids-rx-reopen');
    if (staleRail && !staleRail.classList.contains('is-leaving')) {
      removeRxReopenTab({ immediate: true });
    }
    const reduced = prefersReducedMotion();
    const existing = document.getElementById('prescript-ids-rx-card');

    // Se o card já existe no DOM, atualiza in-place com morph suave (ease) de altura e recentralização
    if (existing && existing.isConnected) {
      if (existing.classList.contains('is-leaving') || rxCardCloseTimer) {
        cancelSwishPan(existing);
        if (rxCardCloseTimer) {
          clearTimeout(rxCardCloseTimer);
          rxCardCloseTimer = null;
        }
        existing.classList.remove('is-leaving');
        existing.classList.add('is-entered');
      }

      const bodySlot = existing.querySelector('.pids-rx-body-slot');
      const titleEl = existing.querySelector('.pids-rx-title');
      const dot = existing.querySelector('.pids-rx-dot');
      const kbdEl = existing.querySelector('.pids-rx-kbd');

      if (bodySlot && titleEl && dot) {
        // Captura a altura visual atual do slot (inclusive se interrompido no meio de um morph anterior)
        const prevSlotHeight = Math.round(bodySlot.getBoundingClientRect().height || bodySlot.offsetHeight);
        finishActiveRxCardResize(existing, { refreshGlass: false });

        const built = buildRxCardBody(searchState, !reduced);
        titleEl.textContent = built.titleText;
        dot.classList.toggle('is-warn', built.isWarn);
        if (kbdEl) kbdEl.textContent = `Alt + ${idsShortcutKey.toUpperCase()}`;

        bodySlot.style.height = '';
        bodySlot.replaceChildren(built.body);

        const nextSlotHeight = Math.round(bodySlot.offsetHeight || bodySlot.scrollHeight);
        const nextCardHeight = Math.round(existing.offsetHeight);
        const manualDragged = existing.dataset.userDragged === '1';

        if (reduced) {
          if (!manualDragged) {
            positionRxCardInRightGutter(existing, searchState.modalEl, nextCardHeight);
          }
          if (window.LiquidGlass && existing.classList.contains('lg-ready')) {
            try { window.LiquidGlass.refresh(existing); } catch (_) {}
          }
          return;
        }

        const nextPlacement = !manualDragged
          ? computeRxCardGutterPlacement(existing, searchState.modalEl, nextCardHeight)
          : null;
        const heightDelta = Math.abs(nextSlotHeight - prevSlotHeight);

        if (heightDelta >= 2) {
          // Trava altura anterior do slot, força reflow e anima suavemente até a nova altura
          bodySlot.style.height = `${prevSlotHeight}px`;
          void bodySlot.offsetHeight;
          existing.classList.add('is-resizing');

          const onEnd = (ev) => {
            if (ev.target !== bodySlot || ev.propertyName !== 'height') return;
            finishActiveRxCardResize(existing, { refreshGlass: true });
          };
          bodySlot.addEventListener('transitionend', onEnd);
          rxCardResizeCleanup = () => bodySlot.removeEventListener('transitionend', onEnd);

          bodySlot.style.height = `${nextSlotHeight}px`;
          if (nextPlacement) {
            applyRxCardGutterPlacement(existing, nextPlacement);
          }

          rxCardHeightTimer = setTimeout(() => {
            finishActiveRxCardResize(existing, { refreshGlass: true });
          }, 410);
        } else {
          if (nextPlacement) {
            existing.classList.add('is-resizing');
            applyRxCardGutterPlacement(existing, nextPlacement);
            rxCardHeightTimer = setTimeout(() => {
              finishActiveRxCardResize(existing, { refreshGlass: true });
            }, 380);
          }
        }
        return;
      }

      // Fallback defensivo caso estrutura interna inesperada
      closeFoundRxCard({ immediate: true });
    }

    if (rxCardResizeHandler) {
      window.removeEventListener('resize', rxCardResizeHandler);
      rxCardResizeHandler = null;
    }

    const card = document.createElement('section');
    card.id = 'prescript-ids-rx-card';
    card.className = reduced
      ? 'prescript-ids-rx-card is-entered'
      : 'prescript-ids-rx-card is-entering';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Painel Prescript — Última prescrição médica do CAPS');

    // Cabeçalho institucional limpo (arrastável)
    const head = document.createElement('div');
    head.className = 'pids-rx-head';

    const brandWrap = document.createElement('div');
    brandWrap.className = 'pids-rx-brand';

    const logoBadge = document.createElement('span');
    logoBadge.className = 'pids-rx-logo';
    logoBadge.textContent = 'Px';

    const headText = document.createElement('div');
    headText.className = 'pids-rx-head-text';

    const kicker = document.createElement('span');
    kicker.className = 'pids-rx-kicker';
    kicker.textContent = 'PRESCRIPT · PONTE CAPS';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pids-rx-title-wrap';
    titleWrap.setAttribute('role', 'status');
    titleWrap.setAttribute('aria-atomic', 'true');

    const dot = document.createElement('span');
    dot.className = 'pids-rx-dot';
    dot.setAttribute('aria-hidden', 'true');

    const titleEl = document.createElement('strong');
    titleEl.className = 'pids-rx-title';

    titleWrap.appendChild(dot);
    titleWrap.appendChild(titleEl);
    headText.appendChild(kicker);
    headText.appendChild(titleWrap);
    brandWrap.appendChild(logoBadge);
    brandWrap.appendChild(headText);

    // Botão discreto de re-escanear ao lado do fechar (substitui a barra removida sem poluir)
    const headActions = document.createElement('div');
    headActions.className = 'pids-rx-head-actions';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'pids-rx-close';
    refreshBtn.setAttribute('aria-label', 'Buscar novamente no histórico');
    refreshBtn.title = 'Buscar novamente no histórico';
    refreshBtn.textContent = '↻';
    refreshBtn.addEventListener('click', () => runCapsRxFinder({ manual: true }));

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pids-rx-close';
    closeBtn.setAttribute('aria-label', 'Fechar painel');
    closeBtn.title = 'Recolher para a barra lateral';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => closeFoundRxCard({ showReopenTab: true }));

    headActions.appendChild(refreshBtn);
    headActions.appendChild(closeBtn);
    head.appendChild(brandWrap);
    head.appendChild(headActions);
    card.appendChild(head);

    const bodySlot = document.createElement('div');
    bodySlot.className = 'pids-rx-body-slot';
    const built = buildRxCardBody(searchState, false);
    titleEl.textContent = built.titleText;
    dot.classList.toggle('is-warn', built.isWarn);
    bodySlot.appendChild(built.body);
    card.appendChild(bodySlot);

    const hintFoot = document.createElement('div');
    hintFoot.className = 'pids-rx-footnote';
    const kbdEl = document.createElement('kbd');
    kbdEl.className = 'pids-rx-kbd';
    kbdEl.textContent = `Alt + ${idsShortcutKey.toUpperCase()}`;
    const hintTxt = document.createElement('span');
    hintTxt.textContent = ' alterna rapidamente com o Prescript';
    hintFoot.appendChild(kbdEl);
    hintFoot.appendChild(hintTxt);
    card.appendChild(hintFoot);

    document.body.appendChild(card);
    enableRxCardHeaderDrag(card, head);
    positionRxCardInRightGutter(card, searchState.modalEl);

    // Aplica lente cristalina Liquid Glass (usa offsetWidth/offsetHeight — exato mesmo em scale inicial)
    applyRxCardLiquidGlass(card);

    if (!reduced) {
      // Swish pan lateral suave (ease-in-out) com desfoque de movimento horizontal SVG (stdDeviation="blurX 0")
      const finalLeft = parseFloat(card.style.left);
      const offscreenX = Number.isFinite(finalLeft)
        ? Math.max(380, Math.round((window.innerWidth || 1920) - finalLeft + 44))
        : 400;
      card.classList.remove('is-entering');
      card.classList.add('is-entered');
      runSwishPan(card, {
        fromX: offscreenX,
        toX: 0,
        duration: 460,
        peakBlur: 18,
        peakStretch: 0.06,
        channel: 'card',
        onComplete: () => {
          if (card.isConnected && window.LiquidGlass && card.classList.contains('lg-ready')) {
            try { window.LiquidGlass.refresh(card); } catch (_) {}
          }
        }
      });
    }

    rxCardResizeHandler = () => {
      if (!card.isConnected) return;
      const modalRef = (activeRxSearchState && activeRxSearchState.modalEl) || searchState.modalEl;
      if (card.dataset.userDragged !== '1') {
        positionRxCardInRightGutter(card, modalRef);
      }
      if (window.LiquidGlass && card.classList.contains('lg-ready')) {
        try { window.LiquidGlass.refresh(card); } catch (_) {}
      }
    };
    window.addEventListener('resize', rxCardResizeHandler);
  }

  function runCapsRxFinder(opts = {}) {
    const manual = Boolean(opts.manual);
    const res = scanHistoryModalForCapsPrescriptions(window.top);

    if (!res.modalOpen) {
      if (manual) {
        showWidgetToast('Abra o Histórico de Atendimentos de um paciente para buscar a última receita do CAPS.', 'info');
      }
      return res;
    }

    if (res.matches.length === 0) {
      if (manual || res.loadMoreBtn) {
        activeRxSearchState = { ...res, currentIndex: 0 };
        renderFoundRxCard(activeRxSearchState);
      }
      return res;
    }

    activeRxSearchState = { ...res, currentIndex: 0 };
    scrollAndHighlightMatch(res.matches[0]);
    renderFoundRxCard(activeRxSearchState);
    return res;
  }

  function startHistoryAutoWatcher() {
    if (typeof MutationObserver === 'undefined' || !document.body) return;
    let visibilityTimer = null;
    let scanTimer = null;

    const syncHistoryVisibilityAndScan = () => {
      const docs = collectAccessibleDocs(window.top);
      const { modalEl, fallbackTimelineEl } = findTopmostHistoryModal(docs);
      const isOpen = Boolean(modalEl || fallbackTimelineEl);

      setExtensionUiVisibleForHistory(isOpen);

      if (!isOpen) {
        clearTimeout(scanTimer);
        scanTimer = null;
        if (lastAutoScannedKey) lastAutoScannedKey = '';
        return;
      }

      if (!autoFindRxEnabled) return;

      clearTimeout(scanTimer);
      scanTimer = setTimeout(() => {
        const freshDocs = collectAccessibleDocs(window.top);
        const fresh = findTopmostHistoryModal(freshDocs);
        if (!fresh.modalEl && !fresh.fallbackTimelineEl) {
          setExtensionUiVisibleForHistory(false);
          return;
        }
        const scope = fresh.modalEl || fresh.fallbackTimelineEl;
        const meta = fresh.modalEl
          ? extractPatientFromScope(fresh.modalEl, { allowHiddenFallback: true, preferUncoveredOnly: false, allowSpatial: false, skipSecondarySpatial: true })
          : { patientName: '' };
        const txt = String(scope.textContent || '');
        const profCount = countAttendanceProfOccurrences(txt);
        if (profCount === 0 || txt.length < 120) return;

        const scanKey = `${meta.patientName || 'anon'}|${profCount}`;
        if (scanKey === lastAutoScannedKey) return;
        lastAutoScannedKey = scanKey;

        runCapsRxFinder({ manual: false });
      }, 320);
    };

    const obs = new MutationObserver((mutations) => {
      let hasExternalMutation = false;
      for (let i = 0; i < mutations.length; i++) {
        const t = mutations[i].target;
        if (t && t.nodeType === 1 && isInsideOwnWidget(t)) continue;
        hasExternalMutation = true;
        break;
      }
      if (!hasExternalMutation) return;
      clearTimeout(visibilityTimer);
      visibilityTimer = setTimeout(syncHistoryVisibilityAndScan, 200);
    });

    obs.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class']
    });
    syncHistoryVisibilityAndScan();
  }

  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage?.addListener((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'PRESCRIPT_EXPORT_UPDATED') {
        currentExport = msg.payload || null;
        updatePasteButtonUI();
      } else if (msg.type === 'IDS_AUTOFIND_RX_UPDATED' && typeof msg.enabled === 'boolean') {
        autoFindRxEnabled = msg.enabled;
      } else if (msg.type === 'IDS_MED_CATALOG_UPDATED' && Array.isArray(msg.bases)) {
        window.PrescriptMedAutocorrect?.mergeCatalogBases?.(msg.bases);
      }
    });

    const syncMedCatalogFromBackground = () => {
      chrome.runtime.sendMessage({ type: 'GET_MED_CATALOG' })
        .then((res) => {
          if (res && res.ok && Array.isArray(res.bases) && res.bases.length > 0) {
            window.PrescriptMedAutocorrect?.mergeCatalogBases?.(res.bases);
          }
        })
        .catch(() => {});
    };

    const refreshExportState = () => {
      chrome.runtime.sendMessage({ type: 'GET_PRESCRIPT_EXPORT' })
        .then((res) => {
          currentExport = res?.payload || null;
          updatePasteButtonUI();
        })
        .catch(() => {});
    };

    // Remove qualquer dock legado e inicia apenas o observador do Histórico (card azul único)
    const oldDock = document.getElementById('prescript-ids-dock');
    if (oldDock) oldDock.remove();
    syncMedCatalogFromBackground();
    refreshExportState();
    startHistoryAutoWatcher();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshExportState();
    });
  }
})();
