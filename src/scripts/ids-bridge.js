/* ============================================================================
   PRESCRIPT — PONTE INTELIGENTE IDS SAÚDE + FLUXO REVERSO + TELA DIVIDIDA
   - Parser de evolução completa do IDS Saúde -> Nome/CNS/CID + medicações limpas
   - Atalho Alt+S para alternar rapidamente entre Prescript e IDS Saúde na aba ao lado
   - Cópia automática pós-impressão / LME (opcional, ativada por padrão)
   - Protocolo seguro window.postMessage <-> Extensão Chrome/Edge (Manifest V3)
   - Ergonomia automática de Tela Dividida (680px–1160px) para uso lado a lado
   ============================================================================ */
(() => {
  'use strict';

  const CHANNEL = 'prescript-ids-bridge-v1';
  const DEFAULT_IDS_URL = 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll';
  const LS_IDS_URL = 'prescript_ids_saude_url_v1';
  const LS_AUTO_COPY = 'prescript_ids_autocopy_print_v1';
  const LS_AUTO_FIND_RX = 'prescript_ids_autofind_rx_v1';
  const LS_IDS_SHORTCUT = 'prescript_ids_shortcut_key_v1';
  const DEFAULT_IDS_SHORTCUT = 'S';

  let extensionConnected = false;
  let extensionVersion = '';
  let lastExportPayload = null;
  let pendingInboundPayload = null;
  const handledRequestIds = new Set();
  let idsWindowRef = null;
  let splitViewPreviewOpen = false;
  let splitAutoCollapsed = false;
  let manualSplitActive = false;
  let pendingSplitAckTimer = null;
  let pendingTabAckTimer = null;

  function isVersionAtLeast(ver, minVer) {
    const a = String(ver || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    const b = String(minVer || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((a[i] || 0) > (b[i] || 0)) return true;
      if ((a[i] || 0) < (b[i] || 0)) return false;
    }
    return true;
  }

  function removeAccents(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function getIdsUrl() {
    try {
      const saved = (localStorage.getItem(LS_IDS_URL) || '').trim();
      if (saved && /^https?:\/\//i.test(saved)) return saved;
    } catch (_) {}
    return DEFAULT_IDS_URL;
  }

  function setIdsUrl(url) {
    const clean = String(url || '').trim();
    if (!clean) {
      try { localStorage.removeItem(LS_IDS_URL); } catch (_) {}
      return DEFAULT_IDS_URL;
    }
    if (!/^https?:\/\//i.test(clean)) return getIdsUrl();
    try { localStorage.setItem(LS_IDS_URL, clean); } catch (_) {}
    return clean;
  }

  function normalizeShortcutKey(raw) {
    const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
    if (!clean || clean === 'L') return DEFAULT_IDS_SHORTCUT; // Alt+L reservado ao bloqueio LGPD
    return clean;
  }

  function getIdsShortcutKey() {
    try {
      const fromCfg = window.App?.config?.shortcutIds;
      if (fromCfg) return normalizeShortcutKey(fromCfg);
    } catch (_) {}
    try {
      const saved = localStorage.getItem(LS_IDS_SHORTCUT);
      if (saved) return normalizeShortcutKey(saved);
    } catch (_) {}
    return DEFAULT_IDS_SHORTCUT;
  }

  function syncIdsShortcutUI(keyOverride) {
    const key = normalizeShortcutKey(keyOverride || getIdsShortcutKey());
    const btn = document.getElementById('nav-item-ids-split');
    if (btn) {
      btn.setAttribute('aria-keyshortcuts', `Alt+${key.toLowerCase()}`);
      btn.title = `Abrir IDS Saúde na aba ao lado no topo (Alt+${key})`;
      const kbd = btn.querySelector('.sidebar-nav-badge');
      if (kbd) kbd.textContent = `Alt ${key}`;
    }
    const openBtnSpan = typeof document.querySelector === 'function'
      ? document.querySelector('#sp-btn-open-ids-now span')
      : null;
    if (openBtnSpan) openBtnSpan.textContent = `Abrir IDS (Alt+${key})`;
    return key;
  }

  function setIdsShortcutKey(rawKey) {
    const key = normalizeShortcutKey(rawKey);
    try { localStorage.setItem(LS_IDS_SHORTCUT, key); } catch (_) {}
    try {
      if (window.App && window.App.config) window.App.config.shortcutIds = key;
    } catch (_) {}
    syncIdsShortcutUI(key);
    broadcastToExtension('PRESCRIPT_IDS_SHORTCUT_SYNC', { key });
    window.dispatchEvent(new CustomEvent('prescript:ids-shortcut-change', { detail: { key } }));
    return key;
  }

  function isPrescriptLoggedIn() {
    try {
      if (document.getElementById('boot')) return false;
      if (document.body?.classList?.contains('logged-in')) return true;
      const appEl = document.getElementById('app-interface');
      if (appEl && !appEl.classList.contains('hidden')) return true;
      if (window.App && window.App.isLoggedIn === true) return true;
    } catch (_) {}
    return false;
  }

  function isAutoCopyEnabled() {
    try {
      const raw = localStorage.getItem(LS_AUTO_COPY);
      if (raw === null) return true; // Ativado por padrão para acelerar o fluxo Prescript -> IDS Saúde
      return raw !== 'false' && raw !== '0';
    } catch (_) {
      return true;
    }
  }

  function setAutoCopyEnabled(enabled) {
    try { localStorage.setItem(LS_AUTO_COPY, enabled ? 'true' : 'false'); } catch (_) {}
  }

  function isAutoFindRxEnabled() {
    try {
      const raw = localStorage.getItem(LS_AUTO_FIND_RX);
      if (raw === null) return true;
      return raw !== 'false' && raw !== '0';
    } catch (_) {
      return true;
    }
  }

  function setAutoFindRxEnabled(enabled) {
    const val = enabled !== false;
    try { localStorage.setItem(LS_AUTO_FIND_RX, val ? 'true' : 'false'); } catch (_) {}
    broadcastToExtension('PRESCRIPT_IDS_AUTOFIND_SYNC', { enabled: val });
    return val;
  }

  /* ──────────────────────────────────────────────────────────────────────────
     1. FLUXO REVERSO INTELIGENTE: EXTRAÇÃO DE EVOLUÇÃO COMPLETA DO IDS SAÚDE
     Separa metadados (paciente, CNS, CID) + apenas linhas de medicação,
     ignorando narrativa de evolução, exame psíquico, datas e assinaturas.
     ────────────────────────────────────────────────────────────────────────── */

  const PROSE_NOISE_RE = /^(?:(?:data|hora|atendimento|evolu[cç][aã]o|queixa|hma|hmp|exame\s+ps[ií]quico|exame\s+f[ií]sico|estado\s+mental|impress[aã]o|hip[oó]tese|diagn[oó]stico|conduta|plano|retorno|observa[cç][oõ]es?|encaminhamento|profissional|m[eé]dico|unidade|estabelecimento|cnes|prontu[aá]rio|cpf|rg|data\s+de\s+nasc|nascimento|idade|sexo|m[aã]e|endere[cç]o|telefone|fone|cid(?:-?10)?|sd|hd|cd|solicito|introduzo|mantenho|insisto|oriento|realizada|paciente|nome(?:\s+completo)?|usu[aá]ri[oa]|assinatura|carimbo|crm)\b|\[?\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s+[àa]s?\s+\d{2}:\d{2})?\]?$)/i;

  const LAB_RESULT_LINE_RE = /(?:^|[\s(\/])(?:hb|ht|hgb|hct|leuco(?:citos)?|plaq(?:uetas)?|tgo|tgp|ast|alt|ggt|tsh|t3|t4|t4l|na|k|calcio|c[aá]lcio|ureia|ur[eé]ia|creat(?:inina)?|glic(?:emia)?|hba1c|colest|hdl|ldl|trig|pcr|vhs|vit\.?\s*(?:d|b12))\s*[:=]\s*\d/i;

  const CLINICAL_NARRATIVE_RE = /\b(?:comparece|relata|refere|nega\s+(?:idea[cç][aã]o|alucina|del[ií]rio|queixa|intercorr|uso\s+de)|consciente|orientad[oa]|alopsiquic|autopsiquic|eut[ií]mic|normot[ií]mic|discurso\s+coerente|pensamento\s+l[oó]gico|cr[ií]tica\s+preservada|boa\s+ades[aã]o|sem\s+altera[cç][oõ]es|sem\s+intercorr[eê]ncias|solicita\s+renova[cç][aã]o|renova[cç][aã]o\s+(?:de\s+)?receita|forne[cç]o\b|mant[eé]m\s+estabilidade|est[aá]vel\s+clinicamente|retorno\s+em\s+\d+|agendad[oa]\s+para|fornecid[oa]\s+receita|emitid[oa]\s+lme|encaminhad[oa]\s+para|alta\s+ambulatorial|acompanhad[oa]\s+pela|presen[cç]a\s+de\s+familiar|sem\s+queixas\s+informadas|vem\s+[aà]\s+consulta|resultado\s+de\s+exames|aderir\s+ao\s+tratamento|n[aã]o\s+iniciou\s+o\s+uso|reposi[cç][aã]o)\b/i;

  const CONCENTRATION_RE = /\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG\/24H|MCG\/H|MG|MCG|µG|UG|G|UI|%|ML)\b/i;
  const POSOLOGY_RE = /(?:\b\d{1,2}\s*[-/xX]\s*\d{1,2}\s*[-/xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b|\b(?:0?[1-9]|1\/2|1\/4|3\/4)\s+(?:0?[0-9]|1\/2|1\/4|3\/4)\s+(?:0?[0-9]|1\/2|1\/4|3\/4)\b|\b(?:tomar|usar|aplicar|administrar|comp(?:rimido)?s?|c[aá]ps(?:ula)?s?|cp\b|gotas?|gts\b|amp(?:ola)?s?|frasco|manh[ãa]|tarde|noite|ao\s+deitar|ao\s+dormir|12\/12|8\/8|6\/6|24\/24|a\s+cada\s+\d+|de\s+\d+\/\d+|dias?\s+im|intramuscular|via\s+oral|uso\s+cont[ií]nuo|s\.?o\.?s\.?|se\s+necess[aá]rio|\d+\s*(?:x|ve(?:z|zes|az))\s*(?:ao|por)\s*(?:dia|semana|m[eê]s)|ao\s+dia|por\s+semana|semanal(?:mente)?|diariamente)\b)/i;

  function normalizeGluedFractions(str) {
    return String(str || '')
      .replace(/(^|[\s\-xX])0(1\/2|1\/4|3\/4)(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2')
      .replace(/(^|[\s\-xX])([1-4])1\/2(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2,5')
      .replace(/(^|[\s\-xX])([1-4])1\/4(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2,25')
      .replace(/(^|[\s\-xX])([1-4])3\/4(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2,75');
  }

  function collectPrescriptMedBaseCatalog() {
    const bases = new Set();
    const tailRe = /\s+(?:\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:(?:MG|MCG|µG|UG|G|UI|U|MEQ|MMOL|ML)\s*\/\s*(?:[\d.,]+\s*)?(?:ML|L|G|MG|DOSE|H|24H|DIA)|MG|MCG|µG|UG|G|KG|ML|L|UI|U|%|MEQ|MMOL)|INJET[AÁ]VEL)\b.*$/i;
    const push = (raw) => {
      const str = typeof raw === 'string' ? raw : (raw?.name || raw?.nome || raw?.med || '');
      const clean = String(str || '')
        .replace(tailRe, '')
        .replace(/\s+(?:CR|XR|SR|MR|LA|SL|RETARD)\b/gi, '')
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
      if (clean.length >= 3 && clean.length <= 70 && !/^\d+$/.test(clean)) bases.add(clean);
    };
    const lib = (typeof MED_LIBRARY !== 'undefined' ? MED_LIBRARY : (window.MED_LIBRARY || null));
    if (lib && typeof lib === 'object') {
      Object.values(lib).forEach((arr) => { if (Array.isArray(arr)) arr.forEach(push); });
    }
    const alto = (typeof ALTO_CUSTO_MEDS !== 'undefined' ? ALTO_CUSTO_MEDS : (window.ALTO_CUSTO_MEDS || null));
    if (Array.isArray(alto)) alto.forEach(push);
    if (Array.isArray(window.MEDS_LIST)) window.MEDS_LIST.forEach(push);
    if (Array.isArray(window.App?.config?.customMeds)) window.App.config.customMeds.forEach(push);
    if (Array.isArray(window.App?.customMeds)) window.App.customMeds.forEach(push);
    if (window.LotePro?.BRAND_TO_DCB) {
      Object.keys(window.LotePro.BRAND_TO_DCB).forEach(push);
      Object.values(window.LotePro.BRAND_TO_DCB).forEach(push);
    }
    return Array.from(bases);
  }

  function syncMedCatalogToExtension() {
    const bases = collectPrescriptMedBaseCatalog();
    if (bases.length > 0) {
      broadcastToExtension('PRESCRIPT_MED_CATALOG_SYNC', { bases });
    }
  }

  function buildKnownDrugPrefixes() {
    const set = new Set();
    const sources = [];
    if (typeof window.MEDS_LIST !== 'undefined' && Array.isArray(window.MEDS_LIST)) sources.push(...window.MEDS_LIST);
    if (typeof window.ALTO_CUSTO_MEDS !== 'undefined' && Array.isArray(window.ALTO_CUSTO_MEDS)) sources.push(...window.ALTO_CUSTO_MEDS);
    if (window.LotePro && window.LotePro.BRAND_TO_DCB) {
      sources.push(...Object.keys(window.LotePro.BRAND_TO_DCB));
      sources.push(...Object.values(window.LotePro.BRAND_TO_DCB));
    }
    if (window.App && Array.isArray(window.App.customMeds)) {
      sources.push(...window.App.customMeds.map((m) => (typeof m === 'string' ? m : (m?.name || m?.med || ''))));
    }
    for (const raw of sources) {
      const norm = removeAccents(String(raw || '')).toUpperCase().trim();
      if (!norm) continue;
      const base = norm.replace(/\s+\d.*$/, '').trim();
      const firstWord = base.split(/\s+/)[0] || '';
      if (firstWord.length >= 4) set.add(firstWord);
      if (base.length >= 4) set.add(base);
    }
    // Bases psiquiátricas/clínicas comuns caso catálogo ainda não tenha carregado em testes isolados
    [
      'OLANZAPINA', 'RISPERIDONA', 'QUETIAPINA', 'HALOPERIDOL', 'CLORPROMAZINA', 'LEVOMEPROMAZINA',
      'CLOZAPINA', 'ARIPIPRAZOL', 'ZIPRASIDONA', 'PALIPERIDONA', 'ZUCLOPENTIXOL', 'FLUFENAZINA',
      'LITIO', 'CARBONATO', 'VALPROATO', 'DIVALPROATO', 'ACIDO', 'CARBAMAZEPINA', 'OXCARBAZEPINA',
      'LAMOTRIGINA', 'TOPIRAMATO', 'CLONAZEPAM', 'DIAZEPAM', 'LORAZEPAM', 'ALPRAZOLAM', 'BROMAZEPAM',
      'NITRAZEPAM', 'MIDAZOLAM', 'ZOLPIDEM', 'FLUOXETINA', 'SERTRALINA', 'ESCITALOPRAM', 'CITALOPRAM',
      'PAROXETINA', 'VENLAFAXINA', 'DESVENLAFAXINA', 'DULOXETINA', 'AMITRIPTILINA', 'NORTRIPTILINA',
      'CLOMIPRAMINA', 'IMIPRAMINA', 'BUPROPIONA', 'MIRTAZAPINA', 'TRAZODONA', 'PROMETAZINA',
      'BIPERIDENO', 'METILFENIDATO', 'LISDEXANFETAMINA', 'DIPIRONA', 'PARACETAMOL', 'OMEPRAZOL',
      'LOSARTANA', 'METFORMINA', 'LEVOTIROXINA', 'SINVASTATINA', 'HIDROCLOROTIAZIDA', 'ANLODIPINO',
      'ATENOLOL', 'PROPRANOLOL', 'CAPTOPRIL', 'ENALAPRIL', 'PREGABALINA', 'GABAPENTINA', 'FENOBARBITAL',
      'FENITOINA', 'DONEPEZILA', 'RIVASTIGMINA', 'GALANTAMINA', 'MEMANTINA', 'RIVOTRIL', 'DEPAKENE',
      'DEPAKOTE', 'HALDOL', 'NEOZINE', 'AMPLICTIL', 'FENERGAN', 'AKINETON', 'CARBOLITIUM', 'TEGRETOL',
      'GARDENAL', 'PONDERA', 'DONAREN', 'RECONTER', 'LEXAPRO', 'ZOLOFT', 'PROZAC', 'EFEXOR', 'WELLBUTRIN',
      'AMYTRIL', 'AMITRIL', 'TRYPTANOL', 'TOFRANIL', 'ANAFRANIL', 'PAMELOR', 'RISPERDAL', 'ZYPREXA', 'SEROQUEL',
      'VITAMINA', 'VITMINA', 'COLECALCIFEROL', 'CIANOCOBALAMINA', 'COMPLEXO', 'SULFATO', 'MELATONINA'
    ].forEach((w) => set.add(w));
    return set;
  }

  function extractInlinePrescriptions(line) {
    // Ex.: "Conduta: Risperidona 2 mg 00-00-01; Biperideno 2 mg 01-00-00"
    let stripped = line.replace(/^(?:conduta|prescri[cç][aã]o|medica[cç][oõ]es?(?:\s+em\s+uso)?|uso\s+atual|em\s+uso\s+de|receita|r\/|rp\/|mantenho|mantid[oa]s?|prescrevo|renovo)\s*[:\-–—]?\s*/i, '').trim();
    if (!stripped) return [];
    // Divide por ponto-e-vírgula somente quando houver 2+ segmentos com cara de medicação
    if (stripped.includes(';')) {
      const parts = stripped.split(';').map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1) return parts;
    }
    return [stripped];
  }

  function looksLikeMedLine(rawLine, knownPrefixes) {
    let line = String(rawLine || '').trim();
    if (!line || line.length < 4 || line.length > 220) return false;

    // Remove marcador de lista antes de testar
    line = line.replace(/^(?:item\s*\d+[\s:.\-]*|\d{1,2}[\s:.\-\)]+|[•*\-–—]+\s*)/i, '').trim();
    if (!line) return false;

    // Ignora cabeçalhos puros de prontuário, resultados de exames laboratoriais, aberturas datadas e frases narrativas longas sem concentração
    if (PROSE_NOISE_RE.test(line)) return false;
    if (LAB_RESULT_LINE_RE.test(line)) return false;
    if (parseLeadingEvolutionDate(line)) return false;

    const hasConc = CONCENTRATION_RE.test(line);
    const hasPoso = POSOLOGY_RE.test(line);
    const norm = removeAccents(line).toUpperCase();
    const firstWord = (norm.match(/^([A-Z]{4,})/) || [])[1] || '';
    const firstTwo = norm.split(/\s+/).slice(0, 2).join(' ');
    const matchesKnown = Boolean(
      (firstWord && knownPrefixes.has(firstWord)) ||
      (firstTwo && knownPrefixes.has(firstTwo))
    );

    // Se é narrativa clínica pura (ex.: "Paciente refere estabilidade clínica..."), rejeita salvo se começa claramente por fármaco conhecido + concentração
    if (CLINICAL_NARRATIVE_RE.test(line) && !(matchesKnown && hasConc)) return false;

    // Sinais fortes de linha de medicação:
    if (matchesKnown && (hasConc || hasPoso)) return true;
    if (hasConc && hasPoso) return true;
    if (matchesKnown && norm.split(/\s+/).length <= 5) return true;
    // Linha de prescrição tipo "R/ ..." ou com concentração isolada curta (<= 8 palavras, sem verbo narrativo)
    if (hasConc && norm.split(/\s+/).length <= 9 && !/[?!]/.test(line)) return true;

    return false;
  }

  function cleanPatientCandidate(raw) {
    let name = String(raw || '').trim();
    // Suporte direto ao formato IDS Saúde: "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12"
    const idsBanner = name.match(/^\d{2,12}\s*[-–—]\s*([A-ZÀ-Ýa-zà-ý][A-ZÀ-Ýa-zà-ý\s'.]{3,90}?)\s*[-–—]\s*\d{2}\/\d{2}\/\d{4}/);
    if (idsBanner && idsBanner[1]) {
      name = idsBanner[1].trim();
    } else {
      name = name.replace(/^\d{2,12}\s*[-–—]\s*/, '').trim();
      name = name.replace(/\s*(?:[-–—|•]|\b(?:cns|cpf|rg|idade|data\s+de\s+nasc(?:imento)?|dt\.?\s*nasc\.?|nasc\.?|prontu[aá]rio|sexo)\s*[:\-]|\b\d{2}\/\d{2}\/\d{4}\b).*$/i, '').trim();
    }
    name = name.replace(/[^\p{L}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (name.length < 4 || name.length > 90) return '';
    if (/\d/.test(name)) return '';
    if (name.split(/\s+/).length < 2) return '';
    if (/^(?:dr|dra|dr\(a\)|caps|ubs|hospital|secretaria|prefeitura|sistema|ids|data|hor[aá]rio|per[ií]odo|situa[cç][aã]o|interna[cç][aã]o|todas|nenhuma|consulta|atendimento)\b/i.test(name)) return '';
    return name;
  }

  function normalizeCidCode(raw) {
    const clean = String(raw || '').trim().toUpperCase();
    const m = clean.match(/^([A-TV-Z]\d{2})\.?(\d)?$/);
    if (!m) return '';
    return m[2] ? `${m[1]}.${m[2]}` : m[1];
  }

  const DATED_SUB_EVOLUTION_START_RE = /^(?:(?:data(?:\s+da\s+consulta)?\s*[:\-–—]\s*)|[\[\(•*\-–—]\s*)?(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{2}|\d{4})(?:[\]\)]|\s*(?:[:\-–—|•]+|$|\s+(?=[A-ZÀ-Ýa-zà-ý(])))/;

  function parseLeadingEvolutionDate(rawLine) {
    const line = String(rawLine || '').trim();
    if (!line) return null;
    if (/^\d{3,14}\s*[-–—]/.test(line)) return null;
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
    return { dateLabel: `${dd}/${mm}/${year}`, sortKey: year * 10000 + month * 100 + day };
  }

  function splitDatedSubEvolutions(lines) {
    const entries = [];
    let current = null;
    for (let i = 0; i < lines.length; i++) {
      const parsed = parseLeadingEvolutionDate(lines[i]);
      if (parsed) {
        current = {
          dateLabel: parsed.dateLabel,
          sortKey: parsed.sortKey,
          orderIndex: entries.length,
          lines: [lines[i]]
        };
        entries.push(current);
      } else if (current) {
        current.lines.push(lines[i]);
      }
    }
    return entries;
  }

  function extractMedCandidatesFromLines(lines, knownPrefixes) {
    const found = [];
    let skipped = 0;
    for (const rawLine of lines) {
      const line = String(rawLine || '').trim();
      if (!line) continue;
      const subParts = extractInlinePrescriptions(line);
      let matchedAnyInLine = false;
      for (const part of subParts) {
        if (looksLikeMedLine(part, knownPrefixes)) {
          found.push(part);
          matchedAnyInLine = true;
        }
      }
      if (!matchedAnyInLine) skipped++;
    }
    return { found, skipped };
  }

  function parseIdsEvolution(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) {
      return { patientName: '', cns: '', cidCode: '', cidCodes: [], medLines: [], cleanedText: '', isEvolutionBlock: false, skippedProseLines: 0 };
    }

    const lines = text.split('\n');
    let patientName = '';
    let cns = '';
    const cidCodes = [];
    const cidSeen = new Set();
    const pushCid = (raw) => {
      const norm = normalizeCidCode(raw);
      if (!norm || cidSeen.has(norm)) return;
      cidSeen.add(norm);
      cidCodes.push(norm);
    };
    const knownPrefixes = buildKnownDrugPrefixes();

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // 1. Extrai Paciente
      if (!patientName) {
        const pm = line.match(/^(?:paciente|nome(?:\s+completo)?|usu[aá]ri[oa]|sr\.?\(a\)|sr\(a\))\s*[:\-–—]\s*(.+)$/i);
        if (pm) {
          const cand = cleanPatientCandidate(pm[1]);
          if (cand) patientName = cand;
          continue;
        }
      }

      // 2. Extrai CNS (15 dígitos iniciando por 1, 2, 7, 8 ou 9)
      if (!cns) {
        const cnsM = line.match(/(?:cns|cart[aã]o\s+(?:nacional\s+de\s+sa[uú]de|sus))\s*[:\-]?\s*([12789][\d\s.-]{13,20})/i)
          || line.match(/\b([12789]\d{2}[\s.-]?\d{4}[\s.-]?\d{4}[\s.-]?\d{4})\b/);
        if (cnsM) {
          const digits = cnsM[1].replace(/\D/g, '');
          if (digits.length === 15) cns = digits;
        }
      }

      // 3. Extrai todos os CIDs-10 (ex.: "CID: F41.2 + M79.7", "SD: F41.2", "Principal: F314", "Secundário: M797")
      const cidLabelM = line.match(/(?:\b(?:sd|h\.?d\.?)\s*[:\-–—]|\b(?:cids?(?:-?10)?|principal|secund[aá]ri[oa]s?|hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico)\b\s*[:\-–—]?)\s*(.+)$/i);
      if (cidLabelM && cidLabelM[1]) {
        const tail = cidLabelM[1];
        const foundCodes = tail.match(/\b[A-TV-Z]\d{2}(?:\.\d|\d)?\b/gi) || [];
        for (const c of foundCodes) {
          if (/^B12$/i.test(c) && /\bvit(?:a?mina)?\.?\s*b12\b/i.test(tail)) continue;
          pushCid(c);
        }
      } else {
        const explicitDot = line.match(/\b[FG]\d{2}\.\d\b/g) || [];
        for (const c of explicitDot) pushCid(c);
      }
    }

    // Deduplica categoria pai (ex.: F41) quando subcódigo específico (F41.2) já existe
    const filteredCidCodes = cidCodes.filter((code) => (
      code.includes('.') || !cidCodes.some((other) => other !== code && other.startsWith(`${code}.`))
    ));

    // 4. Se houver múltiplas evoluções cumulativas datadas (ex.: 20/8/2025, 24/9/25, 28/01/26),
    // extrai medicações exclusivamente da sub-evolução de data MAIS RECENTE com prescrição.
    const datedEntries = splitDatedSubEvolutions(lines);
    let candidateMedLines = [];
    let skippedProseLines = 0;
    let selectedEvolutionDate = '';

    if (datedEntries.length >= 2) {
      const ordered = datedEntries.slice().sort((a, b) => (b.sortKey - a.sortKey) || (b.orderIndex - a.orderIndex));
      for (const entry of ordered) {
        const res = extractMedCandidatesFromLines(entry.lines, knownPrefixes);
        if (res.found.length > 0) {
          candidateMedLines = res.found;
          skippedProseLines = res.skipped + Math.max(0, lines.length - entry.lines.length);
          selectedEvolutionDate = entry.dateLabel;
          break;
        }
      }
    }

    if (candidateMedLines.length === 0) {
      const res = extractMedCandidatesFromLines(lines, knownPrefixes);
      candidateMedLines = res.found;
      skippedProseLines = res.skipped;
    }

    // Remove duplicatas exatas preservando ordem
    const seen = new Set();
    const uniqueRaw = [];
    for (const ml of candidateMedLines) {
      const k = removeAccents(ml).toUpperCase().replace(/\s+/g, ' ').trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        uniqueRaw.push(ml);
      }
    }

    const joined = normalizeGluedFractions(uniqueRaw.join('\n'));
    let cleanedText = (joined && window.LotePro && typeof window.LotePro.sanitizePepPrescription === 'function')
      ? window.LotePro.sanitizePepPrescription(joined)
      : joined.toUpperCase();

    // Normaliza cada linha pelo motor LotePro (ex.: AMYTRIL 25MG -> AMITRIPTILINA 25 MG, 00-00-11/2 -> 00-00-1,5)
    if (cleanedText && window.LotePro && typeof window.LotePro.normalizeFullLine === 'function') {
      cleanedText = cleanedText
        .split('\n')
        .map((ln) => {
          const trimmed = ln.trim();
          if (!trimmed) return '';
          try {
            const res = window.LotePro.normalizeFullLine(trimmed);
            return (res && res.normalized) ? res.normalized : trimmed;
          } catch (_) {
            return trimmed;
          }
        })
        .filter(Boolean)
        .join('\n');
    }

    const finalLines = cleanedText ? cleanedText.split('\n').map((s) => s.trim()).filter(Boolean) : [];
    const cidCode = filteredCidCodes[0] || '';
    const isEvolutionBlock = Boolean(
      (skippedProseLines >= 1 && finalLines.length >= 1) ||
      Boolean(patientName || cns || cidCode)
    );

    return {
      patientName,
      cns,
      cidCode,
      cidCodes: filteredCidCodes,
      selectedEvolutionDate,
      medLines: finalLines,
      cleanedText,
      isEvolutionBlock,
      skippedProseLines
    };
  }

  function normKey(str) {
    return removeAccents(String(str || '')).toUpperCase().replace(/\s+/g, ' ').trim();
  }

  function focusPrescriptionScreen() {
    try { window.App?.closeSettings?.(); } catch (_) {}
    try { if (window.ProntuarioPanel?.isOpen) window.ProntuarioPanel.close(); } catch (_) {}
    try { if (window.PrescriptAgenda?.ui?.close) window.PrescriptAgenda.ui.close(); } catch (_) {}
    try { if (window.PrescriptManual?.close) window.PrescriptManual.close(); } catch (_) {}
    try { if (window.ResidenciaTerapeutica?.active) window.ResidenciaTerapeutica.close(); } catch (_) {}
    try { if (window.InternamentoPro?.isOpen) window.InternamentoPro.close(); } catch (_) {}
    try { if (window.LmeStudio?.isOpen) window.LmeStudio.close(); } catch (_) {}
    try {
      const navPresc = document.getElementById('nav-item-prescricao');
      if (navPresc && !navPresc.classList.contains('active')) navPresc.click();
    } catch (_) {}
  }

  function askReplacePatientConfirm(currentName, incomingName, incomingCount) {
    return new Promise((resolve) => {
      const existing = document.getElementById('ids-switch-patient-modal');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'ids-switch-patient-modal';
      overlay.className = 'ids-switch-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');

      const card = document.createElement('div');
      card.className = 'ids-switch-card';

      const title = document.createElement('h3');
      title.className = 'ids-switch-title';
      title.textContent = 'Substituir receita em andamento?';

      const desc = document.createElement('p');
      desc.className = 'ids-switch-desc';
      const medsTxt = incomingCount > 0 ? ` com ${incomingCount} ${incomingCount === 1 ? 'medicação' : 'medicações'}` : '';
      desc.textContent = `A tela atual tem itens não finalizados de "${currentName}". Deseja limpar e preencher "${incomingName}"${medsTxt} do IDS Saúde?`;

      const actions = document.createElement('div');
      actions.className = 'ids-switch-actions';

      const btnCancel = document.createElement('button');
      btnCancel.type = 'button';
      btnCancel.className = 'ids-switch-btn is-secondary';
      btnCancel.textContent = 'Manter atual';

      const btnConfirm = document.createElement('button');
      btnConfirm.type = 'button';
      btnConfirm.className = 'ids-switch-btn is-primary';
      btnConfirm.textContent = 'Substituir e preencher';

      actions.append(btnCancel, btnConfirm);
      card.append(title, desc, actions);
      overlay.appendChild(card);
      document.body.appendChild(overlay);

      const finish = (choice) => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(choice);
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          finish(false);
        }
      };
      document.addEventListener('keydown', onKey);
      overlay.addEventListener('click', (ev) => { if (ev.target === overlay) finish(false); });
      btnCancel.addEventListener('click', () => finish(false));
      btnConfirm.addEventListener('click', () => finish(true));
      btnConfirm.focus();
    });
  }

  async function applyImportedContextToPrescript(parsed, opts = {}) {
    if (!parsed) return { ok: false, count: 0 };
    const App = window.App;
    let filledPatient = false;
    let addedDirectCount = 0;

    if (opts.autoFillPrescription) {
      focusPrescriptionScreen();
    }

    const patInput = document.getElementById('patient-name');
    const curName = (patInput?.value || '').trim();
    const incomingName = String(parsed.patientName || '').trim();
    const hasActiveItems = Boolean(App && Array.isArray(App.items) && App.items.length > 0);
    const isDifferentPatient = Boolean(
      hasActiveItems &&
      incomingName &&
      curName &&
      normKey(curName) !== normKey(incomingName)
    );

    // Salvaguarda clínica: nunca misturar medicações de dois pacientes diferentes
    if (isDifferentPatient && opts.autoFillPrescription) {
      const confirmed = await askReplacePatientConfirm(curName, incomingName, parsed.medLines.length);
      if (!confirmed) {
        return { ok: false, cancelled: true, count: 0, parsed };
      }
      if (App) {
        App.items = [];
        App.editingIndex = -1;
        if (typeof App.render === 'function') App.render();
      }
    }

    // 1. Preenche nome do paciente — ou protege contra nome antigo caso o IDS não tenha enviado nome!
    let missingIncomingNameWithStale = false;
    if (incomingName) {
      if (patInput && (!curName || opts.forcePatient)) {
        patInput.value = incomingName;
        patInput.dispatchEvent(new Event('input', { bubbles: true }));
        patInput.dispatchEvent(new Event('change', { bubbles: true }));
        try {
          if (App && typeof App.updatePatientLiveBadge === 'function') App.updatePatientLiveBadge(incomingName);
          if (App && typeof App.render === 'function') App.render();
        } catch (_) {}
        filledPatient = true;
      }
    } else if (opts.autoFillPrescription && curName && !hasActiveItems && parsed.medLines.length > 0) {
      // Salvaguarda clínica: nunca lançar medicações novas sob um nome antigo deixado no campo!
      missingIncomingNameWithStale = true;
      if (patInput) {
        patInput.value = '';
        patInput.dispatchEvent(new Event('input', { bubbles: true }));
        patInput.dispatchEvent(new Event('change', { bubbles: true }));
        try {
          if (App && typeof App.updatePatientLiveBadge === 'function') App.updatePatientLiveBadge('');
          if (App && typeof App.render === 'function') App.render();
        } catch (_) {}
      }
    }

    // 2. Guarda CNS/CIDs em RAM para aproveitamento automático no LME (nunca grava em URL)
    const parsedCids = Array.isArray(parsed.cidCodes) && parsed.cidCodes.length > 0
      ? parsed.cidCodes
      : (parsed.cidCode ? [parsed.cidCode] : []);
    if (parsed.cns || parsedCids.length > 0) {
      window.__prescriptIdsPatientMeta = {
        patientName: incomingName || (document.getElementById('patient-name')?.value || '').trim(),
        cns: parsed.cns || '',
        cidCode: parsedCids[0] || '',
        cidCodes: parsedCids,
        capturedAt: Date.now()
      };
      // Pré-hidrata rascunho em RAM do LME se o LME estiver vazio para este paciente
      if (window.LmeStudio && window.LmeStudio.state && !window.LmeStudio.isOpen) {
        if (parsed.cns && !window.LmeStudio.state.cns) window.LmeStudio.state.cns = parsed.cns;
        if (parsedCids[0] && !window.LmeStudio.state.cidCode) window.LmeStudio.state.cidCode = parsedCids[0];
      }
    }

    // 3. Medicações extraídas: no fluxo 1-clique da extensão, valida e insere direto na receita + folha A4!
    let linesToApply = Array.isArray(parsed.medLines) ? parsed.medLines.slice() : [];
    const samePatientAlreadyFilled = Boolean(
      opts.autoFillPrescription &&
      App && Array.isArray(App.items) && App.items.length > 0 &&
      (!incomingName || !curName || normKey(curName) === normKey(incomingName))
    );

    if (samePatientAlreadyFilled && linesToApply.length > 0) {
      // Evita duplicar medicações se o médico clicar duas vezes em "Enviar p/ Prescript" para o mesmo paciente
      const existingMeds = new Set(App.items.map((it) => normKey(it?.med || '')));
      linesToApply = linesToApply.filter((ln) => {
        const drugHead = normKey(ln).replace(/\s+(?:\d{1,2}[-xX\s]\d{1,2}[-xX\s].*|TOMAR\b.*|USO\b.*)$/i, '').trim();
        return !existingMeds.has(drugHead);
      });
      if (linesToApply.length === 0) {
        App?.showNotification?.(`Receita de ${incomingName || curName} já está preenchida (${App.items.length} itens).`, 'info', { duration: 3600 });
        return { ok: true, filledPatient, count: 0, alreadyLoaded: true, parsed };
      }
    }

    const textToApply = linesToApply.join('\n').trim();
    if (textToApply && linesToApply.length > 0) {
      const modeFast = document.getElementById('mode-fast');
      const fastUi = document.getElementById('fast-ui');
      const wasFastOpen = Boolean((modeFast && modeFast.checked) || (fastUi && !fastUi.classList.contains('hidden')));

      if (opts.openLote !== false || opts.autoFillPrescription) {
        if (!wasFastOpen && modeFast) {
          modeFast.checked = true;
          modeFast.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      const textarea = document.getElementById('fast-input') || document.getElementById('batch-input');
      if (textarea) {
        textarea.value = textToApply;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));

        if (opts.autoFillPrescription && !missingIncomingNameWithStale && App && typeof App.handleSave === 'function' && (patInput?.value || '').trim()) {
          const countBefore = Array.isArray(App.items) ? App.items.length : 0;
          try {
            await App.handleSave();
          } catch (_) {}
          const countAfter = Array.isArray(App.items) ? App.items.length : countBefore;
          addedDirectCount = Math.max(0, countAfter - countBefore);

          // Se 100% das linhas foram validadas e inseridas na receita, fecha o Modo Lote para mostrar a receita pronta
          const remaining = String(textarea.value || '').trim();
          if (!remaining && addedDirectCount > 0 && modeFast && modeFast.checked && !wasFastOpen) {
            modeFast.checked = false;
            modeFast.dispatchEvent(new Event('change', { bubbles: true }));
          }
        } else if (opts.focusLote !== false) {
          try { textarea.focus(); } catch (_) {}
        }
      }
    }

    if (App && typeof App.showNotification === 'function' && !opts.silent) {
      if (missingIncomingNameWithStale) {
        App.showNotification(`Medicações importadas no Modo Lote, mas o nome do paciente não foi lido no IDS Saúde — preencha o nome antes de adicionar.`, 'warning', { duration: 5800 });
      } else {
        const parts = [];
        if (filledPatient) parts.push(incomingName.toUpperCase());
        if (addedDirectCount > 0) {
          parts.push(`${addedDirectCount} ${addedDirectCount === 1 ? 'medicação adicionada à receita' : 'medicações adicionadas à receita'}`);
        } else if (linesToApply.length > 0) {
          parts.push(`${linesToApply.length} ${linesToApply.length === 1 ? 'medicação extraída' : 'medicações extraídas'}`);
        }
        if (parsedCids.length > 0) parts.push(`CID ${parsedCids.join(' + ')}`);
        if (parts.length > 0) {
          App.showNotification(`IDS Saúde importado: ${parts.join(' · ')}.`, 'success', { duration: 4800 });
        }
      }
    }

    return {
      ok: Boolean(filledPatient || addedDirectCount > 0 || linesToApply.length > 0 || parsed.cns || parsed.cidCode),
      filledPatient,
      addedDirectCount,
      count: linesToApply.length,
      parsed
    };
  }

  async function importFromClipboard(opts = {}) {
    try {
      const raw = await navigator.clipboard.readText();
      if (!raw || !raw.trim()) {
        window.App?.showNotification?.('Área de transferência vazia. Copie uma evolução do IDS Saúde primeiro.', 'warning');
        return { ok: false, empty: true };
      }
      const parsed = parseIdsEvolution(raw);
      if (parsed.medLines.length === 0 && !parsed.patientName) {
        window.App?.showNotification?.('Nenhuma medicação ou paciente reconhecido no texto copiado.', 'warning');
        return { ok: false, parsed };
      }
      return applyImportedContextToPrescript(parsed, { ...opts, openLote: true });
    } catch (_) {
      window.App?.showNotification?.('Cole o texto diretamente no campo do Modo Lote com Ctrl+V.', 'info');
      return { ok: false, permissionDenied: true };
    }
  }

  /* ──────────────────────────────────────────────────────────────────────────
     2. EXPORTAÇÃO / PONTE PARA O IDS SAÚDE (TEXTO PEP + AUTO-CÓPIA + EXTENSÃO)
     ────────────────────────────────────────────────────────────────────────── */

  function buildPepTextFromItems(items, opts = {}) {
    const list = Array.isArray(items) ? items : [];
    if (list.length === 0) return '';

    const copyFormat = (() => {
      try { return localStorage.getItem('cerebrum_copy_format') || 'plain'; } catch (_) { return 'plain'; }
    })();
    const includeDateTime = (() => {
      try { return localStorage.getItem('cerebrum_copy_datetime') === 'true'; } catch (_) { return false; }
    })();
    const headerEnabled = (() => {
      if (window.App && typeof window.App.isCopyHeaderEnabled === 'function') return window.App.isCopyHeaderEnabled();
      try { return localStorage.getItem('pz_copy_header_enabled') === 'true'; } catch (_) { return false; }
    })();
    const headerText = (() => {
      if (window.App && typeof window.App.getCopyHeaderText === 'function') return window.App.getCopyHeaderText();
      try { return localStorage.getItem('pz_copy_header_text') || 'Paciente solicita renovação de receituário.'; } catch (_) { return 'Paciente solicita renovação de receituário.'; }
    })();

    const lines = list.map((it) => {
      const med = String(it?.med || '').trim();
      const poso = String(it?.poso || '').trim().replace(/^Uso:\s*/i, '');
      const usage = String(it?.usage || '').trim();
      const base = poso ? `${med} — ${poso}` : med;
      return (usage && !/uso\s+cont[ií]nuo/i.test(usage) && !poso.toLowerCase().includes(usage.toLowerCase()))
        ? `${base} (${usage})`
        : base;
    }).filter(Boolean);

    const formatted = lines.map((line, idx) => {
      if (copyFormat === 'num') return `${idx + 1}. ${line}`;
      if (copyFormat === 'bullet') return `• ${line}`;
      if (copyFormat === 'hyphen') return `- ${line}`;
      return line;
    });

    const blocks = [];
    if (includeDateTime) {
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = now.getFullYear();
      const hh = String(now.getHours()).padStart(2, '0');
      const mi = String(now.getMinutes()).padStart(2, '0');
      blocks.push(`[${dd}/${mm}/${yyyy} às ${hh}:${mi}]`);
    }
    if (headerEnabled && headerText.trim()) {
      blocks.push(headerText.trim());
    }
    blocks.push(formatted.join('\n'));

    if (opts.lmeCid) {
      blocks.push(`LME (Alto-Custo) emitida · CID ${opts.lmeCid} (vigência 6 meses).`);
    } else if (opts.hasLme) {
      blocks.push('LME (Alto-Custo) emitida (vigência 6 meses).');
    }

    return blocks.join('\n\n').trim();
  }

  function broadcastToExtension(type, payload) {
    try {
      window.postMessage({
        channel: CHANNEL,
        direction: 'page-to-ext',
        type,
        payload: payload || null,
        ts: Date.now()
      }, window.location.origin);
    } catch (_) {}
  }

  async function publishPrescriptionForIds(snapshot = {}, opts = {}) {
    const patientName = String(snapshot.patientName || '').trim();
    const items = Array.isArray(snapshot.items) ? snapshot.items : [];
    const pepText = String(snapshot.pepText || '').trim() || buildPepTextFromItems(items, {
      hasLme: Boolean(snapshot.hasLme),
      lmeCid: snapshot.cidCode || ''
    });
    if (!pepText) return null;

    const payload = {
      patientName,
      pepText,
      medsCount: items.length,
      hasLme: Boolean(snapshot.hasLme),
      cidCode: String(snapshot.cidCode || '').trim().toUpperCase(),
      issuedAt: Date.now()
    };
    lastExportPayload = payload;

    // Envia para a extensão Chrome/Edge (armazenamento em RAM chrome.storage.session)
    broadcastToExtension('PRESCRIPT_EXPORT_READY', payload);

    // Copia automaticamente para a área de transferência se habilitado
    if (opts.copyToClipboard !== false && isAutoCopyEnabled()) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(pepText);
        }
      } catch (_) {}
    }

    window.dispatchEvent(new CustomEvent('prescript:ids-export-ready', { detail: payload }));
    return payload;
  }

  function getMonitorWorkArea() {
    const scr = window.screen || {};
    const availLeft = Number.isFinite(scr.availLeft) ? scr.availLeft : 0;
    const availTop = Number.isFinite(scr.availTop) ? scr.availTop : 0;
    const availWidth = Math.max(800, Number(scr.availWidth || window.outerWidth || 1366));
    const availHeight = Math.max(600, Number(scr.availHeight || window.outerHeight || 768));
    const leftW = Math.max(680, Math.round(availWidth * 0.48));
    const rightW = Math.max(480, availWidth - leftW);
    return { availLeft, availTop, availWidth, availHeight, leftW, rightW };
  }

  function openIdsPopupSynchronously(url, area) {
    try {
      window.moveTo(area.availLeft, area.availTop);
      window.resizeTo(area.leftW, area.availHeight);
    } catch (_) {}
    const rightLeft = area.availLeft + area.leftW;
    const features = `popup=yes,noopener,resizable=yes,scrollbars=yes,left=${rightLeft},top=${area.availTop},width=${area.rightW},height=${area.availHeight}`;
    try {
      idsWindowRef = window.open(url, 'prescript_ids_saude_win', features);
      if (idsWindowRef) return true;
    } catch (_) {}
    try {
      const tabWin = window.open(url, '_blank', 'noopener,noreferrer');
      return Boolean(tabWin);
    } catch (_) {
      return false;
    }
  }

  function triggerBackgroundPublishForIds(opts = {}) {
    const App = window.App;
    if (App && Array.isArray(App.items) && App.items.length > 0) {
      const pName = (document.getElementById('patient-name')?.value || '').trim();
      publishPrescriptionForIds({ patientName: pName, items: App.items }, { copyToClipboard: true }).catch(() => {});
    } else if (lastExportPayload && lastExportPayload.pepText && opts.copyLast !== false) {
      try { navigator.clipboard.writeText(lastExportPayload.pepText).catch(() => {}); } catch (_) {}
    }
  }

  async function toggleIdsSplitView(opts = {}) {
    const App = window.App;
    const area = getMonitorWorkArea();
    // Só restaura se o usuário realmente ativou a divisão nesta sessão (evita falso positivo em janelas PWA de ~1050px!)
    const action = opts.action || (manualSplitActive ? 'restore' : 'split');
    const canExtSplit = Boolean(extensionConnected && isVersionAtLeast(extensionVersion, '1.8.1'));

    if (action === 'restore') {
      manualSplitActive = false;
      if (canExtSplit) {
        broadcastToExtension('PRESCRIPT_SPLIT_IDS_WINDOWS', { action: 'restore', screen: area });
      } else {
        try {
          window.moveTo(area.availLeft, area.availTop);
          window.resizeTo(area.availWidth, area.availHeight);
        } catch (_) {}
      }
      syncSplitScreenLayout();
      if (!opts.silent) {
        App?.showNotification?.('Prescript restaurado para tela inteira.', 'info', { duration: 2600 });
      }
      return { ok: true, action: 'restore' };
    }

    const url = getIdsUrl();
    manualSplitActive = true;
    syncSplitScreenLayout();

    // Com Extensão v1.8.1+: encaixa as 2 janelas via chrome.windows com confirmação (ACK)
    if (canExtSplit) {
      triggerBackgroundPublishForIds(opts);
      if (pendingSplitAckTimer) {
        clearTimeout(pendingSplitAckTimer);
        pendingSplitAckTimer = null;
      }
      broadcastToExtension('PRESCRIPT_SPLIT_IDS_WINDOWS', {
        action: 'split',
        url,
        screen: area
      });
      // Fallback de segurança caso a extensão tenha sido recarregada sem F5 nesta aba
      pendingSplitAckTimer = setTimeout(() => {
        pendingSplitAckTimer = null;
        openIdsPopupSynchronously(url, area);
        if (!opts.silent) {
          App?.showNotification?.('IDS Saúde aberto! Se a janela não encaixou sozinha, aperte F5 no Prescript após atualizar a extensão.', 'info', { duration: 5000 });
        }
      }, 450);
      if (!opts.silent) {
        App?.showNotification?.('Dividindo tela com IDS Saúde (Alt+S para alternar).', 'success', { duration: 3200 });
      }
      return { ok: true, action: 'split', mode: 'extension' };
    }

    // PWA puro ou extensão antiga (< 1.8.1): chama window.open SINCRONAMENTE dentro do clique (nunca bloqueado por popup blocker!)
    const opened = openIdsPopupSynchronously(url, area);
    triggerBackgroundPublishForIds(opts);

    if (!opts.silent) {
      if (!opened) {
        App?.showNotification?.('Pop-up bloqueado pelo navegador. Permita pop-ups para prescript-yfza.vercel.app e clique novamente.', 'warning', { duration: 5600 });
      } else if (extensionConnected) {
        App?.showNotification?.('IDS Saúde aberto ao lado! Recarregue a extensão (v1.8.1) em chrome://extensions para encaixar as 2 janelas automaticamente.', 'info', { duration: 5400 });
      } else {
        App?.showNotification?.('IDS Saúde aberto ao lado · se o Prescript estava maximizado, aperte Win + ← para encaixar à esquerda.', 'info', { duration: 4800 });
      }
    }
    return { ok: true, action: 'split', mode: 'popup' };
  }

  function openIdsSiblingTabSynchronously(url) {
    try {
      idsWindowRef = window.open(url, 'prescript_ids_saude_tab');
      if (idsWindowRef) {
        try { idsWindowRef.focus(); } catch (_) {}
        return true;
      }
    } catch (_) {}
    try {
      const tabWin = window.open(url, '_blank', 'noopener,noreferrer');
      return Boolean(tabWin);
    } catch (_) {
      return false;
    }
  }

  async function openIdsSaude(opts = {}) {
    const App = window.App;
    const url = getIdsUrl();
    const canExtSiblingTab = Boolean(extensionConnected && isVersionAtLeast(extensionVersion, '1.9.0'));

    if (canExtSiblingTab) {
      triggerBackgroundPublishForIds(opts);
      if (pendingTabAckTimer) {
        clearTimeout(pendingTabAckTimer);
        pendingTabAckTimer = null;
      }
      broadcastToExtension('PRESCRIPT_FOCUS_IDS_TAB', { url });
      pendingTabAckTimer = setTimeout(() => {
        pendingTabAckTimer = null;
        openIdsSiblingTabSynchronously(url);
      }, 450);
      if (!opts.silent) {
        const scKey = getIdsShortcutKey();
        App?.showNotification?.(`Abrindo IDS Saúde na aba ao lado (Alt+${scKey} para ir e voltar).`, 'success', { duration: 2800 });
      }
      return { ok: true, action: 'tab', mode: 'extension' };
    }

    const opened = openIdsSiblingTabSynchronously(url);
    triggerBackgroundPublishForIds(opts);
    if (!opts.silent) {
      const scKey = getIdsShortcutKey();
      if (!opened) {
        App?.showNotification?.('Pop-up bloqueado pelo navegador. Permita abrir abas para prescript-yfza.vercel.app e clique novamente.', 'warning', { duration: 5200 });
      } else {
        App?.showNotification?.(`IDS Saúde aberto na aba ao lado no topo (Alt+${scKey}).`, 'info', { duration: 3000 });
      }
    }
    return { ok: true, action: 'tab', mode: 'browser-tab' };
  }

  function clearMemoryForLogout() {
    lastExportPayload = null;
    pendingInboundPayload = null;
    window.__prescriptIdsPatientMeta = null;
    document.getElementById('ids-switch-patient-modal')?.remove();
    broadcastToExtension('PRESCRIPT_LOGOUT_CLEAR', {});
  }

  function isWorkspaceReadyForImport() {
    const appEl = document.getElementById('app-interface');
    const visibleApp = appEl ? !appEl.classList.contains('hidden') : Boolean(document.getElementById('patient-name'));
    return Boolean(visibleApp && (!window.App || window.App.isLoggedIn !== false));
  }

  function processInboundPayload(p) {
    if (!p || typeof p !== 'object') return;
    if (p.requestId) {
      if (handledRequestIds.has(p.requestId)) return;
      handledRequestIds.add(p.requestId);
      if (handledRequestIds.size > 30) {
        const first = handledRequestIds.values().next().value;
        handledRequestIds.delete(first);
      }
    }
    const combinedText = [p.medsText || '', p.evolutionText || ''].filter(Boolean).join('\n');
    const parsed = combinedText ? parseIdsEvolution(combinedText) : {
      patientName: '',
      cns: '',
      cidCode: '',
      cidCodes: [],
      medLines: [],
      cleanedText: ''
    };
    if (p.patientName && cleanPatientCandidate(p.patientName)) {
      parsed.patientName = cleanPatientCandidate(p.patientName);
    }
    if (p.cns) {
      const d = String(p.cns).replace(/\D/g, '');
      if (d.length === 15) parsed.cns = d;
    }
    const mergedCids = [];
    const seenMerged = new Set();
    const incomingCidList = [
      ...(Array.isArray(p.cidCodes) ? p.cidCodes : []),
      ...(p.cidCode ? [p.cidCode] : []),
      ...(Array.isArray(parsed.cidCodes) ? parsed.cidCodes : []),
      ...(parsed.cidCode ? [parsed.cidCode] : [])
    ];
    for (const rawC of incomingCidList) {
      const n = normalizeCidCode(rawC);
      if (n && !seenMerged.has(n)) {
        seenMerged.add(n);
        mergedCids.push(n);
      }
    }
    parsed.cidCodes = mergedCids;
    parsed.cidCode = mergedCids[0] || '';
    applyImportedContextToPrescript(parsed, {
      forcePatient: true,
      openLote: parsed.medLines.length > 0,
      autoFillPrescription: p.autoFillPrescription !== false
    });
    broadcastToExtension('PRESCRIPT_HANDOFF_ACK', { requestId: p.requestId || '' });
  }

  function flushPendingInboundIfReady() {
    if (!pendingInboundPayload || !isWorkspaceReadyForImport()) return;
    const queued = pendingInboundPayload;
    pendingInboundPayload = null;
    processInboundPayload(queued);
  }

  /* ──────────────────────────────────────────────────────────────────────────
     3. COMUNICAÇÃO COM A EXTENSÃO CHROME/EDGE (MANIFEST V3)
     ────────────────────────────────────────────────────────────────────────── */

  function handleExtensionMessage(event) {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || msg.channel !== CHANNEL || msg.direction !== 'ext-to-page') return;

    if (msg.type === 'IDS_BRIDGE_PONG' || msg.type === 'IDS_BRIDGE_READY') {
      extensionConnected = true;
      extensionVersion = String(msg.payload?.version || '1.1.0');
      window.dispatchEvent(new CustomEvent('prescript:ids-bridge-status', {
        detail: { connected: true, version: extensionVersion }
      }));
      // Reenvia o último snapshot e preferências sincronizadas com a extensão
      if (lastExportPayload) {
        broadcastToExtension('PRESCRIPT_EXPORT_READY', lastExportPayload);
      }
      broadcastToExtension('PRESCRIPT_IDS_SHORTCUT_SYNC', { key: getIdsShortcutKey() });
      broadcastToExtension('PRESCRIPT_IDS_AUTOFIND_SYNC', { enabled: isAutoFindRxEnabled() });
      syncMedCatalogToExtension();
      return;
    }

    if (msg.type === 'IDS_SPLIT_ACK') {
      if (pendingSplitAckTimer) {
        clearTimeout(pendingSplitAckTimer);
        pendingSplitAckTimer = null;
      }
      return;
    }

    if (msg.type === 'IDS_TAB_ACK') {
      if (pendingTabAckTimer) {
        clearTimeout(pendingTabAckTimer);
        pendingTabAckTimer = null;
      }
      return;
    }

    if (msg.type === 'IDS_TO_PRESCRIPT_LOAD_PATIENT' && msg.payload) {
      if (!isWorkspaceReadyForImport()) {
        pendingInboundPayload = msg.payload;
        broadcastToExtension('PRESCRIPT_HANDOFF_ACK', { requestId: msg.payload.requestId || '' });
        // Aguarda login concluir para preencher automaticamente
        const waitTimer = setInterval(() => {
          if (!pendingInboundPayload) { clearInterval(waitTimer); return; }
          if (isWorkspaceReadyForImport()) {
            clearInterval(waitTimer);
            flushPendingInboundIfReady();
          }
        }, 450);
        setTimeout(() => clearInterval(waitTimer), 120000);
        return;
      }
      processInboundPayload(msg.payload);
    }
  }

  /* ──────────────────────────────────────────────────────────────────────────
     4. MODO TELA DIVIDIDA (680px–1160px — PRESCRIPT LADO A LADO COM IDS SAÚDE)
     ────────────────────────────────────────────────────────────────────────── */

  function syncSplitScreenLayout() {
    const w = window.innerWidth || 1366;
    const availW = Number(window.screen?.availWidth || 1366);
    if (manualSplitActive && w >= availW - 80) {
      manualSplitActive = false;
    }
    const isSplit = w >= 680 && w <= 1160;
    const isTightSplit = w >= 680 && w <= 900;
    const splitVisualActive = isSplit || manualSplitActive;

    document.documentElement.classList.toggle('is-split-screen', isSplit);
    document.documentElement.classList.toggle('is-split-tight', isTightSplit);

    if (!isTightSplit && splitViewPreviewOpen) {
      splitViewPreviewOpen = false;
      document.documentElement.classList.remove('is-split-preview-open');
    }

    // Em tela dividida, recolhe a barra de navegação lateral (#prescript-nav-sidebar)
    // para liberar +180px ao editor e à folha A4 sem sobrescrever a preferência salva no localStorage
    const navSb = document.getElementById('prescript-nav-sidebar');
    if (navSb) {
      const currentlyCollapsed = navSb.classList.contains('is-collapsed') || navSb.classList.contains('collapsed');
      if (isSplit && !currentlyCollapsed && !navSb.dataset.userExpandedInSplit) {
        navSb.classList.add('is-collapsed');
        document.body.classList.add('sidebar-collapsed');
        document.documentElement.setAttribute('data-sidebar', 'collapsed');
        navSb.dispatchEvent(new CustomEvent('prescript:rail-change'));
        splitAutoCollapsed = true;
      } else if (!isSplit && splitAutoCollapsed) {
        navSb.classList.remove('is-collapsed');
        document.body.classList.remove('sidebar-collapsed');
        document.documentElement.setAttribute('data-sidebar', 'expanded');
        navSb.dispatchEvent(new CustomEvent('prescript:rail-change'));
        delete navSb.dataset.userExpandedInSplit;
        splitAutoCollapsed = false;
      }
    }

    const idsNavBtn = document.getElementById('nav-item-ids-split');
    if (idsNavBtn) {
      idsNavBtn.classList.toggle('is-ids-split-active', splitVisualActive);
      idsNavBtn.setAttribute('aria-pressed', splitVisualActive ? 'true' : 'false');
      syncIdsShortcutUI();
    }

    ensureSplitPreviewToggle();
    if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
      requestAnimationFrame(() => window.PreviewZoom.syncVisibleLayout(true));
    }
  }

  function ensureSplitPreviewToggle() {
    let btn = document.getElementById('prescript-split-preview-toggle');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'prescript-split-preview-toggle';
      btn.className = 'ids-split-preview-pill';
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => {
        splitViewPreviewOpen = !splitViewPreviewOpen;
        document.documentElement.classList.toggle('is-split-preview-open', splitViewPreviewOpen);
        btn.setAttribute('aria-pressed', splitViewPreviewOpen ? 'true' : 'false');
        updateSplitToggleLabel(btn);
        if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
          requestAnimationFrame(() => window.PreviewZoom.syncVisibleLayout(true));
        }
      });
      document.body.appendChild(btn);
    }
    updateSplitToggleLabel(btn);
  }

  function updateSplitToggleLabel(btn) {
    if (!btn) return;
    btn.innerHTML = splitViewPreviewOpen
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Voltar ao editor</span>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/></svg><span>Ver folha A4</span>`;
  }

  /* ──────────────────────────────────────────────────────────────────────────
     5. HOOKS AUTOMÁTICOS NO APP (PÓS-IMPRESSÃO, CÓPIA PEP, LME, LOGOUT, ALT+I)
     ────────────────────────────────────────────────────────────────────────── */

  function hookAppLifecycle() {
    const App = window.App;
    if (!App) return false;

    // 1. Espelha confirmação de impressão (receita normal) para extensão + auto-cópia PEP
    if (typeof App.confirmPrintSuccess === 'function' && !App.confirmPrintSuccess.__idsBridgeWrapped) {
      const origConfirm = App.confirmPrintSuccess;
      const wrapped = async function (...args) {
        const snapName = (document.getElementById('patient-name')?.value || '').trim();
        const snapItems = Array.isArray(this.items) ? JSON.parse(JSON.stringify(this.items)) : [];
        const res = await origConfirm.apply(this, args);
        if (res === true && snapItems.length > 0) {
          publishPrescriptionForIds({ patientName: snapName, items: snapItems });
        }
        return res;
      };
      wrapped.__idsBridgeWrapped = true;
      App.confirmPrintSuccess = wrapped;
    }

    // 2. Espelha cópia manual do botão "Copiar Prescrição" para a extensão
    if (typeof App.copyPrescription === 'function' && !App.copyPrescription.__idsBridgeWrapped) {
      const origCopy = App.copyPrescription;
      const wrapped = async function (...args) {
        const snapName = (document.getElementById('patient-name')?.value || '').trim();
        const snapItems = Array.isArray(this.items) ? JSON.parse(JSON.stringify(this.items)) : [];
        const res = await origCopy.apply(this, args);
        if (snapItems.length > 0) {
          publishPrescriptionForIds({ patientName: snapName, items: snapItems }, { copyToClipboard: false });
        }
        return res;
      };
      wrapped.__idsBridgeWrapped = true;
      App.copyPrescription = wrapped;
    }

    // 3. Espelha registro de LME (Alto-Custo) para a extensão + auto-cópia
    if (window.LmeStudio && typeof window.LmeStudio.commitStateToApp === 'function' && !window.LmeStudio.commitStateToApp.__idsBridgeWrapped) {
      const origCommit = window.LmeStudio.commitStateToApp;
      const wrapped = async function (...args) {
        const snapName = String(this.state?.patientName || '').trim();
        const snapCid = String(this.state?.cidCode || '').trim();
        const snapItems = Array.isArray(this.state?.items) ? JSON.parse(JSON.stringify(this.state.items)) : [];
        const res = await origCommit.apply(this, args);
        if (res && res.ok && snapItems.length > 0) {
          publishPrescriptionForIds({
            patientName: snapName,
            items: snapItems,
            hasLme: true,
            cidCode: snapCid
          });
        }
        return res;
      };
      wrapped.__idsBridgeWrapped = true;
      window.LmeStudio.commitStateToApp = wrapped;
    }

    // 4. Limpa memória da extensão no logout (LGPD)
    if (typeof App.logout === 'function' && !App.logout.__idsBridgeWrapped) {
      const origLogout = App.logout;
      const wrapped = function (...args) {
        clearMemoryForLogout();
        return origLogout.apply(this, args);
      };
      wrapped.__idsBridgeWrapped = true;
      App.logout = wrapped;
    }

    return true;
  }

  function bindGlobalEvents() {
    window.addEventListener('message', handleExtensionMessage);

    // Atalho configurável Alt + <tecla> (padrão Alt+S): alterna rapidamente Prescript <-> IDS Saúde
    window.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const targetKey = getIdsShortcutKey().toLowerCase();
      const pressedKey = String(e.key || '').toLowerCase();
      const pressedCode = String(e.code || '');
      if (pressedKey !== targetKey && pressedCode !== `Key${targetKey.toUpperCase()}`) return;
      if (!isPrescriptLoggedIn()) return;
      // Não dispara enquanto o usuário está digitando a nova tecla dentro das Configurações
      if (e.target && e.target.id === 'sp-cfg-sc-ids') return;
      e.preventDefault();
      e.stopPropagation();
      openIdsSaude();
    }, true);

    // Marca se usuário expandiu a barra de navegação manualmente durante modo dividido
    document.addEventListener('click', (e) => {
      const toggle = e.target.closest('#sidebar-collapse-btn, #sidebar-collapse-toggle, #btn-toggle-sidebar, .sidebar-collapse-btn, [data-action="toggle-sidebar"]');
      if (!toggle) return;
      const navSb = document.getElementById('prescript-nav-sidebar');
      if (navSb && document.documentElement.classList.contains('is-split-screen')) {
        setTimeout(() => {
          if (!navSb.classList.contains('is-collapsed') && !navSb.classList.contains('collapsed')) {
            navSb.dataset.userExpandedInSplit = '1';
          } else {
            delete navSb.dataset.userExpandedInSplit;
          }
        }, 60);
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(syncSplitScreenLayout, 100);
    }, { passive: true });
  }

  window.PrescriptIdsBridge = {
    CHANNEL,
    DEFAULT_IDS_URL,
    getIdsUrl,
    setIdsUrl,
    getIdsShortcutKey,
    setIdsShortcutKey,
    syncIdsShortcutUI,
    isAutoCopyEnabled,
    setAutoCopyEnabled,
    isAutoFindRxEnabled,
    setAutoFindRxEnabled,
    parseIdsEvolution,
    applyImportedContextToPrescript,
    importFromClipboard,
    buildPepTextFromItems,
    publishPrescriptionForIds,
    openIdsSaude,
    toggleIdsSplitView,
    clearMemoryForLogout,
    isExtensionConnected: () => extensionConnected,
    getExtensionVersion: () => extensionVersion,
    getLastExport: () => lastExportPayload,
    pingExtension: () => broadcastToExtension('IDS_BRIDGE_PING', { app: 'prescript' }),
    syncSplitScreenLayout
  };

  function boot() {
    bindGlobalEvents();
    syncIdsShortcutUI();
    syncSplitScreenLayout();
    hookAppLifecycle();
    [600, 1800, 3600].forEach((ms) => setTimeout(() => {
      hookAppLifecycle();
      syncIdsShortcutUI();
      syncSplitScreenLayout();
      if (!extensionConnected) broadcastToExtension('IDS_BRIDGE_PING', { app: 'prescript' });
    }, ms));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
