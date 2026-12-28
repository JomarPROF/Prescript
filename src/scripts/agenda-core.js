/* ============================================================================
   PRESCRIPT · AGENDA — NÚCLEO (dados, recorrência, lembretes, texto natural)
   ----------------------------------------------------------------------------
   MODELO DE DADOS (armazenado em localStorage "prescript_agenda_v1" e enviado à
   nuvem junto do documento users/{uid} pelo App.syncToCloud existente, campo
   "agenda"):

   Evento {
     id: string                      // "ev_xxxxx"
     titulo: string
     tipo: string                    // id de TIPOS (consulta, retorno, ...)
     inicio: "YYYY-MM-DDTHH:mm"|null  // hora local do dispositivo; null = pendência sem data
     fim: "YYYY-MM-DDTHH:mm"|null
     diaInteiro: boolean
     recorrencia: null | {
       freq: "diaria"|"semanal"|"mensal",
       intervalo: number,            // a cada N dias/semanas/meses
       diasSemana: number[],         // 0=dom … 6=sáb (semanal)
       ate: "YYYY-MM-DD"|null,       // termina em data
       quantidade: number|null,      // termina após N ocorrências
       excecoes: string[],           // datas (YYYY-MM-DD) de ocorrências excluídas
       ocorrencias: { [YYYY-MM-DD]: Partial<Evento> }  // edições "só este"
     }
     lembretes: [{ minutosAntes: number }]
     cor: string|null                // null = cor do tipo
     pacienteId: string|null         // id do prontuário (pat_…)
     pacienteNome: string|null
     local: string, unidadeId: string|null, notas: string
     checklist: [{ id, texto, feito }]
     status: "pendente"|"confirmado"|"concluido"|"faltou"|"cancelado"
     prioridade: "baixa"|"normal"|"alta"
     visibilidade: "pessoal"|"unidade"
     criadoPor, criadoEm, atualizadoEm
     excluidoEm?, excluidoPor?        // exclusão lógica auditável (LGPD)
     _f: { [campo]: timestamp }      // relógio por campo → resolução "última alteração vence"
   }
   As ocorrências de eventos recorrentes NUNCA são gravadas: são expandidas apenas
   para o intervalo visível (memoizado por id+atualizadoEm+intervalo).
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------- AJUSTES ---------------------------------- */
  const FASE_2_OVERRIDE = (() => { try { return localStorage.getItem('agenda_fase2') === '1'; } catch (e) { return false; } })();
  const AJUSTES = {
    HORA_INICIO: 6,
    HORA_FIM: 20,
    PASSO_MINUTOS: 15,
    SEMANA_COMECA_EM: 0,              // 0 = domingo, 1 = segunda
    VISAO_PADRAO: 'semana',
    OCULTAR_NOMES_EM_NOTIFICACOES: true,
    SUGESTAO_RENOVACAO: true,
    INATIVIDADE_MIN: 5,
    FASE_2: FASE_2_OVERRIDE || false,
    LEMBRETES_PADRAO: [10, 60],
    MAX_EVENTOS_POR_CELULA_MES: 3,
    FUSO_PADRAO: 'America/Bahia',
    DURACAO_PADRAO_MIN: 30
  };
  /* Flags por ideia de agendamento personalizado (seção 5) */
  const FLAGS = {
    MODELOS_RAPIDOS: true,           // 1
    ESCALAS_PLANTAO: true,           // 2
    SUGESTAO_RENOVACAO: AJUSTES.SUGESTAO_RENOVACAO, // 3
    TEXTO_NATURAL: true,             // 4
    BRIEFING_DO_DIA: true,           // 5
    LEMBRETES_INTELIGENTES: true,    // 6
    DATAS_SAUDE: AJUSTES.FASE_2,     // 7  (fase 2)
    EXPEDIENTE_BLOQUEIOS: true,      // 8
    VISOES_SALVAS: true,             // 9
    IMPRESSAO_ICS: AJUSTES.FASE_2,   // 10 (fase 2)
    ESTATISTICAS: AJUSTES.FASE_2,    // 11 (fase 2)
    ANIVERSARIANTES: false,          // 12 (fase 2, desligado por padrão)
    SYNC_EXTERNA: false              // 13 (fase 2: interface pronta, botão "Em breve")
  };

  const STORAGE_KEY = 'prescript_agenda_v1';
  const UI_KEY = 'prescript_agenda_ui_v1';
  const FIRED_KEY = 'prescript_agenda_fired_v1';
  const DRAFT_KEY = 'prescript_agenda_draft_v1';

  /* ---------------------------- TIPOS ------------------------------------ */
  // Ícones de traço (stroke 1.6) — paths 24x24
  const ICONS = {
    consulta: '<path d="M6 3v6a6 6 0 0 0 12 0V3"/><path d="M12 15v2a4 4 0 0 0 8 0v-3"/><circle cx="20" cy="12" r="2"/>',
    retorno: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    visita: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    procedimento: '<path d="M18 2l4 4"/><path d="M17 7l3-3"/><path d="M19 9L9 19l-4 1 1-4L16 6z"/><path d="M14 8l2 2"/>',
    vacinacao: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M12 8v6M9 11h6"/>',
    grupo: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M15 20a5 5 0 0 1 6-4.8"/>',
    reuniao: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    plantao: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    lembrete: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    prazo: '<path d="M4 21V4"/><path d="M4 4h12l-2 4 2 4H4"/>',
    bloqueio: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'
  };
  const UI_ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>', chevR: '<path d="M9 18l6-6-6-6"/>', chevD: '<path d="M6 9l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>', check: '<path d="M20 6L9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    panelL: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    panelR: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
    template: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5h7M17.5 14v7"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    cloud: '<path d="M18 10h-1.3A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    cloudOff: '<path d="M2 2l20 20"/><path d="M5.8 5.8A8 8 0 0 0 9 20h9a5 5 0 0 0 1.7-.3"/><path d="M22 15a5 5 0 0 0-4-5h-1.3A8 8 0 0 0 9.4 4"/>',
    snooze: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3L2 6M22 6l-3-3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    today: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><circle cx="12" cy="16" r="2"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    rx: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 12v6M9 15h6"/>',
    shield: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>',
    bell: ICONS.lembrete,
    google: '<circle cx="12" cy="12" r="9"/><path d="M12 12h8"/>',
    moon: ICONS.plantao,
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    bold: '<path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    paperclip: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    alertTriangle: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    move: '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>',
    calendarPlus: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z"/>'
  };
  function svg(name, size, extra) {
    const p = ICONS[name] || UI_ICONS[name] || '';
    return `<svg class="ag-ico${extra ? ' ' + extra : ''}" width="${size || 16}" height="${size || 16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  }

  /* Paleta acessível de 10 cores para calendários (alto contraste em fundo escuro) */
  const CORES = [
    '#38bdf8', // Sky
    '#22d3ee', // Cyan
    '#60a5fa', // Blue
    '#818cf8', // Indigo
    '#a78bfa', // Violet
    '#34d399', // Emerald
    '#2dd4bf', // Teal
    '#fbbf24', // Amber
    '#fb7185', // Rose
    '#94a3b8'  // Slate
  ];
  /* Padrão da barra lateral (para não depender só da cor): solid | dashed | dotted | double */
  const TIPOS_PADRAO = [
    { id: 'consulta', nome: 'Consulta', icone: 'consulta', cor: '#38bdf8', padrao: 'solid', duracao: 30, lembretes: [10, 60] },
    { id: 'retorno', nome: 'Retorno', icone: 'retorno', cor: '#2dd4bf', padrao: 'dashed', duracao: 30, lembretes: [60, 1440] },
    { id: 'visita', nome: 'Visita domiciliar', icone: 'visita', cor: '#34d399', padrao: 'dotted', duracao: 60, lembretes: [60] },
    { id: 'procedimento', nome: 'Procedimento', icone: 'procedimento', cor: '#818cf8', padrao: 'double', duracao: 30, lembretes: [30] },
    { id: 'vacinacao', nome: 'Vacinação', icone: 'vacinacao', cor: '#22d3ee', padrao: 'solid', duracao: 15, lembretes: [10] },
    { id: 'grupo', nome: 'Grupo educativo', icone: 'grupo', cor: '#a78bfa', padrao: 'dashed', duracao: 90, lembretes: [60] },
    { id: 'reuniao', nome: 'Reunião de equipe', icone: 'reuniao', cor: '#60a5fa', padrao: 'dotted', duracao: 60, lembretes: [10] },
    { id: 'plantao', nome: 'Plantão', icone: 'plantao', cor: '#fb7185', padrao: 'double', duracao: 720, lembretes: [120] },
    { id: 'lembrete', nome: 'Lembrete pessoal', icone: 'lembrete', cor: '#fbbf24', padrao: 'dashed', duracao: 15, lembretes: [0] },
    { id: 'prazo', nome: 'Prazo/Tarefa', icone: 'prazo', cor: '#f472b6', padrao: 'dotted', duracao: 30, lembretes: [1440] }
  ];
  const TIPO_BLOQUEIO = { id: 'bloqueio', nome: 'Bloqueio de horário', icone: 'bloqueio', cor: '#94a3b8', padrao: 'solid', duracao: 60, lembretes: [], sistema: true };

  const STATUS = [
    { id: 'pendente', nome: 'Agendado', cor: '#7cc8ff' },
    { id: 'confirmado', nome: 'Confirmado', cor: '#34d399' },
    { id: 'concluido', nome: 'Concluído', cor: '#94a3b8' },
    { id: 'faltou', nome: 'Faltou', cor: '#fbbf24' },
    { id: 'cancelado', nome: 'Cancelado', cor: '#fb7185' }
  ];

  const MODELOS_PADRAO = [
    { id: 'm_ret7', nome: 'Retorno em 7 dias', tipo: 'retorno', offsetDias: 7, hora: '09:00', duracao: 30, lembretes: [60, 1440] },
    { id: 'm_ret15', nome: 'Retorno em 15 dias', tipo: 'retorno', offsetDias: 15, hora: '09:00', duracao: 30, lembretes: [60, 1440] },
    { id: 'm_ret30', nome: 'Retorno em 30 dias', tipo: 'retorno', offsetDias: 30, hora: '09:00', duracao: 30, lembretes: [60, 1440] },
    { id: 'm_visita', nome: 'Visita domiciliar', tipo: 'visita', offsetDias: 0, hora: '14:00', duracao: 60, lembretes: [60] },
    { id: 'm_reuniao', nome: 'Reunião de equipe', tipo: 'reuniao', offsetDias: 0, hora: '10:00', duracao: 60, lembretes: [10] }
  ];

  /* ---------------------------- DATAS ------------------------------------ */
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const toIso = (d) => `${ymd(d)}T${hm(d)}`;
  function parseYmd(s) { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function parseIso(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  }
  const addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  const addMin = (d, n) => new Date(d.getTime() + n * 60000);
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  function startOfWeek(d, ws) { const s = startOfDay(d); const diff = (s.getDay() - (ws == null ? config().semanaComeca : ws) + 7) % 7; return addDays(s, -diff); }
  const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const minutesOfDay = (d) => d.getHours() * 60 + d.getMinutes();
  /* Diferença em dias calendário (datas locais, sem bugs de fuso/UTC) */
  function diffDays(a, b) {
    const da = typeof a === 'string' ? parseYmd(a) : startOfDay(a);
    const db = typeof b === 'string' ? parseYmd(b) : startOfDay(b);
    if (!da || !db) return 0;
    return Math.round((db.getTime() - da.getTime()) / 86400000);
  }
  function daysBetween(ymdA, ymdB) {
    let a = parseYmd(ymdA), b = parseYmd(ymdB);
    if (!a || !b) return [];
    if (a > b) { const tmp = a; a = b; b = tmp; }
    const out = [];
    for (let cur = new Date(a); cur <= b; cur = addDays(cur, 1)) out.push(ymd(cur));
    return out;
  }
  function fmtDuration(startDate, endDate, allDay) {
    if (!startDate || !endDate) return '';
    const dSpan = diffDays(startDate, endDate) + 1;
    if (allDay) return dSpan === 1 ? 'Dia inteiro' : `${dSpan} dias`;
    const mins = Math.max(0, Math.round((endDate.getTime() - startDate.getTime()) / 60000));
    const h = Math.floor(mins / 60), m = mins % 60;
    const timePart = h > 0 ? (m > 0 ? `${h}h ${m}min` : `${h}h`) : `${m} min`;
    if (dSpan > 1) return `${timePart} · ${dSpan} dias`;
    return timePart;
  }
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || AJUSTES.FUSO_PADRAO; } catch (e) { return AJUSTES.FUSO_PADRAO; } })();
  const fmtCache = {};
  function fmt(d, opts) {
    const k = JSON.stringify(opts);
    if (!fmtCache[k]) fmtCache[k] = new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: TZ }, opts));
    return fmtCache[k].format(d);
  }
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const fmtDataLonga = (d) => `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  function fmtRange(a, b) {
    if (a.getFullYear() !== b.getFullYear()) return `${a.getDate()} de ${MESES[a.getMonth()]} de ${a.getFullYear()} a ${b.getDate()} de ${MESES[b.getMonth()]} de ${b.getFullYear()}`;
    if (a.getMonth() !== b.getMonth()) return `${a.getDate()} de ${MESES[a.getMonth()]} a ${b.getDate()} de ${MESES[b.getMonth()]} de ${b.getFullYear()}`;
    return `${a.getDate()} a ${b.getDate()} de ${MESES[a.getMonth()]} de ${a.getFullYear()}`;
  }
  function fmtRelativo(ms) {
    const m = Math.round(ms / 60000);
    if (m <= 0) return 'agora';
    if (m < 60) return `em ${m} min`;
    const h = Math.floor(m / 60), r = m % 60;
    if (h < 24) return r ? `em ${h} h ${r} min` : `em ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'amanhã' : `em ${d} dias`;
  }
  function fmtLembrete(min) {
    if (min === 0) return 'Na hora';
    if (min < 60) return `${min} min antes`;
    if (min < 1440) return `${min / 60 === Math.floor(min / 60) ? min / 60 : (min / 60).toFixed(1)} h antes`;
    const d = min / 1440;
    return d === 1 ? '1 dia antes' : `${Math.round(d * 10) / 10} dias antes`;
  }

  /* ---------------------------- UTIL ------------------------------------- */
  const uid = (p) => (p || 'ev_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function initials(name) {
    if (!name) return '';
    const parts = String(name).replace(/\(.*?\)/g, '').trim().split(/\s+/).filter((w) => !/^(da|de|do|das|dos|e)$/i.test(w));
    if (!parts.length) return '';
    return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  function titleCase(s) {
    return String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(Da|De|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase());
  }
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); const a = arguments; t = setTimeout(() => fn.apply(this, a), ms); }; }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------------------------- CONTEXTO DO APP -------------------------- */
  function perfilAtual() {
    const p = window.App && window.App.currentProfile;
    if (!p) return { id: 'local', nome: 'Profissional' };
    return { id: String(p.crm || p.name || 'local'), nome: p.name || 'Profissional' };
  }
  function unidadeAtual() {
    try {
      const U = window.App && window.App.UnitsDB;
      if (U && typeof U.getActiveUnit === 'function') { const u = U.getActiveUnit(); if (u) return { id: String(u.id), nome: u.name }; }
      if (U && typeof U.getActive === 'function') { const id = U.getActive(); if (id) return { id: String(id), nome: '' }; }
    } catch (e) { /* noop */ }
    return { id: localStorage.getItem('cerebrum_active_unit_id') || 'default', nome: '' };
  }
  function listaUnidades() {
    try {
      const raw = JSON.parse(localStorage.getItem('cerebrum_global_units_db') || 'null');
      const arr = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.units) ? raw.units : []);
      return arr.map((u) => ({ id: String(u.id), nome: u.name || u.nome || '' })).filter((u) => u.nome);
    } catch (e) { return []; }
  }
  function pacientes() {
    const P = window.ProntuarioPanel;
    try {
      if (P) {
        if ((!P.patientsCache || !P.patientsCache.length) && typeof P.rebuildIndex === 'function') P.rebuildIndex();
        if (P.patientsCache && P.patientsCache.length) return P.patientsCache.map((p) => ({ id: p.id, nome: p.displayName || p.name, birthDate: p.birthDate || null, ref: p.disambigLabel || '' }));
      }
    } catch (e) { /* noop */ }
    const db = (window.App && window.App.db) || {};
    return Object.keys(db).map((k) => ({ id: 'name:' + k, nome: titleCase(k), birthDate: null, ref: '' }));
  }
  function buscarPacientes(q, limit) {
    const n = norm(q);
    if (n.length < 2) return [];
    const toks = n.split(/\s+/);
    return pacientes().filter((p) => { const pn = norm(p.nome); return toks.every((t) => pn.includes(t)); })
      .sort((a, b) => norm(a.nome).indexOf(toks[0]) - norm(b.nome).indexOf(toks[0])).slice(0, limit || 6);
  }

  /* ---------------------------- STORE (FONTE ÚNICA) ---------------------- */
  const listeners = new Set();
  const state = {
    events: [],
    get eventos() { return this.events; },
    set eventos(v) { this.events = v; },
    tiposCustom: [],
    modelos: [],
    config: null,
    rev: 0,
    sync: { status: 'local', pending: false, lastOk: 0 }
  };
  const DEFAULT_CONFIG = () => ({
    horaInicio: AJUSTES.HORA_INICIO, horaFim: AJUSTES.HORA_FIM, semanaComeca: AJUSTES.SEMANA_COMECA_EM,
    expediente: { ativo: true, inicio: '08:00', fim: '17:00', almocoInicio: '12:00', almocoFim: '13:00', dias: [1, 2, 3, 4, 5] },
    camadas: { saude: false, aniversarios: false },
    tiposOcultos: [], visoesSalvas: [], modelosOcultos: []
  });
  function config() { return state.config || (state.config = DEFAULT_CONFIG()); }

  const AGENDA_PREFS_KEY = 'prescript_agenda_prefs_v1';

  function isProtectedLocalStorageMode() {
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) return true;
    if (window.App && !window.App.isLoggedIn) return true;
    return false;
  }

  function loadNonPiiPrefs() {
    try {
      const prefs = JSON.parse(localStorage.getItem(AGENDA_PREFS_KEY) || 'null');
      if (prefs && typeof prefs === 'object') {
        if (Array.isArray(prefs.tiposCustom)) state.tiposCustom = prefs.tiposCustom;
        if (Array.isArray(prefs.modelos)) state.modelos = prefs.modelos;
        if (prefs.config && typeof prefs.config === 'object') {
          state.config = Object.assign(DEFAULT_CONFIG(), prefs.config);
          state.config.expediente = Object.assign(DEFAULT_CONFIG().expediente, prefs.config.expediente || {});
          state.config.camadas = Object.assign(DEFAULT_CONFIG().camadas, prefs.config.camadas || {});
        }
      }
    } catch (_) {}
  }

  function saveNonPiiPrefs() {
    try {
      localStorage.setItem(AGENDA_PREFS_KEY, JSON.stringify({
        v: 1,
        tiposCustom: state.tiposCustom || [],
        modelos: state.modelos || [],
        config: state.config || DEFAULT_CONFIG()
      }));
    } catch (_) {}
  }

  function load() {
    state.config = DEFAULT_CONFIG();
    loadNonPiiPrefs();
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      state.events = (window.PrescriptRealtimeSync.getAgendaEvents?.() || []).filter((e) => e && !e.arquivado && !e.excluidoEm);
      return;
    }
    if (isProtectedLocalStorageMode()) {
      state.events = [];
      return;
    }
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw) {
        state.events = Array.isArray(raw.events) ? raw.events : [];
        if (!state.tiposCustom.length && Array.isArray(raw.tiposCustom)) state.tiposCustom = raw.tiposCustom;
        if (!state.modelos.length && Array.isArray(raw.modelos)) state.modelos = raw.modelos;
        if (raw.config) {
          state.config = Object.assign(DEFAULT_CONFIG(), raw.config || {});
          state.config.expediente = Object.assign(DEFAULT_CONFIG().expediente, (raw.config || {}).expediente || {});
          state.config.camadas = Object.assign(DEFAULT_CONFIG().camadas, (raw.config || {}).camadas || {});
        }
        state.sync.pending = !!raw.pendingSync;
      }
    } catch (e) { state.config = DEFAULT_CONFIG(); }
    if (window.__agendaCloud) mergeCloud(window.__agendaCloud);
  }
  const persistLocal = debounce(() => {
    saveNonPiiPrefs();
    if (isProtectedLocalStorageMode()) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, events: state.events, tiposCustom: state.tiposCustom, modelos: state.modelos, config: state.config, pendingSync: state.sync.pending }));
    } catch (e) { setSync('erro'); }
  }, 250);
  const persistCloud = debounce(() => syncNow(), 2200);

  // Rastreia eventos arquivados/desfeitos localmente enquanto o snapshot remoto correspondente não confirma a remoção (Bug #18)
  const pendingLocalArchives = new Set();

  function applyRemoteEvents(remoteEvents) {
    const incoming = Array.isArray(remoteEvents)
      ? remoteEvents.filter((e) => e && e.arquivado !== true && !e.excluidoEm)
      : [];
    const incomingIds = new Set(incoming.map((e) => e.id));
    for (const archivedId of Array.from(pendingLocalArchives)) {
      if (!incomingIds.has(archivedId)) pendingLocalArchives.delete(archivedId);
    }
    state.events = incoming.filter((e) => !pendingLocalArchives.has(e.id));
    memo.clear();
    state.rev++;
    state.sync.pending = false;
    state.sync.lastOk = Date.now();
    setSync(window.PrescriptRealtimeSync?.isNetworkOnline?.() ? 'sincronizado' : 'offline');
    emit('change');
  }

  function setSync(status) { state.sync.status = status; emit('sync'); }
  function online() { return navigator.onLine && window.App && window.App.userUID && !window.App.isAnonymous; }
  async function syncNow() {
    if (!state.sync.pending) return;
    if (!online()) { setSync(navigator.onLine ? 'local' : 'offline'); return; }
    setSync('salvando');
    try {
      await window.App.syncToCloud();
      state.sync.pending = false; state.sync.lastOk = Date.now();
      persistLocal(); setSync('sincronizado');
    } catch (e) { setSync('offline'); }
  }
  window.addEventListener('online', () => { if (state.sync.pending) syncNow(); else setSync(online() ? 'sincronizado' : 'local'); });
  window.addEventListener('offline', () => setSync('offline'));

  function cloudPayload() {
    return { v: 1, events: state.events, tiposCustom: state.tiposCustom, modelos: state.modelos, config: state.config, atualizadoEm: Date.now() };
  }
  /* Resolução de conflitos por campo: para cada campo, vence o maior timestamp em _f */
  function mergeEvent(a, b) {
    const out = Object.assign({}, a);
    const fa = a._f || {}, fb = b._f || {};
    const keys = new Set(Object.keys(a).concat(Object.keys(b)));
    keys.delete('_f');
    const f = Object.assign({}, fa);
    keys.forEach((k) => {
      const ta = fa[k] || a.atualizadoEm || 0, tb = fb[k] || b.atualizadoEm || 0;
      if (tb > ta) { out[k] = b[k]; f[k] = tb; }
    });
    out._f = f;
    out.atualizadoEm = Math.max(a.atualizadoEm || 0, b.atualizadoEm || 0);
    return out;
  }
  function mergeCloud(payload) {
    if (!payload || !Array.isArray(payload.events)) return;
    const map = new Map(state.events.map((e) => [e.id, e]));
    payload.events.forEach((rem) => { const loc = map.get(rem.id); map.set(rem.id, loc ? mergeEvent(loc, rem) : rem); });
    state.events = Array.from(map.values());
    const tmap = new Map(state.tiposCustom.map((t) => [t.id, t]));
    (payload.tiposCustom || []).forEach((t) => { if (!tmap.has(t.id)) tmap.set(t.id, t); });
    state.tiposCustom = Array.from(tmap.values());
    const mmap = new Map(state.modelos.map((t) => [t.id, t]));
    (payload.modelos || []).forEach((t) => { if (!mmap.has(t.id)) mmap.set(t.id, t); });
    state.modelos = Array.from(mmap.values());
    if (payload.config && !localStorage.getItem(STORAGE_KEY)) state.config = Object.assign(DEFAULT_CONFIG(), payload.config);
    memo.clear(); state.rev++;
    persistLocal();
    emit('change');
  }
  window.addEventListener('prescript:agenda-cloud', (e) => { mergeCloud(e.detail); setSync('sincronizado'); });

  function emit(kind) { listeners.forEach((fn) => { if (typeof fn !== 'function') return; try { fn(kind || 'change'); } catch (e) { console.error('[agenda] listener', e && e.message); } }); }
  function on(eventOrFn, maybeFn) {
    const fn = typeof eventOrFn === 'function' ? eventOrFn : (typeof maybeFn === 'function' ? maybeFn : null);
    if (!fn) return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }
  function commit(silent) {
    state.rev++;
    state.sync.pending = true;
    persistLocal();
    persistCloud();
    setSync(online() ? 'salvando' : (navigator.onLine ? 'local' : 'offline'));
    if (!silent) emit('change');
  }

  /* Undo / Redo (Ctrl+Z / Ctrl+Y): pilhas de snapshots dos eventos afetados */
  const undoStack = [];
  const redoStack = [];
  function captureSnap(ids) {
    return ids.map((id) => { const e = getEvent(id, true); return e ? clone(e) : { id, __novo: true }; });
  }
  function applySnap(snap) {
    snap.forEach((s) => {
      const i = state.events.findIndex((e) => e.id === s.id);
      if (s.__novo) { if (i >= 0) state.events.splice(i, 1); }
      else if (i >= 0) state.events[i] = clone(s);
      else state.events.push(clone(s));
    });
  }
  function pushUndo(label, ids) {
    undoStack.push({ label, ids: ids.slice(), snap: captureSnap(ids) });
    if (undoStack.length > 50) undoStack.shift();
    redoStack.length = 0;
  }
  function dispatchSnapToCloud(snap, reason) {
    const sync = window.PrescriptRealtimeSync;
    const cloudActive = Boolean(sync && typeof sync.isCloudActive === 'function' && sync.isCloudActive());
    snap.forEach((s) => {
      if (!s || !s.id) return;
      if (s.__novo || s.excluidoEm) {
        pendingLocalArchives.add(s.id);
        if (cloudActive && typeof sync.archiveAgendaEvent === 'function') {
          sync.archiveAgendaEvent(s.id, reason || 'Alteração desfeita na agenda');
        }
      } else {
        pendingLocalArchives.delete(s.id);
        const current = getEvent(s.id, true);
        if (cloudActive && current && typeof sync.saveAgendaEvent === 'function') {
          sync.saveAgendaEvent(current, false);
        }
      }
    });
  }
  function undo() {
    if (window.PrescriptRealtimeSync?.isCloudActive?.() && !window.PrescriptRealtimeSync.assertOnlineForWrite().ok) {
      return null;
    }
    const u = undoStack.pop();
    if (!u) return null;
    const ids = u.ids || u.snap.map((s) => s.id);
    redoStack.push({ label: u.label, ids, snap: captureSnap(ids) });
    applySnap(u.snap);
    memo.clear(); commit();
    dispatchSnapToCloud(u.snap, 'Desfazer na agenda');
    return u.label;
  }
  function redo() {
    if (window.PrescriptRealtimeSync?.isCloudActive?.() && !window.PrescriptRealtimeSync.assertOnlineForWrite().ok) {
      return null;
    }
    const r = redoStack.pop();
    if (!r) return null;
    const ids = r.ids || r.snap.map((s) => s.id);
    undoStack.push({ label: r.label, ids, snap: captureSnap(ids) });
    applySnap(r.snap);
    memo.clear(); commit();
    dispatchSnapToCloud(r.snap, 'Refazer na agenda');
    return 'Ação refeita';
  }
  const canUndo = () => undoStack.length > 0;
  const canRedo = () => redoStack.length > 0;

  /* Rascunho automático do formulário (RAM apenas em modo nuvem ou sessão anônima — LGPD T07.4) */
  let memDraft = null;
  function saveDraft(data) {
    const wrapped = Object.assign({ savedAt: Date.now() }, data);
    if (isProtectedLocalStorageMode()) {
      memDraft = wrapped;
      return;
    }
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(wrapped)); } catch (e) {}
  }
  function loadDraft() {
    if (isProtectedLocalStorageMode()) {
      if (!memDraft || (Date.now() - (memDraft.savedAt || 0)) > 24 * 3600000) return null;
      return memDraft;
    }
    try {
      const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (!raw || (Date.now() - (raw.savedAt || 0)) > 24 * 3600000) return null;
      return raw;
    } catch (e) { return null; }
  }
  function clearDraft() {
    memDraft = null;
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  }
  function resetForLogout() {
    state.events = [];
    memo.clear();
    undoStack.length = 0;
    redoStack.length = 0;
    pendingLocalArchives.clear();
    memDraft = null;
    state.rev++;
    state.sync.pending = false;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DRAFT_KEY);
    } catch (_) {}
    try { window.PrescriptAgenda?.ui?.close?.(); } catch (_) {}
    emit('change');
  }

  function getEvent(id, includeDeleted) { const e = state.events.find((x) => x.id === id); return e && (includeDeleted || !e.excluidoEm) ? e : null; }
  function stamp(ev, fields) {
    const t = Date.now();
    ev._f = ev._f || {};
    fields.forEach((k) => { ev._f[k] = t; });
    ev.atualizadoEm = t;
  }
  function novoEvento(data) {
    const p = perfilAtual(), u = unidadeAtual(), t = Date.now();
    const tipo = getTipo((data && data.tipo) || 'consulta');
    const ev = Object.assign({
      id: uid(), titulo: '', tipo: tipo.id, inicio: null, fim: null, diaInteiro: false, recorrencia: null,
      lembretes: (tipo.lembretes || AJUSTES.LEMBRETES_PADRAO).map((m) => ({ minutosAntes: m })),
      cor: null, pacienteId: null, pacienteNome: null, local: '', endereco: '', unidadeId: u.id, notas: '', link: '', anexos: [], participantes: '', checklist: [],
      favorito: false, status: 'pendente', prioridade: 'normal', visibilidade: 'pessoal', criadoPor: p.id, criadoEm: t, atualizadoEm: t
    }, data || {});
    ev._f = {}; Object.keys(ev).forEach((k) => { if (k !== '_f') ev._f[k] = t; });
    return ev;
  }
  function addEvent(data, opts) {
    if (window.PrescriptRealtimeSync?.isCloudActive?.() && !window.PrescriptRealtimeSync.assertOnlineForWrite().ok) {
      return null;
    }
    const ev = data.id && data._f ? data : novoEvento(data);
    pendingLocalArchives.delete(ev.id);
    if (!(opts && opts.noUndo)) pushUndo('Criação desfeita', [ev.id]);
    state.events.push(ev);
    memo.clear(); commit();
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      window.PrescriptRealtimeSync.saveAgendaEvent(ev, false);
    }
    return ev;
  }
  function updateEvent(id, patch, opts) {
    const ev = getEvent(id, true);
    if (!ev) return null;
    if (window.PrescriptRealtimeSync?.isCloudActive?.() && !window.PrescriptRealtimeSync.assertOnlineForWrite().ok) {
      return null;
    }
    if (!(opts && opts.noUndo)) pushUndo(opts && opts.label || 'Alteração desfeita', [id]);
    Object.assign(ev, patch);
    stamp(ev, Object.keys(patch));
    if (patch && patch.excluidoEm) pendingLocalArchives.add(id);
    else pendingLocalArchives.delete(id);
    memo.delete(id);
    commit(opts && opts.silent);
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      if (patch && patch.excluidoEm) {
        window.PrescriptRealtimeSync.archiveAgendaEvent(id, 'Evento removido da agenda');
      } else {
        window.PrescriptRealtimeSync.saveAgendaEvent(ev, true);
      }
    }
    return ev;
  }
  function deleteEvent(id) {
    const p = perfilAtual();
    return updateEvent(id, { excluidoEm: Date.now(), excluidoPor: p.id }, { label: 'Exclusão desfeita' });
  }
  function batchUpdateEvents(ids, patch, label) {
    const valid = ids.filter((id) => !!getEvent(id));
    if (!valid.length) return [];
    if (window.PrescriptRealtimeSync?.isCloudActive?.() && !window.PrescriptRealtimeSync.assertOnlineForWrite().ok) {
      return [];
    }
    pushUndo(label || 'Alteração em lote desfeita', valid);
    const updated = [];
    valid.forEach((id) => {
      const ev = getEvent(id);
      if (ev) {
        Object.assign(ev, patch);
        stamp(ev, Object.keys(patch));
        if (patch && patch.excluidoEm) pendingLocalArchives.add(id);
        else pendingLocalArchives.delete(id);
        memo.delete(id);
        updated.push(ev);
      }
    });
    commit();
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      updated.forEach((ev) => {
        if (patch && patch.excluidoEm) {
          window.PrescriptRealtimeSync.archiveAgendaEvent(ev.id, 'Exclusão em lote na agenda');
        } else {
          window.PrescriptRealtimeSync.saveAgendaEvent(ev, true);
        }
      });
    }
    return updated;
  }
  function batchDeleteEvents(ids) {
    const p = perfilAtual();
    return batchUpdateEvents(ids, { excluidoEm: Date.now(), excluidoPor: p.id }, 'Exclusão em lote desfeita');
  }
  function duplicateEvent(id, overrides) {
    const orig = getEvent(id);
    if (!orig) return null;
    const copy = clone(orig);
    delete copy.id; delete copy._f; delete copy.criadoEm; delete copy.atualizadoEm;
    copy.titulo = (copy.titulo || getTipo(copy.tipo).nome) + (overrides && overrides.keepTitle ? '' : ' (cópia)');
    if (overrides) {
      const { keepTitle, ...rest } = overrides;
      Object.assign(copy, rest);
    }
    return addEvent(copy);
  }
  function moveEventToDate(occ, targetDateStr, escopo) {
    const target = parseYmd(targetDateStr);
    if (!target || isNaN(target.getTime()) || !occ || !(occ.start instanceof Date) || isNaN(occ.start.getTime())) return null;
    const validEnd = (occ.end instanceof Date && !isNaN(occ.end.getTime())) ? occ.end : addMin(occ.start, AJUSTES.DURACAO_PADRAO_MIN);
    const dur = Math.max(15 * 60000, validEnd.getTime() - occ.start.getTime());
    const ns = new Date(target.getFullYear(), target.getMonth(), target.getDate(), occ.start.getHours(), occ.start.getMinutes());
    const ne = occ.data.diaInteiro
      ? addDays(startOfDay(ns), Math.max(0, diffDays(occ.start, validEnd)))
      : new Date(ns.getTime() + dur);
    return applyToOccurrence(occ, {
      inicio: toIso(ns),
      fim: occ.data.diaInteiro ? `${ymd(ne)}T23:59` : toIso(ne)
    }, escopo);
  }

  /* ---------------------------- TIPOS ------------------------------------ */
  function tipos(includeSystem) {
    const list = TIPOS_PADRAO.concat(state.tiposCustom || []);
    return includeSystem ? list.concat([TIPO_BLOQUEIO]) : list;
  }
  function getTipo(id) { return tipos(true).find((t) => t.id === id) || TIPOS_PADRAO[0]; }
  function addTipo(t) { const nt = Object.assign({ id: uid('tp_'), icone: 'calendar', padrao: 'solid', duracao: 30, lembretes: AJUSTES.LEMBRETES_PADRAO.slice(), custom: true }, t); state.tiposCustom.push(nt); commit(); return nt; }
  function updateTipo(id, patch) {
    const t = (state.tiposCustom || []).find((x) => x.id === id);
    if (!t) return null;
    Object.assign(t, patch);
    commit();
    return t;
  }
  function deleteTipo(id) {
    const idx = (state.tiposCustom || []).findIndex((x) => x.id === id);
    if (idx < 0) return false;
    state.tiposCustom.splice(idx, 1);
    commit();
    return true;
  }
  function corDe(ev) { return ev.cor || getTipo(ev.tipo).cor; }
  function countEventsByType(rs, re) {
    const counts = {};
    const occs = occurrences(rs, re);
    occs.forEach((o) => { counts[o.data.tipo] = (counts[o.data.tipo] || 0) + 1; });
    return counts;
  }
  function modelos() { return MODELOS_PADRAO.concat(state.modelos || []); }
  function addModelo(m) {
    const nm = Object.assign({ id: uid('mod_'), offsetDias: 0, hora: '09:00', duracao: 30, lembretes: [10, 60], custom: true }, m);
    state.modelos.push(nm);
    commit();
    return nm;
  }
  function favoritos() { return state.events.filter((e) => e.favorito && visivel(e)); }
  /* Sugere próximos horários livres dentro do expediente para agendamentos rápidos */
  function findFreeSlots(refDate, durationMin, count) {
    const dur = durationMin || 30;
    const maxSlots = count || 4;
    const ex = config().expediente || { inicio: '08:00', fim: '17:00', almocoInicio: '12:00', almocoFim: '13:00', dias: [1, 2, 3, 4, 5] };
    const startMin = hmToMin(ex.inicio || '08:00');
    const endMin = hmToMin(ex.fim || '17:00');
    const lunchStart = ex.almocoInicio ? hmToMin(ex.almocoInicio) : -1;
    const lunchEnd = ex.almocoFim ? hmToMin(ex.almocoFim) : -1;
    const now = new Date();
    let base = refDate ? startOfDay(refDate) : startOfDay(now);
    const slots = [];
    for (let dayOffset = 0; dayOffset < 21 && slots.length < maxSlots; dayOffset++) {
      const d = addDays(base, dayOffset);
      if (ex.dias && ex.dias.length && !ex.dias.includes(d.getDay())) continue;
      const dayOccs = occurrences(startOfDay(d), endOfDay(d), (o) => !o.data.diaInteiro && o.data.status !== 'cancelado');
      for (let m = startMin; m + dur <= endMin && slots.length < maxSlots; m += 30) {
        if (lunchStart >= 0 && m < lunchEnd && (m + dur) > lunchStart) continue;
        const candStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60);
        if (candStart <= now) continue;
        const candEnd = addMin(candStart, dur);
        const busy = dayOccs.some((o) => o.start < candEnd && o.end > candStart);
        if (!busy) {
          slots.push({ date: ymd(candStart), time: hm(candStart), endTime: hm(candEnd), start: candStart, end: candEnd });
        }
      }
    }
    return slots;
  }

  /* ---------------------------- PERMISSÕES ------------------------------- */
  function visivel(ev) {
    if (ev.excluidoEm) return false;
    const p = perfilAtual(), u = unidadeAtual();
    if (ev.visibilidade === 'unidade') return !ev.unidadeId || ev.unidadeId === u.id || ev.criadoPor === p.id;
    return !ev.criadoPor || ev.criadoPor === p.id || ev.criadoPor === 'local';
  }

  /* ---------------------------- RECORRÊNCIA ------------------------------ */
  const memo = new Map(); // id -> Map(rangeKey -> occs)
  function mkOcc(ev, origDate, start, end, patch) {
    const data = patch ? Object.assign({}, ev, patch) : ev;
    return { key: ev.id + '@' + ymd(origDate), id: ev.id, ev, data, orig: ymd(origDate), start, end, recorrente: !!ev.recorrencia, temPatch: !!patch };
  }
  function expand(ev, rs, re) {
    if (!ev.inicio) return [];
    const rk = rs.getTime() + ':' + re.getTime() + ':' + (ev.atualizadoEm || 0);
    let byRange = memo.get(ev.id);
    if (byRange && byRange.has(rk)) return byRange.get(rk);
    const out = expandRaw(ev, rs, re);
    if (!byRange || byRange.size > 12) { byRange = new Map(); memo.set(ev.id, byRange); }
    byRange.set(rk, out);
    return out;
  }
  function expandRaw(ev, rs, re) {
    const s0 = parseIso(ev.inicio);
    if (!s0 || isNaN(s0.getTime())) return [];
    let e0 = parseIso(ev.fim);
    if (e0 && isNaN(e0.getTime())) e0 = null;
    if (ev.diaInteiro) { e0 = e0 ? endOfDay(e0) : endOfDay(s0); }
    if (!e0 || e0 <= s0) e0 = addMin(s0, AJUSTES.DURACAO_PADRAO_MIN);
    const dur = e0 - s0;
    const overlaps = (a, b) => a < re && b > rs;
    const r = ev.recorrencia;
    if (!r || !r.freq) return overlaps(s0, e0) ? [mkOcc(ev, s0, s0, e0, null)] : [];
    const out = [];
    const step = Math.max(1, parseInt(r.intervalo, 10) || 1);
    const untilRaw = r.ate ? parseYmd(r.ate) : null;
    const until = (untilRaw && !isNaN(untilRaw.getTime())) ? endOfDay(untilRaw) : null;
    const maxN = r.quantidade ? parseInt(r.quantidade, 10) : Infinity;
    const exc = new Set(r.excecoes || []);
    const ocs = r.ocorrencias || {};
    const seenOrigKeys = new Set();
    let count = 0, guard = 0;
    const consider = (cand) => {
      if (until && cand > until) return false;
      if (count >= maxN) return false;
      count++;
      const key = ymd(cand);
      seenOrigKeys.add(key);
      if (!exc.has(key)) {
        const patch = ocs[key];
        let st = cand, en = new Date(cand.getTime() + dur);
        if (patch && patch.inicio) {
          const parsedPatchStart = parseIso(patch.inicio);
          if (parsedPatchStart && !isNaN(parsedPatchStart.getTime())) {
            st = parsedPatchStart;
            const parsedPatchEnd = parseIso(patch.fim);
            en = (parsedPatchEnd && !isNaN(parsedPatchEnd.getTime())) ? parsedPatchEnd : new Date(st.getTime() + dur);
            if (patch.diaInteiro || (patch.diaInteiro == null && ev.diaInteiro)) en = endOfDay(en);
          }
        }
        if (overlaps(st, en)) out.push(mkOcc(ev, cand, st, en, patch || null));
      }
      return cand.getTime() - dur < re.getTime() + 86400000 * 2;
    };
    const h = s0.getHours(), mi = s0.getMinutes();
    if (r.freq === 'diaria') {
      // salto aritmético quando não há contagem limitada (desempenho)
      let k = 0;
      if (maxN === Infinity) { const diff = Math.floor((startOfDay(rs) - startOfDay(s0)) / 86400000) - 2; if (diff > 0) k = Math.floor(diff / step); }
      count = k;
      for (; guard < 20000; k++, guard++) {
        const cand = addDays(s0, k * step); cand.setHours(h, mi, 0, 0);
        if (!consider(cand)) break;
      }
    } else if (r.freq === 'semanal') {
      const dias = (r.diasSemana && r.diasSemana.length ? r.diasSemana.slice() : [s0.getDay()]).sort((a, b) => a - b);
      const w0 = startOfWeek(s0, 0);
      let w = 0;
      if (maxN === Infinity) { const diffW = Math.floor((startOfWeek(rs, 0) - w0) / (7 * 86400000)) - 1; if (diffW > 0) w = Math.floor(diffW / step); }
      outer: for (; guard < 20000; w++) {
        const base = addDays(w0, w * step * 7);
        for (const d of dias) {
          guard++;
          const cand = addDays(base, d); cand.setHours(h, mi, 0, 0);
          if (cand < s0) continue;
          if (!consider(cand)) break outer;
        }
      }
    } else if (r.freq === 'mensal') {
      const dia = s0.getDate();
      for (let k = 0; guard < 5000; k++, guard++) {
        const cand = new Date(s0.getFullYear(), s0.getMonth() + k * step, dia, h, mi);
        if (cand.getDate() !== dia) continue; // mês sem esse dia
        if (!consider(cand)) break;
      }
    }
    // Bug #17: inclui ocorrências realocadas cuja data original ficou fora da janela de expansão
    for (const [origKey, patch] of Object.entries(ocs)) {
      if (seenOrigKeys.has(origKey) || exc.has(origKey)) continue;
      if (!patch || !patch.inicio) continue;
      const st = parseIso(patch.inicio);
      if (!st) continue;
      let en = parseIso(patch.fim) || new Date(st.getTime() + dur);
      if (patch.diaInteiro || (patch.diaInteiro == null && ev.diaInteiro)) en = endOfDay(en);
      if (overlaps(st, en)) {
        const origBase = parseYmd(origKey) || st;
        const candOrig = new Date(origBase.getFullYear(), origBase.getMonth(), origBase.getDate(), h, mi, 0, 0);
        out.push(mkOcc(ev, candOrig, st, en, patch));
      }
    }
    out.sort((a, b) => a.start - b.start);
    return out;
  }
  /* Todas as ocorrências visíveis no intervalo, já filtradas por permissão */
  function occurrences(rs, re, filtro) {
    const out = [];
    for (const ev of state.events) {
      if (!ev.inicio || !visivel(ev)) continue;
      const occs = expand(ev, rs, re);
      for (const o of occs) if (!filtro || filtro(o)) out.push(o);
    }
    out.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    return out;
  }
  function pendencias() { return state.events.filter((e) => !e.inicio && visivel(e) && e.status !== 'concluido' && e.status !== 'cancelado'); }

  /* Edição de recorrentes: escopo 'este' | 'seguintes' | 'todos' */
  function applyToOccurrence(occ, patch, escopo) {
    const ev = getEvent(occ.id);
    if (!ev) return null;
    if (!ev.recorrencia || escopo === 'todos' || !escopo) {
      if (ev.recorrencia && (patch.inicio || patch.fim)) {
        // desloca a regra inteira pelo delta aplicado nesta ocorrência
        const delta = parseIso(patch.inicio || toIso(occ.start)) - occ.start;
        const durNova = parseIso(patch.fim || toIso(occ.end)) - parseIso(patch.inicio || toIso(occ.start));
        const ns = new Date(parseIso(ev.inicio).getTime() + delta);
        const p2 = Object.assign({}, patch, { inicio: toIso(ns), fim: toIso(new Date(ns.getTime() + durNova)) });
        const dayShift = Math.round((startOfDay(ns) - startOfDay(parseIso(ev.inicio))) / 86400000);
        if (dayShift && ev.recorrencia.freq === 'semanal' && ev.recorrencia.diasSemana) {
          p2.recorrencia = Object.assign({}, ev.recorrencia, { diasSemana: ev.recorrencia.diasSemana.map((d) => ((d + dayShift) % 7 + 7) % 7) });
        }
        return updateEvent(ev.id, p2);
      }
      return updateEvent(ev.id, patch);
    }
    if (escopo === 'este') {
      const r = clone(ev.recorrencia);
      r.ocorrencias = r.ocorrencias || {};
      r.ocorrencias[occ.orig] = Object.assign({}, r.ocorrencias[occ.orig] || {}, patch);
      return updateEvent(ev.id, { recorrencia: r });
    }
    // 'seguintes': encerra a regra antiga na véspera e cria uma nova série sincronizada com a nuvem (T07.3)
    if (window.PrescriptRealtimeSync?.isCloudActive?.() && !window.PrescriptRealtimeSync.assertOnlineForWrite().ok) {
      return null;
    }
    pushUndo('Alteração desfeita', [ev.id]);
    const origDate = parseYmd(occ.orig) || startOfDay(occ.start);
    const r = clone(ev.recorrencia);
    let anteriores = 0;
    const evStartParsed = parseIso(ev.inicio);
    if (r.quantidade && evStartParsed) {
      anteriores = expandRaw(Object.assign({}, ev, { recorrencia: Object.assign({}, r, { ocorrencias: {}, excecoes: [] }) }), evStartParsed, origDate).length;
    }
    // Preserva alterações explícitas em patch.recorrencia (incluindo remover recorrência com null)
    const hasRecInPatch = Object.prototype.hasOwnProperty.call(patch, 'recorrencia');
    let novaR;
    if (hasRecInPatch && patch.recorrencia === null) {
      novaR = null;
    } else {
      novaR = clone(hasRecInPatch && patch.recorrencia ? patch.recorrencia : r);
      novaR.excecoes = (r.excecoes || []).filter((d) => d >= occ.orig);
      novaR.ocorrencias = {};
      Object.keys(r.ocorrencias || {}).forEach((d) => { if (d > occ.orig) novaR.ocorrencias[d] = r.ocorrencias[d]; });
      if (!hasRecInPatch && r.quantidade) novaR.quantidade = Math.max(1, r.quantidade - anteriores);
    }
    const velha = Object.assign({}, r, { ate: ymd(addDays(origDate, -1)) });
    if (r.quantidade) velha.quantidade = anteriores;
    Object.assign(ev, { recorrencia: velha }); stamp(ev, ['recorrencia']); memo.delete(ev.id);
    const base = clone(ev);
    delete base._f; delete base.id;
    const ini = patch.inicio || toIso(occ.start), fim = patch.fim || toIso(occ.end);
    const nova = novoEvento(Object.assign(base, patch, { inicio: ini, fim, recorrencia: novaR }));
    if (novaR && novaR.freq === 'semanal' && patch.inicio) {
      const iniParsed = parseIso(ini);
      const dayShift = iniParsed ? Math.round((startOfDay(iniParsed) - startOfDay(occ.start)) / 86400000) : 0;
      if (dayShift && !hasRecInPatch) novaR.diasSemana = (novaR.diasSemana || [occ.start.getDay()]).map((d) => ((d + dayShift) % 7 + 7) % 7);
    }
    undoStack[undoStack.length - 1].snap.push({ id: nova.id, __novo: true });
    state.events.push(nova);
    memo.clear(); commit();
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      window.PrescriptRealtimeSync.saveAgendaEvent(ev, true);
      window.PrescriptRealtimeSync.saveAgendaEvent(nova, false);
    }
    return nova;
  }
  function deleteOccurrence(occ, escopo) {
    const ev = getEvent(occ.id);
    if (!ev) return;
    if (!ev.recorrencia || escopo === 'todos') return deleteEvent(ev.id);
    const r = clone(ev.recorrencia);
    if (escopo === 'este') { r.excecoes = (r.excecoes || []).concat([occ.orig]); }
    else { r.ate = ymd(addDays(parseYmd(occ.orig), -1)); }
    return updateEvent(ev.id, { recorrencia: r }, { label: 'Exclusão desfeita' });
  }

  /* ---------------------------- CONFLITOS / EXPEDIENTE ------------------- */
  function conflitos(inicio, fim, ignorarKey, ignorarId) {
    const s = parseIso(inicio), e = parseIso(fim);
    if (!s || !e) return [];
    return occurrences(addDays(startOfDay(s), -1), addDays(startOfDay(e), 2), (o) =>
      o.key !== ignorarKey && o.id !== ignorarId && !o.data.diaInteiro && o.data.status !== 'cancelado' && o.start < e && o.end > s);
  }
  const hmToMin = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  function foraDoExpediente(inicio, fim) {
    const ex = config().expediente;
    if (!FLAGS.EXPEDIENTE_BLOQUEIOS || !ex || !ex.ativo) return null;
    const s = parseIso(inicio), e = parseIso(fim);
    if (!s) return null;
    if (!ex.dias.includes(s.getDay())) return 'Fora dos dias de expediente';
    const a = minutesOfDay(s), b = e && sameDay(s, e) ? minutesOfDay(e) : 24 * 60;
    if (a < hmToMin(ex.inicio) || b > hmToMin(ex.fim)) return `Fora do expediente (${ex.inicio}–${ex.fim})`;
    if (ex.almocoInicio && a < hmToMin(ex.almocoFim) && b > hmToMin(ex.almocoInicio)) return `Durante o almoço (${ex.almocoInicio}–${ex.almocoFim})`;
    return null;
  }

  /* ---------------------------- DERIVADOS (contadores) ------------------- */
  function hojeResumo() {
    const now = new Date();
    const occs = occurrences(startOfDay(now), endOfDay(now), (o) => o.data.tipo !== 'bloqueio');
    const ativos = occs.filter((o) => o.data.status === 'pendente' || o.data.status === 'confirmado');
    return {
      total: occs.length,
      pendentes: ativos.length,
      retornos: occs.filter((o) => o.data.tipo === 'retorno').length,
      proximo: occurrences(now, addDays(now, 14), (o) => o.data.tipo !== 'bloqueio' && o.start >= now && (o.data.status === 'pendente' || o.data.status === 'confirmado') && !o.data.diaInteiro)[0] || null,
      occs
    };
  }
  function atrasados() {
    const now = new Date();
    return occurrences(addDays(startOfDay(now), -30), now, (o) =>
      (o.data.tipo === 'lembrete' || o.data.tipo === 'prazo') && o.end < now && (o.data.status === 'pendente' || o.data.status === 'confirmado'));
  }
  function isAtrasado(o) { return o.end < new Date() && (o.data.status === 'pendente') && o.data.tipo !== 'bloqueio'; }

  /* ---------------------------- LEMBRETES -------------------------------- */
  const reminder = {
    timers: [], fired: null, snoozes: {}, handler: null,
    loadFired() {
      if (this.fired) return;
      try { const o = JSON.parse(localStorage.getItem(FIRED_KEY) || '{}'); this.fired = o.fired || {}; this.snoozes = o.snoozes || {}; } catch (e) { this.fired = {}; }
      const lim = Date.now() - 3 * 86400000;
      Object.keys(this.fired).forEach((k) => { if (this.fired[k] < lim) delete this.fired[k]; });
    },
    save() { try { localStorage.setItem(FIRED_KEY, JSON.stringify({ fired: this.fired, snoozes: this.snoozes })); } catch (e) { /* noop */ } },
    schedule() {
      if (!FLAGS.LEMBRETES_INTELIGENTES) return;
      this.loadFired();
      this.timers.forEach(clearTimeout); this.timers = [];
      const now = Date.now();
      const occs = occurrences(new Date(now - 6 * 3600000), new Date(now + 3 * 86400000), (o) =>
        o.data.status !== 'concluido' && o.data.status !== 'cancelado' && o.data.status !== 'faltou' && o.data.tipo !== 'bloqueio');
      occs.forEach((o) => {
        const lems = (o.data.lembretes || []);
        const snooze = this.snoozes[o.key];
        const pontos = lems.map((l) => ({ k: o.key + '|' + l.minutosAntes, at: o.start.getTime() - l.minutosAntes * 60000 }));
        if (snooze) pontos.push({ k: o.key + '|snz' + snooze, at: snooze });
        pontos.forEach((pt) => {
          if (this.fired[pt.k]) return;
          const d = pt.at - now;
          if (d <= 0 && d > -6 * 3600000) this.fire(o, pt.k);
          else if (d > 0 && d < 24 * 3600000) this.timers.push(setTimeout(() => this.fire(o, pt.k), d));
        });
      });
    },
    fire(o, k) {
      if (this.fired[k]) return;
      this.fired[k] = Date.now(); this.save();
      if (this.handler) this.handler(o);
      if (window.Notification && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try {
          const tipo = getTipo(o.data.tipo);
          const corpo = AJUSTES.OCULTAR_NOMES_EM_NOTIFICACOES ? `${tipo.nome} às ${hm(o.start)}` : `${o.data.titulo || tipo.nome} às ${hm(o.start)}`;
          const n = new Notification('Prescript · Agenda', { body: corpo, tag: o.key, icon: 'assets/img/logo-prescript.png', silent: false });
          n.onclick = () => { window.focus(); n.close(); if (window.PrescriptAgenda && window.PrescriptAgenda.ui) window.PrescriptAgenda.ui.revealReminder(o.key); };
        } catch (e) { /* noop */ }
      }
    },
    snooze(o, minutos) {
      this.loadFired();
      this.snoozes[o.key] = Date.now() + minutos * 60000; this.save(); this.schedule();
    },
    snoozeAmanha(o) {
      const t = addDays(startOfDay(new Date()), 1); t.setHours(8, 0, 0, 0);
      this.loadFired(); this.snoozes[o.key] = t.getTime(); this.save(); this.schedule();
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reminder.schedule(); });
  setInterval(() => reminder.schedule(), 5 * 60000);

  /* ---------------------------- TEXTO NATURAL (pt-BR, local) ------------- */
  const DIAS_NORM = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  const MESES_NORM = MESES.map(norm);
  const TIPO_KEYWORDS = [
    [/\bretorno\b/, 'retorno'], [/\bvisita\b/, 'visita'], [/\b(procedimento|curativo|exame|coleta)\b/, 'procedimento'],
    [/\b(vacina|vacinacao|imunizacao)\b/, 'vacinacao'], [/\bgrupo\b/, 'grupo'], [/\breuniao\b/, 'reuniao'],
    [/\bplantao\b/, 'plantao'], [/\b(prazo|entregar|tarefa|renovar|renovacao)\b/, 'prazo'],
    [/\b(lembrar|lembrete|ligar)\b/, 'lembrete'], [/\b(consulta|atendimento|avaliacao)\b/, 'consulta']
  ];
  function parseNatural(texto, ref) {
    const now = ref || new Date();
    const original = String(texto || '').trim();
    let n = norm(original);
    const res = { titulo: '', tipo: null, data: null, hora: null, duracao: null, pacienteId: null, pacienteNome: null, diaInteiro: false, reconhecido: [] };
    for (const [re, t] of TIPO_KEYWORDS) if (re.test(n)) { res.tipo = t; res.reconhecido.push('tipo'); break; }
    let d = null;
    const strip = (re) => { n = n.replace(re, ' '); };
    let m;
    if (/\bdepois de amanha\b/.test(n)) { d = addDays(now, 2); strip(/\bdepois de amanha\b/); }
    else if (/\bamanha\b/.test(n)) { d = addDays(now, 1); strip(/\bamanha\b/); }
    else if (/\bhoje\b/.test(n)) { d = new Date(now); strip(/\bhoje\b/); }
    if (!d && (m = /\b(?:em|daqui a|daqui)\s+(\d+)\s+(dias?|semanas?|mes|meses)\b/.exec(n))) {
      const q = +m[1]; d = m[2].startsWith('dia') ? addDays(now, q) : m[2].startsWith('sem') ? addDays(now, q * 7) : new Date(now.getFullYear(), now.getMonth() + q, now.getDate());
      strip(m[0]);
    }
    if (!d && (m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(n))) {
      let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000;
      d = new Date(y, +m[2] - 1, +m[1]);
      if (!m[3] && d < startOfDay(now)) d.setFullYear(y + 1);
      strip(m[0]);
    }
    if (!d && (m = new RegExp('\\b(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(' + MESES_NORM.join('|') + ')(?:\\s+de\\s+(\\d{4}))?').exec(n))) {
      const mes = MESES_NORM.indexOf(m[2]); let y = m[3] ? +m[3] : now.getFullYear();
      d = new Date(y, mes, +m[1]); if (!m[3] && d < startOfDay(now)) d.setFullYear(y + 1);
      strip(m[0]);
    }
    if (!d && (m = /\bdia\s+(\d{1,2})\b/.exec(n))) {
      d = new Date(now.getFullYear(), now.getMonth(), +m[1]);
      if (d < startOfDay(now)) d = new Date(now.getFullYear(), now.getMonth() + 1, +m[1]);
      strip(m[0]);
    }
    if (!d && (m = new RegExp('\\b(proxima\\s+|proximo\\s+|na\\s+|no\\s+)?(' + DIAS_NORM.join('|') + ')(-feira)?\\b').exec(n))) {
      const alvo = DIAS_NORM.indexOf(m[2]);
      let diff = (alvo - now.getDay() + 7) % 7;
      if (diff === 0 && m[1] && /proxim/.test(m[1])) diff = 7;
      d = addDays(now, diff);
      strip(m[0]);
    }
    if (d) { res.data = ymd(d); res.reconhecido.push('data'); }
    // duração
    if ((m = /\bpor\s+(\d+(?:[.,]\d+)?)\s*(h|hora|horas|min|minutos?)\b/.exec(n))) {
      const q = parseFloat(m[1].replace(',', '.')); res.duracao = /^h/.test(m[2]) ? Math.round(q * 60) : Math.round(q);
      res.reconhecido.push('duracao');
      strip(m[0]);
    }
    // hora
    if (/\bmeio[- ]dia\b/.test(n)) { res.hora = '12:00'; strip(/\bmeio[- ]dia\b/); }
    else if ((m = /\b(?:as|a)?\s*(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*(?:h|min)?\b/.exec(n))) {
      let h = +m[1]; const mi = m[2] ? +m[2] : 0;
      if (/\b(da tarde|a tarde|da noite|a noite)\b/.test(n) && h < 12) h += 12;
      if (h <= 23 && mi <= 59) { res.hora = `${pad(h)}:${pad(mi)}`; res.reconhecido.push('hora'); }
      strip(m[0]);
    }
    // paciente: palavras com inicial maiúscula após da/do/de/com/paciente
    const pm = /\b(?:da|do|de|com|paciente|p\/)\s+((?:[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+)(?:\s+(?:(?:da|de|do|dos|das)\s+)?[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+)*)/.exec(original);
    if (pm && !MESES_NORM.includes(norm(pm[1]))) {
      const nome = pm[1];
      const cands = buscarPacientes(nome, 5);
      const exatos = cands.filter((c) => norm(c.nome).startsWith(norm(nome)));
      const escolhido = exatos.length === 1 ? exatos[0] : (cands.length === 1 ? cands[0] : null);
      if (escolhido) { res.pacienteId = escolhido.id; res.pacienteNome = escolhido.nome; }
      else res.pacienteNome = titleCase(nome);
      res.reconhecido.push('paciente');
    }
    if (!res.tipo) res.tipo = res.pacienteNome ? 'consulta' : 'lembrete';
    const tipo = getTipo(res.tipo);
    if (!res.hora) res.diaInteiro = res.tipo === 'lembrete' || res.tipo === 'prazo';
    if (!res.hora && !res.diaInteiro && res.data) res.hora = '09:00';
    if (res.tipo === 'lembrete' || res.tipo === 'prazo') {
      let t = original
        .replace(/\b(hoje|amanh[ãa]|depois de amanh[ãa])\b/gi, '')
        .replace(/\b(dia\s+)?\d{1,2}(\/\d{1,2}(\/\d{2,4})?)?\b/g, '')
        .replace(/\b[àa]s?\s*\d{1,2}\s*(h|:)\s*\d{0,2}\s*(h|min)?\b/gi, '')
        .replace(/\b(lembrar de|lembrete:?|lembrete de)\b/i, '')
        .replace(/\s{2,}/g, ' ').trim();
      res.titulo = t ? t.charAt(0).toUpperCase() + t.slice(1) : tipo.nome;
    } else {
      res.titulo = tipo.nome + (res.pacienteNome ? ' — ' + res.pacienteNome.split(' ')[0] : '');
    }
    return res;
  }

  /* ---------------------------- ESCALAS DE PLANTÃO ----------------------- */
  const ESCALAS = {
    '12x36': { nome: '12x36', horas: 12, freq: 'diaria', intervalo: 2 },
    '24x48': { nome: '24x48', horas: 24, freq: 'diaria', intervalo: 3 },
    '24x72': { nome: '24x72', horas: 24, freq: 'diaria', intervalo: 4 },
    '6x1': { nome: '6x1', horas: 8, freq: 'semanal', intervalo: 1 }
  };
  function gerarEscala(padraoOrOpts, dataInicio, horaInicio, ciclos, horas) {
    let padrao = padraoOrOpts;
    if (padraoOrOpts && typeof padraoOrOpts === 'object') {
      padrao = padraoOrOpts.tipoEscala || padraoOrOpts.padrao || '12x36';
      dataInicio = padraoOrOpts.dataInicio || dataInicio;
      horaInicio = padraoOrOpts.horaInicio || horaInicio || '07:00';
      ciclos = padraoOrOpts.ciclos || padraoOrOpts.quantidade || 4;
      horas = padraoOrOpts.horas || horas;
    }
    const e = ESCALAS[padrao] || ESCALAS['12x36'];
    const s = parseIso(`${dataInicio}T${horaInicio}`);
    if (!s || isNaN(s.getTime())) return null;
    const dur = (horas || e.horas) * 60;
    const rec = { freq: e.freq, intervalo: e.intervalo, diasSemana: [], ate: null, quantidade: null, excecoes: [], ocorrencias: {} };
    if (padrao === '6x1') { const d0 = s.getDay(); rec.diasSemana = [0, 1, 2, 3, 4, 5].map((i) => (d0 + i) % 7); rec.quantidade = ciclos * 6; }
    else rec.quantidade = ciclos;
    const ev = novoEvento({ titulo: `Plantão ${e.nome}`, tipo: 'plantao', inicio: toIso(s), fim: toIso(addMin(s, dur)), recorrencia: rec, lembretes: [{ minutosAntes: 120 }], visibilidade: 'pessoal' });
    // detecção de conflitos contra consultas existentes
    const occs = expandRaw(ev, s, addDays(s, ciclos * (e.intervalo || 1) * 7 + 8));
    const confl = [];
    occs.forEach((o) => { conflitos(toIso(o.start), toIso(o.end), null, ev.id).forEach((c) => { if (c.data.tipo !== 'plantao') confl.push({ plantao: o, com: c }); }); });
    const res = occs.map(o => ({ inicio: toIso(o.start), fim: toIso(o.end), evento: ev }));
    res.evento = ev;
    res.ocorrencias = occs;
    res.conflitos = confl;
    return res;
  }

  /* ---------------------------- DATAS DE SAÚDE (fase 2) ------------------ */
  function pascoa(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mes - 1, dia);
  }
  const CAMPANHAS = ['Janeiro Branco (saúde mental)', 'Fevereiro Roxo e Laranja', 'Março Lilás', 'Abril Verde', 'Maio Amarelo', 'Junho Vermelho (doação de sangue)', 'Julho Amarelo (hepatites)', 'Agosto Dourado (aleitamento)', 'Setembro Amarelo (prevenção do suicídio)', 'Outubro Rosa', 'Novembro Azul', 'Dezembro Vermelho (HIV/aids)'];
  function datasSaude(ano) {
    const p = pascoa(ano);
    const fixos = [['01-01', 'Confraternização universal'], ['04-07', 'Dia Mundial da Saúde'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['05-18', 'Dia da Luta Antimanicomial'], ['09-07', 'Independência'], ['10-10', 'Dia Mundial da Saúde Mental'], ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'], ['12-25', 'Natal']];
    const out = fixos.map(([md, nome]) => ({ data: `${ano}-${md}`, nome, feriado: !/Dia (Mundial|da Luta)/.test(nome) }));
    out.push({ data: ymd(addDays(p, -48)), nome: 'Carnaval', feriado: true }, { data: ymd(addDays(p, -47)), nome: 'Carnaval', feriado: true }, { data: ymd(addDays(p, -2)), nome: 'Sexta-feira Santa', feriado: true }, { data: ymd(addDays(p, 60)), nome: 'Corpus Christi', feriado: true });
    return out;
  }
  const campanhaDoMes = (d) => CAMPANHAS[d.getMonth()];

  /* ---------------------------- ICS (fase 2) ----------------------------- */
  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  const icsDate = (d, allDay) => allDay ? `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` : `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const icsDateUtc = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  const escapeRx = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function redactPatientName(text, fullName) {
    let out = String(text || '');
    const cleanName = String(fullName || '').trim();
    if (!out || !cleanName) return out;
    const ini = initials(cleanName);
    out = out.replace(new RegExp(escapeRx(cleanName), 'gi'), ini);
    const stopWords = new Set(['da', 'de', 'do', 'dos', 'das', 'e']);
    cleanName.split(/\s+/).forEach((tok) => {
      if (tok.length >= 2 && !stopWords.has(tok.toLowerCase())) {
        out = out.replace(new RegExp(`\\b${escapeRx(tok)}\\b`, 'gi'), ini);
      }
    });
    return out;
  }
  function exportICS(events, anonimizar) {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prescript//Agenda//PT-BR', 'CALSCALE:GREGORIAN'];
    events.filter((e) => e.inicio && !e.excluidoEm).forEach((e) => {
      const s = parseIso(e.inicio);
      if (!s || isNaN(s.getTime())) return;
      const f = parseIso(e.fim) || addMin(s, 30);
      let titulo = e.titulo || getTipo(e.tipo).nome;
      let localStr = e.local || '';
      let notasStr = e.notas || '';
      if (anonimizar && e.pacienteNome) {
        titulo = redactPatientName(titulo, e.pacienteNome);
        localStr = redactPatientName(localStr, e.pacienteNome);
        notasStr = redactPatientName(notasStr, e.pacienteNome);
      }
      if (anonimizar) {
        // Evita vazamento de endereço residencial do paciente na exportação anonimizada
        if (e.endereco && localStr && localStr.includes(e.endereco)) localStr = '';
      }
      L.push('BEGIN:VEVENT', `UID:${e.id}@prescript`, `DTSTAMP:${icsDateUtc(new Date())}`);
      if (e.diaInteiro) { L.push(`DTSTART;VALUE=DATE:${icsDate(s, true)}`, `DTEND;VALUE=DATE:${icsDate(addDays(f, 1), true)}`); }
      else L.push(`DTSTART;TZID=${TZ}:${icsDate(s)}`, `DTEND;TZID=${TZ}:${icsDate(f)}`);
      L.push(`SUMMARY:${icsEscape(titulo)}`);
      if (localStr) L.push(`LOCATION:${icsEscape(localStr)}`);
      const desc = [getTipo(e.tipo).nome, e.pacienteNome ? 'Paciente: ' + (anonimizar ? initials(e.pacienteNome) : e.pacienteNome) : '', notasStr].filter(Boolean).join('\n');
      L.push(`DESCRIPTION:${icsEscape(desc)}`);
      if (e.recorrencia) {
        const r = e.recorrencia; const fr = { diaria: 'DAILY', semanal: 'WEEKLY', mensal: 'MONTHLY' }[r.freq];
        let rr = `RRULE:FREQ=${fr};INTERVAL=${r.intervalo || 1}`;
        if (r.freq === 'semanal' && r.diasSemana && r.diasSemana.length) rr += ';BYDAY=' + r.diasSemana.map((d) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',');
        if (r.quantidade) rr += `;COUNT=${r.quantidade}`; else if (r.ate) rr += `;UNTIL=${r.ate.replace(/-/g, '')}T235959`;
        L.push(rr);
        (r.excecoes || []).forEach((x) => {
          if (e.diaInteiro) {
            const xd = parseYmd(x);
            if (xd && !isNaN(xd.getTime())) L.push(`EXDATE;VALUE=DATE:${icsDate(xd, true)}`);
          } else {
            const xs = parseIso(x + 'T' + hm(s));
            if (xs && !isNaN(xs.getTime())) L.push(`EXDATE;TZID=${TZ}:${icsDate(xs)}`);
          }
        });
      }
      (e.lembretes || []).forEach((l) => L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Lembrete', `TRIGGER:-PT${l.minutosAntes}M`, 'END:VALARM'));
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n');
  }
  function importICS(text) {
    const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const evs = []; let cur = null; let inAlarm = false;
    // Bug #16: respeita sufixo UTC ("Z"), distingue VEVENT de VALARM, importa EXDATE e TRIGGER
    const pd = (v) => {
      const clean = String(v || '').trim();
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i.exec(clean);
      if (!m) return null;
      const allDay = !m[4];
      const d = (!allDay && m[7])
        ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)))
        : new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      return { d, allDay };
    };
    const parseTriggerMin = (val) => {
      const m = /^-?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(val || '').trim());
      if (!m) return null;
      const total = (+(m[1] || 0) * 1440) + (+(m[2] || 0) * 60) + (+(m[3] || 0));
      return total >= 0 ? total : null;
    };
    const un = (s) => s.replace(/\\n/g, '\n').replace(/\\([,;\\])/g, '$1');
    lines.forEach((ln) => {
      if (ln === 'BEGIN:VEVENT') { cur = { exdates: [], alarms: [] }; inAlarm = false; }
      else if (ln === 'END:VEVENT' && cur) { if (cur.s) evs.push(cur); cur = null; inAlarm = false; }
      else if (cur && ln === 'BEGIN:VALARM') { inAlarm = true; }
      else if (cur && ln === 'END:VALARM') { inAlarm = false; }
      else if (cur) {
        const i = ln.indexOf(':'); if (i < 0) return;
        const k = ln.slice(0, i).split(';')[0].toUpperCase();
        const v = ln.slice(i + 1);
        if (inAlarm) {
          if (k === 'TRIGGER') {
            const mins = parseTriggerMin(v);
            if (mins !== null && !cur.alarms.some((a) => a.minutosAntes === mins)) {
              cur.alarms.push({ minutosAntes: mins });
            }
          }
          return;
        }
        if (k === 'DTSTART') cur.s = pd(v);
        else if (k === 'DTEND') cur.e = pd(v);
        else if (k === 'SUMMARY') cur.t = un(v);
        else if (k === 'LOCATION') cur.l = un(v);
        else if (k === 'DESCRIPTION') cur.n = un(v).slice(0, 500);
        else if (k === 'RRULE') cur.r = v;
        else if (k === 'EXDATE') {
          v.split(',').forEach((part) => {
            const ex = pd(part);
            if (ex) {
              const exKey = ymd(ex.d);
              if (!cur.exdates.includes(exKey)) cur.exdates.push(exKey);
            }
          });
        }
      }
    });
    return evs.map((x) => {
      let rec = null;
      if (x.r) {
        const p = Object.fromEntries(x.r.split(';').map((kv) => kv.split('=')));
        const freq = { DAILY: 'diaria', WEEKLY: 'semanal', MONTHLY: 'mensal' }[p.FREQ];
        if (freq) rec = { freq, intervalo: +(p.INTERVAL || 1), diasSemana: p.BYDAY ? p.BYDAY.split(',').map((d) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].indexOf(d.slice(-2))).filter((n) => n >= 0) : [], ate: p.UNTIL ? `${p.UNTIL.slice(0, 4)}-${p.UNTIL.slice(4, 6)}-${p.UNTIL.slice(6, 8)}` : null, quantidade: p.COUNT ? +p.COUNT : null, excecoes: x.exdates.slice(), ocorrencias: {} };
      }
      const fim = x.e ? (x.s.allDay ? addDays(x.e.d, -1) : x.e.d) : addMin(x.s.d, 30);
      return novoEvento({ titulo: x.t || 'Evento importado', tipo: 'consulta', inicio: toIso(x.s.d), fim: toIso(fim), diaInteiro: x.s.allDay, local: x.l || '', notas: x.n || '', recorrencia: rec, lembretes: x.alarms });
    });
  }

  /* ---------------------------- ESTATÍSTICAS (fase 2) -------------------- */
  function estatisticasMes(ref) {
    const d = ref || new Date();
    const occs = occurrences(startOfMonth(d), new Date(d.getFullYear(), d.getMonth() + 1, 1), (o) => o.data.tipo !== 'bloqueio' && !o.data.diaInteiro);
    const concl = occs.filter((o) => o.data.status === 'concluido').length;
    const faltas = occs.filter((o) => o.data.status === 'faltou').length;
    const porTipo = {};
    occs.forEach((o) => { const t = o.data.tipo; porTipo[t] = porTipo[t] || { n: 0, min: 0 }; porTipo[t].n++; porTipo[t].min += (o.end - o.start) / 60000; });
    return { total: occs.length, concluidos: concl, faltas, taxa: concl + faltas ? Math.round(concl / (concl + faltas) * 100) : null, porTipo };
  }

  function aniversariantesSemana(ref) {
    const d0 = startOfWeek(ref || new Date());
    const dias = Array.from({ length: 7 }, (_, i) => addDays(d0, i));
    return pacientes().filter((p) => p.birthDate).map((p) => {
      const raw = String(p.birthDate || '').trim();
      let dd = 0, mm = 0;
      const isoM = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
      const brM = /(\d{1,2})\/(\d{1,2})/.exec(raw);
      if (isoM) { mm = +isoM[2]; dd = +isoM[3]; }
      else if (brM) { dd = +brM[1]; mm = +brM[2]; }
      else return null;
      const dia = dias.find((x) => x.getDate() === dd && x.getMonth() === mm - 1);
      return dia ? { nome: p.nome, id: p.id, dia } : null;
    }).filter(Boolean);
  }

  /* ---------------------------- EXPORTA ---------------------------------- */
  load();
  window.PrescriptAgenda = window.PrescriptAgenda || {};
  window.PrescriptAgenda.applyRemoteEvents = applyRemoteEvents;
  window.PrescriptAgenda.resetForLogout = resetForLogout;
  window.PrescriptAgenda.core = {
    AJUSTES, FLAGS, STATUS, CORES, MODELOS_PADRAO, ESCALAS, UI_KEY, DRAFT_KEY,
    svg, esc, norm, initials, titleCase, debounce, clone, uid,
    pad, ymd, hm, toIso, parseIso, parseYmd, addDays, addMin, startOfDay, endOfDay, sameDay, startOfWeek, startOfMonth, minutesOfDay, hmToMin,
    diffDays, daysBetween, fmtDuration,
    fmt, fmtDataLonga, fmtRange, fmtRelativo, fmtLembrete, MESES, MESES_CURTOS, DIAS, DIAS_CURTOS, TZ,
    state, config, on, emit, commit, load, cloudPayload, mergeCloud, applyRemoteEvents, resetForLogout, syncNow, online, setSync,
    getEvent, novoEvento, addEvent, updateEvent, deleteEvent, batchUpdateEvents, batchDeleteEvents, duplicateEvent, moveEventToDate,
    undo, redo, canUndo, canRedo, pushUndo, undoStack, redoStack,
    saveDraft, loadDraft, clearDraft,
    tipos, getTipo, addTipo, updateTipo, deleteTipo, corDe, countEventsByType, modelos, addModelo, favoritos, findFreeSlots,
    visivel, perfilAtual, unidadeAtual, listaUnidades, pacientes, buscarPacientes,
    expand, occurrences, pendencias, applyToOccurrence, deleteOccurrence, conflitos, foraDoExpediente,
    hojeResumo, atrasados, isAtrasado, reminder, parseNatural, gerarEscala,
    datasSaude, campanhaDoMes, exportICS, importICS, estatisticasMes, aniversariantesSemana,
    _memo: memo
  };
})();
