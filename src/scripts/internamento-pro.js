/**
 * ============================================================================
 * PRESCRIPT CLOUD — MÓDULO DE PRESCRIÇÃO DE INTERNAMENTO SIMPLIFICADO (v4)
 * ============================================================================
 * Projetado para máxima clareza por médicos com pouca afinidade tecnológica:
 * - Fluxo linear em 3 passos (Identificação -> Medicações/Atalhos -> Imprimir)
 * - Oculta campos ambulatoriais irrelevantes (Lote, Frações, Embalagem, Guia)
 * - Atalhos de 1 clique visíveis na tela (Haldol+Fenergam, SSVV, Dipirona, Dieta)
 * - Repetir última prescrição do paciente em 1 clique (App.db)
 * - Opções explícitas em português simples (Horários, Quantos dias, Data)
 * - Um único botão principal de impressão no rodapé com resumo vivo
 * - Controles explícitos em cada item (Linha 01..09, ↑, ↓, Editar, Excluir)
 * - Destaque "Espelho da Folha" ao vivo conectando o campo à folha branca A4
 * ============================================================================
 */
(function () {
  'use strict';

  /* --------------------------------------------------------------------------
     COORDENADAS EXATAS DA FOLHA OFICIAL (1755×1240 — PRESCRIÇÃO MÉDICA ATUALIZADA)
     -------------------------------------------------------------------------- */
  const ROW_BOUNDS_Y = [37.98, 42.58, 47.18, 51.77, 56.37, 60.97, 65.56, 70.16, 74.76, 79.35];
  const COL_BOUNDS_X = [53.05, 56.41, 59.77, 63.93, 67.29, 71.51, 74.93, 78.29, 81.65, 85.01, 89.23, 93.45, 97.44];
  const HOURS = ['06', '08', '10', '12', '14', '16', '18', '20', '22', '00', '02', '04'];
  const COPIES_CYCLE = [1, 2, 3, 5];
  const PRONTUARIO_STORE_KEY = 'prescript_ward_prontuarios_v1';

  /* --------------------------------------------------------------------------
     PROTOCOLOS CLÍNICOS & KITS RÁPIDOS (CAPS III / ENFERMARIA)
     -------------------------------------------------------------------------- */
  const WARD_PROTOCOLS = [
    // Psiquiatria / Emergência
    {
      id: 'ward-sos-haldol-fenergan',
      cat: 'psiquiatria',
      tag: 'SOS',
      title: 'Haloperidol + Prometazina (Fenergam) IM — SOS Agitação',
      desc: '01 ampola de cada IM em caso de agitação psicomotora, até 3x/dia.',
      value: 'SE APM, HALOPERIDOL 5MG/ML + PROMETAZINA 25MG/ML — 01 AMPOLA DE CADA IM, ATÉ 3X/DIA.'
    },
    {
      id: 'ward-sos-contencao',
      cat: 'psiquiatria',
      tag: 'CONDUTA',
      title: 'Contenção Mecânica (até 2 horas)',
      desc: 'Se risco iminente em agitação grave, com reavaliação periódica.',
      value: 'CONTENÇÃO MECÂNICA DE ATÉ 2 HORAS SE NECESSÁRIO, COM REAVALIAÇÃO.'
    },
    {
      id: 'ward-sos-diazepam',
      cat: 'psiquiatria',
      tag: 'SOS',
      title: 'Diazepam 10 mg VO — SOS Agitação / Crise',
      desc: '01 comprimido via oral em caso de ansiedade intensa, agitação ou insônia.',
      value: 'SE AGITAÇÃO OU INSÔNIA, DIAZEPAM 10MG — 01 COMPRIMIDO VIA ORAL (SOS).'
    },
    {
      id: 'ward-sos-olanzapina',
      cat: 'psiquiatria',
      tag: 'SOS',
      title: 'Olanzapina 10 mg VO — SOS Agitação',
      desc: '01 comprimido via oral se agitação psicomotora, até 2x/dia.',
      value: 'SE AGITAÇÃO, OLANZAPINA 10MG — 01 COMPRIMIDO VIA ORAL ATÉ 2X/DIA (SOS).'
    },
    {
      id: 'ward-sos-clorpromazina',
      cat: 'psiquiatria',
      tag: 'SOS',
      title: 'Clorpromazina 25 mg/mL IM — SOS Agitação Grave',
      desc: '01 ampola IM profunda se agitação refratária (aferir PA antes).',
      value: 'SE AGITAÇÃO GRAVE, CLORPROMAZINA 25MG/ML — 01 AMPOLA IM (AFERIR PA).'
    },

    // Sintomáticos Clínicos
    {
      id: 'ward-sos-dipirona',
      cat: 'sintomaticos',
      tag: 'SOS',
      title: 'Dipirona 500 mg VO — SOS Dor ou Febre',
      desc: '01 comprimido via oral até de 6/6h se dor ou Tax ≥ 37,8 °C.',
      value: 'SE DOR OU FEBRE (≥ 37,8°C), DIPIRONA 500MG — 01 COMP VO ATÉ 6/6H.'
    },
    {
      id: 'ward-sos-plasil',
      cat: 'sintomaticos',
      tag: 'SOS',
      title: 'Metoclopramida 10 mg VO/IM — SOS Náuseas / Vômitos',
      desc: '01 comprimido VO ou 01 ampola IM até de 8/8h se náuseas ou vômitos.',
      value: 'SE NÁUSEAS OU VÔMITOS, METOCLOPRAMIDA 10MG VO/IM ATÉ 8/8H (SOS).'
    },
    {
      id: 'ward-sos-captopril',
      cat: 'sintomaticos',
      tag: 'SOS',
      title: 'Captopril 25 mg VO — SOS PA ≥ 160×100 mmHg',
      desc: '01 comprimido via oral se hipertensão sintomática; reavaliar em 30 min.',
      value: 'SE PA ≥ 160X100 MMHG SINTOMÁTICA, CAPTOPRIL 25MG — 01 COMP VO (SOS).'
    },
    {
      id: 'ward-sint-omeprazol',
      cat: 'sintomaticos',
      tag: 'HORARIO',
      hours: ['06'],
      title: 'Omeprazol 20 mg VO — Em jejum (06h)',
      desc: '01 cápsula via oral pela manhã em jejum para proteção gástrica.',
      value: 'OMEPRAZOL 20 MG',
      poso: 'Tomar 01 cápsula via oral em jejum.',
      doseData: { m: 1, t: 0, n: 0, obs: 'Em jejum' }
    },

    // Cuidados de Enfermaria
    {
      id: 'ward-care-ssvv',
      cat: 'cuidados',
      tag: 'CONDUTA',
      hours: ['06', '12', '18', '00'],
      title: 'Sinais Vitais (SSVV) de 6/6h + Observação Contínua',
      desc: 'Aferir PA, FC, FR, Tax e SatO2 a cada 6 horas e observar comportamento.',
      value: 'AFERIR SINAIS VITAIS (SSVV) DE 6/6H E MANTER OBSERVAÇÃO CONTÍNUA.'
    },
    {
      id: 'ward-care-dieta',
      cat: 'cuidados',
      tag: 'CONDUTA',
      title: 'Dieta Livre Assistida + Hidratação Oral',
      desc: 'Estimular aceitação alimentar e ingesta hídrica fracionada.',
      value: 'DIETA LIVRE ASSISTIDA + ESTIMULAR HIDRATAÇÃO ORAL.'
    },
    {
      id: 'ward-care-hgt',
      cat: 'cuidados',
      tag: 'CONDUTA',
      hours: ['06', '12', '18', '00'],
      title: 'Glicemia Capilar (HGT) de 6/6h',
      desc: 'Monitorar HGT antes das refeições principais e à noite; comunicar alterações.',
      value: 'GLICEMIA CAPILAR (HGT) DE 6/6H — COMUNICAR SE < 70 OU > 250 MG/DL.'
    }
  ];

  const WARD_KITS = [
    {
      id: 'kit-agitacao',
      label: 'Kit Agitação CAPS III',
      ids: ['ward-sos-haldol-fenergan', 'ward-sos-contencao', 'ward-care-ssvv']
    },
    {
      id: 'kit-sintomaticos',
      label: 'Kit Sintomáticos',
      ids: ['ward-sos-dipirona', 'ward-sos-plasil']
    },
    {
      id: 'kit-admissao',
      label: 'Kit Admissão',
      ids: ['ward-care-dieta', 'ward-care-ssvv', 'ward-sos-dipirona']
    }
  ];

  /* --------------------------------------------------------------------------
     ESTADO DO MÓDULO
     -------------------------------------------------------------------------- */
  let wardModeActive = false;
  let viewingWard = false;
  let cachedProntuario = '';
  let lastPatientKey = '';
  let memProntuarioMap = {};
  let prontSaveDebounceTimer = null;
  let sosModalKeyHandler = null;
  let dateMode = 'today'; // 'today' | 'custom' | 'blank'
  let customDateISO = ''; // 'YYYY-MM-DD'
  let wardCopies = 1;
  let autoSchedule = false;
  let pendingSync = false;
  let pendingListEnhance = false;
  let resetConfirmTimer = null;
  let activeModalTab = 'psiquiatria';
  let helperTipDismissed = false;
  let dismissedRepeatKey = '';
  let currentRepeatCandidate = null; // { key, record }
  let activeMirror = { type: null, rowIdx: -1 };
  let flashTimer = null;
  let lastKnownItemCount = 0;
  let openSeq = 0;

  function getApp() {
    try {
      if (typeof App !== 'undefined' && App) return App;
    } catch (_) {}
    return window.App || null;
  }

  function escapeHtml(str) {
    if (window.PrescriptSanitize && typeof window.PrescriptSanitize.escapeHtml === 'function') {
      return window.PrescriptSanitize.escapeHtml(str);
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  /* --------------------------------------------------------------------------
     PERSISTÊNCIA DE PRONTUÁRIO POR PACIENTE (LGPD: memória em nuvem/anônimo)
     -------------------------------------------------------------------------- */
  function isProtectedLocalStorageMode() {
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) return true;
    const app = getApp();
    if (app && !app.isLoggedIn) return true;
    return false;
  }

  function readProntuarioMap() {
    if (isProtectedLocalStorageMode()) return { ...memProntuarioMap };
    try {
      const raw = localStorage.getItem(PRONTUARIO_STORE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveProntuarioForPatient(patientName, pront) {
    const key = String(patientName || '').trim().toUpperCase();
    const val = String(pront || '').trim();
    if (key.length < 3 || !val) return;
    memProntuarioMap[key] = val;
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      window.PrescriptRealtimeSync.upsertPatient({ nome: key, prontuario: val });
      return;
    }
    if (isProtectedLocalStorageMode()) return;
    try {
      const map = readProntuarioMap();
      map[key] = val;
      const keys = Object.keys(map);
      if (keys.length > 250) delete map[keys[0]];
      localStorage.setItem(PRONTUARIO_STORE_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function lookupProntuarioForPatient(patientName) {
    const key = String(patientName || '').trim().toUpperCase();
    if (key.length < 3) return '';
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      const cloudPat = window.PrescriptRealtimeSync.getPatientByName(key);
      if (cloudPat?.prontuario) return String(cloudPat.prontuario);
      return memProntuarioMap[key] || '';
    }
    if (isProtectedLocalStorageMode()) return memProntuarioMap[key] || '';
    const map = readProntuarioMap();
    return map[key] || '';
  }

  function scheduleProntuarioPersist(patientName, pront) {
    if (prontSaveDebounceTimer) clearTimeout(prontSaveDebounceTimer);
    prontSaveDebounceTimer = setTimeout(() => {
      prontSaveDebounceTimer = null;
      saveProntuarioForPatient(patientName, pront);
    }, 450);
  }

  function flushProntuarioPersist() {
    if (prontSaveDebounceTimer) {
      clearTimeout(prontSaveDebounceTimer);
      prontSaveDebounceTimer = null;
      const pat = document.getElementById('patient-name');
      if (pat && pat.value.trim() && cachedProntuario) {
        saveProntuarioForPatient(pat.value, cachedProntuario);
      }
    }
  }

  /* --------------------------------------------------------------------------
     CÁLCULO DE DATAS, RESUMOS CLAROS E FORMATAÇÃO CLÍNICA
     -------------------------------------------------------------------------- */
  function getBaseDate() {
    if (dateMode === 'custom' && customDateISO) {
      const parts = customDateISO.split('-').map(Number);
      if (parts.length === 3 && !parts.some(Number.isNaN)) {
        return new Date(parts[0], parts[1] - 1, parts[2]);
      }
    }
    return new Date();
  }

  function getDatePartsForCopy(copyOffsetDays = 0) {
    if (dateMode === 'blank') {
      return { dd: '', mm: '', yyyy: '', isBlank: true };
    }
    const d = getBaseDate();
    if (copyOffsetDays) d.setDate(d.getDate() + copyOffsetDays);
    return {
      dd: String(d.getDate()).padStart(2, '0'),
      mm: String(d.getMonth() + 1).padStart(2, '0'),
      yyyy: String(d.getFullYear()),
      isBlank: false
    };
  }

  function formatShortDate(copyOffsetDays = 0) {
    const p = getDatePartsForCopy(copyOffsetDays);
    if (p.isBlank) return '';
    return `${p.dd}/${p.mm}`;
  }

  function buildCopiesSummaryText() {
    if (dateMode === 'blank') {
      return wardCopies === 1
        ? 'Imprime 1 folha sem data (para preencher à mão)'
        : `Imprime ${wardCopies} folhas sem data (para preencher à mão)`;
    }
    if (wardCopies === 1) {
      const d0 = formatShortDate(0);
      return dateMode === 'today'
        ? `Imprime 1 folha com a data de hoje (${d0})`
        : `Imprime 1 folha com a data ${d0}`;
    }
    const dates = [];
    for (let i = 0; i < wardCopies; i++) dates.push(formatShortDate(i));
    if (dates.length <= 3) {
      const last = dates.pop();
      return `Imprime ${wardCopies} folhas com datas seguidas: ${dates.join(', ')} e ${last}`;
    }
    return `Imprime ${wardCopies} folhas com datas seguidas (${dates[0]} até ${dates[dates.length - 1]})`;
  }

  function buildPrintSubLabel(itemCount) {
    if (itemCount === 0) return 'Adicione medicações acima para imprimir';
    const itemWord = itemCount === 1 ? '1 item' : `${itemCount} itens`;
    const dayWord = wardCopies === 1 ? '1 dia' : `${wardCopies} dias`;
    if (dateMode === 'blank') return `${itemWord} · ${dayWord} (sem data)`;
    if (wardCopies === 1) {
      return dateMode === 'today'
        ? `${itemWord} · 1 dia (hoje)`
        : `${itemWord} · 1 dia (${formatShortDate(0)})`;
    }
    return `${itemWord} · ${dayWord} (${formatShortDate(0)} a ${formatShortDate(wardCopies - 1)})`;
  }

  function formatDoseNum(val) {
    const v = parseFloat(val) || 0;
    if (v === 0) return '00';
    if (v === 0.25) return '1/4';
    if (v === 0.5) return '1/2';
    if (v === 0.75) return '3/4';
    if (v < 10 && Number.isInteger(v)) return '0' + v;
    return String(v).replace('.', ',');
  }

  function formatHourMark(item, hour) {
    const isInject = item && ((item.data && item.data.type === 'INJECT') || /\b(INJ|INJET[AÁ]VEL|AMPOLA|DECANOATO)\b/i.test(String(item.med || '')));
    const m = parseFloat(item?.data?.m) || 0;
    if (isInject) return m > 0 ? formatDoseNum(m) : '•';
    if (Array.isArray(item?.data?.q4) && item.data.q4.length === 4) {
      const q4Map = { '06': item.data.q4[0], '12': item.data.q4[1], '18': item.data.q4[2], '00': item.data.q4[3] };
      const qv = parseFloat(q4Map[hour]) || 0;
      if (qv > 0) return formatDoseNum(qv);
    }
    const t = parseFloat(item?.data?.t) || 0;
    const n = parseFloat(item?.data?.n) || 0;
    if (hour === '08' && m > 0) return formatDoseNum(m);
    if (hour === '14' && t > 0) return formatDoseNum(t);
    if ((hour === '20' || hour === '22') && n > 0) return formatDoseNum(n);
    const nonZero = [m, t, n].filter((v) => v > 0);
    if (nonZero.length === 1) return formatDoseNum(nonZero[0]);
    if (nonZero.length > 1 && nonZero.every((v) => v === nonZero[0])) return formatDoseNum(nonZero[0]);
    return '•';
  }

  function getAutoHoursForItem(item) {
    if (!item) return [];
    if (isWardSpecialItem(item)) return [];
    if (item.data && (item.data.sos || item.data.condition)) return [];
    const isInject = (item.data && item.data.type === 'INJECT') || /\b(INJ|INJET[AÁ]VEL|AMPOLA|DECANOATO)\b/i.test(String(item.med || ''));
    const m = parseFloat(item?.data?.m) || 0;
    if (isInject) return m > 0 ? ['08'] : [];

    // Bug #12: preserva 4 horários explícitos (06, 12, 18, 00) quando há vetor q4 ou frequência 6/6h
    if (Array.isArray(item?.data?.q4) && item.data.q4.length === 4) {
      const slots4 = ['06', '12', '18', '00'];
      return slots4.filter((_, i) => (parseFloat(item.data.q4[i]) || 0) > 0);
    }
    const freq = parseInt(item?.data?.freq, 10);
    if (freq === 6) return ['06', '12', '18', '00'];
    if (freq === 8) return ['08', '14', '20'];
    if (freq === 12) return ['08', '20'];
    if (freq === 24) return ['08'];

    const t = parseFloat(item?.data?.t) || 0;
    const n = parseFloat(item?.data?.n) || 0;
    const out = [];
    if (m > 0) out.push('08');
    if (t > 0) out.push('14');
    if (n > 0) out.push('20');
    return out;
  }

  function getEffectiveHours(item) {
    if (!item) return [];
    if (Array.isArray(item.wardHours)) return item.wardHours;
    return autoSchedule ? getAutoHoursForItem(item) : [];
  }

  function isWardSpecialItem(item) {
    if (!item) return false;
    if (item.data && (item.data.type === 'SOS' || item.data.type === 'CONDUTA')) return true;
    return Boolean(item.med && /\b(SOS|CONTENÇÃO|CONTENCAO|SE APM|MECÂNICA|MECANICA|SINAIS VITAIS|SSVV|DIETA LIVRE|GLICEMIA CAPILAR)\b/i.test(item.med));
  }

  function getWardGroupRank(item) {
    if (!item) return 0;
    const t = item.data && item.data.type;
    if (t === 'SOS') return 2;
    if (t === 'CONDUTA' || item.usage === 'CONDUTA') return 1;
    const med = String(item.med || '');
    if (/\b(CONTENÇÃO|CONTENCAO|MECÂNICA|MECANICA|SINAIS VITAIS|SSVV|DIETA LIVRE|GLICEMIA CAPILAR)\b/i.test(med)) return 1;
    if (/\b(SOS|SE APM)\b/i.test(med) || item.usage === 'SOS') return 2;
    return 0;
  }

  function buildWardUsageText(item, medName, mNum, tNum, nNum, obsText) {
    let raw = String(item?.poso || '')
      .replace(/<br\s*\/?>/gi, ' · ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (raw) {
      raw = raw.replace(/^uso:\s*/i, '').trim();
    } else if (mNum > 0 || tNum > 0 || nNum > 0) {
      const isDrops = (item?.data?.type === 'LIQUID') || /\b(GOTAS?|SOLU[ÇC][ÃA]O|XAROPE)\b/i.test(medName);
      const isCaps = /\bC[ÁA]PS/i.test(medName);
      const unitFor = (n) => {
        if (isDrops) return n > 1 ? 'gotas' : 'gota';
        if (isCaps) return n > 1 ? 'cápsulas' : 'cápsula';
        return n > 1 ? 'comprimidos' : 'comprimido';
      };
      const parts = [];
      if (mNum > 0) parts.push(`${formatDoseNum(mNum)} ${unitFor(mNum)} pela manhã`);
      if (tNum > 0) parts.push(`${formatDoseNum(tNum)} ${unitFor(tNum)} à tarde`);
      if (nNum > 0) parts.push(`${formatDoseNum(nNum)} ${unitFor(nNum)} à noite`);
      let joined = parts.length === 1
        ? parts[0]
        : (parts.length === 2 ? `${parts[0]} e ${parts[1]}` : `${parts[0]}, ${parts[1]} e ${parts[2]}`);
      raw = `Tomar ${joined}.`;
    }

    if (obsText) {
      const obsUpper = obsText.toUpperCase();
      if (!raw) {
        raw = obsText;
      } else if (!raw.toUpperCase().includes(obsUpper)) {
        raw = `${raw.replace(/\.$/, '')} (${obsText}).`;
      }
    }

    return raw ? raw.toUpperCase() : '';
  }

  /* --------------------------------------------------------------------------
     DESTAQUE "ESPELHO DA FOLHA" (CONECTA FORMULÁRIO <-> FOLHA BRANCA A4)
     -------------------------------------------------------------------------- */
  function applyMirrorHighlightDOM() {
    const container = document.getElementById('preview-container');
    if (!container) return;

    container.querySelectorAll('.ward-print-wrapper .is-mirror-active').forEach((el) => el.classList.remove('is-mirror-active'));
    if (!wardModeActive) return;

    const app = getApp();
    let type = activeMirror.type;
    let rowIdx = activeMirror.rowIdx;

    if (!type && app && typeof app.editingIndex === 'number' && app.editingIndex >= 0) {
      type = 'row';
      rowIdx = app.editingIndex;
    }
    if (!type) return;

    if (type === 'patient') {
      container.querySelectorAll('[data-ward-mirror="patient"]').forEach((el) => el.classList.add('is-mirror-active'));
    } else if (type === 'prontuario') {
      container.querySelectorAll('[data-ward-mirror="prontuario"]').forEach((el) => el.classList.add('is-mirror-active'));
    } else if (type === 'row' && rowIdx >= 0) {
      container.querySelectorAll(`[data-ward-mirror-row="${rowIdx}"]`).forEach((el) => el.classList.add('is-mirror-active'));
    }
  }

  function setMirrorTarget(type, rowIdx = -1) {
    activeMirror = { type, rowIdx };
    applyMirrorHighlightDOM();
  }

  function clearMirrorTarget(expectedType) {
    if (expectedType && activeMirror.type !== expectedType) return;
    activeMirror = { type: null, rowIdx: -1 };
    applyMirrorHighlightDOM();
  }

  function flashMirrorRow(rowIdx) {
    clearTimeout(flashTimer);
    setMirrorTarget('row', rowIdx);
    flashTimer = setTimeout(() => {
      if (activeMirror.type === 'row' && activeMirror.rowIdx === rowIdx) {
        clearMirrorTarget('row');
      }
    }, 950);
  }

  /* --------------------------------------------------------------------------
     RENDERIZADOR OFICIAL APRIMORADO DA FOLHA DE INTERNAMENTO (App.renderWardPage)
     -------------------------------------------------------------------------- */
  function buildWardPageHTML(globalPageIndex, wardPageIndex, opts = {}) {
    const app = getApp();
    const items = (app && Array.isArray(app.items)) ? app.items : [];
    const isExtraCopy = Boolean(opts.isExtraCopy);
    const copyDayOffset = opts.copyDayOffset || 0;
    const isHidden = !isExtraCopy && app && globalPageIndex !== app.currentPage ? 'hidden' : '';
    const extraCls = isExtraCopy ? ' ward-extra-copy' : '';

    const patientName = escapeHtml((document.getElementById('patient-name')?.value || '').trim().toUpperCase());
    const prontVal = escapeHtml(cachedProntuario);
    const rawSig = (app && app.config && app.config.signature) ? String(app.config.signature) : '';
    const safeSig = rawSig
      ? (window.PrescriptSanitize && typeof window.PrescriptSanitize.safeUrl === 'function'
          ? window.PrescriptSanitize.safeUrl(rawSig, { allowDataImage: true })
          : (/^(?:https?:|data:image\/(?:png|jpeg|jpg|webp|gif);base64,|\/|assets\/)/i.test(rawSig.trim()) ? rawSig.trim() : ''))
      : '';
    const signature = safeSig
      ? `<img src="${escapeHtml(safeSig)}" style="position:absolute; bottom:14.5%; left:14.5%; max-width:160px; max-height:45px; object-fit:contain; mix-blend-mode:multiply; z-index:5; pointer-events:none;">`
      : '';

    const dateParts = getDatePartsForCopy(copyDayOffset);
    const itemsSlice = items.slice(wardPageIndex * 9, (wardPageIndex * 9) + 9);
    const baseGlobalIdx = wardPageIndex * 9;

    let rowsHtml = '';
    itemsSlice.forEach((item, localIdx) => {
      const globalIdx = baseGlobalIdx + localIdx;
      const topPct = ROW_BOUNDS_Y[localIdx];
      const heightPct = +(ROW_BOUNDS_Y[localIdx + 1] - topPct).toFixed(2);

      // Faixa de destaque Espelho da Folha (invisível na impressão)
      if (!isExtraCopy) {
        rowsHtml += `<div class="ward-mirror-row-hl" data-ward-mirror-row="${globalIdx}" style="top:${topPct}%; left:2.4%; width:95.2%; height:${heightPct}%;"></div>`;
      }

      let medName = String(item.med || '')
        .toUpperCase()
        .replace(/\s*\(\s*(COMP|GOTAS\/ML|AMP\/INJ|COMPRIMIDOS?|GOTAS|AMPOLAS?)\s*\)\s*$/i, '')
        .trim();

      const isSpecial = isWardSpecialItem(item);
      const isConduta = (item.data && item.data.type === 'CONDUTA') || item.usage === 'CONDUTA' || /\b(CONTENÇÃO|CONTENCAO|SINAIS VITAIS|SSVV|DIETA|GLICEMIA)\b/i.test(medName);
      const isInject = !isSpecial && ((item.data && item.data.type === 'INJECT') || /\b(INJ|INJET[AÁ]VEL|AMPOLA|DECANOATO)\b/i.test(medName));

      const mNum = parseFloat(item?.data?.m) || 0;
      const tNum = parseFloat(item?.data?.t) || 0;
      const nNum = parseFloat(item?.data?.n) || 0;
      const hasMTN = (mNum > 0 || tNum > 0 || nNum > 0);
      const obsText = String(item?.data?.obs || '').trim();
      const rawPoso = String(item?.poso || '').trim();

      if (isSpecial) {
        // Selo discreto e limpo alinhado à direita dentro da coluna de prescrição (nunca riscado pelas linhas da grade!)
        const tagLabel = isConduta ? 'CONDUTA' : 'SOS';
        const dashMatch = medName.match(/^(.+?)\s+[—–-]\s+(.+)$/);
        if (dashMatch && medName.length > 44) {
          const line1 = dashMatch[1].trim();
          const line2 = dashMatch[2].trim();
          const f1 = line1.length > 52 ? 10.2 : (line1.length > 42 ? 10.8 : 11.4);
          const f2 = line2.length > 58 ? 9.2 : (line2.length > 44 ? 9.8 : 10.4);
          rowsHtml += `
            <div class="ward-v3-row-text is-split" style="top:${topPct}%; left:5.8%; width:46.4%; height:${heightPct}%;">
              <div style="flex:1 1 auto; min-width:0; display:flex; flex-direction:column; justify-content:center; align-items:flex-start;">
                <span style="font-size:${f1}px; font-weight:900; color:#000; line-height:1.14; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;">${escapeHtml(line1)}</span>
                <span style="font-size:${f2}px; font-weight:700; color:#111; line-height:1.14; margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;">${escapeHtml(line2)}</span>
              </div>
              <span class="ward-inline-tag ${isConduta ? 'is-conduta' : 'is-sos'}">${tagLabel}</span>
            </div>`;
        } else {
          let fontSz = 11.2;
          let lineH = 1.15;
          if (medName.length > 48) { fontSz = 10.6; lineH = 1.14; }
          if (medName.length > 84) { fontSz = 9.5; lineH = 1.12; }
          if (medName.length > 118) { fontSz = 8.6; lineH = 1.09; }
          rowsHtml += `
            <div class="ward-v3-row-text is-split" style="top:${topPct}%; left:5.8%; width:46.4%; height:${heightPct}%;">
              <span class="ward-v3-two-line" style="flex:1 1 auto; min-width:0; font-size:${fontSz}px; font-weight:800; color:#000; line-height:${lineH};">${escapeHtml(medName)}</span>
              <span class="ward-inline-tag ${isConduta ? 'is-conduta' : 'is-sos'}">${tagLabel}</span>
            </div>`;
        }
      } else if (isInject) {
        const qty = mNum;
        const days = tNum;
        const ampLabel = qty > 1 ? 'AMPOLAS' : 'AMPOLA';
        let via = 'INTRAMUSCULAR';
        if (/\bIV\b|\bEV\b|\bINTRAVENOSA\b/i.test(medName)) via = 'INTRAVENOSA';
        else if (/\bSC\b|\bSUBCUT[AÂ]NEA\b/i.test(medName)) via = 'SUBCUTÂNEA';
        const posoInject = (qty > 0 || days > 0)
          ? `APLICAR ${formatDoseNum(qty)} ${ampLabel} VIA ${via}${days > 0 ? ` A CADA ${formatDoseNum(days)} DIAS` : ''}.`
          : buildWardUsageText(item, medName, 0, 0, 0, obsText);
        let fMed = 11.5;
        if (medName.length > 34) fMed = 10.5;
        if (medName.length > 48) fMed = 9.8;
        const fPoso = posoInject.length > 62 ? 8.6 : 9.4;
        rowsHtml += `
          <div class="ward-v3-row-text is-col" style="top:${topPct}%; left:5.8%; width:46.4%; height:${heightPct}%;">
            <span style="font-size:${fMed}px; font-weight:900; color:#000; line-height:1.12; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;">${escapeHtml(medName)}</span>
            ${posoInject ? `<span style="font-size:${fPoso}px; font-weight:600; color:#111; margin-top:1px; line-height:1.12; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;"><strong style="font-weight:800;">USO:</strong> ${escapeHtml(posoInject)}</span>` : ''}
          </div>`;
      } else if (!hasMTN && rawPoso) {
        const usageLine = buildWardUsageText(item, medName, 0, 0, 0, obsText);
        let fMed = 11.5;
        if (medName.length > 34) fMed = 10.5;
        let fPoso = 9.4;
        if (usageLine.length > 62) fPoso = 8.6;
        if (usageLine.length > 84) fPoso = 7.9;
        rowsHtml += `
          <div class="ward-v3-row-text is-col" style="top:${topPct}%; left:5.8%; width:46.4%; height:${heightPct}%;">
            <span style="font-size:${fMed}px; font-weight:900; color:#000; line-height:1.12; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;">${escapeHtml(medName)}</span>
            ${usageLine ? `<span style="font-size:${fPoso}px; font-weight:600; color:#111; margin-top:1px; line-height:1.12; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;"><strong style="font-weight:800;">USO:</strong> ${escapeHtml(usageLine)}</span>` : ''}
          </div>`;
      } else {
        const posoCompacta = `${formatDoseNum(mNum)} &nbsp;-&nbsp; ${formatDoseNum(tNum)} &nbsp;-&nbsp; ${formatDoseNum(nNum)}`;
        const usageLine = buildWardUsageText(item, medName, mNum, tNum, nNum, obsText);
        let fMed = 11.8;
        if (medName.length > 30) fMed = 10.8;
        if (medName.length > 42) fMed = 10.0;
        let fUso = 9.8;
        if (usageLine.length > 64) fUso = 9.0;
        if (usageLine.length > 84) fUso = 8.4;
        rowsHtml += `
          <div class="ward-v3-row-text is-col" style="top:${topPct}%; left:5.8%; width:46.4%; height:${heightPct}%;">
            <div style="width:100%; display:flex; align-items:baseline; justify-content:space-between; gap:8px;">
              <span style="flex:1 1 auto; min-width:0; font-size:${fMed}px; font-weight:900; color:#000; line-height:1.1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:left;">${escapeHtml(medName)}</span>
              <span style="flex:0 0 auto; font-size:11.6px; font-weight:900; color:#000; letter-spacing:0.5px; line-height:1.1; white-space:nowrap; text-align:right;">${posoCompacta}</span>
            </div>
            ${usageLine ? `<span style="width:100%; font-size:${fUso}px; font-weight:600; color:#1a1a1a; margin-top:2px; line-height:1.12; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:left;"><strong style="font-weight:800; color:#000;">USO:</strong> ${escapeHtml(usageLine)}</span>` : ''}
          </div>`;
      }

      // Grade interativa de Aprazamento (12 colunas exatas 06..04 — limpa e livre para a enfermagem checar inclusive SOS)
      const activeHours = getEffectiveHours(item);

      HOURS.forEach((hr, colIdx) => {
        const leftPct = COL_BOUNDS_X[colIdx];
        const widthPct = +(COL_BOUNDS_X[colIdx + 1] - leftPct).toFixed(2);
        const marked = activeHours.includes(hr);
        const markText = marked ? formatHourMark(item, hr) : '';
        const interactiveCls = isExtraCopy ? '' : ' is-interactive';
        const markedCls = marked ? ' is-marked' : '';
        const titleAttr = isExtraCopy ? '' : ` title="${marked ? 'Remover' : 'Marcar'} ${hr}h — ${escapeHtml(medName)}"`;
        rowsHtml += `<button type="button" class="ward-apraz-cell${interactiveCls}${markedCls}" data-ward-item-idx="${globalIdx}" data-ward-hour="${hr}" style="top:${topPct}%; left:${leftPct}%; width:${widthPct}%; height:${heightPct}%;"${titleAttr}>${escapeHtml(markText)}</button>`;
      });
    });

    const posDia = '18.5%';
    const posMes = '22.5%';
    const posAno = '26.0%';
    const dateHtml = dateParts.isBlank
      ? ''
      : `
        <div style="position:absolute; z-index:99; font-weight:bold; font-size:15px; line-height:1; color:black; bottom:8.65%; left:${posDia};">${dateParts.dd}</div>
        <div style="position:absolute; z-index:99; font-weight:bold; font-size:15px; line-height:1; color:black; bottom:8.65%; left:${posMes};">${dateParts.mm}</div>
        <div style="position:absolute; z-index:99; font-weight:bold; font-size:15px; line-height:1; color:black; bottom:8.65%; left:${posAno};">${dateParts.yyyy}</div>`;

    return `
      <div class="ward-print-wrapper ${isHidden}${extraCls}" data-ward-page="${wardPageIndex}">
        <div class="ward-landscape-page">
          <img src="assets/img/prescricao-internamento-bg.jpg" class="ward-bg-img" onerror="this.style.display='none';">
          ${!isExtraCopy ? '<div class="ward-mirror-field-hl is-patient" data-ward-mirror="patient"></div>' : ''}
          ${!isExtraCopy ? '<div class="ward-mirror-field-hl is-prontuario" data-ward-mirror="prontuario"></div>' : ''}
          <div style="position:absolute; z-index:10; font-weight:900; font-size:21px; line-height:1.1; color:black; top:17.85%; left:10.5%; width:58%; text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${patientName}</div>
          <input type="text" class="ward-prontuario-input sync-pront-all" value="${prontVal}" style="position:absolute; z-index:999 !important; top:17.75%; left:80.6%; width:15.6%; border:none; background:transparent; font-size:18px; font-weight:900; color:#000 !important; text-align:center; outline:none;" placeholder="---">
          ${rowsHtml}
          ${signature}
          ${dateHtml}
        </div>
      </div>`;
  }

  function syncPrintButtonForWard() {
    const printBtn = document.getElementById('btn-print');
    if (!printBtn || printBtn.dataset.printing === 'true') return;
    const app = getApp();
    const items = (app && Array.isArray(app.items)) ? app.items : [];
    const titleEl = printBtn.querySelector('.btn-print-title');
    const countEl = printBtn.querySelector('.badge-count-text') || document.getElementById('btn-print-count');
    const dotEl = printBtn.querySelector('.badge-dot');

    if (wardModeActive) {
      if (titleEl) titleEl.textContent = 'Imprimir folha de internamento';
      if (countEl) countEl.textContent = buildPrintSubLabel(items.length);
      if (dotEl) dotEl.className = items.length > 0 ? 'badge-dot active' : 'badge-dot empty';
      printBtn.title = 'Imprimir somente a Folha de Internamento (Ctrl+P)';
    } else {
      if (titleEl) titleEl.textContent = 'Imprimir e registrar';
      printBtn.title = 'Imprimir e registrar (Ctrl+P)';
    }
  }

  function installEnhancedWardRenderer() {
    const app = getApp();
    if (!app) return;

    if (!app.renderWardPage || !app.renderWardPage.__wardV4) {
      const enhanced = function (globalPageIndex, wardPageIndex = 0) {
        if (!wardModeActive) return;
        if (!this.DOM || !this.DOM.outputContainer) return;
        const html = buildWardPageHTML(globalPageIndex, wardPageIndex, { isExtraCopy: false, copyDayOffset: 0 });
        this.DOM.outputContainer.insertAdjacentHTML('beforeend', html);
      };
      enhanced.__wardV4 = true;
      try {
        Object.defineProperty(app, 'renderWardPage', {
          get() { return enhanced; },
          set() {},
          configurable: true,
          enumerable: true
        });
      } catch (_) {
        app.renderWardPage = enhanced;
      }
    }

    // Envolve syncDOMToItems para impedir que o DOM ambulatorial apague itens SOS ou corrompa doses m/t/n no Internamento
    if (typeof app.syncDOMToItems === 'function' && !app.syncDOMToItems.__wardGuarded) {
      const origSyncDOM = app.syncDOMToItems;
      const guardedSyncDOM = function (...args) {
        if (wardModeActive) return false;
        const savedWardOnly = Array.isArray(this.items)
          ? this.items.filter((it) => isWardSpecialItem(it))
          : [];
        const res = origSyncDOM.apply(this, args);
        if (savedWardOnly.length && Array.isArray(this.items)) {
          savedWardOnly.forEach((wardItem) => {
            if (!this.items.some((it) => it.med === wardItem.med)) this.items.push(wardItem);
          });
        }
        return res;
      };
      guardedSyncDOM.__wardGuarded = true;
      if (origSyncDOM.__lmeGuarded) guardedSyncDOM.__lmeGuarded = true;
      app.syncDOMToItems = guardedSyncDOM;
    }

    // Envolve updatePrintButton para manter rótulo humano do botão único em modo Internamento
    if (typeof app.updatePrintButton === 'function' && !app.updatePrintButton.__wardWrapped) {
      const origUpdate = app.updatePrintButton;
      const wrappedUpdate = function (...args) {
        const res = origUpdate.apply(this, args);
        if (wardModeActive) syncPrintButtonForWard();
        return res;
      };
      wrappedUpdate.__wardWrapped = true;
      app.updatePrintButton = wrappedUpdate;
    }

    // Botão único do rodapé (e Ctrl+P) imprime exclusivamente o documento da aba ativa
    if (typeof app.printAndSave === 'function' && !app.printAndSave.__wardWrapped) {
      const origPrintAndSave = app.printAndSave;
      const wrappedPrint = function (...args) {
        // Se estiver na aba Alto-Custo, delega exclusivamente ao LmeStudio
        if (window.LmeStudio && window.LmeStudio.isOpen) {
          window.LmeStudio.printLME();
          return;
        }
        if (wardModeActive) {
          this.includeWardSheet = true;
          const pName = (document.getElementById('patient-name')?.value || '').trim();
          const hasItems = Array.isArray(this.items) && this.items.length > 0;
          const printBtn = document.getElementById('btn-print');

          if (!pName) {
            if (printBtn) {
              printBtn.classList.remove('btn-shake');
              void printBtn.offsetWidth;
              printBtn.classList.add('btn-shake');
              setTimeout(() => printBtn.classList.remove('btn-shake'), 600);
            }
            const pat = document.getElementById('patient-name');
            if (pat) pat.focus();
            if (typeof this.showNotification === 'function') {
              this.showNotification('Informe o nome do paciente no Passo 1 antes de imprimir.', 'warning');
            }
            return;
          }
          if (!hasItems) {
            if (printBtn) {
              printBtn.classList.remove('btn-shake');
              void printBtn.offsetWidth;
              printBtn.classList.add('btn-shake');
              setTimeout(() => printBtn.classList.remove('btn-shake'), 600);
            }
            const search = document.getElementById('med-search');
            if (search) search.focus();
            if (typeof this.showNotification === 'function') {
              this.showNotification('Adicione pelo menos um medicamento ou atalho de enfermaria antes de imprimir.', 'warning');
            }
            return;
          }
          printWardOnly({ alsoSaveHistory: true });
          return;
        }

        // Aba Prescrição normal: garante isolamento estrito (sem folha de Internamento nem LME)
        this.includeWardSheet = false;
        if (this.lmeData && this.lmeData.active) {
          this.lmeData.active = false;
        }
        const previewEl = document.getElementById('preview-container');
        if (previewEl) {
          previewEl.querySelectorAll(':scope > .ward-print-wrapper, :scope > .lme-bg-page, :scope > [data-lme-live-rx]').forEach((el) => el.remove());
        }
        const normalCount = Array.isArray(this.items)
          ? this.items.filter((it) => !isWardSpecialItem(it)).length
          : 0;
        const examCount = (this.selectedExams && typeof this.selectedExams.size === 'number')
          ? this.selectedExams.size
          : 0;
        if (normalCount === 0 && examCount === 0) {
          if (typeof this.showNotification === 'function') {
            this.showNotification('Adicione pelo menos um medicamento ou exame para imprimir.', 'warning');
          }
          return;
        }

        return origPrintAndSave.apply(this, args);
      };
      wrappedPrint.__wardWrapped = true;
      app.printAndSave = wrappedPrint;
    }

    // Garante que o Print Hub na Prescrição normal exiba apenas folhas e contagem de medicamentos da receita normal
    if (typeof app.openPrintHub === 'function' && !app.openPrintHub.__wardIsolated) {
      const origOpenPrintHub = app.openPrintHub;
      const isolatedOpenPrintHub = function (...args) {
        if (!wardModeActive) {
          this.includeWardSheet = false;
          if (this.lmeData && this.lmeData.active) this.lmeData.active = false;
          const container = document.getElementById('preview-container');
          if (container) {
            container.querySelectorAll(':scope > .ward-print-wrapper, :scope > .lme-bg-page, :scope > [data-lme-live-rx]').forEach((el) => el.remove());
          }
        }
        const res = origOpenPrintHub.apply(this, args);
        if (!wardModeActive) {
          const metaEl = document.getElementById('ph-patient-meta');
          const container = document.getElementById('preview-container');
          if (metaEl && container) {
            const pName = (document.getElementById('patient-name')?.value || 'PACIENTE').trim().toUpperCase();
            const normalCount = Array.isArray(this.items)
              ? this.items.filter((it) => !isWardSpecialItem(it)).length
              : 0;
            const examCount = (this.selectedExams && typeof this.selectedExams.size === 'number') ? this.selectedExams.size : 0;
            const pageCount = container.querySelectorAll(':scope > .a4-page, :scope > .a4-page-pro').length;
            const parts = [];
            if (pName) parts.push(pName);
            if (normalCount > 0) parts.push(`${normalCount} ${normalCount === 1 ? 'medicamento' : 'medicamentos'}`);
            if (examCount > 0) parts.push(`${examCount} ${examCount === 1 ? 'exame' : 'exames'}`);
            parts.push(`${pageCount} ${pageCount === 1 ? 'folha' : 'folhas'}`);
            metaEl.textContent = parts.join(' · ');
          }
        }
        return res;
      };
      isolatedOpenPrintHub.__wardIsolated = true;
      app.openPrintHub = isolatedOpenPrintHub;
    }
  }

  /* --------------------------------------------------------------------------
     REPETIR ÚLTIMA PRESCRIÇÃO DO PACIENTE EM 1 CLIQUE (App.db)
     -------------------------------------------------------------------------- */
  function findLatestPrescriptionForPatient(rawName) {
    const app = getApp();
    if (!app || !app.db || typeof app.db !== 'object') return null;
    const query = String(rawName || '').trim().toUpperCase();
    if (query.length < 3) return null;

    // 1. Correspondência exata (case-insensitive)
    let matchedKey = Object.keys(app.db).find((k) => k.trim().toUpperCase() === query);
    if (!matchedKey) return null;

    const records = app.db[matchedKey];
    if (!Array.isArray(records) || !records.length) return null;

    const latestWithItems = records.find((rec) => rec && Array.isArray(rec.items) && rec.items.length > 0);
    if (!latestWithItems) return null;

    return { key: matchedKey, record: latestWithItems };
  }

  function formatRelativeRecordDate(dStr) {
    if (!dStr) return 'anterior';
    const m = String(dStr).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return `de ${String(dStr).split(',')[0].trim()}`;
    const d = new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today - d) / 86400000);
    if (diffDays === 0) return 'de hoje';
    if (diffDays === 1) return 'de ontem';
    if (diffDays > 1 && diffDays <= 7) return `de ${diffDays} dias atrás (${m[1]}/${m[2]})`;
    return `de ${m[1]}/${m[2]}/${m[3]}`;
  }

  function checkRepeatBanner() {
    const banner = document.getElementById('ward-repeat-banner');
    if (!banner) return;
    if (!wardModeActive) {
      banner.classList.add('hidden');
      currentRepeatCandidate = null;
      return;
    }

    const app = getApp();
    const pat = document.getElementById('patient-name');
    const nameVal = pat ? pat.value.trim() : '';
    const found = findLatestPrescriptionForPatient(nameVal);
    const hasItemsAlready = Boolean(app && Array.isArray(app.items) && app.items.length > 0);

    if (!found || hasItemsAlready || dismissedRepeatKey === found.key) {
      banner.classList.add('hidden');
      currentRepeatCandidate = found;
      return;
    }

    currentRepeatCandidate = found;
    const count = found.record.items.length;
    const when = formatRelativeRecordDate(found.record.d);
    const titleEl = document.getElementById('ward-repeat-title');
    const subEl = document.getElementById('ward-repeat-sub');
    if (titleEl) {
      titleEl.textContent = `Última prescrição ${when} (${count} ${count === 1 ? 'item' : 'itens'})`;
    }
    if (subEl) {
      const previewMeds = found.record.items.slice(0, 3).map((it) => String(it.med || '').split('(')[0].trim()).filter(Boolean).join(', ');
      subEl.textContent = previewMeds
        ? `${previewMeds}${count > 3 ? ` e +${count - 3}` : ''}`
        : 'Clique para carregar os mesmos medicamentos na folha';
    }
    banner.classList.remove('hidden');
  }

  function loadLastPrescription() {
    const app = getApp();
    if (!app || !currentRepeatCandidate || !currentRepeatCandidate.record) return;
    const cloned = JSON.parse(JSON.stringify(currentRepeatCandidate.record.items || []));
    if (!cloned.length) return;

    app.items = cloned;
    app.editingIndex = -1;
    app.includeWardSheet = true;

    const nextKey = String(currentRepeatCandidate.key || '').trim().toUpperCase();
    const remembered = lookupProntuarioForPatient(nextKey);
    if (nextKey !== lastPatientKey) {
      lastPatientKey = nextKey;
      syncProntuarioValues(remembered || '', { persist: false });
    } else if (remembered && !cachedProntuario) {
      syncProntuarioValues(remembered, { persist: false });
    }

    const banner = document.getElementById('ward-repeat-banner');
    if (banner) banner.classList.add('hidden');
    const sugBox = document.getElementById('suggestions-box');
    if (sugBox) sugBox.style.display = 'none';

    rerenderWardKeepingFocus();
    if (typeof app.showNotification === 'function') {
      app.showNotification(`${cloned.length} ${cloned.length === 1 ? 'item carregado' : 'itens carregados'} da última prescrição — revise e imprima.`, 'info');
    }
  }

  function dismissRepeatBanner() {
    if (currentRepeatCandidate) dismissedRepeatKey = currentRepeatCandidate.key;
    const banner = document.getElementById('ward-repeat-banner');
    if (banner) banner.classList.add('hidden');
    const sugBox = document.getElementById('suggestions-box');
    if (sugBox) sugBox.style.display = 'none';
  }

  /* --------------------------------------------------------------------------
     CONTROLES EXPLÍCITOS NA LISTA DE ITENS (Nº 01..09 + ↑ ↓ EDITAR EXCLUIR)
     -------------------------------------------------------------------------- */
  function moveWardItem(index, delta) {
    const app = getApp();
    if (!app || !Array.isArray(app.items)) return;
    const target = index + delta;
    if (target < 0 || target >= app.items.length) return;
    // App.render() mantém grupos [medicações, condutas, SOS]; evita troca sem efeito na fronteira
    if (getWardGroupRank(app.items[index]) !== getWardGroupRank(app.items[target])) return;

    const [moved] = app.items.splice(index, 1);
    app.items.splice(target, 0, moved);
    rerenderWardKeepingFocus();
    flashMirrorRow(target);
  }

  function removeWardItem(index) {
    const app = getApp();
    if (!app || !Array.isArray(app.items) || !app.items[index]) return;
    app.items.splice(index, 1);
    if (app.editingIndex === index) app.editingIndex = -1;
    rerenderWardKeepingFocus();
    checkRepeatBanner();
  }

  function enhanceWardListItems() {
    const list = document.getElementById('ui-items-list');
    if (!list) return;

    if (!wardModeActive) {
      list.querySelectorAll('.ward-item-controls, .ward-row-num').forEach((el) => el.remove());
      return;
    }

    const app = getApp();
    const items = (app && Array.isArray(app.items)) ? app.items : [];
    const rows = Array.from(list.querySelectorAll(':scope > .item-row'));

    rows.forEach((row, domIdx) => {
      const idx = row.dataset.index != null ? parseInt(row.dataset.index, 10) : domIdx;
      const item = items[idx];
      if (!item) return;

      // Posição visual na folha (01..09 por folha)
      const lineNum = String((idx % 9) + 1).padStart(2, '0');
      const card = row.querySelector(':scope > .rx-item-card') || row.querySelector(':scope > .item-row-content') || row;

      let numEl = card.querySelector(':scope > .ward-row-num');
      if (!numEl) {
        numEl = document.createElement('span');
        numEl.className = 'ward-row-num';
        numEl.setAttribute('aria-hidden', 'true');
        card.prepend(numEl);
      }
      if (numEl.textContent !== lineNum) numEl.textContent = lineNum;

      const canUp = idx > 0 && getWardGroupRank(items[idx]) === getWardGroupRank(items[idx - 1]);
      const canDown = idx < items.length - 1 && getWardGroupRank(items[idx]) === getWardGroupRank(items[idx + 1]);

      let ctrlEl = card.querySelector(':scope > .ward-item-controls');
      if (!ctrlEl) {
        ctrlEl = document.createElement('div');
        ctrlEl.className = 'ward-item-controls';
        card.appendChild(ctrlEl);
      }

      // A sincronização da prévia não deve substituir o botão durante a pressão.
      if (ctrlEl.wardItem === item && ctrlEl.dataset.layout === [idx,canUp,canDown].join(':')) return;
      ctrlEl.wardItem = item;
      ctrlEl.dataset.layout = [idx,canUp,canDown].join(':');
      ctrlEl.innerHTML = `
        <button type="button" class="ward-item-btn is-move" data-ward-act="up" data-idx="${idx}" ${canUp ? '' : 'disabled'}
          title="${canUp ? 'Subir item na folha' : 'Primeiro item deste grupo'}" aria-label="Subir item">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>
        </button>
        <button type="button" class="ward-item-btn is-move" data-ward-act="down" data-idx="${idx}" ${canDown ? '' : 'disabled'}
          title="${canDown ? 'Descer item na folha' : 'Último item deste grupo'}" aria-label="Descer item">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <button type="button" class="ward-item-btn is-edit" data-ward-act="edit" data-idx="${idx}" title="Alterar dose ou observação">
          Editar
        </button>
        <button type="button" class="ward-item-btn is-del" data-ward-act="del" data-idx="${idx}" title="Remover item da folha" aria-label="Remover item">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>
        </button>
      `;
      window.RxSwipeItem.bindRemoval(ctrlEl.querySelector('[data-ward-act="del"]'),
        () => wardModeActive && app.items[idx] === item ? item : null,
        () => removeWardItem(idx));
    });
  }

  function scheduleEnhanceListItems() {
    if (pendingListEnhance) return;
    pendingListEnhance = true;
    requestAnimationFrame(() => {
      pendingListEnhance = false;
      enhanceWardListItems();
    });
  }

  /* --------------------------------------------------------------------------
     SINCRONIZAÇÃO DE CONTROLES SIMPLIFICADOS (VAGAS, ATALHOS, OPÇÕES, DICA)
     -------------------------------------------------------------------------- */
  function syncControlsUI() {
    const app = getApp();
    const items = (app && Array.isArray(app.items)) ? app.items : [];
    const total = items.length;
    const pagesCount = Math.max(1, Math.ceil(total / 9));
    const currentSheetFill = total === 0 ? 0 : ((total - 1) % 9) + 1;
    const remCurrent = total === 0 ? 9 : (9 - currentSheetFill);
    const pct = total === 0 ? 0 : Math.min(100, Math.round((currentSheetFill / 9) * 100));

    // Detectar item recém-adicionado e dar flash espelho na folha branca
    if (wardModeActive && total > lastKnownItemCount && total > 0) {
      flashMirrorRow(total - 1);
    }
    lastKnownItemCount = total;

    // Medidor amigável de espaços na folha
    const slotText = document.getElementById('ward-slot-text');
    const slotFill = document.getElementById('ward-slot-fill');
    const slotMeter = document.getElementById('ward-slot-meter');
    if (slotMeter) slotMeter.classList.toggle('hidden', !wardModeActive);
    if (slotText) {
      if (total === 0) {
        slotText.textContent = 'Restam 9 espaços livres na Folha 1';
      } else if (pagesCount === 1 && remCurrent > 0) {
        slotText.textContent = `${total} de 9 preenchidos · ${remCurrent === 1 ? 'resta 1 espaço' : `restam ${remCurrent} espaços`}`;
      } else if (pagesCount === 1 && remCurrent === 0) {
        slotText.textContent = 'Folha 1 completa (próximo item abre a Folha 2)';
      } else {
        slotText.textContent = `${total} itens distribuídos em ${pagesCount} folhas`;
      }
    }
    if (slotFill) slotFill.style.width = `${pct}%`;
    if (slotMeter) slotMeter.classList.toggle('is-full', currentSheetFill >= 8);

    // Atalhos rápidos de 1 clique (marca visualmente ✓ Na folha quando já incluídos)
    document.querySelectorAll('#ward-quick-protocols [data-ward-quick-proto]').forEach((btn) => {
      const protoId = btn.dataset.wardQuickProto;
      const proto = WARD_PROTOCOLS.find((p) => p.id === protoId);
      const exists = proto ? isProtocolAlreadyInList(proto) : false;
      btn.classList.toggle('is-added', exists);
      btn.setAttribute('aria-pressed', exists ? 'true' : 'false');
      const iconEl = btn.querySelector('.ward-quick-btn-icon');
      if (iconEl) iconEl.textContent = exists ? '✓' : '+';
      if (exists) {
        const index = findProtocolIndexInList(proto);
        const original = items[index];
        window.RxSwipeItem.bindRemoval(btn,
          () => wardModeActive && getApp().items[index] === original ? original : null,
          () => removeWardItem(index));
      } else {
        delete btn.dataset.rxHold;
        btn.removeAttribute('aria-description');
        btn.title = 'Clique para incluir na folha em 1 toque';
      }
    });

    // Contador SOS / Condutas no botão "Mais protocolos e kits"
    const sosCount = items.filter((it) => isWardSpecialItem(it)).length;
    const sosPill = document.getElementById('ward-sos-count-pill');
    if (sosPill) {
      sosPill.textContent = `${sosCount} na folha`;
      sosPill.classList.toggle('hidden', sosCount === 0);
    }

    // Opção 1: Horários na grade (Deixar para enfermagem vs Preencher 08h · 14h · 20h)
    const btnManual = document.getElementById('btn-ward-sched-manual');
    const btnAuto = document.getElementById('btn-ward-sched-auto');
    if (btnManual) {
      btnManual.classList.toggle('is-active', !autoSchedule);
      btnManual.setAttribute('aria-pressed', !autoSchedule ? 'true' : 'false');
    }
    if (btnAuto) {
      btnAuto.classList.toggle('is-active', autoSchedule);
      btnAuto.setAttribute('aria-pressed', autoSchedule ? 'true' : 'false');
    }

    // Opção 2: Quantos dias imprimir (1 / 2 / 3 / 5 dias)
    document.querySelectorAll('#ward-sheet-options [data-ward-copies]').forEach((btn) => {
      const val = parseInt(btn.dataset.wardCopies, 10);
      const active = val === wardCopies;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const copiesSummary = document.getElementById('ward-copies-summary');
    if (copiesSummary) copiesSummary.textContent = buildCopiesSummaryText();

    // Opção 3: Data na folha (Hoje / Outra data / Sem data)
    document.querySelectorAll('#ward-sheet-options [data-ward-date]').forEach((btn) => {
      const mode = btn.dataset.wardDate;
      const active = mode === dateMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const dateInput = document.getElementById('ward-custom-date-input');
    if (dateInput) {
      dateInput.classList.toggle('hidden', dateMode !== 'custom');
      if (customDateISO && dateInput.value !== customDateISO) {
        dateInput.value = customDateISO;
      }
    }

    // Dica gentil acima da folha branca
    const tip = document.getElementById('ward-sheet-helper-tip');
    const tipTxt = document.getElementById('ward-sheet-helper-text');
    if (tip) {
      const shouldShow = wardModeActive && !helperTipDismissed;
      tip.classList.toggle('hidden', !shouldShow);
      if (shouldShow && tipTxt) {
        if (total === 0) {
          tipTxt.textContent = 'Preencha o paciente e adicione os medicamentos à esquerda — a folha pronta aparece aqui.';
        } else if (autoSchedule) {
          tipTxt.textContent = 'Horários preenchidos (08h · 14h · 20h). Clique na grade da folha para ajustar.';
        } else {
          tipTxt.textContent = 'Dica: clique diretamente nos horários (06h–04h) da folha para marcar ou desmarcar.';
        }
      }
    }

    // Rótulo do botão único de imprimir no rodapé
    syncPrintButtonForWard();

    // Banner de repetir prescrição
    checkRepeatBanner();
  }

  function rerenderWardKeepingFocus() {
    const app = getApp();
    installEnhancedWardRenderer();
    if (app && typeof app.render === 'function') {
      app.render();
    }
    syncControlsUI();
    scheduleEnhanceListItems();
    setTimeout(() => {
      if (wardModeActive && viewingWard) {
        const container = document.getElementById('preview-container');
        const activeWard = container && container.querySelector(':scope > .ward-print-wrapper:not(.hidden):not(.page-inactive-pro):not(.ward-extra-copy)');
        if (!activeWard) focusFirstWardPage();
        else syncProntuarioValues();
      }
      applyMirrorHighlightDOM();
    }, 65);
  }

  /* --------------------------------------------------------------------------
     AÇÕES EXPLÍCITAS DAS OPÇÕES DA FOLHA
     -------------------------------------------------------------------------- */
  function setDateMode(mode) {
    if (!['today', 'custom', 'blank'].includes(mode)) return;
    dateMode = mode;
    if (dateMode === 'custom' && !customDateISO) {
      const t = new Date();
      customDateISO = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    }
    syncControlsUI();
    if (dateMode === 'custom') {
      const inp = document.getElementById('ward-custom-date-input');
      if (inp) inp.focus();
    }
    rerenderWardKeepingFocus();
  }

  function setCopies(num) {
    const n = parseInt(num, 10);
    if (!COPIES_CYCLE.includes(n)) return;
    wardCopies = n;
    syncControlsUI();
  }

  function setAutoSchedule(enabled) {
    autoSchedule = Boolean(enabled);
    syncControlsUI();
    rerenderWardKeepingFocus();
  }

  // Compatibilidade com chamadas legadas
  function cycleDateMode() {
    setDateMode(dateMode === 'today' ? 'custom' : (dateMode === 'custom' ? 'blank' : 'today'));
  }

  function cycleCopies() {
    const idx = COPIES_CYCLE.indexOf(wardCopies);
    setCopies(COPIES_CYCLE[(idx + 1) % COPIES_CYCLE.length]);
  }

  function toggleAutoSchedule() {
    setAutoSchedule(!autoSchedule);
  }

  function dismissHelperTip() {
    helperTipDismissed = true;
    const tip = document.getElementById('ward-sheet-helper-tip');
    if (tip) tip.classList.add('hidden');
  }

  function toggleCellHour(itemIdx, hour) {
    const app = getApp();
    if (!app || !Array.isArray(app.items) || !app.items[itemIdx]) return;
    const item = app.items[itemIdx];
    const current = Array.isArray(item.wardHours)
      ? [...item.wardHours]
      : (autoSchedule ? getAutoHoursForItem(item) : []);
    const pos = current.indexOf(hour);
    if (pos >= 0) current.splice(pos, 1);
    else current.push(hour);
    current.sort((a, b) => HOURS.indexOf(a) - HOURS.indexOf(b));
    item.wardHours = current;
    rerenderWardKeepingFocus();
  }

  function requestNewSheet() {
    const btn = document.getElementById('btn-ward-reset-sheet');
    if (!btn) return;
    const labelSpan = btn.querySelector('span');
    if (btn.dataset.confirming !== '1') {
      btn.dataset.confirming = '1';
      btn.classList.add('is-confirming');
      if (labelSpan) labelSpan.textContent = 'Confirmar?';
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = setTimeout(() => {
        btn.dataset.confirming = '0';
        btn.classList.remove('is-confirming');
        if (labelSpan) labelSpan.textContent = 'Limpar folha';
      }, 3500);
      return;
    }

    clearTimeout(resetConfirmTimer);
    btn.dataset.confirming = '0';
    btn.classList.remove('is-confirming');
    if (labelSpan) labelSpan.textContent = 'Limpar folha';

    const app = getApp();
    if (app) {
      app.items = [];
      app.editingIndex = -1;
      app.includeWardSheet = true;
    }
    dismissedRepeatKey = '';
    const pat = document.getElementById('patient-name');
    if (pat) {
      pat.value = '';
      pat.dispatchEvent(new Event('input', { bubbles: true }));
    }
    syncProntuarioValues('');
    rerenderWardKeepingFocus();
    if (pat) pat.focus();
    if (app && typeof app.showNotification === 'function') {
      app.showNotification('Folha limpa e pronta para o próximo paciente.', 'info');
    }
  }

  /* --------------------------------------------------------------------------
     SINCRONIZAÇÃO DE UI (SIDEBAR, CABEÇALHO, PRONTUÁRIO)
     -------------------------------------------------------------------------- */
  function setSidebarActive(targetId) {
    const items = document.querySelectorAll('#prescript-nav-sidebar .sidebar-nav-item');
    items.forEach((el) => el.classList.remove('active'));
    const target = document.getElementById(targetId);
    if (target) target.classList.add('active');
    if (window.PrescriptSidebar && typeof window.PrescriptSidebar.updateActiveIndicator === 'function') {
      try { window.PrescriptSidebar.updateActiveIndicator(); } catch (_) {}
    }
  }

  function ensureHeaderClearButton() {
    let btn = document.getElementById('btn-ward-reset-sheet');
    const host = document.querySelector('#prescription-pro-sidebar .panel-header-top-row')
      || document.querySelector('#prescription-pro-sidebar .pro-sidebar-header');
    if (!host) return btn;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btn-ward-reset-sheet';
      btn.className = 'ward-header-clear-btn hidden';
      btn.title = 'Limpar todos os dados para atender o próximo paciente';
      btn.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 6h18"></path>
          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
        </svg>
        <span>Limpar folha</span>
      `;
      btn.addEventListener('click', () => requestNewSheet());
      host.appendChild(btn);
    }
    return btn;
  }

  function syncNavBadge() {
    const app = getApp();
    if (!wardModeActive && app && app.includeWardSheet) {
      app.includeWardSheet = false;
    }
    const pill = document.getElementById('internamento-nav-badge');
    if (pill) {
      pill.classList.toggle('hidden', !wardModeActive);
      pill.textContent = 'Ativo';
    }

    document.body.classList.toggle('ward-mode-active', wardModeActive);

    const bar = document.getElementById('ward-inline-bar');
    if (bar) bar.classList.toggle('hidden', !wardModeActive);

    const badge = document.getElementById('ward-header-badge');
    if (badge) badge.classList.toggle('hidden', !wardModeActive);

    const clearBtn = ensureHeaderClearButton();
    if (clearBtn) clearBtn.classList.toggle('hidden', !wardModeActive);

    const quickBox = document.getElementById('ward-quick-protocols');
    if (quickBox) quickBox.classList.toggle('hidden', !wardModeActive);

    const optsBox = document.getElementById('ward-sheet-options');
    if (optsBox) optsBox.classList.toggle('hidden', !wardModeActive);

    const titleEl = document.getElementById('panel-header-title');
    const prontActive = window.ProntuarioPanel?.activeView === 'prontuario' ||
      document.getElementById('prescription-pro-sidebar')?.classList.contains('is-prontuario-active');
    if (titleEl && !prontActive) {
      const targetTitle = wardModeActive ? 'Prescrição de internamento' : 'Prescrição médica';
      if (titleEl.textContent !== targetTitle) titleEl.textContent = targetTitle;
    }

    const itemsTitleEl = document.getElementById('items-section-title');
    if (itemsTitleEl) {
      const targetItemsTitle = wardModeActive ? 'Itens na folha de internamento' : 'Itens da receita';
      if (itemsTitleEl.textContent !== targetItemsTitle) itemsTitleEl.textContent = targetItemsTitle;
    }

    const obsInput = document.getElementById('med-obs');
    if (obsInput) {
      obsInput.placeholder = wardModeActive
        ? 'Ex.: em jejum, após almoço, via SNE…'
        : 'Complemento ou observação…';
    }

    syncControlsUI();
    scheduleEnhanceListItems();
  }

  function syncProntuarioValues(sourceValue, opts = {}) {
    const shouldPersist = opts.persist !== false;
    if (typeof sourceValue === 'string') {
      cachedProntuario = sourceValue;
      const pat = document.getElementById('patient-name');
      if (shouldPersist && pat && pat.value.trim()) {
        lastPatientKey = pat.value.trim().toUpperCase();
        scheduleProntuarioPersist(pat.value, cachedProntuario);
      }
    }
    const sidebarInput = document.getElementById('ward-prontuario-sidebar-input');
    if (sidebarInput && sidebarInput.value !== cachedProntuario) {
      sidebarInput.value = cachedProntuario;
    }
    document.querySelectorAll('#preview-container .ward-prontuario-input').forEach((inp) => {
      if (inp.value !== cachedProntuario) {
        inp.value = cachedProntuario;
        inp.setAttribute('value', cachedProntuario);
      }
      if (!inp.__wardSyncBound) {
        inp.__wardSyncBound = true;
        inp.addEventListener('input', (e) => syncProntuarioValues(e.target.value, { persist: true }));
      }
    });
  }

  function focusFirstWardPage() {
    const app = getApp();
    const container = document.getElementById('preview-container');
    if (!container) return false;
    const pages = Array.from(container.children).filter((el) => !el.classList.contains('ward-extra-copy'));
    const wardIdx = pages.findIndex((el) => el.classList.contains('ward-print-wrapper'));
    if (wardIdx === -1) return false;

    viewingWard = true;
    if (app && typeof app.goToPage === 'function') {
      app.goToPage(wardIdx);
    } else {
      if (app) app.currentPage = wardIdx;
      pages.forEach((p, i) => {
        if (i === wardIdx) {
          p.classList.remove('hidden', 'page-inactive-pro');
          p.style.display = '';
        } else {
          p.classList.add('hidden', 'page-inactive-pro');
        }
      });
      const pageInd = document.getElementById('page-indicator');
      if (pageInd) pageInd.innerText = `Página ${wardIdx + 1} de ${pages.length}`;
      const prevBtn = document.getElementById('prev-page');
      if (prevBtn) prevBtn.disabled = wardIdx === 0;
      const nextBtn = document.getElementById('next-page');
      if (nextBtn) nextBtn.disabled = wardIdx >= pages.length - 1;
      if (typeof window.updatePageNavPills === 'function') window.updatePageNavPills();
    }

    syncProntuarioValues();
    applyMirrorHighlightDOM();
    return true;
  }

  function focusFirstPrescriptionPage() {
    const app = getApp();
    const container = document.getElementById('preview-container');
    if (!container) return false;
    const pages = Array.from(container.children).filter((el) => !el.classList.contains('ward-extra-copy'));
    if (!pages.length) return false;

    // Prioriza a primeira folha de receituário normal (não-internamento)
    let rxIdx = pages.findIndex((el) => !el.classList.contains('ward-print-wrapper'));
    if (rxIdx === -1) rxIdx = 0;

    viewingWard = false;
    if (app && typeof app.goToPage === 'function') {
      app.goToPage(rxIdx);
    } else {
      if (app) app.currentPage = rxIdx;
      pages.forEach((p, i) => {
        if (i === rxIdx) {
          p.classList.remove('hidden', 'page-inactive-pro');
          p.style.display = '';
        } else {
          p.classList.add('hidden', 'page-inactive-pro');
        }
      });
      const pageInd = document.getElementById('page-indicator');
      if (pageInd) pageInd.innerText = `Página ${rxIdx + 1} de ${pages.length}`;
      const prevBtn = document.getElementById('prev-page');
      if (prevBtn) prevBtn.disabled = rxIdx === 0;
      const nextBtn = document.getElementById('next-page');
      if (nextBtn) nextBtn.disabled = rxIdx >= pages.length - 1;
      if (typeof window.updatePageNavPills === 'function') window.updatePageNavPills();
    }
    return true;
  }

  function stripWardPagesFromPreview() {
    const container = document.getElementById('preview-container');
    if (!container) return;
    container.querySelectorAll(':scope > .ward-print-wrapper').forEach((el) => el.remove());
  }

  function returnToNormalPrescription() {
    const app = getApp();
    openSeq++;
    wardModeActive = false;
    viewingWard = false;
    clearMirrorTarget();
    stripWardPagesFromPreview();

    if (app) {
      // Folha de internamento permanece isolada à aba Internamento (nunca acoplada ao receituário normal)
      app.includeWardSheet = false;
      if (app.lmeData && app.lmeData.active) {
        app.lmeData.active = false;
      }
      app.currentPage = 0;
      if (typeof app.render === 'function') app.render({ rxImmediate: true });
      if (typeof app.updatePrintButton === 'function') app.updatePrintButton();
    }

    setSidebarActive('nav-item-prescription');
    syncNavBadge();
    focusFirstPrescriptionPage();
    if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
      window.PreviewZoom.syncVisibleLayout(true);
    }

    // Garante foco na 1ª página do receituário normal também após o debounce (150ms) do App.render()
    const seqSnapshot = openSeq;
    setTimeout(() => {
      if (wardModeActive || seqSnapshot !== openSeq) return;
      focusFirstPrescriptionPage();
      syncNavBadge();
    }, 190);
    setTimeout(() => {
      if (wardModeActive || seqSnapshot !== openSeq) return;
      focusFirstPrescriptionPage();
    }, 340);
  }

  /* --------------------------------------------------------------------------
     ABRIR / SAIR DO MODO INTERNAMENTO
     -------------------------------------------------------------------------- */
  function closeCompetingModules() {
    try { if (window.LmeStudio?.isActive?.()) LmeStudio.exitMode({ silent: true, keepPreviewUntilReplaced: true }); } catch (_) {}
    try { if (window.PrescriptAgenda?.ui?.close) PrescriptAgenda.ui.close(); } catch (_) {}
    try { if (window.PrescriptManual?.close) window.PrescriptManual.close(); } catch (_) {}
    try { if (window.ManualMedicamentos?.active && ManualMedicamentos.close) ManualMedicamentos.close(); } catch (_) {}
    try { if (window.PrescriptRT?.active || document.body.classList.contains('rt-mode-active')) window.PrescriptRT?.close?.(); } catch (_) {}
    try { if (window.ResidenciaTerapeutica?.active && ResidenciaTerapeutica.close) ResidenciaTerapeutica.close(); } catch (_) {}
    document.body.classList.remove('rt-mode-active', 'manual-mode-active', 'agenda-mode-active');
    try { if (window.ProntuarioPanel && ProntuarioPanel.activeView !== 'prescricao') ProntuarioPanel.switchView('prescricao'); } catch (_) {}
  }

  function open(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const app = getApp();

    closeCompetingModules();
    installEnhancedWardRenderer();

    // Garante que o modo Lote ambulatorial não fique travado escondendo o formulário padrão
    const modeFast = document.getElementById('mode-fast');
    if (modeFast && modeFast.checked) {
      modeFast.checked = false;
      modeFast.dispatchEvent(new Event('change', { bubbles: true }));
    }

    wardModeActive = true;
    viewingWard = true;
    if (app) app.includeWardSheet = true;
    lastKnownItemCount = (app && Array.isArray(app.items)) ? app.items.length : 0;

    const pat = document.getElementById('patient-name');
    const curKey = pat ? pat.value.trim().toUpperCase() : '';
    if (curKey !== lastPatientKey) {
      lastPatientKey = curKey;
      cachedProntuario = curKey ? lookupProntuarioForPatient(curKey) : '';
    } else if (curKey && !cachedProntuario) {
      const remembered = lookupProntuarioForPatient(curKey);
      if (remembered) cachedProntuario = remembered;
    }

    setSidebarActive('nav-item-internamento');
    syncNavBadge();
    syncProntuarioValues();

    if (app && typeof app.render === 'function') app.render({ rxImmediate: true });
    // Foca e ajusta escala da folha de internamento SINCRONAMENTE antes do primeiro frame (zero flash preto)
    focusFirstWardPage();
    if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
      window.PreviewZoom.syncVisibleLayout(true);
    }

    const seq = ++openSeq;
    setTimeout(() => {
      if (!wardModeActive || seq !== openSeq) return;
      focusFirstWardPage();
      syncNavBadge();
    }, 60);
    setTimeout(() => {
      if (!wardModeActive || !viewingWard || seq !== openSeq) return;
      focusFirstWardPage();
    }, 220);

    const pront = document.getElementById('ward-prontuario-sidebar-input');
    if (pat && !pat.value.trim()) pat.focus();
    else if (pront && !pront.value.trim()) pront.focus();
  }

  function exitMode(skipRender) {
    const app = getApp();
    wardModeActive = false;
    viewingWard = false;
    clearMirrorTarget();
    stripWardPagesFromPreview();

    if (app) {
      // Sempre desacopla a folha de internamento ao sair da aba, preservando os itens para quando o usuário voltar
      app.includeWardSheet = false;
      if (skipRender === false) {
        app.currentPage = 0;
        if (typeof app.render === 'function') app.render({ rxImmediate: true });
      }
    }
    syncNavBadge();
    if (app && typeof app.updatePrintButton === 'function') app.updatePrintButton();
  }

  function detachSheet() {
    const app = getApp();
    wardModeActive = false;
    viewingWard = false;
    clearMirrorTarget();
    if (app) {
      app.includeWardSheet = false;
      app.currentPage = 0;
      if (typeof app.render === 'function') app.render({ rxImmediate: true });
      if (typeof app.updatePrintButton === 'function') app.updatePrintButton();
    }
    setSidebarActive('nav-item-prescription');
    syncNavBadge();
  }

  /* --------------------------------------------------------------------------
     PROTOCOLOS RÁPIDOS (1 CLIQUE) E MODAL COMPLETO DE PROTOCOLOS & KITS
     -------------------------------------------------------------------------- */
  function findProtocolIndexInList(protocol) {
    const app = getApp();
    if (!app || !Array.isArray(app.items)) return -1;
    const needle = String(protocol.value || '').trim().toUpperCase().slice(0, 26);
    return app.items.findIndex((it) => String(it.med || '').trim().toUpperCase().includes(needle));
  }

  function isProtocolAlreadyInList(protocol) {
    return findProtocolIndexInList(protocol) >= 0;
  }

  function addProtocolsByObjects(list) {
    const app = getApp();
    if (!app || !Array.isArray(app.items)) return 0;
    let added = 0;
    list.forEach((p) => {
      if (isProtocolAlreadyInList(p)) return;
      if (p.tag === 'HORARIO') {
        app.items.push({
          med: p.value,
          poso: p.poso || '',
          usage: p.poso || '',
          qtd: 'Uso contínuo',
          data: Object.assign({ type: 'PILL' }, p.doseData || {}),
          wardHours: Array.isArray(p.hours) ? [...p.hours] : undefined
        });
      } else {
        app.items.push({
          med: p.value,
          poso: '',
          usage: p.tag || 'SOS',
          data: { type: p.tag === 'CONDUTA' ? 'CONDUTA' : 'SOS' },
          wardHours: Array.isArray(p.hours) ? [...p.hours] : undefined
        });
      }
      added++;
    });
    return added;
  }

  function toggleQuickProtocol(protoId) {
    const proto = WARD_PROTOCOLS.find((p) => p.id === protoId);
    const app = getApp();
    if (!proto || !app || !Array.isArray(app.items)) return;

    const existingIdx = findProtocolIndexInList(proto);
    if (existingIdx >= 0) return;

    const added = addProtocolsByObjects([proto]);
    if (added > 0) {
      app.includeWardSheet = true;
      viewingWard = true;
      rerenderWardKeepingFocus();
      const newIdx = findProtocolIndexInList(proto);
      if (newIdx >= 0) flashMirrorRow(newIdx);
    }
  }

  function closeSOSModal() {
    if (sosModalKeyHandler) {
      document.removeEventListener('keydown', sosModalKeyHandler);
      sosModalKeyHandler = null;
    }
    const modal = document.getElementById('ward-sos-modal-backdrop');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.remove(), 220);
  }

  function applyQuickKit(kitId) {
    const kit = WARD_KITS.find((k) => k.id === kitId);
    if (!kit) return;
    const protos = kit.ids.map((id) => WARD_PROTOCOLS.find((p) => p.id === id)).filter(Boolean);
    const added = addProtocolsByObjects(protos);
    const app = getApp();
    if (added > 0) {
      if (app) app.includeWardSheet = true;
      viewingWard = true;
      closeSOSModal();
      rerenderWardKeepingFocus();
      if (app && typeof app.showNotification === 'function') {
        app.showNotification(`${kit.label}: ${added} ${added === 1 ? 'item incluído' : 'itens incluídos'} na folha.`, 'success');
      }
    } else if (app && typeof app.showNotification === 'function') {
      app.showNotification(`Todos os itens de "${kit.label}" já estão na folha.`, 'info');
    }
  }

  function openSOSModal() {
    const existing = document.getElementById('ward-sos-modal-backdrop');
    if (existing) existing.remove();

    const app = getApp();
    const curCount = (app && Array.isArray(app.items)) ? app.items.length : 0;
    const remFirst = Math.max(0, 9 - curCount);

    const backdrop = document.createElement('div');
    backdrop.id = 'ward-sos-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'ward-sos-modal-title');

    const renderOptions = (cat) => WARD_PROTOCOLS
      .filter((p) => p.cat === cat)
      .map((p) => {
        const exists = isProtocolAlreadyInList(p);
        return `
          <label class="ward-sos-option" for="${p.id}">
            <input type="checkbox" id="${p.id}" data-proto-id="${p.id}" ${exists ? 'disabled' : ''}>
            <span>
              <span class="ward-sos-opt-title">${escapeHtml(p.title)}${exists ? '<span class="ward-sos-already-pill">Na folha</span>' : ''}</span>
              <span class="ward-sos-opt-desc">${escapeHtml(p.desc)}</span>
            </span>
          </label>
        `;
      }).join('');

    backdrop.innerHTML = `
      <div class="ward-sos-card">
        <div class="ward-sos-head">
          <div class="ward-sos-title-group">
            <div class="ward-sos-icon-box" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
                <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
                <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
                <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
              </svg>
            </div>
            <div>
              <h2 class="ward-sos-title" id="ward-sos-modal-title">Protocolos e Kits Prontos</h2>
              <p class="ward-sos-sub">Escolha um kit de 1 clique ou marque os itens desejados para a folha</p>
            </div>
          </div>
          <button type="button" class="ward-sos-close" id="ward-sos-btn-close" aria-label="Fechar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="ward-kits-bar" role="group" aria-label="Kits prontos de 1 clique">
          ${WARD_KITS.map((k) => `<button type="button" class="ward-kit-btn" data-kit-id="${k.id}">+ ${escapeHtml(k.label)}</button>`).join('')}
        </div>

        <div class="ward-sos-tabs" role="tablist">
          <button type="button" class="ward-sos-tab ${activeModalTab === 'psiquiatria' ? 'is-active' : ''}" role="tab" data-tab="psiquiatria">Psiquiatria / SOS</button>
          <button type="button" class="ward-sos-tab ${activeModalTab === 'sintomaticos' ? 'is-active' : ''}" role="tab" data-tab="sintomaticos">Sintomáticos</button>
          <button type="button" class="ward-sos-tab ${activeModalTab === 'cuidados' ? 'is-active' : ''}" role="tab" data-tab="cuidados">Cuidados</button>
        </div>

        <div class="ward-sos-scroll">
          <div class="ward-sos-list" id="ward-sos-list-container">
            ${renderOptions(activeModalTab)}
          </div>
          <label class="ward-sos-custom-label" for="ward-sos-custom-input">Escrever outra conduta ou SOS (opcional)</label>
          <textarea id="ward-sos-custom-input" placeholder="Ex.: Se insônia persistente após 23h, administrar..."></textarea>
        </div>

        <div class="ward-sos-actions">
          <span class="ward-sos-footer-meta">${curCount < 9 ? `Restam ${remFirst} ${remFirst === 1 ? 'espaço' : 'espaços'} na Folha 1` : `${curCount} itens (Folha ${Math.ceil((curCount + 1) / 9)})`}</span>
          <button type="button" class="ward-sos-btn-cancel" id="ward-sos-btn-cancel">Cancelar</button>
          <button type="button" class="ward-sos-btn-submit" id="ward-sos-btn-submit">Incluir na folha</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('is-open'));

    const selectedIds = new Set();
    const listBox = backdrop.querySelector('#ward-sos-list-container');

    const bindCheckboxes = () => {
      listBox.querySelectorAll('input[type="checkbox"][data-proto-id]').forEach((chk) => {
        chk.checked = selectedIds.has(chk.dataset.protoId);
        chk.addEventListener('change', () => {
          if (chk.checked) selectedIds.add(chk.dataset.protoId);
          else selectedIds.delete(chk.dataset.protoId);
        });
      });
    };
    bindCheckboxes();

    backdrop.querySelectorAll('.ward-sos-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        activeModalTab = tabBtn.dataset.tab;
        backdrop.querySelectorAll('.ward-sos-tab').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
        listBox.innerHTML = renderOptions(activeModalTab);
        bindCheckboxes();
      });
    });

    backdrop.querySelectorAll('.ward-kit-btn').forEach((kitBtn) => {
      kitBtn.addEventListener('click', () => applyQuickKit(kitBtn.dataset.kitId));
    });

    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeSOSModal(); });
    backdrop.querySelector('#ward-sos-btn-close').addEventListener('click', closeSOSModal);
    backdrop.querySelector('#ward-sos-btn-cancel').addEventListener('click', closeSOSModal);
    backdrop.querySelector('#ward-sos-btn-submit').addEventListener('click', () => {
      const chosen = Array.from(selectedIds)
        .map((id) => WARD_PROTOCOLS.find((p) => p.id === id))
        .filter(Boolean);
      let added = addProtocolsByObjects(chosen);

      const customEl = backdrop.querySelector('#ward-sos-custom-input');
      const customVal = customEl ? customEl.value.trim() : '';
      if (customVal && app && Array.isArray(app.items)) {
        app.items.push({
          med: customVal.toUpperCase(),
          poso: '',
          usage: 'SOS',
          data: { type: 'SOS' }
        });
        added++;
      }

      if (added === 0) {
        if (app && typeof app.showNotification === 'function') {
          app.showNotification('Marque ao menos um protocolo ou escreva uma conduta.', 'warning');
        }
        return;
      }

      if (app) app.includeWardSheet = true;
      viewingWard = true;
      closeSOSModal();
      rerenderWardKeepingFocus();

      if (app && typeof app.showNotification === 'function') {
        app.showNotification(
          `${added} ${added === 1 ? 'protocolo incluído' : 'protocolos incluídos'} na Folha de Internamento.`,
          'success'
        );
      }
    });

    if (sosModalKeyHandler) {
      document.removeEventListener('keydown', sosModalKeyHandler);
      sosModalKeyHandler = null;
    }
    sosModalKeyHandler = (e) => {
      if (e.key === 'Escape') {
        closeSOSModal();
      }
    };
    document.addEventListener('keydown', sosModalKeyHandler);
  }

  /* --------------------------------------------------------------------------
     IMPRESSÃO EXCLUSIVA DA FOLHA DE INTERNAMENTO (1..5 DIAS + DATAS SEQUENCIAIS)
     -------------------------------------------------------------------------- */
  function printWardOnly(opts = {}) {
    if (!wardModeActive) return;
    const app = getApp();
    const container = document.getElementById('preview-container');
    if (!container) return;

    installEnhancedWardRenderer();
    if (app && !app.includeWardSheet) {
      app.includeWardSheet = true;
      if (typeof app.render === 'function') app.render();
    }

    syncProntuarioValues();
    flushProntuarioPersist();

    if (opts.alsoSaveHistory && app) {
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        const pName = (document.getElementById('patient-name')?.value || '').trim().toUpperCase();
        if (pName && Array.isArray(app.items) && app.items.length > 0) {
          Promise.resolve(window.PrescriptRealtimeSync.savePrescription({
            pacienteNome: pName,
            prontuario: cachedProntuario || undefined,
            itens: app.items,
            obs: '',
            tipo: 'internamento'
          })).then((res) => {
            if (res && res.ok === false && typeof app.showNotification === 'function') {
              app.showNotification('Não foi possível registrar a folha de internamento na nuvem agora.', 'warning');
            }
          }).catch(() => {});
        }
      } else if (typeof app.saveHistory === 'function') {
        try { app.saveHistory(); } catch (_) {}
      }
    }

    container.querySelectorAll('.ward-extra-copy').forEach((el) => el.remove());

    const extraNodes = [];
    if (wardCopies > 1) {
      const itemsLen = (app && Array.isArray(app.items)) ? app.items.length : 0;
      const wardPagesCount = Math.max(1, Math.ceil(itemsLen / 9));
      for (let copy = 1; copy < wardCopies; copy++) {
        for (let wp = 0; wp < wardPagesCount; wp++) {
          const html = buildWardPageHTML(0, wp, { isExtraCopy: true, copyDayOffset: copy });
          const holder = document.createElement('div');
          holder.innerHTML = html.trim();
          const node = holder.firstElementChild;
          if (node) {
            container.appendChild(node);
            extraNodes.push(node);
          }
        }
      }
    }

    const tagged = [];
    Array.from(container.children).forEach((child) => {
      if (!child.classList.contains('ward-print-wrapper')) {
        if (!child.classList.contains('skip-print-page')) {
          child.classList.add('skip-print-page');
          child.setAttribute('data-ward-temp-skip', '1');
          tagged.push(child);
        }
      }
    });

    let cleaned = false;
    let fallbackTimer = null;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      tagged.forEach((el) => {
        el.classList.remove('skip-print-page');
        el.removeAttribute('data-ward-temp-skip');
      });
      extraNodes.forEach((el) => { if (el.parentNode) el.remove(); });
      window.removeEventListener('afterprint', cleanup);
      window.removeEventListener('focus', onFocusReturn);
    };
    const onFocusReturn = () => { setTimeout(cleanup, 300); };

    window.addEventListener('afterprint', cleanup);
    window.addEventListener('focus', onFocusReturn);
    fallbackTimer = setTimeout(cleanup, 45000);
    window.print();
  }

  /* --------------------------------------------------------------------------
     OBSERVADORES, EVENTOS DE ESPELHO E INTERAÇÃO DIRETA
     -------------------------------------------------------------------------- */
  function scheduleSyncAfterPreviewMutation() {
    if (pendingSync) return;
    pendingSync = true;
    Promise.resolve().then(() => {
      pendingSync = false;
      installEnhancedWardRenderer();
      syncProntuarioValues();
      syncNavBadge();
      applyMirrorHighlightDOM();
      if (wardModeActive && viewingWard) {
        const container = document.getElementById('preview-container');
        const activeWard = container && container.querySelector(':scope > .ward-print-wrapper:not(.hidden):not(.page-inactive-pro):not(.ward-extra-copy)');
        if (!activeWard) focusFirstWardPage();
      }
    });
  }

  function attachHooks() {
    const app = getApp();
    installEnhancedWardRenderer();

    // Campo Prontuário + Espelho da folha
    const prontInput = document.getElementById('ward-prontuario-sidebar-input');
    if (prontInput && !prontInput.__wardBound) {
      prontInput.__wardBound = true;
      prontInput.addEventListener('input', (e) => {
        syncProntuarioValues(e.target.value);
        setMirrorTarget('prontuario');
      });
      prontInput.addEventListener('focus', () => setMirrorTarget('prontuario'));
      prontInput.addEventListener('blur', () => clearMirrorTarget('prontuario'));
    }

    // Campo Data personalizada
    const dateInput = document.getElementById('ward-custom-date-input');
    if (dateInput && !dateInput.__wardBound) {
      dateInput.__wardBound = true;
      dateInput.addEventListener('change', (e) => {
        customDateISO = e.target.value || '';
        dateMode = customDateISO ? 'custom' : 'today';
        syncControlsUI();
        rerenderWardKeepingFocus();
      });
    }

    // Campo Paciente: auto-prontuário, banner "Repetir última prescrição" e Espelho da folha
    const patInput = document.getElementById('patient-name');
    if (patInput && !patInput.__wardProntLookupBound) {
      patInput.__wardProntLookupBound = true;
      const onPatientChange = () => {
        if (!wardModeActive) return;
        const curKey = patInput.value.trim().toUpperCase();
        if (curKey !== lastPatientKey) {
          if (prontSaveDebounceTimer) {
            clearTimeout(prontSaveDebounceTimer);
            prontSaveDebounceTimer = null;
          }
          lastPatientKey = curKey;
          const remembered = curKey ? lookupProntuarioForPatient(curKey) : '';
          // Sempre substitui pelo prontuário do novo paciente (ou limpa), jamais grava o prontuário do paciente anterior!
          syncProntuarioValues(remembered || '', { persist: false });
        }
        checkRepeatBanner();
      };
      patInput.addEventListener('input', () => {
        if (!wardModeActive) return;
        setMirrorTarget('patient');
        checkRepeatBanner();
      });
      patInput.addEventListener('focus', () => { if (wardModeActive) setMirrorTarget('patient'); });
      patInput.addEventListener('blur', () => {
        clearMirrorTarget('patient');
        onPatientChange();
      });
      patInput.addEventListener('change', onPatientChange);
    }

    // Lista de itens (#ui-items-list): ações explícitas (↑ ↓ Editar Excluir) + Espelho ao passar mouse/foco
    const listEl = document.getElementById('ui-items-list');
    if (listEl && !listEl.__wardListBound) {
      listEl.__wardListBound = true;

      listEl.addEventListener('click', (e) => {
        if (!wardModeActive) return;
        const btn = e.target.closest('.ward-item-btn[data-ward-act]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        if (btn.disabled) return;
        const idx = parseInt(btn.dataset.idx, 10);
        if (Number.isNaN(idx)) return;
        const act = btn.dataset.wardAct;
        const a = getApp();
        if (act === 'up') moveWardItem(idx, -1);
        else if (act === 'down') moveWardItem(idx, 1);
        else if (act === 'edit' && a && typeof a.loadItemForEdit === 'function') {
          a.loadItemForEdit(idx);
          setMirrorTarget('row', idx);
        }
      }, true);

      listEl.addEventListener('mouseover', (e) => {
        if (!wardModeActive) return;
        const row = e.target.closest('.item-row[data-index]');
        if (!row) return;
        const idx = parseInt(row.dataset.index, 10);
        if (!Number.isNaN(idx)) setMirrorTarget('row', idx);
      });

      listEl.addEventListener('mouseleave', () => {
        if (wardModeActive) clearMirrorTarget('row');
      });

      listEl.addEventListener('focusin', (e) => {
        if (!wardModeActive) return;
        const row = e.target.closest('.item-row[data-index]');
        if (!row) return;
        const idx = parseInt(row.dataset.index, 10);
        if (!Number.isNaN(idx)) setMirrorTarget('row', idx);
      });

      listEl.addEventListener('focusout', () => {
        if (wardModeActive) clearMirrorTarget('row');
      });

      const listMo = new MutationObserver(() => {
        if (wardModeActive) {
          scheduleEnhanceListItems();
          syncControlsUI();
        }
      });
      listMo.observe(listEl, { childList: true });
    }

    // Delegação de clique nas células de aprazamento diretamente sobre a folha A4
    const container = document.getElementById('preview-container');
    if (container && !container.__wardAprazClickBound) {
      container.__wardAprazClickBound = true;
      container.addEventListener('click', (e) => {
        const cell = e.target.closest('.ward-apraz-cell.is-interactive');
        if (!cell) return;
        e.preventDefault();
        e.stopPropagation();
        const itemIdx = parseInt(cell.dataset.wardItemIdx, 10);
        const hour = cell.dataset.wardHour;
        if (!Number.isNaN(itemIdx) && hour) {
          toggleCellHour(itemIdx, hour);
        }
      });
    }

    // Observa mutações no preview para sincronizar Prontuário, Contador e Página
    if (container && !container.__wardObserved) {
      container.__wardObserved = true;
      const mo = new MutationObserver((mutations) => {
        let hasChild = false;
        let hasClass = false;
        for (const m of mutations) {
          if (m.type === 'childList') hasChild = true;
          if (m.type === 'attributes' && m.attributeName === 'class') hasClass = true;
        }
        if (hasChild) {
          scheduleSyncAfterPreviewMutation();
        } else if (hasClass) {
          const activeWard = container.querySelector(':scope > .ward-print-wrapper:not(.hidden):not(.page-inactive-pro):not(.ward-extra-copy)');
          viewingWard = !!activeWard;
        }
      });
      mo.observe(container, { childList: true, attributes: true, subtree: true, attributeFilter: ['class'] });
    }

    if (!document.__wardSidebarListeners) {
      document.__wardSidebarListeners = true;
      document.addEventListener('click', (e) => {
        const navPresc = e.target.closest('#nav-item-prescription, #sidebar-brand-btn');
        if (navPresc) {
          const a = getApp();
          const containerEl = document.getElementById('preview-container');
          const showingWardInDom = !!(containerEl && containerEl.querySelector(':scope > .ward-print-wrapper:not(.hidden):not(.page-inactive-pro):not(.ward-extra-copy)'));
          if (wardModeActive || viewingWard || showingWardInDom || (a && a.includeWardSheet)) {
            returnToNormalPrescription();
          }
          return;
        }
        // #nav-item-lme e #nav-item-patients fecham Internamento sincronamente dentro de seus próprios open()
        // após ativar a nova aba — evita expor a tela de Prescrição por 1 frame antes da troca!
        const otherNav = e.target.closest('#nav-item-rt, #nav-item-renewals, #nav-item-agenda, #nav-item-meds');
        if (otherNav && wardModeActive) {
          exitMode(true);
        }
      }, true);
    }

    if (app) {
      app.openSOSModal = openSOSModal;
      app.generateAutoWardPrescription = () => open();
    }

    syncNavBadge();
  }

  function boot() {
    attachHooks();
    [800, 2500, 6200, 13200].forEach((ms) => setTimeout(attachHooks, ms));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  function resetForLogout() {
    if (prontSaveDebounceTimer) { clearTimeout(prontSaveDebounceTimer); prontSaveDebounceTimer = null; }
    closeSOSModal();
    cachedProntuario = '';
    lastPatientKey = '';
    memProntuarioMap = {};
    dismissedRepeatKey = '';
    currentRepeatCandidate = null;
    exitMode(true);
    try { localStorage.removeItem(PRONTUARIO_STORE_KEY); } catch (_) {}
  }

  window.PrescriptInternamento = {
    open,
    exitMode,
    resetForLogout,
    detachSheet,
    returnToNormalPrescription,
    openSOSModal,
    closeSOSModal,
    printWardOnly,
    print: () => {
      const app = getApp();
      if (wardModeActive && app && typeof app.printAndSave === 'function') app.printAndSave();
    },
    setDateMode,
    setCopies,
    setAutoSchedule,
    cycleDateMode,
    cycleCopies,
    toggleAutoSchedule,
    toggleQuickProtocol,
    toggleCellHour,
    requestNewSheet,
    applyQuickKit,
    loadLastPrescription,
    dismissRepeatBanner,
    dismissHelperTip,
    moveWardItem,
    removeWardItem,
    setMirrorTarget,
    clearMirrorTarget,
    isActive: () => wardModeActive,
    syncProntuario: syncProntuarioValues,
    getState: () => ({ wardModeActive, dateMode, customDateISO, wardCopies, autoSchedule, cachedProntuario })
  };
})();
