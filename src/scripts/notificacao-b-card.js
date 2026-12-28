/**
 * ============================================================================
 * PRESCRIPT — CONTROLADOR UNIFICADO DE NOTIFICAÇÕES DE RECEITA (A AMARELA / B AZUL)
 * ============================================================================
 * Conformidade Portaria SVS/MS nº 344/1998 (Art. 43 e Listas A1/A2/A3/B1/B2):
 *  - Lembrete visual exclusivamente representativo para transcrição no talão físico.
 *  - NUNCA gera ou simula números em UF, NÚMERO ou Numeração desta impressão.
 *  - Nunca aparece em @media print.
 *  - Lista A (Amarela): até 30 dias de tratamento (Venvanse/Lisdexanfetamina = 28 cáps./frasco).
 *  - Lista B/B2 (Azul): até 60 dias de tratamento (teto rígido 3 caixas / 90 unidades).
 *  - Coexistência em 1 único cartão com carrossel ‹ 1 / N › sem sobreposição.
 * ============================================================================
 */
(function (global) {
  'use strict';

  const AUTO_DISMISS_MS = 12000;

  /* ---- 1. CLASSIFICADOR UNIFICADO (LISTA A AMARELA vs LISTA B/B2 AZUL) ---- */
  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
  }

  // Lista A3 (estimulantes) + A1/A2 (entorpecentes) — regexes com fronteira segura
  const LISTA_A_PATTERNS = [
    // A3 — Psicotrópicos estimulantes
    /\bMETILFENIDAT[OA]?\b/,
    /\bRITALINA\b/,
    /\bCONCERTA\b/,
    /\bATTENZE\b/,
    /\bRAGIONE\b/,
    /\bFOQ\s*XR\b/,
    /\bLISDEXANFETAMINA\b/,
    /\bVENVANSE\b/,
    /\bJUNEVE\b/,
    /\bLYBERDIA\b/,
    /\bLIND\b/,
    /\bLISDEV\b/,
    /\bMODAFINIL[OA]?\b/,
    /\bSTAVIGILE\b/,
    /\bANFETAMINA\b/,
    /\bMETANFETAMINA\b/,
    /\bFENCICLIDINA\b/,
    // A1 / A2 — Entorpecentes
    /\bMORFINA\b/,
    /\bDIMORF\b/,
    /\bMETADONA\b/,
    /\bMYTEDOM\b/,
    /\bOXICODONA\b/,
    /\bOXYCONTIN\b/,
    /\bOXYPYNAL\b/,
    /\bFENTANIL[A]?\b/,
    /\bPETIDINA\b/,
    /\bMEPERIDINA\b/,
    /\bDOLANTINA\b/,
    /\bTAPENTADOL\b/,
    /\bPALEXIS\b/,
    /\bHIDROMORFONA\b/,
    /\bBUPRENORFINA\b/,
    /\bOPIO\b/
  ];

  const LISDEX_PATTERN = /\b(LISDEXANFETAMINA|VENVANSE|JUNEVE|LYBERDIA|LIND|LISDEV)\b/;

  const LISTA_B2_SUBS = [
    'SIBUTRAMINA', 'ANFEPRAMONA', 'DIETILPROPIONA',
    'FEMPROPOREX', 'MAZINDOL', 'FENTERMINA'
  ];

  const LISTA_B1_SUBS = [
    'ALPRAZOLAM', 'CLONAZEPAM', 'DIAZEPAM', 'ZOLPIDEM', 'BROMAZEPAM',
    'LORAZEPAM', 'CLOBAZAM', 'CLOXAZOLAM', 'FLURAZEPAM', 'MIDAZOLAM', 'NITRAZEPAM', 'FLUNITRAZEPAM',
    'CLORDIAZEPOXIDO', 'TEMAZEPAM', 'TRIAZOLAM', 'ZOPICLONA', 'ZALEPLONA', 'ESZOPICLONA',
    'RIVOTRIL', 'FRONTAL', 'VALIUM', 'PATZ', 'STILNOX', 'ROHYPNOL',
    'LEXOTAN', 'SOMALIUM', 'URBADAN', 'DORMONID', 'DALMADORM', 'OLCADIL', 'ELUM'
  ];

  /**
   * Classifica um item ou nome de medicamento em:
   *  - { tipo: 'A', tipoLista: 'A' } (Receituário Amarelo — A1/A2/A3)
   *  - { tipo: 'B', tipoLista: 'B' | 'B2' } (Receituário Azul — B1/B2)
   *  - null (Lista C1, antimicrobianos ou venda comum)
   */
  function classificarNotificacaoReceita(itemOrName) {
    if (!itemOrName) return null;
    const isObj = typeof itemOrName === 'object';
    const d = isObj && itemOrName.data && typeof itemOrName.data === 'object' ? itemOrName.data : {};

    // 1. Prioriza metadados explícitos no cadastro do medicamento
    const explicitRec = stripAccents(itemOrName.receituario || d.receituario || '');
    const explicitTipo = stripAccents(itemOrName.tipoNotificacao || itemOrName.tipo || d.tipoNotificacao || '');
    const explicitLista = stripAccents(itemOrName.lista || itemOrName.tipoLista || d.lista || d.tipoLista || '');

    if (explicitRec === 'AMARELO' || explicitTipo === 'A' || /^A[123]?$/.test(explicitLista)) {
      return { tipo: 'A', tipoLista: 'A' };
    }
    if (explicitRec === 'AZUL' || explicitTipo === 'B' || /^B[12]?$/.test(explicitLista)) {
      return { tipo: 'B', tipoLista: explicitLista === 'B2' ? 'B2' : 'B' };
    }

    const rawName = isObj ? (itemOrName.nome || itemOrName.med || '') : String(itemOrName);
    const norm = stripAccents(rawName);
    const compact = norm.replace(/\s+/g, '');
    if (!norm) return null;

    // 2. Verifica Lista A (Amarela — A1, A2, A3)
    if (LISTA_A_PATTERNS.some((rx) => rx.test(norm))) {
      return { tipo: 'A', tipoLista: 'A' };
    }

    // 3. Verifica Lista B2 e B1 (Azul)
    if (LISTA_B2_SUBS.some((sub) => compact.includes(sub))) {
      return { tipo: 'B', tipoLista: 'B2' };
    }
    if (LISTA_B1_SUBS.some((sub) => compact.includes(sub))) {
      return { tipo: 'B', tipoLista: 'B' };
    }

    return null;
  }

  /* ---- 2. PARSERS NUMÉRICOS E MOTORES DE CÁLCULO (FUNÇÕES PURAS) ---- */
  function parseNumericToken(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    if (raw === null || raw === undefined) return 0;
    let s = String(raw).trim().toLowerCase();
    if (!s) return 0;

    s = s.replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ').replace(/¾/g, ' 3/4 ').trim();

    const wordMap = {
      'meio': 0.5, 'meia': 0.5, 'um': 1, 'uma': 1,
      'dois': 2, 'duas': 2, 'três': 3, 'tres': 3,
      'quatro': 4, 'cinco': 5, 'seis': 6
    };
    if (Object.prototype.hasOwnProperty.call(wordMap, s)) return wordMap[s];

    const mixedWord = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:e\s+)?(meio|meia)$/);
    if (mixedWord) return parseFloat(mixedWord[1].replace(',', '.')) + 0.5;

    const mixedFrac = s.match(/^(\d+)\s*(?:e\s+)?(\d+)\s*\/\s*(\d+)$/);
    if (mixedFrac) {
      const den = parseFloat(mixedFrac[3]);
      return den > 0 ? parseFloat(mixedFrac[1]) + (parseFloat(mixedFrac[2]) / den) : 0;
    }

    const simpleFrac = s.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/);
    if (simpleFrac) {
      const den = parseFloat(simpleFrac[2].replace(',', '.'));
      return den > 0 ? parseFloat(simpleFrac[1].replace(',', '.')) / den : 0;
    }

    const num = parseFloat(s.replace(',', '.'));
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }

  function detectFormInfo(item) {
    const medStr = String(item?.nome || item?.med || '');
    const formaStr = String(item?.forma || item?.data?.forma || '');
    const posoStr = String(item?.posologia || item?.poso || item?.data?.customPoso || '');
    const typeStr = String(item?.data?.type || '').toUpperCase();
    const joined = `${medStr} ${formaStr} ${posoStr}`.toLowerCase();
    const normMed = stripAccents(medStr);

    if (/\badesivo\b|\btransd[eé]rmic/i.test(joined)) {
      return {
        kind: 'patch',
        singular: 'adesivo',
        plural: 'adesivos',
        shortForm: 'Adesivo',
        shortPlural: 'ades.'
      };
    }

    const isInject = typeStr === 'INJECT' ||
      /\b(ampola|ampolas|injet[aá]vel|intramuscular|intravenosa|subcut[aâ]nea|depot|decanoato)\b/i.test(joined) ||
      (/\b(?:10\s*mg\/2\s*ml|15\s*mg\/3\s*ml|5\s*mg\/5\s*ml|50\s*mg\/10\s*ml|0[.,]05\s*mg\/ml)\b/i.test(medStr) && !/\bgotas?\b/i.test(joined));

    if (isInject) {
      return {
        kind: 'inject',
        singular: 'ampola',
        plural: 'ampolas',
        shortForm: 'Amp.',
        shortPlural: 'amp.',
        suffix: 'Solução injetável'
      };
    }

    const isDrops = typeStr === 'GTS' || typeStr === 'DROP' || /\bgotas?\b|\bgts?\b|2[.,]5\s*mg\/ml/i.test(joined);
    const isLiquid = isDrops || typeStr === 'LIQUID' || typeStr === 'ML' ||
      /\bsolu[cç][aã]o\s*oral\b|\bxarope\b|\bsuspens[aã]o\b|\bmg\/ml\b|\bml\b/i.test(`${medStr} ${formaStr}`);

    if (isLiquid) {
      const usesMl = !isDrops && (typeStr === 'ML' || /\b\d+(?:[.,]\d+)?\s*ml\b/i.test(posoStr));
      return {
        kind: 'liquid',
        isDrops: isDrops || !usesMl,
        usesMl,
        singular: 'frasco',
        plural: 'frascos',
        shortForm: (isDrops || !usesMl) ? 'Gotas' : 'Sol. oral',
        suffix: (isDrops || !usesMl) ? 'Solução oral (gotas)' : 'Solução oral'
      };
    }

    // Lisdexanfetamina (Venvanse/Juneve/Lyberdia/Lind/Lisdev) e Ritalina LA são cápsulas
    const isLisdex = LISDEX_PATTERN.test(normMed);
    const isRitalinaLA = /\bRITALINA\s+LA\b|\bMETILFENIDATO\s+LA\b/.test(normMed);
    if (isLisdex || isRitalinaLA || /\bc[aá]psula|\bc[aá]ps\b/i.test(joined)) {
      return {
        kind: 'solid',
        isLisdex,
        singular: 'cápsula',
        plural: 'cápsulas',
        shortForm: 'Cáps.',
        shortPlural: 'cáps.'
      };
    }

    if (/\bdr[aá]gea/i.test(joined)) {
      return { kind: 'solid', isLisdex: false, singular: 'drágea', plural: 'drágeas', shortForm: 'Drág.', shortPlural: 'drág.' };
    }

    return { kind: 'solid', isLisdex: false, singular: 'comprimido', plural: 'comprimidos', shortForm: 'Comp.', shortPlural: 'comp.' };
  }

  function extractDailyDoseFromText(posoRaw, isLiquid) {
    const text = String(posoRaw || '').trim();
    if (!text) return 0;

    const unitRx = isLiquid
      ? '(?:gotas?|gts?|ml)'
      : '(?:comprimidos?|comp\\.?|cp\\.?|c[aá]psulas?|c[aá]ps\\.?|dr[aá]geas?|adesivos?)';

    const qtyPattern = '(?:\\d+\\s+e\\s+(?:meio|meia|\\d+\\/\\d+)|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?|[½¼¾]|meio|meia|um|uma|dois|duas|tr[eê]s|quatro)';

    const hourMatch = text.match(/(?:a\s+cada|de)\s*(\d+(?:[.,]\d+)?)\s*(?:\/\s*\d+\s*)?h(?:oras?)?/i) ||
                      text.match(/\b(\d+)\s*\/\s*\1\s*h(?:oras?)?\b/i);
    if (hourMatch) {
      const horas = parseFloat(hourMatch[1].replace(',', '.'));
      if (horas > 0 && horas <= 24) {
        const qtyM = text.match(new RegExp(`(${qtyPattern})\\s*${unitRx}`, 'i'));
        const dosePerTake = qtyM ? parseNumericToken(qtyM[1]) : 1;
        if (dosePerTake > 0) return (24 / horas) * dosePerTake;
      }
    }

    const dayMatch = text.match(/(?:a\s+cada|de)\s*(\d+(?:[.,]\d+)?)\s*(?:em\s*\d+\s*)?dias?/i);
    if (dayMatch) {
      const dias = parseFloat(dayMatch[1].replace(',', '.'));
      if (dias > 0) {
        const qtyM = text.match(new RegExp(`(${qtyPattern})\\s*${unitRx}`, 'i'));
        const dosePerTake = qtyM ? parseNumericToken(qtyM[1]) : 1;
        if (dosePerTake > 0) return dosePerTake / dias;
      }
    }

    const timesMatch = text.match(/\b(\d+)\s*(?:x|vez(?:es)?)\s*(?:ao|por|\/)\s*dia\b/i);
    if (timesMatch) {
      const vezes = parseInt(timesMatch[1], 10);
      const qtyM = text.match(new RegExp(`(${qtyPattern})\\s*${unitRx}`, 'i'));
      const dosePerTake = qtyM ? parseNumericToken(qtyM[1]) : 1;
      if (vezes > 0 && dosePerTake > 0) return dosePerTake * vezes;
    }

    const allQtyMatches = Array.from(text.matchAll(new RegExp(`(${qtyPattern})\\s*${unitRx}`, 'gi')));
    if (allQtyMatches.length > 1) {
      const sum = allQtyMatches.reduce((acc, m) => acc + parseNumericToken(m[1]), 0);
      if (sum > 0) return sum;
    }

    if (allQtyMatches.length === 1) {
      const single = parseNumericToken(allQtyMatches[0][1]);
      if (single > 0) {
        const turnHits = [
          /\bmanh[aã]\b|\bacordar\b|\bcaf[eé]\b/i,
          /\btarde\b|\balmo[cç]o\b/i,
          /\bnoite\b|\bdeitar\b|\bdormir\b|\bjantar\b/i
        ].filter((rx) => rx.test(text)).length;
        return turnHits > 1 ? single * turnHits : single;
      }
    }

    return 0;
  }

  function extractDailyDose(item, formInfo) {
    if (!item || typeof item !== 'object') return 0;
    const d = item.data && typeof item.data === 'object' ? item.data : {};
    const posoText = String(item.posologia || item.poso || d.customPoso || d.text || '');

    // 1. Quatro tomadas explícitas (q4)
    if (Array.isArray(d.q4) && d.q4.length > 0) {
      const q4Sum = d.q4.reduce((acc, v) => acc + parseNumericToken(v), 0);
      if (q4Sum > 0) return q4Sum;
    }

    // 2. Frequência horária estruturada (ex.: 8/8h, 12/12h, 6/6h) — garante equivalência com 1-1-1 / 1-0-1 / 1-1-1-1 (Bug #11)
    const freqHrs = parseFloat(d.freq);
    if (Number.isFinite(freqHrs) && freqHrs > 0 && freqHrs <= 24) {
      const perTake = parseNumericToken(d.m) || 1;
      if (perTake > 0) return (24 / freqHrs) * perTake;
    }
    if (typeof d.dailyDose === 'number' && Number.isFinite(d.dailyDose) && d.dailyDose > 0) {
      return d.dailyDose;
    }

    // 3. Compatibilidade com registros antigos de frequência horária (m=dose, t=0, n=0 e poso="a cada 8/8 horas")
    const m = parseNumericToken(item.manha !== undefined ? item.manha : d.m);
    const t = parseNumericToken(item.tarde !== undefined ? item.tarde : d.t);
    const n = parseNumericToken(item.noite !== undefined ? item.noite : d.n);
    if (posoText && t === 0 && n === 0 && /(?:a\s+cada|de)\s*\d+(?:\s*\/\s*\d+)?\s*h(?:oras?)?/i.test(posoText)) {
      const fromInterval = extractDailyDoseFromText(posoText, formInfo.kind === 'liquid');
      if (fromInterval > 0) return fromInterval;
    }

    const shiftSum = m + t + n;
    if (shiftSum > 0 && d.type !== 'INJECT' && d.type !== 'CUSTOM_POSO') {
      return shiftSum;
    }

    if (typeof item.doseDiaria === 'number' && Number.isFinite(item.doseDiaria) && item.doseDiaria > 0) {
      return item.doseDiaria;
    }

    return extractDailyDoseFromText(posoText, formInfo.kind === 'liquid');
  }

  /**
   * Lista B / B2 (Azul): Regra de 2 meses (60 dias) com teto rígido
   * de 03 caixas / 90 unidades (ou máx. 03 frascos para gotas/solução).
   */
  function calcularQuantidadeReceitaAzul(item) {
    const form = detectFormInfo(item);
    const doseDiaria = extractDailyDose(item, form);

    if (form.kind === 'inject') {
      const d = item?.data && typeof item.data === 'object' ? item.data : {};
      const qtd = parseNumericToken(d.m) || 1;
      const intervalDays = parseNumericToken(d.intervalDays || d.t);
      const ampolas = intervalDays > 0
        ? Math.min(Math.max(Math.ceil((60 / intervalDays) * qtd), 1), 5)
        : Math.min(Math.max(Math.ceil(qtd), 1), 5);
      const ampStr = String(ampolas).padStart(2, '0');
      return `${ampStr} ${ampolas === 1 ? 'ampola' : 'ampolas'} — ${form.suffix}`;
    }

    if (form.kind === 'liquid') {
      if (!Number.isFinite(doseDiaria) || doseDiaria <= 0) {
        return `01 frasco — ${form.suffix}`;
      }
      const capPorFrasco = form.usesMl
        ? (Number(item?.mlPorFrasco) > 0 ? Number(item.mlPorFrasco) : 20)
        : (Number(item?.gotasPorFrasco) > 0 ? Number(item.gotasPorFrasco) : 500);
      const necessario60d = Math.ceil(doseDiaria * 60);
      const totalFrascos = Math.min(Math.max(Math.ceil(necessario60d / capPorFrasco), 1), 3);
      const frStr = String(totalFrascos).padStart(2, '0');
      const frWord = totalFrascos === 1 ? form.singular : form.plural;
      return `${frStr} ${frWord} — ${form.suffix}`;
    }

    if (!Number.isFinite(doseDiaria) || doseDiaria <= 0) {
      return `Conforme posologia (máx. 03 caixas / 90 ${form.shortPlural})`;
    }

    const unidadesPorCaixa = Number(item?.unidadesPorCaixa || item?.comprimidosPorCaixa) > 0
      ? Number(item.unidadesPorCaixa || item.comprimidosPorCaixa)
      : 30;

    const necessario = Math.ceil(doseDiaria * 60);
    const maxUnidades = Math.max(90, unidadesPorCaixa * 3);
    const limitado = Math.min(necessario, maxUnidades);
    const totalCaixas = Math.min(Math.max(Math.ceil(limitado / unidadesPorCaixa), 1), 3);
    const totalUnidades = totalCaixas * unidadesPorCaixa;

    const cxStr = String(totalCaixas).padStart(2, '0');
    const cxWord = totalCaixas === 1 ? 'caixa' : 'caixas';
    const unWord = totalUnidades === 1 ? form.singular : form.plural;
    return `${cxStr} ${cxWord} (${totalUnidades} ${unWord})`;
  }

  /**
   * Lista A (Amarela — Portaria 344/98 Art. 43): Máximo 30 dias de tratamento.
   * - Lisdexanfetamina (Venvanse/Juneve/Lyberdia): padrão 28 cápsulas/frasco (1 cáps/dia -> 01 frasco).
   * - Metilfenidato e demais sólidos: padrão 30 comp./caixa (máx. 30 dias / teto 03 caixas / 90 unid.).
   * - Líquidos/gotas e adesivos transdérmicos: unidade apropriada (nunca "comprimidos").
   */
  function calcularQuantidadeReceitaAmarela(item) {
    const form = detectFormInfo(item);
    const doseDiaria = extractDailyDose(item, form);

    if (form.kind === 'inject') {
      const d = item?.data && typeof item.data === 'object' ? item.data : {};
      const qtd = parseNumericToken(d.m) || 1;
      const intervalDays = parseNumericToken(d.intervalDays || d.t);
      const ampolas = intervalDays > 0
        ? Math.min(Math.max(Math.ceil((30 / intervalDays) * qtd), 1), 5)
        : Math.min(Math.max(Math.ceil(qtd), 1), 5);
      const ampStr = String(ampolas).padStart(2, '0');
      return `${ampStr} ${ampolas === 1 ? 'ampola' : 'ampolas'} — ${form.suffix}`;
    }

    if (form.kind === 'patch') {
      if (!Number.isFinite(doseDiaria) || doseDiaria <= 0) {
        return '01 caixa — Adesivo transdérmico';
      }
      const adesivos30d = Math.max(Math.ceil(doseDiaria * 30), 1);
      const porCaixa = Number(item?.unidadesPorCaixa) > 0 ? Number(item.unidadesPorCaixa) : 4;
      const totalCaixas = Math.min(Math.max(Math.ceil(adesivos30d / porCaixa), 1), 3);
      return `${String(totalCaixas).padStart(2, '0')} ${totalCaixas === 1 ? 'caixa' : 'caixas'} (${totalCaixas * porCaixa} adesivos)`;
    }

    if (form.kind === 'liquid') {
      if (!Number.isFinite(doseDiaria) || doseDiaria <= 0) {
        return `01 frasco — ${form.suffix}`;
      }
      const capPorFrasco = form.usesMl
        ? (Number(item?.mlPorFrasco) > 0 ? Number(item.mlPorFrasco) : 60)
        : (Number(item?.gotasPorFrasco) > 0 ? Number(item.gotasPorFrasco) : 500);
      const necessario30d = Math.ceil(doseDiaria * 30);
      const totalFrascos = Math.min(Math.max(Math.ceil(necessario30d / capPorFrasco), 1), 3);
      const frStr = String(totalFrascos).padStart(2, '0');
      return `${frStr} ${totalFrascos === 1 ? 'frasco' : 'frascos'} — ${form.suffix}`;
    }

    if (!Number.isFinite(doseDiaria) || doseDiaria <= 0) {
      return 'Tratamento para até 30 dias';
    }

    const explicitPack = Number(item?.unidadesPorCaixa || item?.comprimidosPorCaixa);
    const unidadesPorCaixa = explicitPack > 0 ? explicitPack : (form.isLisdex ? 28 : 30);
    const necessario30d = Math.ceil(doseDiaria * 30);

    // Regra comercial real para Lisdexanfetamina (frasco de 28 cápsulas = tratamento mensal padrão)
    if (unidadesPorCaixa === 28 && necessario30d <= 30) {
      return `01 frasco (28 ${form.plural})`;
    }

    const totalEmbalagens = Math.min(Math.max(Math.ceil(Math.min(necessario30d, 90) / unidadesPorCaixa), 1), 3);
    const totalUnidades = Math.min(totalEmbalagens * unidadesPorCaixa, 90);
    const embStr = String(totalEmbalagens).padStart(2, '0');
    const embWord = form.isLisdex
      ? (totalEmbalagens === 1 ? 'frasco' : 'frascos')
      : (totalEmbalagens === 1 ? 'caixa' : 'caixas');
    const unWord = totalUnidades === 1 ? form.singular : form.plural;
    return `${embStr} ${embWord} (${totalUnidades} ${unWord})`;
  }

  /* ---- 3. FORMATAÇÃO CLÍNICA E BRASÃO VETORIAL DE FEIRA DE SANTANA ---- */
  function esc(s) {
    if (window.PrescriptSanitize && typeof window.PrescriptSanitize.escapeHtml === 'function') {
      return window.PrescriptSanitize.escapeHtml(s);
    }
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  function formatPatientName(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return 'Paciente';
    const small = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
    return clean.toLowerCase().split(/\s+/).map((w, idx) =>
      (idx > 0 && small.has(w)) ? w : (w.charAt(0).toUpperCase() + w.slice(1))
    ).join(' ');
  }

  function splitPatientTwoLines(fullName, maxChars) {
    const limit = maxChars || 32;
    const name = formatPatientName(fullName);
    if (name.length <= limit) return [name, ''];
    const words = name.split(' ');
    let line1 = '';
    let i = 0;
    while (i < words.length) {
      const candidate = line1 ? `${line1} ${words[i]}` : words[i];
      if (candidate.length > limit && line1) break;
      line1 = candidate;
      i++;
    }
    return [line1, words.slice(i).join(' ')];
  }

  function formatMedName(raw) {
    let s = String(raw || '').trim();
    if (!s) return 'Medicamento controlado';
    if (s === s.toUpperCase() && s.length > 3) {
      s = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    }
    return s
      .replace(/\bLa\b/g, 'LA')
      .replace(/\bXr\b/g, 'XR')
      .replace(/\b(\d+(?:[.,]\d+)?)\s*(mg\/ml|mcg\/ml|mcg\/h|mg|mcg|g|ml|ui|u)\b/gi, (_, n, u) => {
        const lower = u.toLowerCase();
        const unit = lower === 'mg/ml' ? 'mg/mL'
          : lower === 'mcg/ml' ? 'mcg/mL'
          : lower === 'mcg/h' ? 'mcg/h'
          : lower === 'ml' ? 'mL'
          : lower;
        return `${n}\u00A0${unit}`;
      })
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatPosologia(raw) {
    let s = String(raw || '').trim();
    if (!s) return 'Conforme orientação médica.';
    s = s.replace(/^uso:\s*/i, '').trim();
    if (s) s = s.charAt(0).toUpperCase() + s.slice(1);
    return s;
  }

  function formatListaAPosologiaLine(item, formattedMed, formattedPoso) {
    const form = detectFormInfo(item);
    const concMatch = formattedMed.match(/(\d+(?:[.,]\d+)?\s*(?:mg\/mL|mcg\/mL|mcg\/h|mg|mcg|g|mL|UI))/i);
    const conc = concMatch ? concMatch[1] : '';
    const prefix = conc ? `${form.shortForm} ${conc}` : form.shortForm;

    // Versão concisa e clínica para o campo "Forma Farm. Concent. / Unid. Posologia"
    const concisePoso = formattedPoso
      .replace(/\bpor\s+via\s+oral\b\s*/gi, '')
      .replace(/\bvia\s+oral,?\s*/gi, '')
      .replace(/\bcomprimidos\b/gi, 'cp')
      .replace(/\bcomprimido\b/gi, 'cp')
      .replace(/\bc[aá]psulas\b/gi, 'cáps.')
      .replace(/\bc[aá]psula\b/gi, 'cáps.')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([.,])/g, '$1')
      .trim();

    return `${prefix} • ${concisePoso}`;
  }

  // Brasão vetorial de Feira de Santana com paleta adaptada (Azul oficial vs Amarelo monocromático)
  function buildFeiraCrestSvg(isYellow) {
    const ink = isYellow ? '#1C1914' : '#0B1F33';
    const crownFill = isYellow ? '#F5D66B' : '#B8DDF9';
    const shieldOuter = isYellow ? '#FFF9D6' : '#EAF6FF';
    const shieldInner = isYellow ? '#F2CE56' : '#7FBCEB';
    const shieldBand = isYellow ? '#FDECA6' : '#D8EEFE';
    const emblemFill = isYellow ? '#D4AC34' : '#3B82C4';
    const ribbonFill = isYellow ? '#F9DD69' : '#CBE8FD';

    return `
      <svg class="nb-crest-svg" viewBox="0 0 120 134" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M35 28H85V14H78V20H70V12H63V19H57V12H50V20H42V14H35V28Z" fill="${crownFill}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <line x1="35" y1="24" x2="85" y2="24" stroke="${ink}" stroke-width="1.8"/>
        <path d="M29 36C17 44 13 62 18 79C22 92 31 101 41 106" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M25 46C17 46 13 51 15 56M22 59C14 60 11 66 15 71M23 73C16 76 15 82 20 86M29 86C23 90 24 96 30 98" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M91 36C103 44 107 62 102 79C98 92 89 101 79 106" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M95 46C103 46 107 51 105 56M98 59C106 60 109 66 105 71M97 73C104 76 105 82 100 86M91 86C97 90 96 96 90 98" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M36 33H84V69C84 85 73 96 60 102C47 96 36 85 36 69V33Z" fill="${shieldOuter}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M41 38H79V68C79 81 70 90 60 95C50 90 41 81 41 68V38Z" fill="${shieldInner}" stroke="${ink}" stroke-width="1.6"/>
        <path d="M41 58H79V68C79 74 76 80 71 85H49C44 80 41 74 41 68V58Z" fill="${shieldBand}"/>
        <path d="M60 44V79M51 55H69" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="60" cy="67" r="7" fill="${emblemFill}" stroke="${ink}" stroke-width="2"/>
        <circle cx="49" cy="46" r="2.2" fill="${ink}"/>
        <circle cx="71" cy="46" r="2.2" fill="${ink}"/>
        <path d="M22 104C38 113 82 113 98 104L94 118C79 125 41 125 26 118L22 104Z" fill="${ribbonFill}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <text x="60" y="116.5" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="8.2" font-weight="800" fill="${ink}" letter-spacing="0.3">FEIRA DE SANTANA</text>
      </svg>
    `;
  }

  const ICO = {
    close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
    zoomIn: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>`,
    copy: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
    check: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    collapse: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`,
    prev: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>`,
    next: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>`
  };

  /* ---- 4. CONTROLADOR UNIFICADO (NotificacaoReceitaOverlay) ---- */
  const NotificacaoReceitaOverlay = {
    overlayEl: null,
    wrapperEl: null,
    shellEl: null,
    compactEl: null,
    paperEl: null,
    items: [],
    patientName: '',
    currentIndex: 0,
    isExpanded: false,
    isPaused: false,
    isClosing: false,
    remainingMs: AUTO_DISMISS_MS,
    timerStartedAt: 0,
    dismissTimer: null,
    progressRaf: null,
    keyHandler: null,

    normalizeQueue(entries) {
      if (!Array.isArray(entries)) return [];
      const seen = new Set();
      const out = [];

      entries.forEach((entry) => {
        if (!entry) return;
        // Aceita { tipo: 'A'|'B', item }, item de App.items, ou string legada
        let forcedTipo = null;
        let obj = entry;
        if (typeof entry === 'string') {
          obj = { med: entry, poso: '', data: {} };
        } else if (entry.item && typeof entry.item === 'object') {
          forcedTipo = entry.tipo || null;
          obj = entry.item;
        }

        const cls = forcedTipo
          ? { tipo: forcedTipo === 'A' ? 'A' : 'B', tipoLista: forcedTipo === 'A' ? 'A' : (classificarNotificacaoReceita(obj)?.tipoLista || 'B') }
          : (classificarNotificacaoReceita(obj) || { tipo: 'B', tipoLista: 'B' });

        const nome = formatMedName(obj.nome || obj.med || '');
        const posoBase = formatPosologia(obj.posologia || obj.poso || obj.data?.customPoso || '');
        const key = `${cls.tipo}|${nome.toUpperCase()}|${posoBase.toUpperCase()}`;
        if (seen.has(key)) return;
        seen.add(key);

        if (cls.tipo === 'A') {
          out.push({
            tipo: 'A',
            tipoLista: 'A',
            raw: obj,
            nome,
            quantidade: calcularQuantidadeReceitaAmarela(obj),
            posologia: formatListaAPosologiaLine(obj, nome, posoBase)
          });
        } else {
          out.push({
            tipo: 'B',
            tipoLista: cls.tipoLista,
            raw: obj,
            nome,
            quantidade: calcularQuantidadeReceitaAzul(obj),
            posologia: posoBase
          });
        }
      });
      return out;
    },

    destroyImmediate() {
      this.stopTimer();
      if (this.keyHandler) {
        document.removeEventListener('keydown', this.keyHandler, true);
        this.keyHandler = null;
      }
      if (this.overlayEl?.parentNode) this.overlayEl.remove();
      if (this.wrapperEl?.parentNode) this.wrapperEl.remove();
      const legacy = document.getElementById('blue-auto-reminder');
      if (legacy && legacy !== this.wrapperEl) legacy.remove();
      this.overlayEl = null;
      this.wrapperEl = null;
      this.shellEl = null;
      this.compactEl = null;
      this.paperEl = null;
      this.isExpanded = false;
      this.isPaused = false;
      this.isClosing = false;
      document.body.classList.remove('nb-expanded-open');
    },

    buildSheetInnerHtml(sheet) {
      const isYellow = sheet.tipo === 'A';
      const [patL1, patL2] = splitPatientTwoLines(this.patientName, isYellow ? 28 : 34);
      const posoLen = sheet.posologia.length;
      const posoSizeClass = posoLen > 78 ? 'is-very-long' : (posoLen > 48 ? 'is-long' : '');
      const badgeClass = isYellow ? 'is-a' : (sheet.tipoLista === 'B2' ? 'is-b2' : '');

      const leftDateHtml = isYellow
        ? `
          <div class="nb-date-line" aria-hidden="true">
            <span>Data</span>
            <span class="nb-blank-line is-day"></span>
            <span>de</span>
            <span class="nb-blank-line is-month"></span>
            <span>de</span>
            <span class="nb-blank-line is-year"></span>
          </div>
        `
        : `
          <div class="nb-date-line" aria-hidden="true">
            <span class="nb-blank-line is-day"></span>
            <span>de</span>
            <span class="nb-blank-line is-month"></span>
            <span>de</span>
            <span class="nb-blank-line is-year"></span>
          </div>
        `;

      const rightColumnHtml = isYellow
        ? `
          <div class="nb-col-right-a">
            <div class="nb-box nb-esp-box">
              <div class="nb-box-head">ESPECIALIDADE FARMACÊUTICA</div>
              <div class="nb-esp-body">
                <div class="nb-esp-name-row">
                  <span class="nb-esp-inline-lbl">Nome:</span>
                  <div class="nb-esp-line-slot">
                    <span class="nb-esp-val-name" id="nb-val-med">${esc(sheet.nome)}</span>
                  </div>
                </div>

                <div class="nb-esp-field-block">
                  <div class="nb-esp-line-val">
                    <span class="nb-esp-val-qty" id="nb-val-qty">${esc(sheet.quantidade)}</span>
                  </div>
                  <div class="nb-esp-under-lbl">Quantidade e Apresentação</div>
                </div>

                <div class="nb-esp-field-block">
                  <div class="nb-esp-line-val">
                    <span class="nb-esp-val-poso ${posoSizeClass}" id="nb-val-poso">${esc(sheet.posologia)}</span>
                  </div>
                  <div class="nb-esp-under-lbl">Forma Farm. Concent. / Unid. Posologia</div>
                </div>
              </div>
            </div>
          </div>
        `
        : `
          <div class="nb-col-right-b">
            <div class="nb-box nb-right-box">
              <div class="nb-box-head">Medicamento ou Substância</div>
              <div class="nb-right-body">
                <span class="nb-val-med" id="nb-val-med">${esc(sheet.nome)}</span>
              </div>
            </div>
            <div class="nb-box nb-right-box">
              <div class="nb-box-head">Quantidade e Forma Farmacêutica</div>
              <div class="nb-right-body">
                <span class="nb-val-qty" id="nb-val-qty">${esc(sheet.quantidade)}</span>
              </div>
            </div>
            <div class="nb-box nb-right-box">
              <div class="nb-box-head">Posologia</div>
              <div class="nb-right-body">
                <span class="nb-val-poso ${posoSizeClass}" id="nb-val-poso">${esc(sheet.posologia)}</span>
              </div>
            </div>
          </div>
        `;

      const bottomBandHtml = isYellow
        ? `
          <div class="nb-bottom-grid" aria-hidden="true">
            <div class="nb-box">
              <div class="nb-box-head">IDENTIFICAÇÃO DO COMPRADOR</div>
              <div class="nb-buyer-body">
                <div class="nb-buyer-row"><span>Nome:</span><span class="nb-rule"></span></div>
                <div class="nb-buyer-row"><span>Endereço:</span><span class="nb-rule"></span></div>
                <div class="nb-buyer-row">
                  <span>Identidade Nº:</span><span class="nb-rule is-short"></span>
                  <span>Órgão Emissor:</span><span class="nb-rule is-short"></span>
                  <span>Telefone:</span><span class="nb-rule is-short"></span>
                </div>
              </div>
            </div>

            <div class="nb-box">
              <div class="nb-box-head">IDENTIFICAÇÃO DO FORNECEDOR</div>
              <div class="nb-supplier-body is-lista-a">
                <div class="nb-sup-a-block">
                  <span class="nb-sup-a-rule"></span>
                  <span class="nb-sup-a-caption">Nome:</span>
                </div>
                <div class="nb-sup-a-block">
                  <span class="nb-supplier-date">___ / ___ / ___</span>
                  <span class="nb-sup-a-caption">Data</span>
                </div>
              </div>
            </div>
          </div>

          <div class="nb-legal-footer" aria-hidden="true">
            <span>Dados da Gráfica: Nome - Endereço Completo - CGC</span>
          </div>
        `
        : `
          <div class="nb-bottom-grid" aria-hidden="true">
            <div class="nb-box">
              <div class="nb-box-head">IDENTIFICAÇÃO DO COMPRADOR</div>
              <div class="nb-buyer-body">
                <div class="nb-buyer-row"><span>Nome:</span><span class="nb-rule"></span></div>
                <div class="nb-buyer-row"><span>Endereço:</span><span class="nb-rule"></span></div>
                <div class="nb-buyer-row"><span>Telefone:</span><span class="nb-rule"></span></div>
                <div class="nb-buyer-row">
                  <span>Identidade Nº:</span><span class="nb-rule is-short"></span>
                  <span>Órgão Emissor:</span><span class="nb-rule is-short"></span>
                </div>
              </div>
            </div>

            <div class="nb-box">
              <div class="nb-box-head">CARIMBO DO FORNECEDOR</div>
              <div class="nb-supplier-body">
                <span class="nb-supplier-date">___/___/___</span>
              </div>
            </div>
          </div>

          <div class="nb-legal-footer" aria-hidden="true">
            <span>Dados da Gráfica: Nome - Endereço Completo - CGC</span>
            <span class="nb-legal-right">
              <span>Numeração desta impressão: de</span>
              <span class="nb-legal-blank"></span>
              <span>a</span>
              <span class="nb-legal-blank"></span>
            </span>
          </div>
        `;

      return `
        <div class="nb-top-grid">
          <div class="nb-col-left">
            <div>
              <div class="nb-doc-title">NOTIFICAÇÃO DE RECEITA</div>
              <div class="nb-id-row">
                <div class="nb-uf-num-box" aria-label="Campos UF e Número em branco conforme Portaria 344/98">
                  <div class="nb-uf-cell"><span class="nb-notch-lbl">UF</span></div>
                  <div class="nb-num-cell"><span class="nb-notch-lbl">NÚMERO</span></div>
                </div>
                <div class="nb-letter-badge ${badgeClass}" id="nb-letter-badge">${esc(sheet.tipoLista)}</div>
              </div>
            </div>

            ${leftDateHtml}

            <div class="nb-sig-block" aria-hidden="true">
              <div class="nb-sig-rule"></div>
              <div class="nb-sig-caption">Assinatura do Emitente</div>
            </div>
          </div>

          <div class="nb-col-center">
            <div class="nb-box">
              <div class="nb-box-head">IDENTIFICAÇÃO DO EMITENTE</div>
              <div class="nb-emitente-body">
                <div class="nb-crest-wrap">${buildFeiraCrestSvg(isYellow)}</div>
                <div class="nb-emitente-text">
                  <div class="nb-emit-strong">Prefeitura Municipal de Feira de Santana</div>
                  <div>Secretaria Municipal de Saúde</div>
                  <div>Av. João Durval Carneiro, s/nº - Estação Nova</div>
                  <div>Telefone: (75) 3612-6600</div>
                  <div>Feira de Santana - Ba</div>
                </div>
              </div>
            </div>

            <div class="nb-patient-area">
              <div class="nb-patient-row">
                <span class="nb-patient-lbl">Paciente:</span>
                <div class="nb-patient-line-slot">
                  <span class="nb-patient-name-val" id="nb-val-patient-1">${esc(patL1)}</span>
                </div>
              </div>
              <div class="nb-patient-row-2">
                <span class="nb-patient-name-val" id="nb-val-patient-2">${esc(patL2)}</span>
              </div>
            </div>
          </div>

          ${rightColumnHtml}
        </div>

        ${bottomBandHtml}
      `;
    },

    buildCompactInnerHtml(sheet) {
      const isYellow = sheet.tipo === 'A';
      const letterClass = isYellow ? 'is-a' : (sheet.tipoLista === 'B2' ? 'is-b2' : '');
      const tagText = isYellow ? 'Talão\nAmarelo' : 'Talão\nAzul';

      return `
        <div class="nb-c-left" aria-hidden="true">
          <div class="nb-c-letter ${letterClass}" id="nb-c-letter">${esc(sheet.tipoLista)}</div>
          <div class="nb-c-tag">${esc(tagText).replace('\n', '<br>')}</div>
        </div>
        <div class="nb-c-body">
          <div class="nb-c-row-top">
            <span class="nb-c-med" id="nb-c-med">${esc(sheet.nome)}</span>
            <span class="nb-c-qty" id="nb-c-qty">${esc(sheet.quantidade)}</span>
          </div>
          <div class="nb-c-poso" id="nb-c-poso">${esc(sheet.posologia)}</div>
          <div class="nb-c-footer">
            <span class="nb-c-patient">Paciente: <strong id="nb-c-patient">${esc(formatPatientName(this.patientName))}</strong></span>
            <span class="nb-c-actions">
              <button type="button" class="nb-c-btn" id="nb-c-copy-btn" title="Copiar dados para transcrição">${ICO.copy}<span>Copiar</span></button>
              <button type="button" class="nb-c-btn" id="nb-c-expand-btn" title="Ver talão oficial completo">${ICO.zoomIn}<span>Ver talão</span></button>
            </span>
          </div>
        </div>
        <div class="nb-progress-track" aria-hidden="true"><div class="nb-progress-fill" id="nb-progress-fill"></div></div>
      `;
    },

    show(patientName, entries) {
      const normalized = this.normalizeQueue(entries);
      if (!normalized.length) return;

      this.destroyImmediate();

      this.items = normalized;
      this.patientName = patientName || 'Paciente';
      this.currentIndex = 0;
      this.isExpanded = false;
      this.isPaused = false;
      this.isClosing = false;
      this.remainingMs = AUTO_DISMISS_MS;

      const overlay = document.createElement('div');
      overlay.className = 'notificacao-b-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.addEventListener('click', () => {
        if (this.isExpanded) this.toggleExpanded(false);
      });

      const wrapper = document.createElement('div');
      wrapper.id = 'blue-auto-reminder';
      wrapper.className = 'notificacao-b-wrapper';
      wrapper.setAttribute('role', 'region');
      wrapper.setAttribute('aria-label', 'Lembrete representativo de Notificação de Receita Controlada');

      const multi = normalized.length > 1;

      wrapper.innerHTML = `
        <div class="nb-card-shell" id="nb-card-shell">
          <div class="nb-expanded-toolbar">
            <button type="button" class="nb-exp-pill-btn" id="nb-exp-copy-btn" title="Copiar resumo para transcrição">
              ${ICO.copy}<span>Copiar</span>
            </button>
            <button type="button" class="nb-exp-pill-btn" id="nb-collapse-btn" aria-label="Recolher visualização">
              ${ICO.collapse}<span>Recolher · Esc</span>
            </button>
          </div>
          <button type="button" class="nb-close-btn" id="nb-close-btn" aria-label="Fechar lembrete de notificação" title="Fechar">
            ${ICO.close}
          </button>

          <div class="nb-compact-card nb-surface-anim" id="nb-compact-card" title="Clique para ver o talão completo" tabindex="0"></div>
          <div class="nb-paper nb-surface-anim" id="nb-paper" tabindex="0"></div>
        </div>

        ${multi ? `
          <div class="nb-pager-pill" id="nb-pager-pill" role="group" aria-label="Alternar notificações de receita">
            <button type="button" class="nb-pager-btn" id="nb-pager-prev" aria-label="Notificação anterior">${ICO.prev}</button>
            <span class="nb-pager-count" id="nb-pager-count">1 / ${normalized.length}</span>
            <button type="button" class="nb-pager-btn" id="nb-pager-next" aria-label="Próxima notificação">${ICO.next}</button>
            <span class="nb-pager-sep">•</span>
            <span class="nb-pager-dot" id="nb-pager-dot" aria-hidden="true"></span>
            <span class="nb-pager-label" id="nb-pager-label"></span>
          </div>
        ` : ''}
      `;

      document.body.appendChild(overlay);
      document.body.appendChild(wrapper);

      this.overlayEl = overlay;
      this.wrapperEl = wrapper;
      this.shellEl = wrapper.querySelector('#nb-card-shell');
      this.compactEl = wrapper.querySelector('#nb-compact-card');
      this.paperEl = wrapper.querySelector('#nb-paper');

      this.renderCurrentItem(0);
      this.bindEvents();

      void wrapper.offsetWidth;
      wrapper.classList.add('is-open');

      this.startTimer();
    },

    copySummary(btn) {
      const sheet = this.items[this.currentIndex];
      if (!sheet) return;
      const tipoTxt = sheet.tipo === 'A' ? 'Notificação de Receita A (Amarela)' : `Notificação de Receita ${sheet.tipoLista} (Azul)`;
      const summary = `${tipoTxt}\nPaciente: ${formatPatientName(this.patientName)}\nMedicamento: ${sheet.nome}\nQuantidade: ${sheet.quantidade}\nPosologia: ${sheet.posologia}`;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(summary).catch(() => {});
        }
      } catch (_) {}
      if (btn) {
        btn.classList.add('is-copied');
        btn.innerHTML = `${ICO.check}<span>Copiado</span>`;
        setTimeout(() => {
          if (!btn.isConnected) return;
          btn.classList.remove('is-copied');
          btn.innerHTML = `${ICO.copy}<span>Copiar</span>`;
        }, 1600);
      }
    },

    renderCurrentItem(direction) {
      const sheet = this.items[this.currentIndex];
      if (!sheet || !this.paperEl || !this.compactEl || !this.wrapperEl) return;

      const isYellow = sheet.tipo === 'A';
      [this.compactEl, this.paperEl].forEach((el) => {
        el.classList.toggle('notificacao--amarela', isYellow);
        el.classList.toggle('notificacao--azul', !isYellow);
        el.dataset.tipoNotificacao = sheet.tipo;
      });

      this.compactEl.innerHTML = this.buildCompactInnerHtml(sheet);
      this.paperEl.innerHTML = this.buildSheetInnerHtml(sheet);

      // Rebind botões internos do cartão compacto recém-renderizado
      this.compactEl.querySelector('#nb-c-copy-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.copySummary(e.currentTarget);
      });
      this.compactEl.querySelector('#nb-c-expand-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleExpanded(true);
      });

      if (direction !== 0 && !global.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        const activeSurface = this.isExpanded ? this.paperEl : this.compactEl;
        activeSurface.classList.remove('is-slide-next', 'is-slide-prev');
        void activeSurface.offsetWidth;
        activeSurface.classList.add(direction > 0 ? 'is-slide-next' : 'is-slide-prev');
      }

      const countEl = this.wrapperEl.querySelector('#nb-pager-count');
      const dotEl = this.wrapperEl.querySelector('#nb-pager-dot');
      const lblEl = this.wrapperEl.querySelector('#nb-pager-label');
      if (countEl) countEl.textContent = `${this.currentIndex + 1} / ${this.items.length}`;
      if (dotEl) dotEl.classList.toggle('is-yellow', isYellow);
      if (lblEl) {
        lblEl.textContent = isYellow
          ? 'Receita Amarela (A)'
          : `Receita Azul (${sheet.tipoLista})`;
      }
    },

    stepPage(delta) {
      if (this.items.length <= 1) return;
      this.currentIndex = (this.currentIndex + delta + this.items.length) % this.items.length;
      this.renderCurrentItem(delta);
      this.resetTimerIfDiscrete();
    },

    toggleExpanded(expand) {
      if (!this.wrapperEl || !this.shellEl || this.isClosing) return;
      const target = typeof expand === 'boolean' ? expand : !this.isExpanded;
      if (target === this.isExpanded) return;

      const reduced = !!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const shell = this.shellEl;
      const first = !reduced ? shell.getBoundingClientRect() : null;

      this.isExpanded = target;
      this.wrapperEl.classList.toggle('is-expanded', target);
      this.overlayEl?.classList.toggle('is-visible', target);
      document.body.classList.toggle('nb-expanded-open', target);
      if (this.paperEl) {
        this.paperEl.title = target ? '' : 'Clique para ampliar e ler';
      }

      if (target) {
        this.pauseTimer();
      } else if (!this.isPaused) {
        this.resumeTimer();
      }

      if (reduced || !first) return;

      const last = shell.getBoundingClientRect();
      if (!last.width || !last.height) return;

      const dx = (first.left + first.width / 2) - (last.left + last.width / 2);
      const dy = (first.top + first.height / 2) - (last.top + last.height / 2);
      const sx = first.width / last.width;
      const sy = first.height / last.height;

      shell.classList.remove('is-flipping');
      shell.style.setProperty('transition', 'none', 'important');
      shell.style.setProperty('transform', `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, 'important');

      void shell.offsetWidth;

      shell.style.removeProperty('transition');
      shell.classList.add('is-flipping');
      shell.style.setProperty('transform', 'translate3d(0, 0, 0) scale(1, 1)', 'important');

      setTimeout(() => {
        if (!shell.isConnected) return;
        shell.classList.remove('is-flipping');
        shell.style.removeProperty('transform');
      }, 260);
    },

    dismiss() {
      if (!this.wrapperEl || this.isClosing) return;
      this.isClosing = true;
      this.stopTimer();
      this.overlayEl?.classList.remove('is-visible');
      this.wrapperEl.classList.remove('is-open');
      this.wrapperEl.classList.add('is-closing');
      setTimeout(() => this.destroyImmediate(), 190);
    },

    startTimer() {
      this.stopTimer();
      if (this.isExpanded || this.isPaused) return;
      this.timerStartedAt = performance.now();
      this.dismissTimer = setTimeout(() => this.dismiss(), this.remainingMs);
      this.tickProgress();
    },

    tickProgress() {
      if (this.progressRaf) cancelAnimationFrame(this.progressRaf);
      const step = () => {
        if (!this.wrapperEl || this.isClosing || this.isExpanded || this.isPaused) return;
        const fill = this.wrapperEl.querySelector('#nb-progress-fill');
        const elapsed = performance.now() - this.timerStartedAt;
        const left = Math.max(0, this.remainingMs - elapsed);
        const ratio = Math.max(0, Math.min(1, left / AUTO_DISMISS_MS));
        if (fill) fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
        if (left > 0) this.progressRaf = requestAnimationFrame(step);
      };
      this.progressRaf = requestAnimationFrame(step);
    },

    pauseTimer() {
      if (this.dismissTimer) {
        clearTimeout(this.dismissTimer);
        this.dismissTimer = null;
        const elapsed = performance.now() - this.timerStartedAt;
        this.remainingMs = Math.max(1200, this.remainingMs - elapsed);
      }
      if (this.progressRaf) {
        cancelAnimationFrame(this.progressRaf);
        this.progressRaf = null;
      }
    },

    resumeTimer() {
      if (this.isExpanded || this.isPaused || this.isClosing) return;
      this.startTimer();
    },

    resetTimerIfDiscrete() {
      this.remainingMs = AUTO_DISMISS_MS;
      const fill = this.wrapperEl?.querySelector('#nb-progress-fill');
      if (fill) fill.style.transform = 'scaleX(1)';
      if (!this.isExpanded && !this.isPaused) this.startTimer();
    },

    stopTimer() {
      if (this.dismissTimer) {
        clearTimeout(this.dismissTimer);
        this.dismissTimer = null;
      }
      if (this.progressRaf) {
        cancelAnimationFrame(this.progressRaf);
        this.progressRaf = null;
      }
    },

    bindEvents() {
      const w = this.wrapperEl;
      if (!w) return;

      const closeBtn = w.querySelector('#nb-close-btn');
      const collapseBtn = w.querySelector('#nb-collapse-btn');
      const expCopyBtn = w.querySelector('#nb-exp-copy-btn');
      const prevBtn = w.querySelector('#nb-pager-prev');
      const nextBtn = w.querySelector('#nb-pager-next');
      const compact = this.compactEl;
      const shell = this.shellEl;
      const pager = w.querySelector('#nb-pager-pill');

      closeBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dismiss();
      });

      collapseBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleExpanded(false);
      });

      expCopyBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.copySummary(expCopyBtn);
      });

      prevBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stepPage(-1);
      });

      nextBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stepPage(1);
      });

      compact?.addEventListener('click', (e) => {
        const sel = global.getSelection ? global.getSelection().toString() : '';
        if (sel && sel.trim().length > 0) return;
        if (!this.isExpanded) {
          e.stopPropagation();
          this.toggleExpanded(true);
        }
      });

      compact?.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !this.isExpanded) {
          e.preventDefault();
          this.toggleExpanded(true);
        }
      });

      const onEnter = () => {
        this.isPaused = true;
        this.pauseTimer();
      };
      const onLeave = () => {
        this.isPaused = false;
        if (!this.isExpanded) this.resumeTimer();
      };

      [shell, pager].forEach((node) => {
        if (!node) return;
        node.addEventListener('mouseenter', onEnter);
        node.addEventListener('mouseleave', onLeave);
        node.addEventListener('focusin', onEnter);
        node.addEventListener('focusout', () => {
          if (!w.contains(document.activeElement)) onLeave();
        });
      });

      this.keyHandler = (e) => {
        if (!this.wrapperEl || this.isClosing) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (this.isExpanded) this.toggleExpanded(false);
          else this.dismiss();
        } else if (this.items.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          const tag = (e.target?.tagName || '').toLowerCase();
          if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
          if (this.isExpanded || w.contains(document.activeElement)) {
            e.preventDefault();
            this.stepPage(e.key === 'ArrowRight' ? 1 : -1);
          }
        }
      };
      document.addEventListener('keydown', this.keyHandler, true);
    }
  };

  global.classificarNotificacaoReceita = classificarNotificacaoReceita;
  global.calcularQuantidadeReceitaAzul = calcularQuantidadeReceitaAzul;
  global.calcularQuantidadeReceitaAmarela = calcularQuantidadeReceitaAmarela;
  global.NotificacaoReceitaOverlay = NotificacaoReceitaOverlay;
  global.PrescriptNotificacaoB = NotificacaoReceitaOverlay;
})(window);
