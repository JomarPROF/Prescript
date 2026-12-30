/**
 * ============================================================================
 * PRESCRIPT — MINHAS MEDICAÇÕES ("SOB A LENTE" · REFINO)
 * Mantém a estrutura e corrige os 8 pontos de diagnóstico:
 *  1) 3 regiões flex sem sobreposição ([data-lens] + [data-scroll] + [data-footer])
 *     + densidade adaptativa (compacto < 520px; duas colunas < 420px & >= 640px)
 *  2) Lente de prévia real com tira de papel (#fbfcfe) e refração de borda 8px
 *  3) Tipografia estrita (letter-spacing: normal, pesos 400/500/600, sem caixa-alta)
 *  4) Novo ícone de comprimido em perspectiva 3D duotone (sulco curto centralizado)
 *  5) Arco do dia raso, discos iguais, rótulos na mesma linha de base e resumo
 *  6) Filtros Todas · Favoritas · Forma ▾ + subtítulo útil + "N usos" à direita
 *  7) Validação no campo (tremida 6px) e botões do rodapé sempre legíveis
 *  8) Ponto-guia com scroll-spy e fixação na borda quando a seção sai da tela
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ---------------- AJUSTES (CONSTANTES NO TOPO) ---------------- */
  const ALTURA_LENTE = 84;
  const ALTURA_LENTE_COMPACTA = 74;
  const DISCO_ARCO = 54;
  const DISCO_ARCO_COMPACTO = 50;
  const FLECHA_ARCO = 18;
  const LIMITE_COMPACTO_PX = 500;
  const LIMITE_DUAS_COLUNAS_PX = 560;
  const MODO_DUAS_COLUNAS = true;
  const FADE_ROLAGEM_PX = 16;
  const REFRACAO_LENTE = true;
  const PAPEL_COR = '#fbfcfe';

  const LARGURA_MODAL = 1020;
  const LARGURA_BIBLIOTECA = 304;
  const DEBOUNCE_PREVIA_MS = 60;
  const PASSO_DOSE = 0.5;
  const DOSE_MAXIMA_ARCO = 4;
  const FORMAS_VISIVEIS = 5;
  const PONTO_GUIA = true;
  const AGRUPAR_DETALHES = true;

  const STORAGE_KEY = 'prescript_custom_meds_studio_v1';

  /* ---------------- ÍCONES SVG (FAMÍLIA ÚNICA: viewBox 24, TRAÇO 1.6, CANTOS ARREDONDADOS) ---------------- */
  const SVG_ATTR = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  const ICO = {
    // Novo ícone de COMPRIMIDO: disco em perspectiva leve (duotone + espessura + brilho + sulco curto central que NÃO toca as bordas)
    comp: `<svg ${SVG_ATTR}>
      <ellipse cx="12" cy="10.2" rx="8.2" ry="5.4" fill="currentColor" fill-opacity="0.14"/>
      <path d="M3.8 10.2v3.2c0 3 3.7 5.4 8.2 5.4s8.2-2.4 8.2-5.4v-3.2"/>
      <path d="M7.6 7.8a6.6 3.8 0 0 1 6.4-1.2" opacity="0.72"/>
      <line x1="8.8" y1="10.2" x2="15.2" y2="10.2"/>
    </svg>`,
    caps:    `<svg ${SVG_ATTR}><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" fill="currentColor" fill-opacity="0.10"/><line x1="8.5" y1="8.5" x2="15.5" y2="15.5"/></svg>`,
    gotas:   `<svg ${SVG_ATTR}><path d="M12 3.2 6.8 9.8a6.8 6.8 0 1 0 10.4 0Z" fill="currentColor" fill-opacity="0.10"/><path d="M9.5 14.5a3 3 0 0 0 3 2.5"/></svg>`,
    inj:     `<svg ${SVG_ATTR}><path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3a2.4 2.4 0 0 1-3.4 0l-.6-.6a2.4 2.4 0 0 1 0-3.4L15 5" fill="currentColor" fill-opacity="0.10"/><line x1="9.5" y1="10.5" x2="13.5" y2="14.5"/><line x1="5" y1="19" x2="2" y2="22"/></svg>`,
    pomada:  `<svg ${SVG_ATTR}><path d="M14.5 4.5 19.5 9.5 9.5 19.5 4.5 14.5Z" fill="currentColor" fill-opacity="0.10"/><line x1="16.5" y1="2.5" x2="21.5" y2="7.5"/><line x1="4.5" y1="19.5" x2="7" y2="17"/></svg>`,
    xarope:  `<svg ${SVG_ATTR}><path d="M9 3h6"/><path d="M10 3v3.5L7 9.5V19a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9.5l-3-3V3" fill="currentColor" fill-opacity="0.10"/><line x1="7" y1="13" x2="17" y2="13"/></svg>`,
    spray:   `<svg ${SVG_ATTR}><path d="M14 4h4v12a4 4 0 0 1-4 4H8v-4h6V4Z" fill="currentColor" fill-opacity="0.10"/><line x1="5" y1="9" x2="8" y2="9"/><line x1="4" y1="12" x2="7" y2="12"/></svg>`,
    colirio: `<svg ${SVG_ATTR}><path d="M2.5 12s3.5-5.5 9.5-5.5S21.5 12 21.5 12s-3.5 5.5-9.5 5.5S2.5 12 2.5 12Z" fill="currentColor" fill-opacity="0.10"/><circle cx="12" cy="12" r="2.5"/></svg>`,
    sache:   `<svg ${SVG_ATTR}><rect x="5" y="4" width="14" height="16" rx="3" fill="currentColor" fill-opacity="0.10"/><line x1="5" y1="9" x2="19" y2="9"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`,
    subling: `<svg ${SVG_ATTR}><ellipse cx="12" cy="12" rx="8" ry="5.5" fill="currentColor" fill-opacity="0.10"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`,
    outras:  `<svg ${SVG_ATTR}><circle cx="7" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="17" cy="12" r="1.4"/></svg>`,

    sunrise: `<svg ${SVG_ATTR}><path d="M12 3v3"/><path d="m5.5 10.5 2 2"/><path d="m18.5 10.5-2 2"/><path d="M4 17h16"/><path d="M8 17a4 4 0 0 1 8 0"/></svg>`,
    sun:     `<svg ${SVG_ATTR}><circle cx="12" cy="12" r="4"/><path d="M12 3v2"/><path d="M12 19v2"/><path d="m5.6 5.6 1.4 1.4"/><path d="m17.6 17.6 1.4 1.4"/><path d="M3 12h2"/><path d="M19 12h2"/><path d="m5.6 18.4 1.4-1.4"/><path d="m17.6 6.4 1.4-1.4"/></svg>`,
    moon:    `<svg ${SVG_ATTR}><path d="M12 3.5a6.5 6.5 0 0 0 8.5 8.5A8.5 8.5 0 1 1 12 3.5Z"/></svg>`,

    search:  `<svg ${SVG_ATTR} width="16" height="16"><circle cx="11" cy="11" r="7.5"/><line x1="20.5" y1="20.5" x2="16.5" y2="16.5"/></svg>`,
    close:   `<svg ${SVG_ATTR} width="18" height="18"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    more:    `<svg ${SVG_ATTR} width="18" height="18"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>`,
    plus:    `<svg ${SVG_ATTR} width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    star:    `<svg ${SVG_ATTR} width="15" height="15"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
    starFill:`<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
    pencil:  `<svg ${SVG_ATTR} width="15" height="15"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
    trash:   `<svg ${SVG_ATTR} width="15" height="15"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    copy:    `<svg ${SVG_ATTR} width="15" height="15"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    chevron: `<svg ${SVG_ATTR} width="14" height="14"><polyline points="6 9 12 15 18 9"/></svg>`,
    download:`<svg ${SVG_ATTR} width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    upload:  `<svg ${SVG_ATTR} width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`
  };

  /* ---------------- FORMAS, VIAS E EMBALAGENS ---------------- */
  const FORMS = [
    { key: 'comp',    label: 'Comprimido',   shortLabel: 'Comprimido',   type: 'PILL',    unitSing: 'comprimido', unitPlur: 'comprimidos', defaultRoute: 'Oral',          icon: ICO.comp },
    { key: 'caps',    label: 'Cápsula',      shortLabel: 'Cápsula',      type: 'PILL',    unitSing: 'cápsula',    unitPlur: 'cápsulas',    defaultRoute: 'Oral',          icon: ICO.caps },
    { key: 'gotas',   label: 'Gotas',        shortLabel: 'Gotas',        type: 'LIQUID',  unitSing: 'gota',       unitPlur: 'gotas',       defaultRoute: 'Oral',          icon: ICO.gotas },
    { key: 'inj',     label: 'Injetável',    shortLabel: 'Injetável',    type: 'INJECT',  unitSing: 'ampola',     unitPlur: 'ampolas',     defaultRoute: 'Intramuscular', icon: ICO.inj },
    { key: 'topico',  label: 'Pomada',       shortLabel: 'Pomada',       type: 'TOPICAL', unitSing: 'aplicação',  unitPlur: 'aplicações',  defaultRoute: 'Tópica',        icon: ICO.pomada },
    { key: 'xarope',  label: 'Solução oral', shortLabel: 'Solução oral', type: 'ML',      unitSing: 'mL',         unitPlur: 'mL',          defaultRoute: 'Oral',          icon: ICO.xarope },
    { key: 'spray',   label: 'Inalatório',   shortLabel: 'Inalatório',   type: 'JATOS',   unitSing: 'jato',       unitPlur: 'jatos',       defaultRoute: 'Inalatória',    icon: ICO.spray },
    { key: 'colirio', label: 'Colírio',      shortLabel: 'Colírio',      type: 'EYEDROP', unitSing: 'gota',       unitPlur: 'gotas',       defaultRoute: 'Oftálmica',     icon: ICO.colirio },
    { key: 'sache',   label: 'Sachê',        shortLabel: 'Sachê',        type: 'SACHE',   unitSing: 'sachê',      unitPlur: 'sachês',      defaultRoute: 'Oral',          icon: ICO.sache },
    { key: 'subling', label: 'Sublingual',   shortLabel: 'Sublingual',   type: 'PILL',    unitSing: 'comprimido', unitPlur: 'comprimidos', defaultRoute: 'Sublingual',    icon: ICO.subling }
  ];

  const FORM_DEFAULTS = {
    inj:     { usageMode: 'interval', dose: 1, intervalValue: 15, intervalUnit: 'dias',  defaultM: 0, defaultT: 0, defaultN: 0 },
    comp:    { usageMode: 'mtn',      dose: 1, intervalValue: 8,  intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 0 },
    caps:    { usageMode: 'mtn',      dose: 1, intervalValue: 8,  intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 0 },
    gotas:   { usageMode: 'mtn',      dose: 20, intervalValue: 8, intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 0 },
    topico:  { usageMode: 'mtn',      dose: 1, intervalValue: 12, intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 1 },
    xarope:  { usageMode: 'mtn',      dose: 10, intervalValue: 8, intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 0 },
    spray:   { usageMode: 'mtn',      dose: 2, intervalValue: 12, intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 1 },
    colirio: { usageMode: 'mtn',      dose: 1, intervalValue: 8,  intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 1 },
    sache:   { usageMode: 'mtn',      dose: 1, intervalValue: 24, intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 0 },
    subling: { usageMode: 'mtn',      dose: 1, intervalValue: 8,  intervalUnit: 'horas', defaultM: 1, defaultT: 0, defaultN: 0 }
  };

  const ROUTES = [
    { name: 'Oral',          verb: 'Tomar por via oral' },
    { name: 'Intramuscular', verb: 'Administrar por via intramuscular' },
    { name: 'Intravenosa',   verb: 'Administrar por via intravenosa' },
    { name: 'Subcutânea',    verb: 'Administrar por via subcutânea' },
    { name: 'Sublingual',    verb: 'Tomar por via sublingual' },
    { name: 'Tópica',        verb: 'Aplicar no local afetado' },
    { name: 'Oftálmica',     verb: 'Pingar por via oftálmica' },
    { name: 'Inalatória',    verb: 'Aplicar por via inalatória' },
    { name: 'Retal',         verb: 'Aplicar por via retal' },
    { name: 'Nasal',         verb: 'Aplicar por via nasal' },
    { name: 'Otológica',     verb: 'Pingar por via otológica' }
  ];

  const PACK_OPTIONS = [
    { value: 'Uso contínuo',            needsQty: false },
    { value: 'Caixa(s)',                needsQty: true },
    { value: 'Frasco(s)',               needsQty: true },
    { value: 'Frasco(s)-Ampola(s)',     needsQty: true },
    { value: 'Ampola(s)',               needsQty: true },
    { value: 'Comprimido(s)',           needsQty: true },
    { value: 'Cápsula(s)',              needsQty: true },
    { value: 'Bisnaga(s)',              needsQty: true },
    { value: 'Tubo(s)',                 needsQty: true },
    { value: 'Sachê(s)',                needsQty: true },
    { value: 'Envelope(s)',             needsQty: true },
    { value: 'Cartela(s)',              label: 'Cartela(s) / Blister', needsQty: true },
    { value: 'Frasco(s) Conta-Gotas',   needsQty: true },
    { value: 'Spray(s)',                label: 'Spray(s) / Aerossol', needsQty: true },
    { value: 'Caneta(s)',               label: 'Caneta(s) / Refil', needsQty: true },
    { value: 'Seringa(s) Preenchida(s)',needsQty: true },
    { value: 'Adesivo(s)',              label: 'Adesivo(s) Transdérmico(s)', needsQty: true },
    { value: 'Pote(s)',                 needsQty: true },
    { value: 'Pacote(s)',               needsQty: true },
    { value: 'Unidade(s)',              needsQty: true }
  ];

  const DAY_PRESETS = [
    { id: '1-0-0', label: '1-0-0', m: 1, t: 0, n: 0, title: '1 pela manhã' },
    { id: '0-0-1', label: '0-0-1', m: 0, t: 0, n: 1, title: '1 à noite' },
    { id: '1-0-1', label: '1-0-1', m: 1, t: 0, n: 1, title: '1 manhã e 1 noite' },
    { id: '1-1-1', label: '1-1-1', m: 1, t: 1, n: 1, title: '1 manhã, 1 tarde e 1 noite' },
    { id: 'half',  label: '½ + ½', m: 0.5, t: 0, n: 0.5, title: '½ manhã e ½ noite' }
  ];

  const SOS_QUICK = [
    { label: 'se dor',       cond: 'se dor',       phrase: 'em caso de dor' },
    { label: 'se febre',     cond: 'se febre',     phrase: 'em caso de febre' },
    { label: 'se dor/febre', cond: 'se dor/febre', phrase: 'em caso de dor ou febre' },
    { label: 'se ansiedade', cond: 'se ansiedade', phrase: 'em caso de ansiedade' },
    { label: 'se insônia',   cond: 'se insônia',   phrase: 'em caso de insônia' }
  ];

  const SECTION_LABELS = ['Medicação', 'Como usar', 'Mais detalhes'];

  /* ---------------- UTILITÁRIOS PUROS ---------------- */
  const prefersReducedMotion = () =>
    !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function esc(str) {
    if (window.PrescriptSanitize && typeof window.PrescriptSanitize.escapeHtml === 'function') {
      return window.PrescriptSanitize.escapeHtml(str);
    }
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/`/g, '&#96;');
  }

  function norm(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  /** Capitalização inteligente: "Complexo b" -> "Complexo B", vitaminas, siglas e todas as unidades clínicas (mg, mcg/mL, mcg/jato-dose, UI/gota, %, etc.) */
  function sentenceCaseMed(raw) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!clean) return '';
    const lower = clean.toLowerCase();
    let out = lower.charAt(0).toUpperCase() + lower.slice(1);
    const UNIT_MAP = {
      'ml': 'mL',
      'mg/ml': 'mg/mL',
      'mg/5ml': 'mg/5mL',
      'mcg/ml': 'mcg/mL',
      'ui/ml': 'UI/mL',
      'ui/gota': 'UI/gota',
      'ui/gotas': 'UI/gotas',
      'ui': 'UI',
      'meq': 'mEq',
      'meq/ml': 'mEq/mL',
      'ufc': 'UFC',
      'mcg/jato-dose': 'mcg/jato-dose',
      'mcg/jato': 'mcg/jato',
      'mcg/dose': 'mcg/dose',
      'mcg/puff': 'mcg/puff',
      'mg/jato': 'mg/jato',
      'mg/dose': 'mg/dose',
      'mg/g': 'mg/g',
      'mcg/24h': 'mcg/24h',
      'mg/24h': 'mg/24h',
      'g/ml': 'g/mL',
      'g/l': 'g/L'
    };
    out = out
      .replace(/(\d+(?:[.,]\d+)?)\s*(mcg\/jato-dose|mcg\/jato|mcg\/dose|mcg\/puff|mg\/jato|mg\/dose|mg\/5ml|mg\/ml|mcg\/ml|ui\/ml|ui\/gotas?|meq\/ml|g\/ml|g\/l|mg\/g|mcg\/24h|mg\/24h|meq|mmol|ufc|kcal|mcg|µg|mg|ml|ui|g|u|%)(?=$|\s|,|\)|\+)/gi, (_, num, u) => {
        const ul = u.toLowerCase();
        const fixed = UNIT_MAP[ul] || ul;
        return fixed === '%' ? `${num}%` : `${num} ${fixed}`;
      })
      // Vitaminas e letras isoladas (Complexo B, Vitamina D3, B12, C, E, K, A)
      .replace(/(^|\s)(b12|b6|b2|b1|d3|d2|k2|k1)(?=$|\s|,|\+)/gi, (_, sp, v) => `${sp}${v.toUpperCase()}`)
      .replace(/(complexo|vitamina|fator|hepatite)\s+([a-z])\b/gi, (_, prefix, letter) => `${prefix} ${letter.toUpperCase()}`)
      .replace(/\b(xr|sr|cr|er|odt|sl|im|ev|iv|sc|ui|hcl|lp|la|dha|epa)\b/gi, (m) => m.toUpperCase());
    return out;
  }

  function getFormMeta(formKey, fallbackType) {
    const byKey = FORMS.find((f) => f.key === formKey);
    if (byKey) return byKey;
    if (fallbackType === 'LIQUID') return FORMS.find((f) => f.key === 'gotas');
    if (fallbackType === 'ML') return FORMS.find((f) => f.key === 'xarope');
    if (fallbackType === 'INJECT') return FORMS.find((f) => f.key === 'inj');
    if (fallbackType === 'TOPICAL') return FORMS.find((f) => f.key === 'topico');
    if (fallbackType === 'JATOS') return FORMS.find((f) => f.key === 'spray');
    if (fallbackType === 'EYEDROP') return FORMS.find((f) => f.key === 'colirio');
    if (fallbackType === 'SACHE') return FORMS.find((f) => f.key === 'sache');
    return FORMS[0];
  }

  function getRouteMeta(routeOrVerb, fallbackRouteName) {
    if (!routeOrVerb) return ROUTES.find((r) => r.name === fallbackRouteName) || ROUTES[0];
    const target = norm(routeOrVerb);
    const byName = ROUTES.find((r) => norm(r.name) === target);
    if (byName) return byName;
    const byVerb = ROUTES.find((r) => norm(r.verb) === target || target.includes(norm(r.name)));
    if (byVerb) return byVerb;
    return ROUTES.find((r) => r.name === fallbackRouteName) || ROUTES[0];
  }

  function formatArcNumber(v) {
    const num = Math.round((parseFloat(v) || 0) * 100) / 100;
    if (num <= 0) return '0';
    const whole = Math.floor(num);
    const frac = Math.round((num - whole) * 100);
    if (frac === 50) return whole === 0 ? '½' : `${whole}½`;
    if (frac === 25) return whole === 0 ? '¼' : `${whole}¼`;
    if (frac === 75) return whole === 0 ? '¾' : `${whole}¾`;
    return String(num).replace('.', ',');
  }

  function formatQtyText(val) {
    const num = Math.round((parseFloat(val) || 0) * 100) / 100;
    if (num <= 0) return '0';
    const intPart = Math.floor(num);
    const frac = Math.round((num - intPart) * 100);
    if (frac === 50) return intPart === 0 ? '½' : `${intPart}½`;
    if (frac === 25) return intPart === 0 ? '¼' : `${intPart}¼`;
    if (frac === 75) return intPart === 0 ? '¾' : `${intPart}¾`;
    if (frac > 0) return String(num).replace('.', ',');
    return String(intPart);
  }

  function formatFormUnit(form, val) {
    const num = Math.round((parseFloat(val) || 0) * 100) / 100;
    // Concordância clínica em português: ½, 1 e 1½ ficam no singular; >= 2 vai ao plural
    return num >= 2 ? form.unitPlur : form.unitSing;
  }

  function parseDurationDays(raw) {
    if (typeof raw === 'number') return Math.max(0, Math.floor(raw));
    const m = String(raw || '').match(/\d+/);
    return m ? Math.max(0, parseInt(m[0], 10)) : 0;
  }

  function normalizePackValue(rawPack) {
    if (!rawPack) return 'Uso contínuo';
    const target = norm(rawPack);
    const match = PACK_OPTIONS.find((p) => norm(p.value) === target || (p.label && norm(p.label) === target));
    return match ? match.value : 'Uso contínuo';
  }

  function buildPackDisplay(draft) {
    const packVal = normalizePackValue(draft.packType);
    if (packVal === 'Uso contínuo') return 'Uso contínuo';
    const qty = Math.max(1, parseInt(draft.packQty, 10) || 1);
    const qStr = qty < 10 ? `0${qty}` : `${qty}`;
    const word = packVal.replace(/\(s\)/gi, qty > 1 ? 's' : '').toLowerCase();
    return `${qStr} ${word}`;
  }

  /** FONTE ÚNICA DA VERDADE (redação clínica padronizada e consistente) */
  function buildPrescriptionPoso(draft) {
    const form = getFormMeta(draft.formKey, draft.type);
    const route = getRouteMeta(draft.routeName || draft.via, form.defaultRoute);
    const mode = draft.usageMode || 'mtn';
    const obs = (draft.obs || '').trim();

    let poso = '';

    if (mode === 'custom') {
      const txt = (draft.customText || '').trim();
      if (!txt) return '';
      poso = /^uso:\s*/i.test(txt) ? txt : `Uso: ${txt}`;
    } else if (mode === 'sos') {
      const dose = parseFloat(draft.dose) > 0 ? parseFloat(draft.dose) : 1;
      const unit = formatFormUnit(form, dose);
      const phrase = (draft.sosPhrase || draft.sosCondition || 'se necessário').trim();
      const intv = (draft.sosInterval || '').trim();
      const intvPart = intv ? `, a cada ${intv}` : '';
      poso = `Uso: ${route.verb} ${formatQtyText(dose)} ${unit} ${phrase}${intvPart}.`;
    } else if (mode === 'interval') {
      const dose = parseFloat(draft.dose) > 0 ? parseFloat(draft.dose) : 1;
      const iv = Math.max(1, parseInt(draft.intervalValue, 10) || 8);
      const unitMode = draft.intervalUnit || 'horas';
      const dur = parseDurationDays(draft.durationDays);
      const unitWord = formatFormUnit(form, dose);
      const durPart = dur > 0 ? ` por ${dur} ${dur === 1 ? 'dia' : 'dias'}` : '';

      if (unitMode === 'dias') {
        const freqTxt = iv === 1 ? '1 vez ao dia' : `a cada ${formatQtyText(iv)} dias`;
        poso = `Uso: ${route.verb} ${formatQtyText(dose)} ${unitWord} ${freqTxt}${durPart}.`;
      } else {
        poso = `Uso: ${route.verb} ${formatQtyText(dose)} ${unitWord} a cada ${iv}/${iv} horas${durPart}.`;
      }
    } else {
      const m = parseFloat(draft.m) || 0;
      const t = parseFloat(draft.t) || 0;
      const n = parseFloat(draft.n) || 0;
      if (m <= 0 && t <= 0 && n <= 0) {
        poso = '';
      } else if (m > 0 && t > 0 && n > 0 && m === t && m === n) {
        poso = `Uso: ${route.verb} ${formatQtyText(m)} ${formatFormUnit(form, m)} a cada 8/8 horas.`;
      } else if (m > 0 && t === 0 && n > 0 && m === n) {
        poso = `Uso: ${route.verb} ${formatQtyText(m)} ${formatFormUnit(form, m)} a cada 12/12 horas.`;
      } else {
        const parts = [];
        if (m > 0) parts.push(`${formatQtyText(m)} ${formatFormUnit(form, m)} pela manhã`);
        if (t > 0) parts.push(`${formatQtyText(t)} ${formatFormUnit(form, t)} pela tarde`);
        if (n > 0) parts.push(`${formatQtyText(n)} ${formatFormUnit(form, n)} à noite`);
        const joined = parts.length === 1 ? parts[0] : parts.length === 2 ? `${parts[0]} e ${parts[1]}` : `${parts[0]}, ${parts[1]} e ${parts[2]}`;
        poso = `Uso: ${route.verb} ${joined}.`;
      }
    }

    if (poso && obs && !poso.toLowerCase().includes(obs.toLowerCase())) {
      poso = poso.replace(/\.$/, '') + ` — ${obs}.`;
    }
    if (poso && !/[.!]$/.test(poso)) poso += '.';
    return poso;
  }

  /** Resumo por extenso para o Arco do Dia (mesma frase-base da prévia) */
  function buildArcVerboseSummary(draft) {
    const poso = buildPrescriptionPoso(draft);
    if (!poso) return 'Toque nos discos para definir as doses';
    const form = getFormMeta(draft.formKey, draft.type);
    const route = getRouteMeta(draft.routeName || draft.via, form.defaultRoute);
    const clean = poso.replace(/^Uso:\s*/i, '').replace(/\.$/, '');
    if (clean.startsWith(route.verb)) {
      return clean.slice(route.verb.length).trim();
    }
    return clean;
  }

  /** Subtítulo útil da lista (nunca "Texto livre · Oral") */
  function buildCompactSummary(rec) {
    const form = getFormMeta(rec.formKey, rec.type);
    const route = getRouteMeta(rec.routeName || rec.via, form.defaultRoute);
    if (rec.usageMode === 'mtn') {
      return `${formatArcNumber(rec.m || 0)}-${formatArcNumber(rec.t || 0)}-${formatArcNumber(rec.n || 0)} · ${route.name}`;
    }
    if (rec.usageMode === 'interval') {
      const iv = rec.intervalValue || 8;
      const u = rec.intervalUnit === 'dias' ? (iv === 1 ? '1x/dia' : `a cada ${iv}d`) : `${iv}/${iv}h`;
      return `${u} · ${route.name}`;
    }
    if (rec.usageMode === 'sos') {
      return `SOS (${rec.sosCondition || 'se necessário'}) · ${route.name}`;
    }
    const rawFree = (rec.customText || rec.generatedPoso || '').replace(/^Uso:\s*/i, '').trim();
    if (!rawFree) return route.name;
    return rawFree.length > 28 ? `${rawFree.slice(0, 28).trim()}…` : rawFree;
  }

  function createEmptyDraft(prefillName) {
    return {
      id: '',
      displayName: prefillName ? sentenceCaseMed(prefillName) : '',
      formKey: 'comp',
      type: 'PILL',
      routeName: 'Oral',
      via: 'Tomar por via oral',
      viaManual: false,
      usageMode: 'mtn',
      m: 1,
      t: 0,
      n: 0,
      dose: 1,
      intervalValue: 8,
      intervalUnit: 'horas',
      durationDays: 0,
      sosCondition: 'se dor',
      sosPhrase: 'em caso de dor',
      sosInterval: '6/6 horas',
      customText: '',
      packType: 'Uso contínuo',
      packQty: 1,
      obs: '',
      favorite: false,
      useCount: 0
    };
  }

  /** Postel inteligente: "Complexo b" -> "Complexo B", "dipirona500mg" -> "Dipirona sódica 500 mg", preserva unidades compostas como mcg/jato-dose */
  function postelNormalizeMed(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return null;

    const spaced = trimmed
      .replace(/([a-zA-ZÀ-ÿ])(\d)/g, '$1 $2')
      .replace(/(\d)(mcg\/jato-dose|mcg\/jato|mcg\/dose|mcg\/puff|mg\/jato|mg\/dose|mg\/5ml|mg\/ml|mcg\/ml|ui\/ml|ui\/gotas?|meq\/ml|g\/ml|mg\/g|mg|mcg|ml|ui|meq|ufc|g)\b/gi, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();

    // Se o usuário digitou unidade composta específica (ex.: mcg/jato-dose, mcg/mL, UI/gota), apenas formata sem substituir pelo catálogo genérico
    if (/\/(?:jato(?:-dose)?|dose|puff|gotas?|ml|5ml|g|l|24h)/i.test(spaced)) {
      const formattedCompound = sentenceCaseMed(spaced);
      return (formattedCompound && formattedCompound !== trimmed) ? formattedCompound : null;
    }

    const tokens = norm(spaced).split(' ').filter(Boolean);
    const numTokens = tokens.filter((t) => /^\d/.test(t));
    const wordTokens = tokens.filter((t) => !/^\d/.test(t) && !['mg', 'mcg', 'ml', 'g', 'ui', 'meq', 'ufc'].includes(t));

    const pool = [];
    if (global.App && typeof global.App.getAllMedsFlat === 'function') {
      (global.App.getAllMedsFlat() || []).forEach((m) => pool.push(sentenceCaseMed(m)));
    }
    const ds = global.PrescriptManual?.dataset || global.PrescriptManualData?.DEV_EXAMPLE_DATASET;
    if (ds && Array.isArray(ds.substancias)) {
      ds.substancias.forEach((s) => {
        if (s.nomeDCB) pool.push(sentenceCaseMed(s.nomeDCB));
      });
    }

    if (wordTokens.length > 0 && pool.length > 0) {
      let best = null;
      let bestScore = 0;
      for (const cand of pool) {
        const cNorm = norm(cand);
        if (!wordTokens.every((w) => cNorm.includes(w))) continue;
        let score = 10;
        if (numTokens.length > 0) {
          if (!numTokens.every((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(cNorm))) continue;
          score += 20;
        }
        if (cNorm.startsWith(wordTokens[0])) score += 5;
        if (score > bestScore) { bestScore = score; best = cand; }
      }
      if (best && best !== trimmed) return best;
    }

    const formatted = sentenceCaseMed(spaced);
    if (formatted && formatted !== trimmed) return formatted;
    return null;
  }

  /* ---------------- CONTROLADOR PRINCIPAL ---------------- */
  const PrescriptCustomMeds = {
    CONFIG: {
      ALTURA_LENTE,
      ALTURA_LENTE_COMPACTA,
      DISCO_ARCO,
      DISCO_ARCO_COMPACTO,
      FLECHA_ARCO,
      LIMITE_COMPACTO_PX,
      LIMITE_DUAS_COLUNAS_PX,
      MODO_DUAS_COLUNAS,
      FADE_ROLAGEM_PX,
      REFRACAO_LENTE,
      PAPEL_COR
    },

    isOpen: false,
    items: [],
    filterMode: 'all', // 'all' | 'fav' | 'form'
    filterFormKey: '',
    searchQuery: '',
    draft: createEmptyDraft(''),
    savedSnapshot: '',
    editingId: '',
    activeSection: 0,
    detailsOpen: !AGRUPAR_DETALHES,
    mobileTab: 'editor',
    densityMode: 'standard', // 'standard' | 'compact'
    layoutMode: 'single',    // 'single' | 'two-col'
    postelSuggestion: null,
    postelOriginal: '',
    duplicateCandidate: null,
    confirmDiscard: false,
    nameError: '',
    triggerEl: null,
    lastDeleted: null,
    undoTimer: null,
    previewDebounceTimer: null,
    lensBlurTimer: null,
    activeLensPart: null,
    lastRenderedPreviewSig: '',
    openPopoverType: null,
    resizeObserver: null,
    scrollObserver: null,
    arcParticlePlayed: false,

    init() {
      this.applyCssVars();
      this.ensureRefractionFilter();
      this.loadAll();
      this.syncToAppConfig(false);
      this.updateSidebarCounter();
      this.bindGlobalShortcuts();
    },

    applyCssVars() {
      const r = document.documentElement.style;
      r.setProperty('--cm-modal-w', `${LARGURA_MODAL}px`);
      r.setProperty('--cm-lib-w', `${LARGURA_BIBLIOTECA}px`);
      r.setProperty('--cm-lens-h', `${ALTURA_LENTE}px`);
      r.setProperty('--cm-lens-h-compact', `${ALTURA_LENTE_COMPACTA}px`);
      r.setProperty('--cm-disc-size', `${DISCO_ARCO}px`);
      r.setProperty('--cm-disc-size-compact', `${DISCO_ARCO_COMPACTO}px`);
      r.setProperty('--cm-fade-px', `${FADE_ROLAGEM_PX}px`);
      r.setProperty('--cm-paper-bg', PAPEL_COR);
    },

    ensureRefractionFilter() {
      if (!REFRACAO_LENTE || document.getElementById('cm-lens-refract-svg')) return;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.id = 'cm-lens-refract-svg';
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;';
      svg.innerHTML = `
        <defs>
          <filter id="cm-lens-edge-refract" x="-4%" y="-4%" width="108%" height="108%">
            <feTurbulence type="fractalNoise" baseFrequency="0.014" numOctaves="1" seed="5" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G"/>
          </filter>
        </defs>
      `;
      document.body.appendChild(svg);
    },

    applyRemoteItems(remoteMeds) {
      const list = Array.isArray(remoteMeds) ? remoteMeds : [];
      this.items = this.sortLibrary(
        list
          .filter((m) => m && m.status !== 'arquivado' && (m.displayName || m.name))
          .map((m) => this.normalizeRecord(m))
      );
      this.syncToAppConfig(false);
      this.updateSidebarCounter();
      if (this.isOpen) {
        this.renderHeader();
        this.renderLibrary();
        this.renderFooter();
      }
    },

    getProfileStorageKey() {
      const prof = global.App?.currentProfile;
      const uid = global.App?.userUID || (prof && (prof.id || prof.crm || prof.name));
      if (!uid) return STORAGE_KEY;
      const safeId = String(uid).toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48);
      return `${STORAGE_KEY}_${safeId}`;
    },

    loadAll() {
      if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
        this.applyRemoteItems(global.PrescriptRealtimeSync.getMyMedications() || []);
        return;
      }
      if (global.App && !global.App.isLoggedIn) {
        this.items = [];
        return;
      }
      const merged = new Map();
      const profKey = this.getProfileStorageKey();
      let hasLocalStudioKey = false;
      try {
        const raw = localStorage.getItem(profKey) ?? (profKey !== STORAGE_KEY ? localStorage.getItem(STORAGE_KEY) : null);
        if (raw !== null) {
          hasLocalStudioKey = true;
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach((m) => {
              if (m && (m.displayName || m.name)) {
                const rec = this.normalizeRecord(m);
                // T08.4: indexa por id para preservar duplicatas intencionais (_allowDuplicate) no reload offline
                merged.set(rec.id, rec);
              }
            });
          }
        }
      } catch (e) {}

      // Só importa de App.config.customMeds na primeira migração sem ressuscitar itens excluídos
      const appMeds = global.App?.config?.customMeds;
      if (!hasLocalStudioKey && Array.isArray(appMeds)) {
        appMeds.forEach((m) => {
          if (m && (m.displayName || m.name)) {
            const rec = this.normalizeRecord(m);
            if (!merged.has(rec.id)) merged.set(rec.id, rec);
          }
        });
      }
      this.items = this.sortLibrary(Array.from(merged.values()));
    },

    removeByName(medName) {
      const target = norm(medName);
      if (!target) return false;
      const before = this.items.length;
      const removedItem = this.items.find((m) => norm(m.name) === target || norm(m.displayName) === target);
      if (!removedItem) return false;
      this.items = this.items.filter((m) => norm(m.name) !== target && norm(m.displayName) !== target);
      if (this.editingId === removedItem.id) this.editingId = '';
      if (this.items.length !== before) {
        if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
          global.PrescriptRealtimeSync.archiveMyMedication(removedItem.id);
        } else if (!(global.App && !global.App.isLoggedIn)) {
          try { localStorage.setItem(this.getProfileStorageKey(), JSON.stringify(this.items)); } catch (e) {}
        }
        this.updateSidebarCounter();
        if (this.isOpen) {
          this.renderHeader();
          this.renderLibrary();
          this.renderFooter();
        }
        return true;
      }
      return false;
    },

    sortLibrary(arr) {
      return arr.slice().sort((a, b) => {
        if (!!b.favorite !== !!a.favorite) return (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0);
        if ((b.useCount || 0) !== (a.useCount || 0)) return (b.useCount || 0) - (a.useCount || 0);
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
    },

    normalizeRecord(raw) {
      const form = getFormMeta(raw.formKey, raw.type);
      const route = getRouteMeta(raw.routeName || raw.via, form.defaultRoute);
      const displayName = sentenceCaseMed(raw.displayName || raw.name || '');
      const rec = {
        id: raw.id || `cm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: displayName.toUpperCase(),
        displayName,
        formKey: form.key,
        type: form.type,
        routeName: route.name,
        via: route.verb,
        viaManual: !!raw.viaManual,
        usageMode: raw.usageMode || (form.type === 'INJECT' ? 'interval' : 'mtn'),
        m: raw.m != null ? Number(raw.m) : (raw.usageMode ? 0 : 1),
        t: raw.t != null ? Number(raw.t) : 0,
        n: raw.n != null ? Number(raw.n) : 0,
        dose: raw.dose != null ? Number(raw.dose) : 1,
        intervalValue: raw.intervalValue != null ? Number(raw.intervalValue) : (form.type === 'INJECT' ? 30 : 8),
        intervalUnit: raw.intervalUnit || (form.type === 'INJECT' ? 'dias' : 'horas'),
        durationDays: raw.durationDays != null ? Number(raw.durationDays) : 0,
        sosCondition: raw.sosCondition || 'se dor',
        sosPhrase: raw.sosPhrase || 'em caso de dor',
        sosInterval: raw.sosInterval || '6/6 horas',
        customText: raw.customText || '',
        packType: normalizePackValue(raw.packType),
        packQty: raw.packQty != null ? Math.max(1, Number(raw.packQty)) : 1,
        obs: raw.obs || '',
        favorite: !!raw.favorite,
        useCount: Number(raw.useCount) || 0,
        updatedAt: raw.updatedAt || Date.now()
      };
      rec.generatedPoso = buildPrescriptionPoso(rec);
      return rec;
    },

    persist(changedRecord = null) {
      this.items = this.sortLibrary(this.items);
      if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
        if (changedRecord) {
          global.PrescriptRealtimeSync.saveMyMedication(changedRecord);
        }
        this.syncToAppConfig(false);
        this.updateSidebarCounter();
        return;
      }
      if (!(global.App && !global.App.isLoggedIn)) {
        try { localStorage.setItem(this.getProfileStorageKey(), JSON.stringify(this.items)); } catch (e) {}
      }
      this.syncToAppConfig(true);
      this.updateSidebarCounter();
    },

    syncToAppConfig(saveProfile) {
      if (!global.App) return;
      if (!App.config) App.config = {};
      App.config.customMeds = this.items.map((m) => ({ ...m }));
      if (!Array.isArray(App.config.favorites)) App.config.favorites = [];
      this.items.forEach((m) => {
        const has = App.config.favorites.includes(m.name);
        if (m.favorite && !has) App.config.favorites.push(m.name);
        if (!m.favorite && has) App.config.favorites = App.config.favorites.filter((x) => x !== m.name);
      });
      if (typeof App.invalidateMedsCache === 'function') App.invalidateMedsCache();
      if (saveProfile && typeof App.saveConfigToProfile === 'function') {
        try { App.saveConfigToProfile(); } catch (e) {}
      }
      if (typeof App.renderCustomMedsList === 'function') {
        try { App.renderCustomMedsList(); } catch (e) {}
      }
    },

    findByName(medName) {
      const target = norm(medName);
      if (!target) return null;
      return this.items.find((m) => norm(m.name) === target || norm(m.displayName) === target) || null;
    },

    updateSidebarCounter() {
      const badge = document.getElementById('custom-meds-sidebar-counter');
      if (!badge) return;
      const n = this.items.length;
      badge.textContent = String(n);
      badge.classList.toggle('hidden', n === 0);
    },

    isDirty() { return JSON.stringify(this.draft) !== this.savedSnapshot; },
    takeSnapshot() { this.savedSnapshot = JSON.stringify(this.draft); },

    applyToComposer(medRecord) {
      if (!medRecord) return false;
      const app = global.App;
      const form = getFormMeta(medRecord.formKey, medRecord.type);
      const packSel = document.getElementById('pack-type');
      const packQty = document.getElementById('pack-qty');
      const obsIn = document.getElementById('med-obs');
      const customPosoTxt = document.getElementById('custom-poso-text');
      const customPosoPanel = document.getElementById('panel-custom-poso');
      const chkCustomPoso = document.getElementById('mode-custom-poso');
      const panelStd = document.getElementById('panel-standard');
      const panelInj = document.getElementById('panel-inject');

      if (packSel) {
        const target = normalizePackValue(medRecord.packType);
        const match = Array.from(packSel.options).find((o) => norm(o.value) === norm(target));
        if (match) packSel.value = match.value;
        packSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (packQty) packQty.value = String(Math.max(1, parseInt(medRecord.packQty, 10) || 1));
      if (obsIn) obsIn.value = medRecord.usageMode === 'mtn' ? (medRecord.obs || '') : '';

      const isStandardOral = medRecord.usageMode === 'mtn' && form.key !== 'caps' && form.key !== 'topico' && form.key !== 'colirio' && form.key !== 'sache' && form.key !== 'subling' && (medRecord.routeName === 'Oral' || !medRecord.routeName);
      if (isStandardOral) {
        if (chkCustomPoso) chkCustomPoso.checked = false;
        if (customPosoPanel) customPosoPanel.classList.add('hidden');
        if (customPosoTxt) customPosoTxt.value = '';
        if (panelInj) panelInj.classList.add('hidden');
        if (panelStd) panelStd.classList.remove('hidden');
        const dm = document.getElementById('dose-m');
        const dt = document.getElementById('dose-t');
        const dn = document.getElementById('dose-n');
        if (dm) { dm.value = String(medRecord.m || 0); app?.syncDoseOpacity?.(dm); }
        if (dt) { dt.value = String(medRecord.t || 0); app?.syncDoseOpacity?.(dt); }
        if (dn) { dn.value = String(medRecord.n || 0); app?.syncDoseOpacity?.(dn); }
      } else {
        if (chkCustomPoso) chkCustomPoso.checked = true;
        if (panelStd) panelStd.classList.add('hidden');
        if (panelInj) panelInj.classList.add('hidden');
        if (customPosoPanel) customPosoPanel.classList.remove('hidden');
        if (customPosoTxt) customPosoTxt.value = buildPrescriptionPoso(medRecord).replace(/^Uso:\s*/i, '');
      }
      if (global.PrescriptDesignRefine) {
        try { global.PrescriptDesignRefine.syncAddButtonState(); } catch (e) {}
      }
      return true;
    },

    async addDirectlyToPrescription(medRecord) {
      if (!medRecord || !global.App) return false;
      const poso = buildPrescriptionPoso(medRecord);
      const usage = buildPackDisplay(medRecord);
      const form = getFormMeta(medRecord.formKey, medRecord.type);

      // Verificação de sobredosagem com o motor farmacotécnico canônico (respeitando gotas, mL, ampolas e intervalos)
      if (typeof App.checkOverdose === 'function' && (medRecord.usageMode === 'mtn' || medRecord.usageMode === 'interval')) {
        const unitNorm = form.unitSing ? String(form.unitSing).toLowerCase() : '';
        let odM = 0, odT = 0, odN = 0;
        const odMeta = { unit: unitNorm };
        if (medRecord.usageMode === 'mtn') {
          odM = Number(medRecord.m) || 0;
          odT = Number(medRecord.t) || 0;
          odN = Number(medRecord.n) || 0;
        } else if (medRecord.usageMode === 'interval') {
          odM = Number(medRecord.dose) || 0;
          const iv = Number(medRecord.intervalValue) || 0;
          if (medRecord.intervalUnit === 'dias') {
            odT = iv;
            odMeta.intervalDays = iv;
          } else if (iv > 0) {
            odMeta.freq = iv;
          }
        }
        const isSafe = await App.checkOverdose(medRecord.name, odM, odT, odN, form.type, odMeta);
        if (!isSafe) return false;
      }

      const rawData = {
        qty: medRecord.packType === 'Uso contínuo' ? 0 : (medRecord.packQty || 1),
        type: medRecord.usageMode === 'mtn' ? form.type : 'CUSTOM_POSO',
        isCustomPoso: medRecord.usageMode !== 'mtn',
        customPoso: poso.replace(/^Uso:\s*/i, ''),
        m: medRecord.usageMode === 'mtn' ? (medRecord.m || 0) : 0,
        t: medRecord.usageMode === 'mtn' ? (medRecord.t || 0) : 0,
        n: medRecord.usageMode === 'mtn' ? (medRecord.n || 0) : 0
      };

      const stored = this.items.find((x) => x.id === medRecord.id);
      if (stored) {
        stored.useCount = (stored.useCount || 0) + 1;
        // T08.7: passa stored para persistir useCount também no Firestore
        this.persist(stored);
      }

      if (typeof App.addItem === 'function') {
        App.addItem(medRecord.name, poso, usage, rawData);
        if (typeof App.render === 'function') App.render();
        if (typeof App.focusPrescription === 'function') {
          const prescPane = document.getElementById('panel-view-prescricao');
          if (prescPane && prescPane.hidden) App.focusPrescription();
        }
      }
      return true;
    },

    /* ---------------- DENSIDADE ADAPTATIVA POR ALTURA DO EDITOR ---------------- */
    syncAdaptiveDensity() {
      const modal = document.getElementById('custom-meds-modal');
      const editorCol = document.querySelector('#custom-meds-modal .cm-col-editor');
      const lensWrap = document.querySelector('#custom-meds-modal [data-lens]');
      const footer = document.querySelector('#custom-meds-modal [data-footer]');
      if (!modal || !editorCol) return;

      const editorH = editorCol.clientHeight || 0;
      const editorW = editorCol.clientWidth || 0;
      const lensH = lensWrap ? lensWrap.offsetHeight : ALTURA_LENTE_COMPACTA + 16;
      const footH = footer ? footer.offsetHeight : 72;
      const scrollUsefulH = editorH - lensH - footH;

      const nextDensity = editorH > 0 && editorH < LIMITE_COMPACTO_PX ? 'compact' : 'standard';
      const nextLayout = (MODO_DUAS_COLUNAS && scrollUsefulH > 0 && scrollUsefulH < LIMITE_DUAS_COLUNAS_PX && editorW >= 636)
        ? 'two-col'
        : 'single';

      const changed = (this.densityMode !== nextDensity) || (this.layoutMode !== nextLayout);
      this.densityMode = nextDensity;
      this.layoutMode = nextLayout;
      modal.dataset.density = nextDensity;
      modal.dataset.layout = nextLayout;

      if (changed) {
        this.syncTabLensBars();
        this.syncGuideDot(false);
      }
    },

    /* ---------------- ABERTURA / FECHAMENTO / EMBEDDING / FOCUS TRAP ---------------- */
    embedInHost(hostEl, options = {}) {
      if (!hostEl) return false;
      this.ensureModalDOM();
      const backdrop = document.getElementById('custom-meds-backdrop');
      const modal = document.getElementById('custom-meds-modal');
      if (!backdrop || !modal) return false;

      this._embeddedHost = hostEl;
      if (modal.parentNode !== hostEl) {
        hostEl.appendChild(modal);
      }
      modal.classList.add('cm-is-embedded');
      backdrop.classList.remove('is-open', 'is-closing');
      backdrop.classList.add('hidden');
      this.open({ ...options, embedded: true });
      return true;
    },

    unembedFromHost() {
      const backdrop = document.getElementById('custom-meds-backdrop');
      const modal = document.getElementById('custom-meds-modal');
      this._embeddedHost = null;
      this.isOpen = false;
      this.confirmDiscard = false;
      this.closePopover();
      if (modal) {
        modal.classList.remove('cm-is-embedded');
        if (backdrop && modal.parentNode !== backdrop) {
          backdrop.appendChild(modal);
        }
      }
      if (backdrop) {
        backdrop.classList.remove('is-open', 'is-closing');
        backdrop.classList.add('hidden');
      }
    },

    open(options = {}) {
      // Redireciona rotas e atalhos antigos para a aba "Minhas medicações" dentro da página unificada "Medicamentos"
      if (!options.embedded && !options.standalone && global.PrescriptManual && typeof global.PrescriptManual.open === 'function') {
        global.PrescriptManual.open({ tab: 'minhas', customMedsOptions: options });
        return;
      }

      global.PrescriptMedAutocomplete?.close?.();
      global.PrescriptClosePatientSuggestions?.();
      const portalSug = document.getElementById('portal-suggestions-box');
      if (portalSug) portalSug.style.display = 'none';
      if (document.activeElement && document.activeElement.id === 'patient-name') {
        document.activeElement.blur();
      }
      this.triggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.loadAll();
      this.ensureModalDOM();
      this.closePopover();
      this.confirmDiscard = false;
      this.duplicateCandidate = null;
      this.nameError = '';
      this.postelSuggestion = null;
      this.arcParticlePlayed = false;

      if (options.prefillName) {
        this.editingId = '';
        this.draft = createEmptyDraft(options.prefillName);
      } else if (!this.editingId) {
        this.draft = createEmptyDraft('');
      }
      this.detailsOpen = !AGRUPAR_DETALHES;
      this.activeSection = 0;
      this.takeSnapshot();

      this.renderHeader();
      this.renderLibrary();
      this.renderEditor();
      this.renderPreviewLens(false);
      this.renderFooter();

      const backdrop = document.getElementById('custom-meds-backdrop');
      const modal = document.getElementById('custom-meds-modal');
      if (options.embedded && modal) {
        modal.classList.add('cm-is-embedded');
        requestAnimationFrame(() => {
          this.syncAdaptiveDensity();
          this.syncTabLensBars();
          this.syncGuideDot(false);
        });
      } else if (backdrop && modal) {
        if (modal.parentNode !== backdrop) backdrop.appendChild(modal);
        modal.classList.remove('cm-is-embedded');
        backdrop.classList.remove('hidden', 'is-closing');
        modal.classList.remove('is-rim-sweeping');
        void modal.offsetWidth;
        requestAnimationFrame(() => {
          backdrop.classList.add('is-open');
          this.syncAdaptiveDensity();
          if (!prefersReducedMotion()) {
            modal.classList.add('is-rim-sweeping');
            setTimeout(() => modal.classList.remove('is-rim-sweeping'), 560);
          }
          this.syncTabLensBars();
          this.syncGuideDot(false);
          this.playArcParticleOnce();
        });
      }
      this.isOpen = true;

      if (options.prefillName) {
        setTimeout(() => {
          const nameIn = document.getElementById('cm-input-name');
          if (nameIn) nameIn.focus();
        }, 100);
      }
    },

    requestClose() {
      if (this.openPopoverType) { this.closePopover(); return; }
      if (this.isDirty() && !this.confirmDiscard) {
        this.confirmDiscard = true;
        this.renderFooter();
        return;
      }
      this.close(true);
    },

    close(restoreFocus = true) {
      this.closePopover();
      if (this._embeddedHost) {
        this.unembedFromHost();
        if (global.PrescriptManual?.active) {
          global.PrescriptManual.close();
          global.App?.focusPrescription?.();
        }
        return;
      }
      const backdrop = document.getElementById('custom-meds-backdrop');
      if (!backdrop) return;
      backdrop.classList.remove('is-open');
      backdrop.classList.add('is-closing');
      this.isOpen = false;
      this.confirmDiscard = false;
      setTimeout(() => {
        if (!this.isOpen) {
          backdrop.classList.remove('is-closing');
          backdrop.classList.add('hidden');
        }
      }, prefersReducedMotion() ? 120 : 185);

      if (restoreFocus && this.triggerEl && this.triggerEl.isConnected) {
        try { this.triggerEl.focus(); } catch (e) {}
      }
    },

    bindGlobalShortcuts() {
      document.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.requestClose();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          this.handleSave(true);
          return;
        }
        if (e.key === 'Tab') {
          const modal = document.getElementById('custom-meds-modal');
          if (!modal) return;
          const focusables = Array.from(modal.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )).filter((el) => el.offsetParent !== null);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      });
    },

    /* ---------------- DOM BASE ---------------- */
    ensureModalDOM() {
      if (document.getElementById('custom-meds-backdrop')) return;
      const backdrop = document.createElement('div');
      backdrop.id = 'custom-meds-backdrop';
      backdrop.className = 'cm-backdrop hidden';

      backdrop.innerHTML = `
        <div class="cm-modal" id="custom-meds-modal" data-modal="custom-meds" data-refract="${REFRACAO_LENTE}" data-density="standard" data-layout="single" data-mobile-tab="editor" role="dialog" aria-modal="true" aria-labelledby="cm-modal-title">
          <header class="cm-header cm-cascade-item cm-cascade-1">
            <div class="cm-header-left">
              <span class="cm-brand-dot-mark" aria-hidden="true"></span>
              <h2 class="cm-title" id="cm-modal-title">Minhas medicações</h2>
              <span class="cm-count-text" id="cm-count-text">0 salvas</span>
            </div>
            <div class="cm-header-actions">
              <button type="button" class="cm-hdr-btn" id="cm-btn-more" aria-label="Mais opções" aria-haspopup="menu" aria-expanded="false" title="Mais opções">${ICO.more}</button>
              <button type="button" class="cm-hdr-btn" id="cm-btn-close" aria-label="Fechar" title="Fechar (Esc)">${ICO.close}</button>
              <input type="file" id="cm-import-file" accept=".json,application/json" style="display:none">
            </div>
          </header>

          <div class="cm-mobile-tabs" role="tablist" aria-label="Alternar biblioteca e editor">
            <button type="button" class="cm-text-tab" role="tab" data-mob-tab="library" aria-selected="false">Biblioteca</button>
            <button type="button" class="cm-text-tab is-active" role="tab" data-mob-tab="editor" aria-selected="true">Editor</button>
          </div>

          <div class="cm-body">
            <!-- COLUNA ESQUERDA: BIBLIOTECA (304px) -->
            <aside class="cm-col-lib cm-cascade-item cm-cascade-2">
              <div class="cm-lib-top">
                <div class="cm-lib-search-row">
                  <div class="cm-field-search">
                    ${ICO.search}
                    <input type="text" id="cm-list-search" data-field="cm-search" placeholder="Buscar medicação..." autocomplete="off" aria-label="Buscar na biblioteca">
                  </div>
                  <button type="button" class="cm-btn-new-med" id="cm-btn-new-med" title="Criar nova medicação (N)" aria-label="Nova medicação">
                    ${ICO.plus}<span>Nova</span>
                  </button>
                </div>
                <div class="cm-lib-tabs-wrap">
                  <div class="cm-lib-tabs" id="cm-lib-tabs" role="tablist" aria-label="Filtrar biblioteca">
                    <button type="button" class="cm-text-tab is-active" role="tab" aria-selected="true" data-lib-filter="all">Todas</button>
                    <button type="button" class="cm-text-tab" role="tab" aria-selected="false" data-lib-filter="fav">Favoritas</button>
                    <button type="button" class="cm-text-tab" role="tab" aria-selected="false" data-lib-filter="form" id="cm-filter-form-btn" data-pop-anchor="filter-form">
                      <span id="cm-filter-form-lbl">Forma</span>${ICO.chevron}
                    </button>
                    <span class="cm-tab-lens-bar" id="cm-lib-lens-bar" aria-hidden="true"></span>
                  </div>
                </div>
              </div>
              <div class="cm-scroll-area" id="cm-lib-scroll">
                <div class="cm-lib-list" id="cm-lib-list" role="listbox" aria-label="Medicações salvas"></div>
              </div>
            </aside>

            <!-- COLUNA DIREITA: 3 REGIÕES QUE NUNCA SE SOBREPÕEM -->
            <section class="cm-col-editor">
              <!-- REGIÃO 1: LENTE DE PRÉVIA (flex: none) -->
              <div class="cm-editor-top-lens cm-cascade-item cm-cascade-3" data-lens="true">
                <div class="cm-lens-outer-bar">
                  <div class="cm-lens-outer-left">
                    <span class="cm-lens-caption">Como sai na receita</span>
                    <span class="cm-editor-context-pill" id="cm-editor-context-pill">Nova medicação</span>
                  </div>
                  <button type="button" class="cm-lens-edit-btn" id="cm-lens-edit-btn" aria-label="Editar texto livre" title="Editar em modo texto livre">
                    ${ICO.pencil}<span>Editar texto</span>
                  </button>
                </div>
                <div class="cm-preview-lens" id="cm-preview-lens">
                  <div class="cm-paper-strip" id="cm-paper-strip"></div>
                  <span class="sr-only" id="cm-lens-live" aria-live="polite" aria-atomic="true"></span>
                </div>
              </div>

              <!-- REGIÃO 2: ÁREA ROLÁVEL (flex: 1) + PONTO-GUIA COM FIXAÇÃO NA BORDA -->
              <div class="cm-editor-stage cm-cascade-item cm-cascade-4">
                <button type="button" class="cm-guide-pinned hidden" id="cm-guide-pinned" aria-label="Voltar à seção ativa">
                  <span class="cm-guide-pinned-pill">
                    <span class="cm-guide-pinned-dot" aria-hidden="true"></span>
                    <span id="cm-guide-pinned-lbl">Como usar</span>
                  </span>
                </button>
                <div class="cm-scroll-area cm-editor-scroll" id="cm-editor-scroll" data-scroll="true">
                  <div class="cm-guided-grid">
                    ${PONTO_GUIA ? `
                      <div class="cm-guide-rail" id="cm-guide-rail">
                        <span class="cm-guide-line" aria-hidden="true"></span>
                        <span class="cm-guide-progress" id="cm-guide-progress" aria-hidden="true"></span>
                        <button type="button" class="cm-guide-node" data-node="0" aria-label="Ir para Medicação" title="Medicação"></button>
                        <button type="button" class="cm-guide-node" data-node="1" aria-label="Ir para Como usar" title="Como usar"></button>
                        <button type="button" class="cm-guide-node" data-node="2" aria-label="Ir para Mais detalhes" title="Mais detalhes"></button>
                        <span class="cm-guide-dot" id="cm-guide-dot" aria-hidden="true"></span>
                      </div>
                    ` : '<div></div>'}
                    <div class="cm-sections-col" id="cm-sections-col"></div>
                  </div>
                </div>
              </div>

              <!-- REGIÃO 3: RODAPÉ FIXO (72px, flex: none) -->
              <footer class="cm-footer cm-cascade-item cm-cascade-5" id="cm-footer" data-footer="true"></footer>
            </section>
          </div>
        </div>
      `;

      document.body.appendChild(backdrop);

      const pop = document.createElement('div');
      pop.id = 'cm-floating-popover';
      pop.className = 'cm-popover hidden';
      pop.setAttribute('role', 'menu');
      document.body.appendChild(pop);

      this.bindShellEvents(backdrop);
      this.setupObservers();
    },

    setupObservers() {
      const editorCol = document.querySelector('#custom-meds-modal .cm-col-editor');
      if (editorCol && typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => {
          if (this.isOpen) this.syncAdaptiveDensity();
        });
        this.resizeObserver.observe(editorCol);
      }
      window.addEventListener('resize', () => {
        if (this.isOpen) this.syncAdaptiveDensity();
      }, { passive: true });
    },

    bindShellEvents(backdrop) {
      backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop) this.requestClose();
      });

      document.addEventListener('mousedown', (e) => {
        if (!this.openPopoverType) return;
        const pop = document.getElementById('cm-floating-popover');
        if (pop && !pop.contains(e.target) && !e.target.closest('[data-pop-anchor]')) {
          this.closePopover();
        }
      });

      backdrop.querySelector('#cm-btn-close').addEventListener('click', () => this.requestClose());

      const moreBtn = backdrop.querySelector('#cm-btn-more');
      moreBtn.setAttribute('data-pop-anchor', 'more');
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const opts = [];
        if (this.editingId) {
          opts.push({
            label: 'Duplicar medicação',
            icon: ICO.copy,
            onClick: () => {
              const copyDraft = { ...this.draft, id: '', displayName: `${this.draft.displayName} (cópia)`.trim() };
              this.editingId = '';
              this.draft = copyDraft;
              this.takeSnapshot();
              this.renderLibrary();
              this.renderEditor();
              this.renderPreviewLens(true);
              this.renderFooter();
              document.getElementById('cm-input-name')?.focus();
            }
          });
          opts.push({
            label: 'Excluir medicação',
            icon: ICO.trash,
            danger: true,
            onClick: () => this.deleteWithUndo(this.editingId)
          });
        }
        if (window.innerWidth < 720) {
          opts.push({ label: 'Salvar na biblioteca', onClick: () => this.handleSave(false) });
          opts.push({ label: 'Limpar campos',        onClick: () => this.clearEditorDraft() });
        }
        opts.push({ label: 'Exportar biblioteca', icon: ICO.download, onClick: () => this.exportLibrary() });
        opts.push({ label: 'Importar arquivo',    icon: ICO.upload,   onClick: () => backdrop.querySelector('#cm-import-file').click() });
        this.openPopover('more', moreBtn, opts);
      });

      backdrop.querySelector('#cm-btn-new-med')?.addEventListener('click', () => this.clearEditorDraft(true));

      backdrop.querySelector('#cm-import-file').addEventListener('change', (e) => this.importLibrary(e));

      backdrop.querySelector('#cm-lens-edit-btn').addEventListener('click', () => {
        const current = buildPrescriptionPoso(this.draft).replace(/^Uso:\s*/i, '');
        this.draft.usageMode = 'custom';
        this.draft.customText = current;
        this.setActiveSection(1);
        this.renderEditor();
        this.syncTabLensBars();
        setTimeout(() => document.getElementById('cm-custom-text')?.focus(), 40);
      });

      backdrop.querySelector('#cm-list-search').addEventListener('input', (e) => {
        this.searchQuery = e.target.value || '';
        this.renderLibrary();
      });

      // Filtros da biblioteca: Todas · Favoritas · Forma ▾
      backdrop.querySelector('#cm-lib-tabs').addEventListener('click', (e) => {
        const tab = e.target.closest('.cm-text-tab');
        if (!tab) return;
        const f = tab.dataset.libFilter;
        if (f === 'form') {
          this.openPopover('filter-form', tab, [
            { label: 'Todas as formas', active: this.filterMode === 'all', onClick: () => this.setLibraryFilter('all', '') },
            ...FORMS.map((fm) => ({
              label: fm.label,
              icon: fm.icon,
              active: this.filterMode === 'form' && this.filterFormKey === fm.key,
              onClick: () => this.setLibraryFilter('form', fm.key)
            }))
          ]);
          return;
        }
        this.setLibraryFilter(f, '');
      });

      backdrop.querySelectorAll('[data-mob-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.mobileTab = btn.dataset.mobTab;
          const modal = document.getElementById('custom-meds-modal');
          if (modal) modal.dataset.mobileTab = this.mobileTab;
          backdrop.querySelectorAll('[data-mob-tab]').forEach((b) => {
            const act = b.dataset.mobTab === this.mobileTab;
            b.classList.toggle('is-active', act);
            b.setAttribute('aria-selected', act ? 'true' : 'false');
          });
        });
      });

      // Cliques nos nós do Ponto-Guia e no botão fixado na borda
      const jumpToSection = (idx) => {
        if (idx === 2 && !this.detailsOpen) {
          this.detailsOpen = true;
          this.renderEditor();
        }
        this.setActiveSection(idx);
        const sec = document.querySelector(`.cm-moment[data-moment="${idx}"]`);
        if (sec) sec.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
      };

      backdrop.querySelectorAll('.cm-guide-node').forEach((node) => {
        node.addEventListener('click', () => jumpToSection(parseInt(node.dataset.node, 10)));
      });
      backdrop.querySelector('#cm-guide-pinned').addEventListener('click', () => jumpToSection(this.activeSection));

      // Scrollbar visível ao rolar + scroll-spy / fixação do Ponto-Guia
      ['cm-lib-scroll', 'cm-editor-scroll'].forEach((id) => {
        const el = backdrop.querySelector(`#${id}`);
        if (!el) return;
        let t = null;
        el.addEventListener('scroll', () => {
          el.classList.add('is-scrolling');
          clearTimeout(t);
          t = setTimeout(() => el.classList.remove('is-scrolling'), 700);
          if (id === 'cm-editor-scroll') this.updatePinnedGuide();
        }, { passive: true });
      });
    },

    setLibraryFilter(mode, formKey) {
      this.filterMode = mode;
      this.filterFormKey = formKey || '';
      const lbl = document.getElementById('cm-filter-form-lbl');
      if (lbl) {
        lbl.textContent = (mode === 'form' && formKey) ? getFormMeta(formKey).label : 'Forma';
      }
      document.querySelectorAll('#cm-lib-tabs .cm-text-tab').forEach((t) => {
        const act = t.dataset.libFilter === mode;
        t.classList.toggle('is-active', act);
        t.setAttribute('aria-selected', act ? 'true' : 'false');
      });
      this.syncTabLensBars();
      this.renderLibrary();
    },

    openPopover(type, anchorEl, options) {
      const pop = document.getElementById('cm-floating-popover');
      if (!pop || !anchorEl) return;
      if (this.openPopoverType === type && !pop.classList.contains('hidden')) {
        this.closePopover();
        return;
      }
      this.closePopover();
      this.openPopoverType = type;
      this.openPopoverAnchor = anchorEl;
      anchorEl.setAttribute('aria-expanded', 'true');
      pop.dataset.popType = type;

      const isGrid = type === 'other-forms';
      const headerHtml = isGrid ? `<div class="cm-pop-head">Outras formas</div>` : '';
      const itemsHtml = options.map((opt, idx) => `
        <button type="button" class="cm-pop-item${opt.active ? ' is-active' : ''}${opt.danger ? ' is-danger' : ''}" role="menuitem" data-pop-idx="${idx}">
          ${opt.icon ? opt.icon : ''}
          <span>${esc(opt.label)}</span>
        </button>
      `).join('');

      pop.innerHTML = isGrid
        ? `${headerHtml}<div class="cm-pop-grid">${itemsHtml}</div>`
        : itemsHtml;

      pop.classList.remove('hidden');
      const r = anchorEl.getBoundingClientRect();
      const modalRect = document.getElementById('custom-meds-modal')?.getBoundingClientRect();
      const boundBottom = modalRect ? Math.min(window.innerHeight - 12, modalRect.bottom - 12) : window.innerHeight - 12;
      const pw = Math.max(isGrid ? 286 : 196, pop.offsetWidth || (isGrid ? 290 : 200));
      const ph = pop.offsetHeight || (isGrid ? 156 : 220);

      let left = isGrid ? (r.right - pw) : r.left;
      if (left < 12) left = Math.max(12, r.left);
      if (left + pw > window.innerWidth - 12) left = Math.max(12, window.innerWidth - pw - 12);

      const fitsBelow = (r.bottom + ph + 8) <= boundBottom;
      const fitsAbove = (r.top - ph - 8) >= 12;
      let top = fitsBelow ? (r.bottom + 8) : (fitsAbove ? (r.top - ph - 8) : Math.max(12, boundBottom - ph));

      pop.dataset.popSide = fitsBelow ? 'bottom' : 'top';
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;

      pop.querySelectorAll('[data-pop-idx]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const opt = options[parseInt(btn.dataset.popIdx, 10)];
          this.closePopover();
          if (opt && typeof opt.onClick === 'function') opt.onClick();
        });
      });
    },

    closePopover() {
      const pop = document.getElementById('cm-floating-popover');
      if (pop) {
        pop.classList.add('hidden');
        delete pop.dataset.popType;
        delete pop.dataset.popSide;
      }
      if (this.openPopoverAnchor && this.openPopoverAnchor.isConnected) {
        this.openPopoverAnchor.setAttribute('aria-expanded', 'false');
      }
      this.openPopoverAnchor = null;
      this.openPopoverType = null;
    },

    syncTabLensBars() {
      const syncOne = (tabsId, barId) => {
        const wrap = document.getElementById(tabsId);
        const bar = document.getElementById(barId);
        if (!wrap || !bar) return;
        const active = wrap.querySelector('.cm-text-tab.is-active');
        if (!active) { bar.style.opacity = '0'; return; }
        const wRect = wrap.getBoundingClientRect();
        const aRect = active.getBoundingClientRect();
        const x = aRect.left - wRect.left + (wrap.scrollLeft || 0);
        const sx = Math.max(0.15, aRect.width / 100);
        bar.style.opacity = '1';
        bar.style.setProperty('--bar-x', `${x.toFixed(1)}px`);
        bar.style.setProperty('--bar-sx', sx.toFixed(3));
      };
      requestAnimationFrame(() => {
        syncOne('cm-lib-tabs', 'cm-lib-lens-bar');
        syncOne('cm-mode-tabs', 'cm-mode-lens-bar');
      });
    },

    renderHeader() {
      const el = document.getElementById('cm-count-text');
      if (!el) return;
      const n = this.items.length;
      el.textContent = n === 1 ? '1 salva' : `${n} salvas`;
    },

    /* ---------------- BIBLIOTECA ---------------- */
    getRecentSuggestionsFromHistory() {
      const hist = global.App?.history || global.App?.state?.history || [];
      if (!Array.isArray(hist) || !hist.length) return [];
      const existingSet = new Set(this.items.map((m) => norm(m.name)));
      const seen = new Set();
      const out = [];
      for (const rec of hist) {
        const items = Array.isArray(rec.items) ? rec.items : [];
        for (const it of items) {
          const name = sentenceCaseMed(it.med || it.name || '');
          const k = norm(name);
          if (!k || existingSet.has(k) || seen.has(k)) continue;
          seen.add(k);
          out.push({ displayName: name, poso: it.poso || '', usage: it.usage || '' });
          if (out.length >= 4) return out;
        }
      }
      return out;
    },

    renderLibrary(justSavedId) {
      const listEl = document.getElementById('cm-lib-list');
      if (!listEl) return;
      this.renderHeader();

      const q = norm(this.searchQuery);
      const filtered = this.items.filter((m) => {
        if (this.filterMode === 'fav' && !m.favorite) return false;
        if (this.filterMode === 'form' && this.filterFormKey && m.formKey !== this.filterFormKey) return false;
        if (q && !norm(m.displayName).includes(q) && !norm(m.generatedPoso).includes(q)) return false;
        return true;
      });

      if (this.items.length === 0) {
        const recSuggestions = this.getRecentSuggestionsFromHistory();
        listEl.innerHTML = `
          <div class="cm-empty">
            <div class="cm-empty-lens" aria-hidden="true">${ICO.caps}</div>
            <p class="cm-empty-title">Sua biblioteca está vazia</p>
            <p class="cm-empty-desc">Salve medicações com a posologia pronta e use em 1 clique na receita.</p>
            <button type="button" class="cm-empty-cta" id="cm-empty-create-btn">Criar a primeira</button>
          </div>
          ${recSuggestions.length ? `
            <div class="cm-rec-section">
              <div class="cm-rec-heading">Sugestões das suas últimas receitas</div>
              ${recSuggestions.map((s, idx) => `
                <div class="cm-rec-row">
                  <span class="cm-rec-name" title="${esc(s.displayName)}">${esc(s.displayName)}</span>
                  <button type="button" class="cm-rec-add" data-rec-idx="${idx}">Adicionar</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        `;
        listEl.querySelector('#cm-empty-create-btn')?.addEventListener('click', () => this.clearEditorDraft());
        listEl.querySelectorAll('[data-rec-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const sug = recSuggestions[parseInt(btn.dataset.recIdx, 10)];
            if (!sug) return;
            this.editingId = '';
            this.draft = createEmptyDraft(sug.displayName);
            if (sug.poso) {
              this.draft.usageMode = 'custom';
              this.draft.customText = sug.poso.replace(/^Uso:\s*/i, '');
            }
            this.renderEditor();
            this.renderPreviewLens(true);
            this.renderFooter();
          });
        });
        return;
      }

      if (filtered.length === 0) {
        listEl.innerHTML = `
          <div class="cm-empty">
            <p class="cm-empty-title">Nenhum item neste filtro</p>
            <p class="cm-empty-desc">Nenhuma medicação salva corresponde ao filtro selecionado.</p>
            <button type="button" class="cm-empty-cta" id="cm-clear-filter-btn">Mostrar todas</button>
          </div>
        `;
        listEl.querySelector('#cm-clear-filter-btn')?.addEventListener('click', () => {
          this.searchQuery = '';
          const sIn = document.getElementById('cm-list-search');
          if (sIn) sIn.value = '';
          this.setLibraryFilter('all', '');
        });
        return;
      }

      listEl.innerHTML = filtered.map((m) => {
        const form = getFormMeta(m.formKey, m.type);
        const selected = m.id === this.editingId;
        const justSaved = m.id === justSavedId;
        const summary = buildCompactSummary(m);
        const usesTip = m.useCount > 0 ? ` · usada ${m.useCount} ${m.useCount === 1 ? 'vez' : 'vezes'}` : '';
        return `
          <div class="cm-lib-row${selected ? ' is-selected' : ''}${justSaved ? ' is-just-saved' : ''}"
            role="option" tabindex="0" aria-selected="${selected ? 'true' : 'false'}" data-cm-id="${esc(m.id)}"
            title="${esc(m.displayName)} — ${esc(summary)}${esc(usesTip)}">
            <span class="cm-row-ico">${form.icon}</span>
            <div class="cm-row-text">
              <div class="cm-row-name">${esc(m.displayName)}</div>
              <div class="cm-row-meta">${esc(summary)}</div>
            </div>
            <div class="cm-row-actions">
              <button type="button" class="cm-row-act-btn${m.favorite ? ' is-fav' : ''}" data-fav-id="${esc(m.id)}" aria-label="${m.favorite ? 'Remover dos favoritos' : 'Favoritar'}" title="${m.favorite ? 'Favorita' : 'Favoritar'}">${m.favorite ? ICO.starFill : ICO.star}</button>
              <button type="button" class="cm-row-act-btn" data-use-id="${esc(m.id)}" aria-label="Usar na receita agora" title="Usar na receita agora">${ICO.plus}</button>
              <button type="button" class="cm-row-act-btn is-del" data-del-id="${esc(m.id)}" aria-label="Excluir ${esc(m.displayName)}" title="Excluir medicação">${ICO.trash}</button>
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('.cm-lib-row').forEach((row) => {
        const id = row.dataset.cmId;
        row.addEventListener('click', (e) => { if (!e.target.closest('button')) this.loadIntoEditor(id); });
        row.addEventListener('dblclick', (e) => {
          if (e.target.closest('button')) return;
          const found = this.items.find((x) => x.id === id);
          if (found) this.useWithArcFlight(found, row);
        });
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); this.loadIntoEditor(id); }
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteWithUndo(id); }
        });
      });

      listEl.querySelectorAll('[data-fav-id]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const found = this.items.find((x) => x.id === btn.dataset.favId);
          if (!found) return;
          if (global.PrescriptRealtimeSync?.isCloudActive?.() && !global.PrescriptRealtimeSync.assertOnlineForWrite().ok) return;
          found.favorite = !found.favorite;
          if (this.editingId === found.id) this.draft.favorite = found.favorite;
          this.persist(found);
          this.renderLibrary();
        });
      });

      listEl.querySelectorAll('[data-use-id]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const found = this.items.find((x) => x.id === btn.dataset.useId);
          if (found) this.useWithArcFlight(found, btn.closest('.cm-lib-row'));
        });
      });

      listEl.querySelectorAll('[data-del-id]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.deleteWithUndo(btn.dataset.delId);
        });
      });
    },

    loadIntoEditor(id) {
      const found = this.items.find((x) => x.id === id);
      if (!found) return;
      this.editingId = found.id;
      this.draft = { ...createEmptyDraft(''), ...found };
      this.confirmDiscard = false;
      this.duplicateCandidate = null;
      this.postelSuggestion = null;
      this.nameError = '';
      this.takeSnapshot();
      this.renderLibrary();
      this.renderEditor();
      this.renderPreviewLens(true);
      this.renderFooter();
      if (window.innerWidth < 900) {
        this.mobileTab = 'editor';
        const modal = document.getElementById('custom-meds-modal');
        if (modal) modal.dataset.mobileTab = 'editor';
      }
    },

    deleteWithUndo(id) {
      const idx = this.items.findIndex((x) => x.id === id);
      if (idx === -1) return;
      if (global.PrescriptRealtimeSync?.isCloudActive?.() && !global.PrescriptRealtimeSync.assertOnlineForWrite().ok) return;
      const removed = this.items[idx];
      const deletedEntry = { item: removed, index: idx };
      this.lastDeleted = deletedEntry;
      this.items.splice(idx, 1);

      // Remove dos favoritos do App caso estivesse marcada
      if (global.App?.config && Array.isArray(global.App.config.favorites)) {
        global.App.config.favorites = global.App.config.favorites.filter((x) => norm(x) !== norm(removed.name));
      }

      const wasEditing = this.editingId === id;
      if (wasEditing) {
        this.editingId = '';
        this.draft = createEmptyDraft('');
        this.postelSuggestion = null;
        this.duplicateCandidate = null;
        this.nameError = '';
        this.confirmDiscard = false;
        this.takeSnapshot();
      }

      if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
        global.PrescriptRealtimeSync.archiveMyMedication(removed.id);
        this.syncToAppConfig(false);
        this.updateSidebarCounter();
      } else {
        this.persist();
      }
      this.renderHeader();
      this.renderLibrary();
      if (wasEditing) {
        this.renderEditor();
        this.renderPreviewLens(false);
      }
      this.renderFooter();
      this.showUndoToast(deletedEntry);
    },

    showUndoToast(deletedEntry) {
      const entry = (deletedEntry && deletedEntry.item) ? deletedEntry : this.lastDeleted;
      if (!entry || !entry.item) return;
      const name = entry.item.displayName || entry.item.name || 'Medicação';
      const notify = global.PrescriptNotify || global.App?.showNotification;
      if (typeof notify === 'function') {
        notify(`"${name}" removida.`, 'info', {
          actionLabel: 'Desfazer',
          duration: 6000,
          onAction: () => {
            if (global.PrescriptRealtimeSync?.isCloudActive?.() && !global.PrescriptRealtimeSync.assertOnlineForWrite('Sem conexão para desfazer a exclusão.').ok) {
              return;
            }
            const restored = entry.item;
            if (this.items.some((x) => x.id === restored.id)) return;
            const insertAt = Math.min(Math.max(0, entry.index), this.items.length);
            this.items.splice(insertAt, 0, restored);
            if (this.lastDeleted === entry) this.lastDeleted = null;
            this.persist(restored);
            this.renderHeader();
            this.renderLibrary();
            this.renderFooter();
          }
        });
      }
    },

    /* ---------------- LENTE DE PRÉVIA COM TIRA DE PAPEL (#fbfcfe) ---------------- */
    schedulePreviewUpdate() {
      clearTimeout(this.previewDebounceTimer);
      this.previewDebounceTimer = setTimeout(() => this.renderPreviewLens(false), DEBOUNCE_PREVIA_MS);
    },

    setLensFocus(part) {
      clearTimeout(this.lensBlurTimer);
      this.activeLensPart = part;
      const lens = document.getElementById('cm-preview-lens');
      if (lens) lens.classList.toggle('has-lens-focus', !!part);
      document.querySelectorAll('#cm-paper-strip .cm-lens-token').forEach((tok) => {
        tok.classList.toggle('is-under-lens', !!part && tok.dataset.lensPart === part);
      });
    },

    releaseLensFocus(announceText) {
      if (announceText) {
        const live = document.getElementById('cm-lens-live');
        const poso = buildPrescriptionPoso(this.draft);
        if (live && poso) {
          const medLbl = (this.draft.displayName || '').trim() || 'Medicamento sem nome';
          live.textContent = `Prévia na receita: ${medLbl}. ${poso}`;
        }
      }
      clearTimeout(this.lensBlurTimer);
      this.lensBlurTimer = setTimeout(() => this.setLensFocus(null), 600);
    },

    renderPreviewLens() {
      const strip = document.getElementById('cm-paper-strip');
      if (!strip) return;
      clearTimeout(this.lensPullTimer);
      const name = (this.draft.displayName || '').trim();
      const posoFull = buildPrescriptionPoso(this.draft);
      const posoBody = posoFull.replace(/^Uso:\s*/i, '');
      const pack = buildPackDisplay(this.draft);
      const sig = `${name}||${posoBody}||${pack}`;

      if (sig === this.lastRenderedPreviewSig && strip.querySelector('.cm-paper-line1')) {
        if (this.activeLensPart) this.setLensFocus(this.activeLensPart);
        return;
      }

      this.lastRenderedPreviewSig = sig;
      strip.classList.remove('cm-lens-pull-out');
      strip.classList.add('cm-lens-pull-in');

      const form = getFormMeta(this.draft.formKey, this.draft.type);
      const route = getRouteMeta(this.draft.routeName || this.draft.via, form.defaultRoute);
      const verb = route.verb;
      let posoHtml = '';
      if (!posoBody) {
        posoHtml = `<span class="cm-lens-token cm-paper-poso-empty" data-lens-part="poso">Defina a posologia abaixo…</span>`;
      } else if (posoBody.startsWith(verb)) {
        const rest = posoBody.slice(verb.length).trimStart();
        posoHtml = `<span class="cm-paper-uso-prefix">Uso:</span> <span class="cm-lens-token" data-lens-part="via">${esc(verb)}</span> <span class="cm-lens-token" data-lens-part="poso">${esc(rest)}</span>`;
      } else {
        posoHtml = `<span class="cm-paper-uso-prefix">Uso:</span> <span class="cm-lens-token" data-lens-part="poso">${esc(posoBody)}</span>`;
      }

      const nameHtml = name
        ? `<span class="cm-paper-med"><span class="cm-lens-token" data-lens-part="name">${esc(name)}</span></span>`
        : `<span class="cm-paper-med is-placeholder"><span class="cm-lens-token" data-lens-part="name">Nome do medicamento…</span></span>`;

      strip.innerHTML = `
        <div class="cm-paper-line1">
          ${nameHtml}
          <span class="cm-paper-pack"><span class="cm-lens-token" data-lens-part="pack">${esc(pack)}</span></span>
        </div>
        <div class="cm-paper-line2">${posoHtml}</div>
      `;
      if (this.activeLensPart) this.setLensFocus(this.activeLensPart);
    },

    /* ---------------- PONTO-GUIA (SCROLL-SPY + FIXAÇÃO NA BORDA) ---------------- */
    setActiveSection(idx) {
      const prev = this.activeSection;
      this.activeSection = Math.max(0, Math.min(2, idx));
      this.syncGuideDot(prev !== this.activeSection);
      this.updatePinnedGuide();
    },

    setupScrollSpy() {
      if (this.scrollObserver) { this.scrollObserver.disconnect(); this.scrollObserver = null; }
      const scrollEl = document.getElementById('cm-editor-scroll');
      if (!scrollEl || typeof IntersectionObserver === 'undefined') return;
      const moments = scrollEl.querySelectorAll('.cm-moment');
      if (!moments.length) return;
      this.scrollObserver = new IntersectionObserver((entries) => {
        if (this.layoutMode === 'two-col') return;
        this.updatePinnedGuide();
      }, { root: scrollEl, threshold: [0, 0.25, 0.6] });
      moments.forEach((m) => this.scrollObserver.observe(m));
    },

    updatePinnedGuide() {
      const pinned = document.getElementById('cm-guide-pinned');
      const pinnedLbl = document.getElementById('cm-guide-pinned-lbl');
      const scrollEl = document.getElementById('cm-editor-scroll');
      if (!pinned || !scrollEl || this.layoutMode === 'two-col') {
        pinned?.classList.add('hidden');
        return;
      }
      const sec = scrollEl.querySelector(`.cm-moment[data-moment="${this.activeSection}"]`);
      if (!sec) { pinned.classList.add('hidden'); return; }
      const sr = scrollEl.getBoundingClientRect();
      const mr = sec.getBoundingClientRect();
      const outTop = mr.bottom < sr.top + 24;
      const outBottom = mr.top > sr.bottom - 24;

      if (outTop || outBottom) {
        if (pinnedLbl) pinnedLbl.textContent = SECTION_LABELS[this.activeSection] || 'Seção';
        pinned.classList.remove('hidden', 'is-top', 'is-bottom');
        pinned.classList.add(outTop ? 'is-top' : 'is-bottom', 'is-visible');
      } else {
        pinned.classList.remove('is-visible');
        pinned.classList.add('hidden');
      }
    },

    syncGuideDot(animateStretch) {
      if (!PONTO_GUIA) return;
      const rail = document.getElementById('cm-guide-rail');
      const dot = document.getElementById('cm-guide-dot');
      const prog = document.getElementById('cm-guide-progress');
      if (!rail || !dot) return;

      const doneFlags = [
        !!(this.draft.displayName || '').trim(),
        !!buildPrescriptionPoso(this.draft),
        this.draft.packType !== 'Uso contínuo' || !!(this.draft.obs || '').trim()
      ];
      const nodes = rail.querySelectorAll('.cm-guide-node');
      nodes.forEach((n, i) => n.classList.toggle('is-done', doneFlags[i]));

      if (this.layoutMode === 'two-col') {
        const rw = rail.clientWidth || 560;
        const xs = [20, Math.round(rw * 0.44 + 20)];
        if (nodes[0]) nodes[0].style.left = `${xs[0]}px`;
        if (nodes[1]) nodes[1].style.left = `${xs[1]}px`;
        const activeIdx = this.activeSection >= 1 ? 1 : 0;
        dot.style.setProperty('--dot-x', `${xs[activeIdx]}px`);
        if (prog) prog.style.setProperty('--rail-prog', activeIdx === 1 ? '0.46' : '0');
        if (animateStretch && !prefersReducedMotion()) {
          dot.classList.add('is-stretching');
          setTimeout(() => dot.classList.remove('is-stretching'), 130);
        }
        return;
      }

      const moments = [0, 1, 2].map((i) => document.querySelector(`.cm-moment[data-moment="${i}"]`));
      const railRect = rail.getBoundingClientRect();
      if (railRect.height <= 0) return;

      const ys = moments.map((el, i) => {
        if (!el) return 16 + i * 120;
        const r = el.getBoundingClientRect();
        return Math.max(16, Math.round(r.top - railRect.top + 10));
      });

      nodes.forEach((n, i) => {
        n.style.left = '50%';
        n.style.top = `${ys[i]}px`;
      });

      const targetY = ys[this.activeSection] || ys[0];
      dot.style.setProperty('--dot-y', `${targetY}px`);

      if (prog) {
        const totalSpan = Math.max(1, (ys[2] || 220) - ys[0]);
        const frac = Math.max(0, Math.min(1, (targetY - ys[0]) / totalSpan));
        prog.style.setProperty('--rail-prog', frac.toFixed(3));
      }

      if (animateStretch && !prefersReducedMotion()) {
        dot.classList.add('is-stretching');
        setTimeout(() => dot.classList.remove('is-stretching'), 130);
      }
    },

    /* ---------------- FORMULÁRIO EM 3 MOMENTOS ---------------- */
    renderEditor() {
      const col = document.getElementById('cm-sections-col');
      if (!col) return;
      const d = this.draft;
      const form = getFormMeta(d.formKey, d.type);
      const route = getRouteMeta(d.routeName || d.via, form.defaultRoute);
      const visibleForms = FORMS.slice(0, FORMAS_VISIVEIS);
      const extraForms = FORMS.slice(FORMAS_VISIVEIS);
      const isExtraSelected = extraForms.some((f) => f.key === d.formKey);
      const packOpt = PACK_OPTIONS.find((p) => p.value === normalizePackValue(d.packType)) || PACK_OPTIONS[0];
      const detailsSummary = `${buildPackDisplay(d)} · ${(d.obs || '').trim() ? d.obs.trim() : 'sem observação'}`;

      col.innerHTML = `
        <!-- MOMENTO 1: MEDICAÇÃO -->
        <div class="cm-moment" data-moment="0">
          <h3 class="cm-moment-title">Medicação</h3>
          <div class="cm-name-wrap">
            <label class="cm-field-label" for="cm-input-name">Nome e concentração <span class="cm-req-star" aria-hidden="true">*</span></label>
            <input type="text" id="cm-input-name" data-field="cm-name" class="cm-input-field${this.nameError ? ' is-error' : ''}"
              value="${esc(d.displayName)}" placeholder="Ex.: Dipirona 500 mg ou Complexo B" autocomplete="off"
              aria-required="true" aria-describedby="cm-name-feedback" aria-invalid="${this.nameError ? 'true' : 'false'}">
            <div class="cm-name-suggest hidden" id="cm-name-suggest" role="listbox" aria-label="Sugestões de medicamentos"></div>
            <div id="cm-name-feedback">
              ${this.nameError ? `<div class="cm-field-error" role="alert">${esc(this.nameError)}</div>` : ''}
              ${(!this.nameError && this.postelSuggestion) ? `
                <div class="cm-postel-bar" id="cm-postel-bar">
                  <span>Entendi: <strong>${esc(this.postelSuggestion)}</strong></span>
                  <button type="button" class="cm-postel-btn" id="cm-postel-revert">Manter original</button>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="cm-forms-row" id="cm-forms-row" role="radiogroup" aria-label="Forma farmacêutica">
            ${visibleForms.map((f) => `
              <button type="button" class="cm-form-tile${d.formKey === f.key ? ' is-selected' : ''}"
                role="radio" aria-checked="${d.formKey === f.key ? 'true' : 'false'}" data-form-key="${f.key}">
                <span class="cm-form-face">${f.icon}</span>
                <span class="cm-form-label" title="${esc(f.label)}">${esc(f.shortLabel || f.label)}</span>
              </button>
            `).join('')}
            <button type="button" class="cm-form-tile${isExtraSelected ? ' is-selected' : ''}" id="cm-btn-other-forms" data-pop-anchor="other-forms"
              aria-haspopup="menu" aria-expanded="false">
              <span class="cm-form-face">${isExtraSelected ? form.icon : ICO.outras}</span>
              <span class="cm-form-label" title="${esc(isExtraSelected ? form.label : 'Outras formas')}">${esc(isExtraSelected ? (form.shortLabel || form.label) : 'Outras')}</span>
            </button>
          </div>

          <button type="button" class="cm-via-btn" id="cm-btn-change-via" data-pop-anchor="via" aria-haspopup="menu" aria-expanded="false" aria-label="Via de administração: ${esc(route.name)}. Alterar">
            <span>Via:</span>
            <span class="cm-via-val" id="cm-via-val">${esc(route.name)}</span>
            ${ICO.chevron}
          </button>
        </div>

        <!-- MOMENTO 2: COMO USAR -->
        <div class="cm-moment" data-moment="1">
          <div class="cm-moment-head-row">
            <h3 class="cm-moment-title">Como você prescreve isso?</h3>
            <div class="cm-mode-tabs-wrap" id="cm-mode-tabs" role="tablist" aria-label="Modo de posologia">
              <button type="button" class="cm-text-tab${d.usageMode === 'mtn' ? ' is-active' : ''}" role="tab" aria-selected="${d.usageMode === 'mtn'}" data-mode="mtn">Pelo dia</button>
              <button type="button" class="cm-text-tab${d.usageMode === 'interval' ? ' is-active' : ''}" role="tab" aria-selected="${d.usageMode === 'interval'}" data-mode="interval">Intervalo</button>
              <button type="button" class="cm-text-tab${d.usageMode === 'sos' ? ' is-active' : ''}" role="tab" aria-selected="${d.usageMode === 'sos'}" data-mode="sos">Se necessário</button>
              <button type="button" class="cm-text-tab${d.usageMode === 'custom' ? ' is-active' : ''}" role="tab" aria-selected="${d.usageMode === 'custom'}" data-mode="custom">Texto livre</button>
              <span class="cm-tab-lens-bar" id="cm-mode-lens-bar" aria-hidden="true"></span>
            </div>
          </div>

          <div class="cm-mode-stage" id="cm-mode-stage">
            ${this.renderUsageModeHTML(d, form)}
          </div>
        </div>

        <!-- MOMENTO 3: MAIS DETALHES (FECHADA POR PADRÃO) -->
        <div class="cm-moment" data-moment="2">
          <button type="button" class="cm-details-trigger" id="cm-details-trigger" aria-expanded="${this.detailsOpen ? 'true' : 'false'}">
            <span class="cm-details-left">
              <span class="cm-details-title">Mais detalhes</span>
              <span class="cm-details-summary">${esc(detailsSummary)}</span>
            </span>
            <span class="cm-details-chev">${ICO.chevron}</span>
          </button>

          <div class="cm-details-body${this.detailsOpen ? '' : ' hidden'}" id="cm-details-body">
            <div class="cm-details-grid">
              <div>
                <label class="cm-field-label" for="cm-pack-select-btn">Embalagem</label>
                <div class="cm-pack-combo">
                  <button type="button" class="cm-custom-select-btn" id="cm-pack-select-btn" data-pop-anchor="pack" aria-haspopup="listbox">
                    <span>${esc(packOpt.label || packOpt.value)}</span>
                    ${ICO.chevron}
                  </button>
                  ${packOpt.needsQty ? `
                    <input type="number" id="cm-pack-qty" data-field="cm-pack-qty" class="cm-input-field cm-num-box" min="1" step="1" value="${d.packQty || 1}" aria-label="Quantidade da embalagem">
                  ` : ''}
                </div>
              </div>
              <div>
                <label class="cm-field-label" for="cm-input-obs">Observação</label>
                <input type="text" id="cm-input-obs" data-field="cm-obs" class="cm-input-field" value="${esc(d.obs)}" placeholder="Ex.: Em jejum ou após refeições" autocomplete="off">
              </div>
            </div>
          </div>
        </div>
      `;

      this.bindEditorEvents(col, extraForms);
      this.syncTabLensBars();
      this.setupScrollSpy();
      requestAnimationFrame(() => {
        this.syncGuideDot(false);
        this.updatePinnedGuide();
      });
    },

    /* ---------------- ARCO DO DIA REFINADO (CURVATURA RASA, DISCOS IGUAIS, RÓTULOS ALINHADOS) ---------------- */
    renderUsageModeHTML(d, form) {
      if (d.usageMode === 'mtn') {
        const m = parseFloat(d.m) || 0;
        const t = parseFloat(d.t) || 0;
        const n = parseFloat(d.n) || 0;
        const litLeft = (m > 0 && (t > 0 || n > 0));
        const litRight = (n > 0 && (t > 0 || m > 0));
        const activePreset = DAY_PRESETS.find((p) => p.m === m && p.t === t && p.n === n)?.id || '';
        const verboseSummary = buildArcVerboseSummary(d);
        const anyDose = m > 0 || t > 0 || n > 0;

        const slots = [
          { k: 'm', label: 'Manhã', val: m, ico: ICO.sunrise },
          { k: 't', label: 'Tarde', val: t, ico: ICO.sun },
          { k: 'n', label: 'Noite', val: n, ico: ICO.moon }
        ];

        // Curvatura rasa (flecha de 20px padrão / 14px compacto ou duas colunas)
        const flecha = (this.densityMode === 'compact' || this.layoutMode === 'two-col') ? 14 : FLECHA_ARCO;
        const yEnd = 57;
        const yMid = yEnd - flecha;
        const ctrlY = yMid - flecha * 0.45;

        return `
          <div class="cm-arc-wrap">
            <div class="cm-day-arc" id="cm-day-arc" aria-label="Posologia ao longo do dia">
              <svg class="cm-arc-svg" viewBox="0 0 380 92" preserveAspectRatio="none" aria-hidden="true">
                <path class="cm-arc-track" id="cm-arc-full-path" d="M 76 ${yEnd} Q 190 ${ctrlY} 304 ${yEnd}"/>
                <path class="cm-arc-active-seg${litLeft ? ' is-lit' : ''}" id="cm-arc-seg-l" d="M 76 ${yEnd} Q 133 ${yMid} 190 ${yMid}"/>
                <path class="cm-arc-active-seg${litRight ? ' is-lit' : ''}" id="cm-arc-seg-r" d="M 190 ${yMid} Q 247 ${yMid} 304 ${yEnd}"/>
                <circle class="cm-arc-particle" id="cm-arc-particle" r="3" cx="76" cy="${yEnd}"/>
              </svg>
              ${slots.map((s) => {
                const isZero = s.val <= 0;
                const unit = formatFormUnit(form, s.val);
                const txt = isZero ? `${s.label}: nenhuma dose` : `${s.label}: ${formatArcNumber(s.val)} ${unit}`;
                return `
                  <div class="cm-arc-slot" data-slot="${s.k}">
                    <button type="button" class="cm-arc-disc${isZero ? ' is-zero' : ' is-active'}"
                      role="spinbutton" aria-valuemin="0" aria-valuemax="${DOSE_MAXIMA_ARCO}" aria-valuenow="${s.val}"
                      aria-valuetext="${esc(txt)}" aria-label="${esc(txt)}" data-arc-disc="${s.k}">
                      <span class="cm-arc-ico">${s.ico}</span>
                      <span class="cm-arc-zero-plus${isZero ? '' : ' hidden'}" data-arc-plus="${s.k}" aria-hidden="true">+</span>
                      <span class="cm-arc-val${isZero ? ' hidden' : ''}" data-arc-val="${s.k}">${isZero ? '' : formatArcNumber(s.val)}</span>
                    </button>
                    <div class="cm-arc-steppers">
                      <button type="button" class="cm-arc-mini" data-arc-step="${s.k}" data-delta="-1" aria-label="Diminuir ${s.label}"><span class="cm-arc-mini-face">−</span></button>
                      <button type="button" class="cm-arc-mini" data-arc-step="${s.k}" data-delta="1" aria-label="Aumentar ${s.label}"><span class="cm-arc-mini-face">+</span></button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <!-- Rótulos na MESMA linha de base -->
            <div class="cm-arc-labels-row">
              <span class="cm-arc-lbl" data-slot="m" data-arc-label="m">Manhã</span>
              <span class="cm-arc-lbl" data-slot="t" data-arc-label="t">Tarde</span>
              <span class="cm-arc-lbl" data-slot="n" data-arc-label="n">Noite</span>
            </div>

            <div class="cm-arc-summary" id="cm-arc-summary">${esc(verboseSummary)}</div>

            <div class="cm-presets-row" role="group" aria-label="Esquemas frequentes">
              ${DAY_PRESETS.map((p) => `
                <button type="button" class="cm-preset-pill${activePreset === p.id ? ' is-active' : ''}" data-day-preset="${p.id}" title="${esc(p.title)}">
                  <span class="cm-preset-face">${p.label}</span>
                </button>
              `).join('')}
              <button type="button" class="cm-clear-doses-btn${anyDose ? '' : ' hidden'}" id="cm-btn-clear-doses">Limpar doses</button>
            </div>
          </div>
        `;
      }

      if (d.usageMode === 'interval') {
        const ivDose = parseFloat(d.dose) > 0 ? parseFloat(d.dose) : 1;
        const ivUnitLbl = formatFormUnit(form, ivDose);
        const durNum = parseDurationDays(d.durationDays);
        const durVal = durNum > 0 ? `${durNum} ${durNum === 1 ? 'dia' : 'dias'}` : '';
        const ivSummary = buildArcVerboseSummary(d);
        return `
          <div class="cm-interval-panel">
            <div class="cm-interval-grid">
              <div class="cm-iv-col cm-iv-col-dose">
                <label class="cm-field-label" for="cm-iv-dose">Dose</label>
                <div class="cm-dose-unit-field">
                  <input type="number" id="cm-iv-dose" data-field="cm-iv-dose" class="cm-input-field cm-num-box" min="0.5" step="0.5" value="${ivDose}">
                  <span class="cm-dose-unit-badge" id="cm-iv-dose-unit">${esc(ivUnitLbl)}</span>
                </div>
              </div>
              <div class="cm-iv-col cm-iv-col-dur">
                <label class="cm-field-label" for="cm-iv-dur">Duração <span class="cm-opt-hint">(opcional)</span></label>
                <input type="text" id="cm-iv-dur" data-field="cm-iv-dur" inputmode="numeric" class="cm-input-field cm-dur-box" value="${esc(durVal)}" placeholder="Ex.: 30 dias" autocomplete="off">
              </div>
              <div class="cm-iv-col cm-iv-col-freq">
                <label class="cm-field-label" for="cm-iv-val">A cada</label>
                <div class="cm-freq-combo">
                  <input type="number" id="cm-iv-val" data-field="cm-iv-val" class="cm-input-field cm-num-box" min="1" step="1" value="${d.intervalValue || 8}">
                  <div class="cm-unit-switch" role="group" aria-label="Unidade de intervalo">
                    <button type="button" class="cm-unit-btn${d.intervalUnit === 'horas' ? ' is-active' : ''}" aria-pressed="${d.intervalUnit === 'horas' ? 'true' : 'false'}" data-iv-unit="horas">horas</button>
                    <button type="button" class="cm-unit-btn${d.intervalUnit === 'dias' ? ' is-active' : ''}" aria-pressed="${d.intervalUnit === 'dias' ? 'true' : 'false'}" data-iv-unit="dias">dias</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="cm-mode-summary" id="cm-interval-summary">${esc(ivSummary)}</div>
          </div>
        `;
      }

      if (d.usageMode === 'sos') {
        const sosDose = parseFloat(d.dose) > 0 ? parseFloat(d.dose) : 1;
        const sosUnitLbl = formatFormUnit(form, sosDose);
        const sosSummary = buildArcVerboseSummary(d);
        return `
          <div class="cm-sos-panel">
            <div class="cm-presets-row" style="justify-content:flex-start;margin-bottom:8px;">
              ${SOS_QUICK.map((sq) => `
                <button type="button" class="cm-preset-pill${d.sosCondition === sq.cond ? ' is-active' : ''}" data-sos-pick="${esc(sq.cond)}">
                  <span class="cm-preset-face">${esc(sq.label)}</span>
                </button>
              `).join('')}
            </div>
            <div class="cm-inline-row">
              <div class="cm-dose-unit-field">
                <input type="number" id="cm-sos-dose" data-field="cm-sos-dose" class="cm-input-field cm-num-box" min="0.5" step="0.5" value="${sosDose}" aria-label="Dose">
                <span class="cm-dose-unit-badge" id="cm-sos-dose-unit">${esc(sosUnitLbl)}</span>
              </div>
              <input type="text" id="cm-sos-phrase" data-field="cm-sos-phrase" class="cm-input-field" style="flex:1;min-width:140px;" value="${esc(d.sosPhrase)}" placeholder="Ex.: em caso de dor ou febre" aria-label="Condição">
              <input type="text" id="cm-sos-intv" data-field="cm-sos-intv" class="cm-input-field" style="width:116px;" value="${esc(d.sosInterval)}" placeholder="6/6 horas" aria-label="Intervalo">
            </div>
            <div class="cm-mode-summary" id="cm-sos-summary">${esc(sosSummary)}</div>
          </div>
        `;
      }

      const len = (d.customText || '').length;
      return `
        <textarea id="cm-custom-text" data-field="cm-custom-text" class="cm-textarea-field" placeholder="Escreva exatamente como deseja que saia na receita">${esc(d.customText)}</textarea>
        <div class="cm-char-count" id="cm-char-count">${len} caracteres</div>
      `;
    },

    playArcParticleOnce() {
      if (this.arcParticlePlayed || prefersReducedMotion()) return;
      const pathEl = document.getElementById('cm-arc-full-path');
      const dot = document.getElementById('cm-arc-particle');
      if (!pathEl || !dot || typeof pathEl.getTotalLength !== 'function') return;
      this.arcParticlePlayed = true;
      const total = pathEl.getTotalLength();
      const start = performance.now();
      const dur = 760;
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        const pt = pathEl.getPointAtLength(total * eased);
        dot.setAttribute('cx', pt.x.toFixed(1));
        dot.setAttribute('cy', pt.y.toFixed(1));
        dot.style.opacity = t < 0.15 ? String(t / 0.15) : (t > 0.8 ? String((1 - t) / 0.2) : '0.9');
        if (t < 1) requestAnimationFrame(step);
        else dot.style.opacity = '0';
      };
      requestAnimationFrame(step);
    },

    bindEditorEvents(col, extraForms) {
      const nameIn = col.querySelector('#cm-input-name');
      const suggestBox = col.querySelector('#cm-name-suggest');

      const showSuggestions = (q) => {
        if (!suggestBox) return;
        const qn = norm(q);
        if (qn.length < 2) { suggestBox.classList.add('hidden'); return; }
        const pool = [];
        if (global.App && typeof global.App.getAllMedsFlat === 'function') {
          (global.App.getAllMedsFlat() || []).forEach((m) => pool.push(sentenceCaseMed(m)));
        }
        const matches = [...new Set(pool)].filter((m) => norm(m).includes(qn)).slice(0, 6);
        if (!matches.length) { suggestBox.classList.add('hidden'); return; }
        suggestBox.innerHTML = matches.map((m, idx) => `
          <button type="button" class="cm-suggest-opt" role="option" data-sug-idx="${idx}">
            <span>${esc(m)}</span>
          </button>
        `).join('');
        suggestBox.classList.remove('hidden');
        suggestBox.querySelectorAll('[data-sug-idx]').forEach((btn) => {
          btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const picked = matches[parseInt(btn.dataset.sugIdx, 10)];
            if (!picked) return;
            this.draft.displayName = picked;
            this.postelSuggestion = null;
            this.nameError = '';
            nameIn.value = picked;
            suggestBox.classList.add('hidden');
            this.checkDuplicate();
            this.schedulePreviewUpdate();
            this.renderFooter();
            this.syncGuideDot(false);
          });
        });
      };

      if (nameIn) {
        nameIn.addEventListener('focus', () => { this.setActiveSection(0); this.setLensFocus('name'); });
        nameIn.addEventListener('input', (e) => {
          this.draft.displayName = e.target.value;
          this.postelSuggestion = null;
          if (this.nameError && e.target.value.trim()) {
            this.clearNameError();
          }
          this.confirmDiscard = false;
          this.checkDuplicate();
          showSuggestions(e.target.value);
          this.schedulePreviewUpdate();
          this.renderFooter();
        });
        nameIn.addEventListener('blur', () => {
          setTimeout(() => suggestBox?.classList.add('hidden'), 120);
          const raw = (this.draft.displayName || '').trim();
          if (raw) {
            const normalized = postelNormalizeMed(raw);
            if (normalized && normalized !== raw) {
              this.postelOriginal = raw;
              this.postelSuggestion = normalized;
              this.draft.displayName = normalized;
              nameIn.value = normalized;
              this.checkDuplicate();
              const fb = document.getElementById('cm-name-feedback');
              if (fb && !this.nameError) {
                fb.innerHTML = `
                  <div class="cm-postel-bar" id="cm-postel-bar">
                    <span>Entendi: <strong>${esc(normalized)}</strong></span>
                    <button type="button" class="cm-postel-btn" id="cm-postel-revert">Manter original</button>
                  </div>
                `;
                fb.querySelector('#cm-postel-revert')?.addEventListener('click', () => {
                  if (this.postelOriginal) {
                    this.draft.displayName = this.postelOriginal;
                    this.postelSuggestion = null;
                    nameIn.value = this.postelOriginal;
                    fb.innerHTML = '';
                    this.renderPreviewLens();
                    this.renderFooter();
                  }
                });
              }
              this.renderPreviewLens();
              this.renderFooter();
            }
          }
          this.releaseLensFocus(true);
          this.syncGuideDot(false);
        });
        nameIn.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            suggestBox?.classList.add('hidden');
            col.querySelector('#cm-forms-row .cm-form-tile')?.focus();
          }
        });
      }

      col.querySelector('#cm-postel-revert')?.addEventListener('click', () => {
        if (this.postelOriginal) {
          this.draft.displayName = this.postelOriginal;
          this.postelSuggestion = null;
          if (nameIn) nameIn.value = this.postelOriginal;
          const fb = document.getElementById('cm-name-feedback');
          if (fb) fb.innerHTML = '';
          this.renderPreviewLens();
          this.renderFooter();
        }
      });

      col.querySelectorAll('#cm-forms-row [data-form-key]').forEach((tile) => {
        tile.addEventListener('click', () => this.selectForm(tile.dataset.formKey));
      });

      const otherBtn = col.querySelector('#cm-btn-other-forms');
      if (otherBtn) {
        otherBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openPopover('other-forms', otherBtn, extraForms.map((f) => ({
            label: f.label,
            icon: f.icon,
            active: this.draft.formKey === f.key,
            onClick: () => this.selectForm(f.key)
          })));
        });
      }

      const viaBtn = col.querySelector('#cm-btn-change-via');
      if (viaBtn) {
        viaBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.setActiveSection(0);
          this.setLensFocus('via');
          this.openPopover('via', viaBtn, ROUTES.map((r) => ({
            label: r.name,
            active: this.draft.routeName === r.name,
            onClick: () => {
              this.draft.routeName = r.name;
              this.draft.via = r.verb;
              this.draft.viaManual = true;
              this.syncFormUIInPlace();
              this.renderPreviewLens();
              this.syncContextPill();
              this.releaseLensFocus(true);
            }
          })));
        });
      }

      col.querySelectorAll('#cm-mode-tabs .cm-text-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          this.switchUsageMode(tab.dataset.mode);
        });
      });

      const stage = col.querySelector('#cm-mode-stage');
      if (stage) this.bindModeStageEvents(stage);

      // Mais detalhes (expansão/recolhimento in-place sem reconstruir o editor)
      col.querySelector('#cm-details-trigger')?.addEventListener('click', () => {
        this.detailsOpen = !this.detailsOpen;
        const modal = document.getElementById('custom-meds-modal');
        if (modal) modal.dataset.detailsOpen = this.detailsOpen ? 'true' : 'false';
        const trig = col.querySelector('#cm-details-trigger');
        const body = col.querySelector('#cm-details-body');
        if (trig) trig.setAttribute('aria-expanded', this.detailsOpen ? 'true' : 'false');
        if (body) body.classList.toggle('hidden', !this.detailsOpen);
        this.setActiveSection(this.detailsOpen ? 2 : 1);
        requestAnimationFrame(() => this.syncGuideDot(false));
      });

      const packBtn = col.querySelector('#cm-pack-select-btn');
      if (packBtn) {
        packBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.setActiveSection(2);
          this.setLensFocus('pack');
          this.openPopover('pack', packBtn, PACK_OPTIONS.map((p) => ({
            label: p.label || p.value,
            active: normalizePackValue(this.draft.packType) === p.value,
            onClick: () => {
              this.draft.packType = p.value;
              if (p.needsQty && (!this.draft.packQty || this.draft.packQty < 1)) this.draft.packQty = 1;
              this.renderEditor();
              this.renderPreviewLens();
              this.releaseLensFocus(true);
            }
          })));
        });
      }

      const packQtyIn = col.querySelector('#cm-pack-qty');
      if (packQtyIn) {
        packQtyIn.addEventListener('focus', () => { this.setActiveSection(2); this.setLensFocus('pack'); });
        packQtyIn.addEventListener('blur', () => this.releaseLensFocus(true));
        packQtyIn.addEventListener('input', (e) => {
          this.draft.packQty = Math.max(1, parseInt(e.target.value, 10) || 1);
          this.syncDetailsSummaryInPlace();
          this.schedulePreviewUpdate();
        });
      }

      const obsIn = col.querySelector('#cm-input-obs');
      if (obsIn) {
        obsIn.addEventListener('focus', () => { this.setActiveSection(2); this.setLensFocus('poso'); });
        obsIn.addEventListener('blur', () => this.releaseLensFocus(true));
        obsIn.addEventListener('input', (e) => {
          this.draft.obs = e.target.value;
          this.syncDetailsSummaryInPlace();
          this.schedulePreviewUpdate();
        });
      }
    },

    bindModeStageEvents(stage) {
      // Arco do Dia (100% in-place, ZERO flicker)
      stage.querySelectorAll('[data-arc-disc]').forEach((disc) => {
        const slot = disc.dataset.arcDisc;
        const stepSlot = (delta) => {
          this.setActiveSection(1);
          this.setLensFocus('poso');
          const cur = parseFloat(this.draft[slot]) || 0;
          let next = Math.round((cur + delta * PASSO_DOSE) * 100) / 100;
          if (next > DOSE_MAXIMA_ARCO) next = 0;
          if (next < 0) next = 0;
          this.updateArcSlot(slot, next);
        };
        disc.addEventListener('click', () => stepSlot(1));
        disc.addEventListener('focus', () => { this.setActiveSection(1); this.setLensFocus('poso'); });
        disc.addEventListener('blur', () => this.releaseLensFocus(true));
        disc.addEventListener('wheel', (e) => { e.preventDefault(); stepSlot(e.deltaY < 0 ? 1 : -1); }, { passive: false });
        disc.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); stepSlot(1); }
          else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); stepSlot(-1); }
          else if (e.key === 'Home') { e.preventDefault(); this.updateArcSlot(slot, 0); }
          else if (e.key === 'End') { e.preventDefault(); this.updateArcSlot(slot, DOSE_MAXIMA_ARCO); }
          else if (/^[0-4]$/.test(e.key)) { e.preventDefault(); this.updateArcSlot(slot, Number(e.key)); }
        });
      });

      stage.querySelectorAll('[data-arc-step]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const slot = btn.dataset.arcStep;
          const delta = Number(btn.dataset.delta) || 1;
          const cur = parseFloat(this.draft[slot]) || 0;
          const next = Math.max(0, Math.min(DOSE_MAXIMA_ARCO, Math.round((cur + delta * PASSO_DOSE) * 100) / 100));
          this.setActiveSection(1);
          this.setLensFocus('poso');
          this.updateArcSlot(slot, next);
          this.releaseLensFocus(true);
        });
      });

      stage.querySelectorAll('[data-day-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = DAY_PRESETS.find((x) => x.id === btn.dataset.dayPreset);
          if (!p) return;
          this.setActiveSection(1);
          this.setLensFocus('poso');
          this.draft.m = p.m;
          this.draft.t = p.t;
          this.draft.n = p.n;
          const changedSlots = ['m', 't', 'n'].filter((k) => this.draft[k] > 0);
          this.syncArcUIInPlace(changedSlots);
          this.releaseLensFocus(true);
        });
      });

      stage.querySelector('#cm-btn-clear-doses')?.addEventListener('click', () => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        this.draft.m = 0; this.draft.t = 0; this.draft.n = 0;
        this.syncArcUIInPlace([]);
        this.releaseLensFocus(true);
      });

      // Intervalo (100% in-place, unidade dinâmica e frase ao vivo)
      stage.querySelector('#cm-iv-dose')?.addEventListener('input', (e) => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        const val = parseFloat(e.target.value);
        this.draft.dose = (val > 0) ? val : 1;
        this.syncIntervalUIInPlace();
      });
      stage.querySelector('#cm-iv-val')?.addEventListener('input', (e) => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        this.draft.intervalValue = Math.max(1, parseInt(e.target.value, 10) || 1);
        this.syncIntervalUIInPlace();
      });
      stage.querySelector('#cm-iv-dur')?.addEventListener('input', (e) => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        this.draft.durationDays = parseDurationDays(e.target.value);
        this.syncIntervalUIInPlace();
      });
      stage.querySelector('#cm-iv-dur')?.addEventListener('blur', (e) => {
        const dur = parseDurationDays(e.target.value);
        this.draft.durationDays = dur;
        e.target.value = dur > 0 ? `${dur} ${dur === 1 ? 'dia' : 'dias'}` : '';
        this.syncIntervalUIInPlace();
        this.releaseLensFocus(true);
      });
      stage.querySelectorAll('[data-iv-unit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setActiveSection(1);
          this.setLensFocus('poso');
          this.draft.intervalUnit = btn.dataset.ivUnit;
          this.draft._autoIntervalFromInject = false;
          this.syncIntervalUIInPlace();
          this.releaseLensFocus(true);
        });
      });

      // SOS (100% in-place)
      stage.querySelectorAll('[data-sos-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sq = SOS_QUICK.find((x) => x.cond === btn.dataset.sosPick);
          if (!sq) return;
          this.setActiveSection(1);
          this.setLensFocus('poso');
          this.draft.sosCondition = sq.cond;
          this.draft.sosPhrase = sq.phrase;
          const phraseIn = stage.querySelector('#cm-sos-phrase');
          if (phraseIn) phraseIn.value = sq.phrase;
          this.syncSosUIInPlace();
          this.releaseLensFocus(true);
        });
      });
      stage.querySelector('#cm-sos-dose')?.addEventListener('input', (e) => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        const val = parseFloat(e.target.value);
        this.draft.dose = (val > 0) ? val : 1;
        this.syncSosUIInPlace();
      });
      stage.querySelector('#cm-sos-phrase')?.addEventListener('input', (e) => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        this.draft.sosPhrase = e.target.value;
        this.syncSosUIInPlace();
      });
      stage.querySelector('#cm-sos-intv')?.addEventListener('input', (e) => {
        this.setActiveSection(1);
        this.setLensFocus('poso');
        this.draft.sosInterval = e.target.value;
        this.syncSosUIInPlace();
      });

      // Texto livre
      const ta = stage.querySelector('#cm-custom-text');
      if (ta) {
        ta.addEventListener('focus', () => { this.setActiveSection(1); this.setLensFocus('poso'); });
        ta.addEventListener('blur', () => this.releaseLensFocus(true));
        ta.addEventListener('input', (e) => {
          this.draft.customText = e.target.value;
          const cc = stage.querySelector('#cm-char-count');
          if (cc) cc.textContent = `${e.target.value.length} caracteres`;
          this.schedulePreviewUpdate();
        });
      }
    },

    syncDetailsSummaryInPlace() {
      const sumEl = document.querySelector('#cm-details-trigger .cm-details-summary');
      if (!sumEl) return;
      const d = this.draft;
      sumEl.textContent = `${buildPackDisplay(d)} · ${(d.obs || '').trim() ? d.obs.trim() : 'sem observação'}`;
    },

    syncFormUIInPlace() {
      const d = this.draft;
      const form = getFormMeta(d.formKey, d.type);
      const route = getRouteMeta(d.routeName || d.via, form.defaultRoute);
      const extraForms = FORMS.slice(FORMAS_VISIVEIS);
      const isExtraSelected = extraForms.some((f) => f.key === form.key);

      document.querySelectorAll('#cm-forms-row [data-form-key]').forEach((tile) => {
        const sel = tile.dataset.formKey === form.key;
        tile.classList.toggle('is-selected', sel);
        tile.setAttribute('aria-checked', sel ? 'true' : 'false');
      });

      const otherBtn = document.getElementById('cm-btn-other-forms');
      if (otherBtn) {
        otherBtn.classList.toggle('is-selected', isExtraSelected);
        const face = otherBtn.querySelector('.cm-form-face');
        const lbl = otherBtn.querySelector('.cm-form-label');
        if (face) face.innerHTML = isExtraSelected ? form.icon : ICO.outras;
        if (lbl) {
          const text = isExtraSelected ? (form.shortLabel || form.label) : 'Outras';
          lbl.textContent = text;
          lbl.title = isExtraSelected ? form.label : 'Outras formas';
        }
      }

      const viaVal = document.getElementById('cm-via-val');
      if (viaVal) viaVal.textContent = route.name;
      const viaBtn = document.getElementById('cm-btn-change-via');
      if (viaBtn) viaBtn.setAttribute('aria-label', `Via de administração: ${route.name}. Alterar`);
    },

    switchUsageMode(nextMode, forceStageRefresh = false) {
      if (!nextMode) return;
      const changed = this.draft.usageMode !== nextMode;
      this.draft.usageMode = nextMode;
      if (nextMode !== 'interval') this.draft._autoIntervalFromInject = false;
      this.setActiveSection(1);
      this.setLensFocus('poso');

      document.querySelectorAll('#cm-mode-tabs .cm-text-tab').forEach((t) => {
        const act = t.dataset.mode === nextMode;
        t.classList.toggle('is-active', act);
        t.setAttribute('aria-selected', act ? 'true' : 'false');
      });
      this.syncTabLensBars();

      const stage = document.getElementById('cm-mode-stage');
      if (stage && (changed || forceStageRefresh)) {
        const form = getFormMeta(this.draft.formKey, this.draft.type);
        stage.classList.remove('is-switching');
        stage.innerHTML = this.renderUsageModeHTML(this.draft, form);
        this.bindModeStageEvents(stage);
        if (!prefersReducedMotion()) {
          void stage.offsetWidth;
          stage.classList.add('is-switching');
        }
      }

      this.renderPreviewLens();
      this.syncGuideDot(false);
      this.syncContextPill();
      this.releaseLensFocus(true);
    },

    syncArcUIInPlace(animatedSlots = []) {
      const d = this.draft;
      const form = getFormMeta(d.formKey, d.type);
      const m = parseFloat(d.m) || 0;
      const t = parseFloat(d.t) || 0;
      const n = parseFloat(d.n) || 0;
      const vals = { m, t, n };
      const labels = { m: 'Manhã', t: 'Tarde', n: 'Noite' };

      ['m', 't', 'n'].forEach((k) => {
        const disc = document.querySelector(`[data-arc-disc="${k}"]`);
        if (!disc) return;
        const val = vals[k];
        const isZero = val <= 0;
        const unit = formatFormUnit(form, val);
        const txt = isZero ? `${labels[k]}: nenhuma dose` : `${labels[k]}: ${formatArcNumber(val)} ${unit}`;

        disc.classList.toggle('is-zero', isZero);
        disc.classList.toggle('is-active', !isZero);
        disc.setAttribute('aria-valuenow', String(val));
        disc.setAttribute('aria-valuetext', txt);
        disc.setAttribute('aria-label', txt);

        const plusEl = disc.querySelector(`[data-arc-plus="${k}"]`);
        const valEl = disc.querySelector(`[data-arc-val="${k}"]`);
        if (plusEl) plusEl.classList.toggle('hidden', !isZero);
        if (valEl) {
          valEl.classList.toggle('hidden', isZero);
          valEl.textContent = isZero ? '' : formatArcNumber(val);
        }
      });

      const litLeft = (m > 0 && (t > 0 || n > 0));
      const litRight = (n > 0 && (t > 0 || m > 0));
      document.getElementById('cm-arc-seg-l')?.classList.toggle('is-lit', litLeft);
      document.getElementById('cm-arc-seg-r')?.classList.toggle('is-lit', litRight);

      const summaryEl = document.getElementById('cm-arc-summary');
      if (summaryEl) summaryEl.textContent = buildArcVerboseSummary(d);

      const activePreset = DAY_PRESETS.find((p) => p.m === m && p.t === t && p.n === n)?.id || '';
      document.querySelectorAll('#cm-mode-stage [data-day-preset]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.dayPreset === activePreset);
      });

      const anyDose = m > 0 || t > 0 || n > 0;
      document.getElementById('cm-btn-clear-doses')?.classList.toggle('hidden', !anyDose);

      animatedSlots.forEach((slot) => this.animateArcDisc(slot));
      this.renderPreviewLens();
      this.syncGuideDot(false);
      this.syncContextPill();
    },

    syncIntervalUIInPlace() {
      const d = this.draft;
      const form = getFormMeta(d.formKey, d.type);
      const dose = parseFloat(d.dose) > 0 ? parseFloat(d.dose) : 1;

      const unitBadge = document.getElementById('cm-iv-dose-unit');
      if (unitBadge) unitBadge.textContent = formatFormUnit(form, dose);

      document.querySelectorAll('#cm-mode-stage [data-iv-unit]').forEach((btn) => {
        const act = btn.dataset.ivUnit === d.intervalUnit;
        btn.classList.toggle('is-active', act);
        btn.setAttribute('aria-pressed', act ? 'true' : 'false');
      });

      const sumEl = document.getElementById('cm-interval-summary');
      if (sumEl) sumEl.textContent = buildArcVerboseSummary(d);

      this.renderPreviewLens();
      this.syncGuideDot(false);
      this.syncContextPill();
    },

    syncSosUIInPlace() {
      const d = this.draft;
      const form = getFormMeta(d.formKey, d.type);
      const dose = parseFloat(d.dose) > 0 ? parseFloat(d.dose) : 1;

      const unitBadge = document.getElementById('cm-sos-dose-unit');
      if (unitBadge) unitBadge.textContent = formatFormUnit(form, dose);

      document.querySelectorAll('#cm-mode-stage [data-sos-pick]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.sosPick === d.sosCondition);
      });

      const sumEl = document.getElementById('cm-sos-summary');
      if (sumEl) sumEl.textContent = buildArcVerboseSummary(d);

      this.renderPreviewLens();
      this.syncGuideDot(false);
      this.syncContextPill();
    },

    selectForm(formKey) {
      const form = getFormMeta(formKey);
      const prevType = this.draft.type;
      const prevMode = this.draft.usageMode;
      const defaults = FORM_DEFAULTS[form.key] || FORM_DEFAULTS.comp;

      this.draft.formKey = form.key;
      this.draft.type = form.type;
      // Atualiza sempre a Via padrão ao trocar de forma farmacêutica
      this.draft.routeName = form.defaultRoute;
      this.draft.via = getRouteMeta(form.defaultRoute).verb;
      this.draft.viaManual = false;

      let nextMode = prevMode;
      let forceStageRefresh = false;

      if (form.type === 'INJECT') {
        nextMode = 'interval';
        this.draft.dose = defaults.dose || 1;
        this.draft.intervalValue = defaults.intervalValue || 15;
        this.draft.intervalUnit = defaults.intervalUnit || 'dias';
        this.draft._autoIntervalFromInject = true;
        forceStageRefresh = true;
      } else {
        const cameFromInjectOrDays = prevType === 'INJECT' || (prevMode === 'interval' && (this.draft._autoIntervalFromInject || this.draft.intervalUnit === 'dias'));
        if (cameFromInjectOrDays) {
          nextMode = defaults.usageMode || 'mtn';
          this.draft.intervalValue = defaults.intervalValue || 8;
          this.draft.intervalUnit = defaults.intervalUnit || 'horas';
          this.draft.dose = defaults.dose || 1;
          this.draft._autoIntervalFromInject = false;
          if ((parseFloat(this.draft.m) || 0) <= 0 && (parseFloat(this.draft.t) || 0) <= 0 && (parseFloat(this.draft.n) || 0) <= 0) {
            this.draft.m = defaults.defaultM ?? 1;
            this.draft.t = defaults.defaultT ?? 0;
            this.draft.n = defaults.defaultN ?? 0;
          }
          forceStageRefresh = true;
        }
      }

      this.setActiveSection(0);
      this.setLensFocus('via');
      this.syncFormUIInPlace();

      if (nextMode !== prevMode || forceStageRefresh) {
        this.switchUsageMode(nextMode, forceStageRefresh);
      } else if (this.draft.usageMode === 'mtn') {
        this.syncArcUIInPlace([]);
      } else if (this.draft.usageMode === 'interval') {
        this.syncIntervalUIInPlace();
      } else if (this.draft.usageMode === 'sos') {
        this.syncSosUIInPlace();
      } else {
        this.renderPreviewLens();
        this.syncContextPill();
      }
      this.releaseLensFocus(true);
    },

    updateArcSlot(slot, nextVal) {
      this.draft[slot] = nextVal;
      this.syncArcUIInPlace([slot]);
    },

    clearNameError() {
      this.nameError = '';
      const nameIn = document.getElementById('cm-input-name');
      if (nameIn) {
        nameIn.classList.remove('is-error', 'is-shaking');
        nameIn.setAttribute('aria-invalid', 'false');
      }
      const fb = document.getElementById('cm-name-feedback');
      if (fb) fb.innerHTML = '';
    },

    animateArcDisc(slot) {
      if (prefersReducedMotion()) return;
      const disc = document.querySelector(`[data-arc-disc="${slot}"]`);
      const valEl = document.querySelector(`[data-arc-val="${slot}"]`);
      if (disc) { disc.classList.remove('is-popping'); void disc.offsetWidth; disc.classList.add('is-popping'); }
      if (valEl) { valEl.classList.remove('is-rolling'); void valEl.offsetWidth; valEl.classList.add('is-rolling'); }
    },

    /* ---------------- RODAPÉ (SEMPRE HABILITADO) E VALIDAÇÃO NO CAMPO ---------------- */
    checkDuplicate() {
      const target = norm(this.draft.displayName);
      if (!target) { this.duplicateCandidate = null; return; }
      const match = this.items.find((m) => m.id !== this.editingId && norm(m.displayName) === target);
      this.duplicateCandidate = match || null;
    },

    clearEditorDraft(focusName = true) {
      this.editingId = '';
      this.draft = createEmptyDraft('');
      this.postelSuggestion = null;
      this.duplicateCandidate = null;
      this.nameError = '';
      this.confirmDiscard = false;
      this.takeSnapshot();
      this.renderLibrary();
      this.renderEditor();
      this.renderPreviewLens(false);
      this.renderFooter();
      if (focusName) document.getElementById('cm-input-name')?.focus();
    },

    syncContextPill() {
      const pill = document.getElementById('cm-editor-context-pill');
      if (!pill) return;
      const dirtyDot = this.isDirty() ? '<span class="cm-dirty-dot" aria-label="Alterações não salvas"></span>' : '';
      if (this.editingId) {
        const cur = this.items.find((x) => x.id === this.editingId);
        const uses = cur && cur.useCount > 0 ? ` · ${cur.useCount} ${cur.useCount === 1 ? 'uso' : 'usos'}` : '';
        pill.className = 'cm-editor-context-pill is-editing';
        pill.innerHTML = `${dirtyDot}<span>Editando${esc(uses)}</span>`;
      } else {
        pill.className = 'cm-editor-context-pill';
        pill.innerHTML = `${dirtyDot}<span>Nova medicação</span>`;
      }
    },

    renderFooter() {
      this.syncContextPill();
      const footer = document.getElementById('cm-footer');
      if (!footer) return;

      if (this.confirmDiscard) {
        footer.innerHTML = `
          <div class="cm-inline-alert"><span>Descartar alterações?</span></div>
          <div class="cm-footer-right">
            <button type="button" class="cm-btn-ghost" id="cm-discard-cancel">Cancelar</button>
            <button type="button" class="cm-btn-text is-danger" id="cm-discard-confirm">Descartar</button>
          </div>
        `;
        footer.querySelector('#cm-discard-cancel').addEventListener('click', () => { this.confirmDiscard = false; this.renderFooter(); });
        footer.querySelector('#cm-discard-confirm').addEventListener('click', () => this.close(true));
        return;
      }

      if (this.duplicateCandidate && !this.draft._allowDuplicate) {
        footer.innerHTML = `
          <div class="cm-inline-alert">
            <span>Já existe parecida</span>
            <button type="button" class="cm-inline-link" id="cm-dup-open">Abrir</button>
            <button type="button" class="cm-inline-link" id="cm-dup-anyway">Salvar mesmo assim</button>
          </div>
          <div class="cm-footer-right">
            <button type="button" class="cm-btn-ghost" id="cm-btn-save">${this.editingId ? 'Salvar alterações' : 'Salvar'}</button>
            <button type="button" class="cm-btn-primary" id="cm-btn-save-use">Salvar e usar na receita</button>
          </div>
        `;
        footer.querySelector('#cm-dup-open').addEventListener('click', () => this.loadIntoEditor(this.duplicateCandidate.id));
        footer.querySelector('#cm-dup-anyway').addEventListener('click', () => {
          this.draft._allowDuplicate = true;
          this.duplicateCandidate = null;
          this.renderFooter();
        });
        footer.querySelector('#cm-btn-save').addEventListener('click', () => this.handleSave(false));
        footer.querySelector('#cm-btn-save-use').addEventListener('click', () => this.handleSave(true));
        return;
      }

      const isEditing = !!this.editingId;
      footer.innerHTML = `
        <div class="cm-footer-left">
          ${isEditing ? `
            <button type="button" class="cm-btn-danger-ghost" id="cm-btn-delete-current" title="Excluir esta medicação da biblioteca">
              ${ICO.trash}<span>Excluir</span>
            </button>
            <button type="button" class="cm-btn-text" id="cm-btn-clear">Cancelar</button>
          ` : `
            <button type="button" class="cm-btn-text" id="cm-btn-clear">Limpar</button>
          `}
        </div>
        <div class="cm-footer-right">
          <button type="button" class="cm-btn-ghost" id="cm-btn-save">${isEditing ? 'Salvar alterações' : 'Salvar'}</button>
          <button type="button" class="cm-btn-primary" id="cm-btn-save-use">Salvar e usar na receita</button>
        </div>
      `;

      footer.querySelector('#cm-btn-delete-current')?.addEventListener('click', () => {
        if (this.editingId) this.deleteWithUndo(this.editingId);
      });
      footer.querySelector('#cm-btn-clear').addEventListener('click', () => this.clearEditorDraft(true));
      footer.querySelector('#cm-btn-save').addEventListener('click', () => this.handleSave(false));
      footer.querySelector('#cm-btn-save-use').addEventListener('click', () => this.handleSave(true));
    },

    triggerNameError(msg) {
      this.nameError = msg || 'Informe o nome do medicamento para salvar';
      this.setActiveSection(0);
      const nameIn = document.getElementById('cm-input-name');
      const fb = document.getElementById('cm-name-feedback');
      if (fb) {
        fb.innerHTML = `<div class="cm-field-error" role="alert">${esc(this.nameError)}</div>`;
      }
      if (nameIn) {
        nameIn.classList.add('is-error');
        nameIn.setAttribute('aria-invalid', 'true');
        nameIn.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
        nameIn.focus({ preventScroll: true });
        if (!prefersReducedMotion()) {
          nameIn.classList.remove('is-shaking');
          void nameIn.offsetWidth;
          nameIn.classList.add('is-shaking');
          clearTimeout(this.nameShakeTimer);
          this.nameShakeTimer = setTimeout(() => nameIn.classList.remove('is-shaking'), 200);
        }
      }
    },

    flyArcFromLens(sourceEl, targetEl, label, durationMs, onDone) {
      if (prefersReducedMotion() || !sourceEl || !targetEl) { if (onDone) onDone(); return; }
      const s = sourceEl.getBoundingClientRect();
      const t = targetEl.getBoundingClientRect();
      if (s.width <= 0 || t.width <= 0) { if (onDone) onDone(); return; }

      const flyer = document.createElement('div');
      flyer.className = 'cm-arc-flyer';
      flyer.textContent = label;
      flyer.style.left = `${s.left}px`;
      flyer.style.top = `${s.top}px`;
      flyer.style.width = `${Math.min(240, s.width)}px`;
      document.body.appendChild(flyer);

      const dx = (t.left + Math.min(40, t.width / 4)) - s.left;
      const dy = (t.top + Math.min(20, t.height / 3)) - s.top;
      const midX = dx * 0.5;
      const midY = Math.min(0, dy * 0.5) - 42;

      const anim = flyer.animate([
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 0.96 },
        { transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.84)`, opacity: 0.90, offset: 0.52 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.68)`, opacity: 0 }
      ], { duration: durationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });

      anim.onfinish = () => { flyer.remove(); if (onDone) onDone(); };
    },

    async useWithArcFlight(record, sourceRowEl) {
      const targetList = document.getElementById('ui-items-list') || document.getElementById('card-items');
      const src = sourceRowEl || document.getElementById('cm-paper-strip');
      const added = await this.addDirectlyToPrescription(record);
      if (!added) return;
      this.close(false);
      this.flyArcFromLens(src, targetList, record.displayName, 360, () => {
        document.getElementById('med-search')?.focus();
      });
    },

    async handleSave(andUseNow) {
      const displayName = (this.draft.displayName || '').trim();
      if (!displayName) {
        this.triggerNameError('Informe o nome do medicamento para salvar');
        return;
      }
      if (this.draft.usageMode === 'custom' && !(this.draft.customText || '').trim()) {
        this.triggerNameError('Informe o texto da posologia antes de salvar');
        document.getElementById('cm-custom-text')?.focus();
        return;
      }
      // T08.4: impede salvar/prescrever medicação sem posologia no modo Pelo dia (0-0-0) ou Intervalo zerado
      if (this.draft.usageMode === 'mtn') {
        const totalMtn = (Number(this.draft.m) || 0) + (Number(this.draft.t) || 0) + (Number(this.draft.n) || 0);
        if (totalMtn <= 0) {
          this.triggerNameError('Defina ao menos uma dose (Manhã, Tarde ou Noite) antes de salvar');
          return;
        }
      } else if (this.draft.usageMode === 'interval') {
        if ((Number(this.draft.dose) || 0) <= 0 || (Number(this.draft.intervalValue) || 0) <= 0) {
          this.triggerNameError('Informe a dose e o intervalo válidos antes de salvar');
          return;
        }
      }
      if (!buildPrescriptionPoso(this.draft).trim()) {
        this.triggerNameError('Posologia incompleta. Preencha a forma de uso antes de salvar.');
        return;
      }

      if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
        const gate = global.PrescriptRealtimeSync.assertOnlineForWrite('Sem conexão — não foi possível salvar em Minhas medicações.');
        if (!gate.ok) return;
      }

      const prevItems = this.items.slice();
      let savedRecord = this.normalizeRecord({
        ...this.draft,
        id: this.editingId || undefined,
        displayName,
        updatedAt: Date.now()
      });

      try {
        if (this.editingId) {
          const idx = this.items.findIndex((x) => x.id === this.editingId);
          if (idx > -1) this.items[idx] = savedRecord;
          else this.items.unshift(savedRecord);
        } else {
          const dupIdx = this.items.findIndex((x) => norm(x.name) === norm(savedRecord.name));
          if (dupIdx > -1 && !this.draft._allowDuplicate) {
            savedRecord = { ...savedRecord, id: this.items[dupIdx].id };
            this.items[dupIdx] = savedRecord;
          } else {
            this.items.unshift(savedRecord);
          }
        }
        this.persist(savedRecord);
      } catch (err) {
        this.items = prevItems;
        this.triggerNameError('Não foi possível salvar agora');
        return;
      }
      const record = savedRecord;

      const lensEl = document.getElementById('cm-paper-strip') || document.getElementById('cm-preview-lens');

      if (andUseNow) {
        const added = await this.addDirectlyToPrescription(record);
        if (!added) return;
        this.editingId = '';
        this.draft = createEmptyDraft('');
        this.takeSnapshot();
        const targetList = document.getElementById('ui-items-list') || document.getElementById('card-items');
        this.close(false);
        this.flyArcFromLens(lensEl, targetList, record.displayName, 380, () => {
          document.getElementById('med-search')?.focus();
        });
        return;
      }

      this.editingId = '';
      this.draft = createEmptyDraft('');
      this.postelSuggestion = null;
      this.duplicateCandidate = null;
      this.nameError = '';
      this.confirmDiscard = false;
      this.takeSnapshot();

      this.renderLibrary(record.id);
      this.renderEditor();
      this.renderPreviewLens(false);
      this.renderFooter();

      const targetRow = document.querySelector(`.cm-lib-row[data-cm-id="${record.id}"]`);
      if (lensEl && targetRow) this.flyArcFromLens(lensEl, targetRow, record.displayName, 340);
      document.getElementById('cm-input-name')?.focus();
    },

    exportLibrary() {
      if (!this.items.length) {
        global.App?.showNotification?.('Sua biblioteca está vazia.', 'info');
        return;
      }
      const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), items: this.items }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `minhas-medicacoes-prescript-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      global.App?.showNotification?.('Biblioteca exportada.', 'success');
    },

    importLibrary(e) {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.items) ? parsed.items : []);
          if (!arr.length) throw new Error('Arquivo sem itens válidos.');
          let added = 0;
          const importedList = [];
          arr.forEach((raw) => {
            if (!raw || !(raw.displayName || raw.name)) return;
            let rec = this.normalizeRecord(raw);
            const idx = this.items.findIndex((x) => norm(x.name) === norm(rec.name));
            if (idx > -1) { rec = { ...rec, id: this.items[idx].id }; this.items[idx] = rec; }
            else this.items.unshift(rec);
            importedList.push(rec);
            added++;
          });
          if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
            importedList.forEach((rec) => global.PrescriptRealtimeSync.saveMyMedication(rec));
            this.syncToAppConfig(false);
            this.updateSidebarCounter();
          } else {
            this.persist();
          }
          this.renderLibrary();
          global.App?.showNotification?.(`${added} medicações importadas.`, 'success');
        } catch (err) {
          global.App?.showNotification?.('Não foi possível importar o arquivo.', 'error');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    }
  };

  global.PrescriptCustomMeds = PrescriptCustomMeds;
  global.CustomMedsStudio = PrescriptCustomMeds;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => PrescriptCustomMeds.init(), 240));
  } else {
    setTimeout(() => PrescriptCustomMeds.init(), 240);
  }
})(window);
