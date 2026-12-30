/* ============================================================================
   PRESCRIPT · AGENDA — INTERFACE DO USUÁRIO (REFATORAÇÃO PROFISSIONAL)
   ----------------------------------------------------------------------------
   - Layout 3 zonas responsivo (Header 64px, Esquerda 272px, Centro, Direita 312px)
   - Seleção direta de dias (clique, arraste contínuo, Shift+clique, Ctrl+clique)
   - Eventos multi-dia contínuos no mês + redimensionamento de bordas + Drag & Drop
   - Menu de clique direito contextual (vazio/seleção, evento único, múltiplos)
   - Novo painel "Adicionar/Editar Evento" em 1 coluna, validação inline, rascunho
   - Atalhos completos, Undo/Redo global, Tema Claro/Escuro, Densidade, ICS/PDF
   ========================================================================== */
(function () {
  'use strict';

  const core = window.PrescriptAgenda && window.PrescriptAgenda.core;
  if (!core) {
    console.error('[agenda-ui] core não encontrado');
    return;
  }

  const {
    svg, esc, norm, initials, titleCase, uid, ymd, hm, toIso, parseIso, parseYmd,
    addDays, addMin, startOfDay, endOfDay, sameDay, startOfWeek, startOfMonth,
    diffDays, daysBetween, fmtDuration,
    fmt, fmtDataLonga, fmtRange, fmtRelativo, fmtLembrete, MESES, MESES_CURTOS, DIAS_CURTOS, TZ,
    state, config, occurrences, pendencias, hojeResumo, atrasados, isAtrasado,
    getTipo, tipos, addTipo, corDe, countEventsByType, modelos, addModelo, favoritos, findFreeSlots,
    addEvent, updateEvent, deleteEvent, batchUpdateEvents, batchDeleteEvents,
    duplicateEvent, moveEventToDate, applyToOccurrence, deleteOccurrence,
    conflitos, foraDoExpediente, buscarPacientes, novoEvento,
    gerarEscala, parseNatural, exportICS, importICS, datasSaude,
    saveDraft, loadDraft, clearDraft, reminder
  } = core;

  const comp = window.PrescriptAgenda && window.PrescriptAgenda.components;
  const { createSelect, createDatePicker, createTimePicker, createRepeatPicker, closeActivePopup } = comp || {};

  /* Agrupa os tipos de evento para o dropdown personalizado (Atendimentos / Equipe / Pessoal) */
  const TYPE_GROUPS = {
    consulta: 'Atendimentos', retorno: 'Atendimentos', visita: 'Atendimentos',
    procedimento: 'Atendimentos', vacinacao: 'Atendimentos',
    reuniao: 'Equipe', grupo: 'Equipe', plantao: 'Equipe',
    lembrete: 'Pessoal', prazo: 'Pessoal'
  };
  const SHORT_TYPE_NAMES = {
    consulta: 'Consulta', retorno: 'Retorno', visita: 'Visita',
    procedimento: 'Proced.', vacinacao: 'Vacina', reuniao: 'Reunião',
    grupo: 'Grupo', plantao: 'Plantão', lembrete: 'Lembrete', prazo: 'Prazo'
  };
  const TYPE_ORDER = ['consulta', 'retorno', 'visita', 'procedimento', 'vacinacao', 'reuniao', 'grupo', 'plantao', 'lembrete', 'prazo'];

  function orderedTipos() {
    const all = tipos();
    const map = new Map(all.map(t => [t.id, t]));
    const res = [];
    TYPE_ORDER.forEach(id => { if (map.has(id)) { res.push(map.get(id)); map.delete(id); } });
    map.forEach(t => res.push(t));
    return res;
  }

  function buildGroupedTypeOptions() {
    return orderedTipos().map(t => ({
      value: t.id,
      label: t.nome,
      color: t.cor,
      group: TYPE_GROUPS[t.id] || 'Personalizados'
    }));
  }

  /* Autocompletar rico de pacientes (avatar com iniciais, nome, idade/prontuário) */
  function bindPatientAutocomplete(inputEl, containerEl, onSelect, onInputExtra) {
    if (!inputEl || !containerEl) return;
    inputEl.addEventListener('input', () => {
      const q = inputEl.value.trim();
      const matches = buscarPacientes(q, 6);
      if (onInputExtra) onInputExtra(q);
      if (!matches.length) { containerEl.innerHTML = ''; return; }
      containerEl.innerHTML = `<div class="ag-autocomplete-list" role="listbox">${matches.map(m => `
        <button type="button" class="ag-pat-option" role="option" data-pid="${esc(m.id)}" data-pname="${esc(m.nome)}">
          <span class="ag-pat-avatar">${esc(initials(m.nome) || '?')}</span>
          <span class="ag-pat-info">
            <span class="ag-pat-name">${esc(m.nome)}</span>
            <span class="ag-pat-sub">${esc([m.birthDate ? `Nasc. ${m.birthDate}` : '', m.ref || 'Prontuário'].filter(Boolean).join(' · '))}</span>
          </span>
        </button>
      `).join('')}</div>`;
      containerEl.querySelectorAll('.ag-pat-option').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          inputEl.value = btn.dataset.pname;
          containerEl.innerHTML = '';
          if (onSelect) onSelect({ id: btn.dataset.pid, nome: btn.dataset.pname });
        });
      });
    });
  }

  /* --------------------------------------------------------------------------
     ESTADO DA UI
     -------------------------------------------------------------------------- */
  const uiState = {
    active: false,
    view: core.AJUSTES.VISAO_PADRAO || 'semana', // 'dia' | 'semana' | 'mes' | 'lista'
    currentDate: new Date(),
    theme: 'dark',           // 'dark' | 'light'
    density: 'comfortable',  // 'comfortable' | 'compact'
    searchQuery: '',
    hiddenTypes: new Set(),  // tipos ocultados pelo checkbox da barra lateral
    statusFilter: 'all',     // 'all' | 'pendente' | 'confirmado' | 'concluido' | 'faltou' | 'cancelado'
    onlyFavorites: false,
    showHealthDates: false,
    listPeriod: '30d',       // '7d' | '30d' | 'month' | 'all'
    listSort: 'date_asc',    // 'date_asc' | 'date_desc' | 'type'
    colLeftCollapsed: false,
    colRightCollapsed: window.innerWidth < 1560,
    briefingShownDate: null,

    // Seleção de dias (Mês)
    selectedDays: new Set(),       // Set de strings "YYYY-MM-DD"
    selectionAnchor: null,         // "YYYY-MM-DD" âncora para Shift+clique / arraste
    isSelectingDays: false,

    // Seleção de múltiplos eventos (Ctrl/Cmd+clique)
    selectedEventIds: new Set(),   // Set de event IDs

    // Clipboard para Copiar / Recortar / Colar
    clipboard: null,               // { mode: 'copy'|'cut', eventId, occKey }

    // Drag & Drop interno
    isDragging: false,
    lastFocusedBeforeModal: null
  };

  /* Carrega preferências salvas */
  try {
    const saved = JSON.parse(localStorage.getItem(core.UI_KEY) || '{}');
    if (saved.view) uiState.view = saved.view;
    if (saved.theme) uiState.theme = saved.theme;
    if (saved.density) uiState.density = saved.density;
    if (saved.colLeftCollapsed !== undefined) uiState.colLeftCollapsed = saved.colLeftCollapsed;
    if (saved.colRightCollapsed !== undefined) uiState.colRightCollapsed = saved.colRightCollapsed;
    if (saved.briefingShownDate) uiState.briefingShownDate = saved.briefingShownDate;
    if (Array.isArray(saved.hiddenTypes)) uiState.hiddenTypes = new Set(saved.hiddenTypes);
    if (saved.showHealthDates !== undefined) uiState.showHealthDates = !!saved.showHealthDates;
  } catch (e) {}

  function saveUiPrefs() {
    try {
      localStorage.setItem(core.UI_KEY, JSON.stringify({
        view: uiState.view,
        theme: uiState.theme,
        density: uiState.density,
        colLeftCollapsed: uiState.colLeftCollapsed,
        colRightCollapsed: uiState.colRightCollapsed,
        briefingShownDate: uiState.briefingShownDate,
        hiddenTypes: Array.from(uiState.hiddenTypes),
        showHealthDates: uiState.showHealthDates
      }));
    } catch (e) {}
  }

  /* Altura de 1 hora em px conforme densidade (58px confortável evita truncar eventos curtos) */
  function getHourHeight() {
    return uiState.density === 'compact' ? 44 : 58;
  }

  /* Helper para aplicar classes de tema em portais (modais/menus fora de #agenda-workspace) */
  function createPortalEl(tag, className, id) {
    const el = document.createElement(tag);
    el.className = `ag-portal-scope ${uiState.theme === 'light' ? 'ag-theme-light' : ''} ${className || ''}`.trim();
    if (id) el.id = id;
    return el;
  }

  /* Destaca termos de busca no texto sem corromper entidades HTML (&amp;, &lt;, etc. — T07.12) */
  function highlightText(raw) {
    const str = String(raw || '');
    const q = uiState.searchQuery.trim();
    if (!q || q.length < 2) return esc(str);
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escapedQ, 'gi');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) out += esc(str.slice(last, m.index));
      out += `<mark class="ag-search-mark">${esc(m[0])}</mark>`;
      last = m.index + m[0].length;
      if (m[0].length === 0) re.lastIndex++;
    }
    if (last < str.length) out += esc(str.slice(last));
    return out;
  }

  function safeColor(c) {
    const s = String(c || '').trim();
    if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
    if (/^(?:rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\)$/i.test(s)) return s;
    if (/^var\(--[a-z0-9-]+\)$/i.test(s)) return s;
    return '#38bdf8';
  }

  function getTimezoneLabel() {
    try {
      const offsetMin = -new Date().getTimezoneOffset();
      const sign = offsetMin >= 0 ? '+' : '-';
      const absMin = Math.abs(offsetMin);
      const hrs = Math.floor(absMin / 60);
      const mins = absMin % 60;
      return mins ? `GMT${sign}${hrs}:${String(mins).padStart(2, '0')}` : `GMT${sign}${hrs}`;
    } catch (_) {
      return 'GMT-3';
    }
  }

  // Classifica eventos que cruzam a meia-noite (< 24h, ex.: plantão 19h–07h) como segmentos horários na grade (T07.6)
  function isOvernightTimed(o) {
    if (!o || o.data?.diaInteiro) return false;
    const durMs = o.end.getTime() - o.start.getTime();
    return diffDays(o.start, o.end) === 1 && durMs > 0 && durMs < 24 * 3600000;
  }

  function isBannerAllDayOrMulti(o) {
    if (!o) return false;
    if (o.data?.diaInteiro) return true;
    if (isOvernightTimed(o)) return false;
    return diffDays(o.start, o.end) >= 1;
  }

  function getTimedSegmentsForDay(occs, dayDate) {
    const out = [];
    const dayStart = startOfDay(dayDate);
    const dayEnd = endOfDay(dayDate);
    occs.forEach((o) => {
      if (o.data?.diaInteiro) return;
      if (diffDays(o.start, o.end) === 0 && sameDay(o.start, dayDate)) {
        out.push(o);
      } else if (isOvernightTimed(o)) {
        if (sameDay(o.start, dayDate)) {
          out.push(Object.assign({}, o, { end: dayEnd, _segPart: 'start' }));
        } else if (sameDay(o.end, dayDate) && (o.end.getHours() > 0 || o.end.getMinutes() > 0)) {
          out.push(Object.assign({}, o, { start: dayStart, _segPart: 'end' }));
        }
      }
    });
    return out;
  }

  /* --------------------------------------------------------------------------
     1. INICIALIZAÇÃO & NAVEGAÇÃO SPA
     -------------------------------------------------------------------------- */
  function init() {
    createWorkspaceDOM();
    bindSidebarNavigation();
    bindKeyboardShortcuts();
    setupRouting();
    setupAppIntegration();
    setupReminders();
    handleResponsiveCollapse();

    window.addEventListener('resize', core.debounce(handleResponsiveCollapse, 180));

    core.on(() => {
      updateSidebarCounter();
      if (uiState.active) render();
    });

    updateSidebarCounter();
  }

  function handleResponsiveCollapse() {
    if (window.innerWidth < 1180) {
      if (!uiState.colLeftCollapsed) uiState.colLeftCollapsed = true;
    }
    if (window.innerWidth < 1560) {
      if (!uiState.colRightCollapsed) uiState.colRightCollapsed = true;
    }
    updateDrawerClasses();
    updateSegmentedIndicator();
  }

  function updateDrawerClasses() {
    const left = document.getElementById('ag-col-left');
    const right = document.getElementById('ag-col-right');
    const body = document.getElementById('ag-body');
    if (left) left.classList.toggle('is-collapsed', uiState.colLeftCollapsed);
    if (right) right.classList.toggle('is-collapsed', uiState.colRightCollapsed);
    if (body) {
      const leftDrawer = window.innerWidth <= 1180 && !uiState.colLeftCollapsed;
      const rightDrawer = window.innerWidth <= 1480 && !uiState.colRightCollapsed;
      body.classList.toggle('has-open-drawer', leftDrawer || rightDrawer);
    }
  }

  function createWorkspaceDOM() {
    let ws = document.getElementById('agenda-workspace');
    if (!ws) {
      ws = document.createElement('section');
      ws.id = 'agenda-workspace';
      ws.className = 'agenda-workspace';
      ws.setAttribute('role', 'region');
      ws.setAttribute('aria-label', 'Agenda e compromissos');
      const appInterface = document.getElementById('app-interface');
      (appInterface || document.body).appendChild(ws);
    }
    syncWorkspaceThemeClasses();
  }

  function syncWorkspaceThemeClasses() {
    const ws = document.getElementById('agenda-workspace');
    if (!ws) return;
    ws.classList.toggle('ag-theme-light', uiState.theme === 'light');
    ws.classList.toggle('ag-density-compact', uiState.density === 'compact');
  }

  function open(options = {}) {
    if (window.LmeStudio && typeof window.LmeStudio.isActive === 'function' && window.LmeStudio.isActive()) {
      window.LmeStudio.exitMode({ silent: true, keepPreviewUntilReplaced: true });
    }
    if (window.PrescriptRT && typeof window.PrescriptRT.close === 'function') {
      window.PrescriptRT.close();
    }
    if (window.PrescriptManual && typeof window.PrescriptManual.close === 'function') {
      window.PrescriptManual.close();
    }
    uiState.active = true;
    document.body.classList.add('agenda-mode-active');

    if (window.PrescriptSidebar?.setActiveItem) {
      window.PrescriptSidebar.setActiveItem('nav-item-agenda');
    } else {
      document.querySelectorAll('.sidebar-nav-item').forEach(el => el.classList.remove('active'));
      document.getElementById('nav-item-agenda')?.classList.add('active');
    }

    if (options.date) uiState.currentDate = new Date(options.date);
    if (options.view) uiState.view = options.view;

    if (window.location.hash !== '#/agenda') {
      window.history.pushState({ view: 'agenda' }, 'Agenda · Prescript', '#/agenda');
    }

    syncWorkspaceThemeClasses();
    render();
    setTimeout(() => scrollToCurrentTime(), 80);
    checkDailyBriefing();

    if (options.patient) {
      setTimeout(() => openQuickCreate({ patient: options.patient }), 160);
    }
  }

  function close() {
    uiState.active = false;
    closeAllModals();
    closeContextMenu();
    document.body.classList.remove('agenda-mode-active');
    document.getElementById('nav-item-agenda')?.classList.remove('active');
  }

  function bindSidebarNavigation() {
    const navAgenda = document.getElementById('nav-item-agenda');
    if (navAgenda) {
      navAgenda.onclick = (e) => {
        if (e) e.preventDefault();
        if (uiState.active) switchToPrescription();
        else open();
      };
    }

    const navPresc = document.getElementById('nav-item-prescription');
    if (navPresc) {
      const orig = navPresc.onclick;
      navPresc.onclick = (e) => {
        if (uiState.active) close();
        if (window.location.hash === '#/agenda') window.history.pushState(null, '', '#/');
        if (orig) orig.call(navPresc, e);
      };
    }

    const navPatients = document.getElementById('nav-item-patients');
    if (navPatients) {
      const orig = navPatients.onclick;
      navPatients.onclick = (e) => {
        if (uiState.active) close();
        if (orig) orig.call(navPatients, e);
      };
    }
  }

  function switchToPrescription(patientName) {
    close();
    if (window.location.hash === '#/agenda') window.history.pushState(null, '', '#/');
    if (window.App && typeof window.App.focusPrescription === 'function') {
      window.App.focusPrescription();
    }
    if (patientName) {
      const patInput = document.getElementById('patient-name');
      if (patInput) {
        patInput.value = patientName;
        patInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }

  function setupRouting() {
    window.addEventListener('popstate', () => {
      const hash = window.location.hash;
      if (hash === '#/agenda') open();
      else if (uiState.active) {
        close();
        if (window.ProntuarioPanel && hash.includes('prontuario')) window.ProntuarioPanel.open();
        else switchToPrescription();
      }
    });
    if (window.location.hash === '#/agenda') setTimeout(() => open(), 450);
  }

  function updateSidebarCounter() {
    const counterEl = document.getElementById('agenda-sidebar-counter');
    if (!counterEl) return;
    const res = hojeResumo();
    if (res.pendentes > 0) {
      counterEl.textContent = String(res.pendentes);
      counterEl.classList.remove('hidden');
    } else {
      counterEl.classList.add('hidden');
    }
  }

  /* --------------------------------------------------------------------------
     2. RENDERIZAÇÃO PRINCIPAL (PRESERVA FOCO NA BUSCA E SCROLL)
     -------------------------------------------------------------------------- */
  function render() {
    const ws = document.getElementById('agenda-workspace');
    if (!ws) return;
    syncWorkspaceThemeClasses();

    const searchFocused = document.activeElement && document.activeElement.id === 'ag-search-input';
    const searchSelStart = searchFocused ? document.activeElement.selectionStart : null;
    const prevScrollTop = document.getElementById('ag-timeline-scroll')?.scrollTop;

    ws.innerHTML = `
      ${renderHeader()}
      <div class="ag-body" id="ag-body">
        <div class="ag-drawer-backdrop" id="ag-drawer-backdrop"></div>
        ${renderLeftColumn()}
        ${renderCenterColumn()}
        ${renderRightColumn()}
      </div>
    `;

    updateDrawerClasses();
    bindHeaderEvents();
    bindLeftColEvents();
    bindCenterColEvents();
    bindRightColEvents();
    renderSelectionBar();

    if (searchFocused) {
      const inp = document.getElementById('ag-search-input');
      if (inp) {
        inp.focus();
        if (searchSelStart != null) inp.setSelectionRange(searchSelStart, searchSelStart);
      }
    }
    if (prevScrollTop != null) {
      const sc = document.getElementById('ag-timeline-scroll');
      if (sc) sc.scrollTop = prevScrollTop;
    }
  }

  function capFirst(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }

  function renderHeader() {
    const cur = uiState.currentDate;
    let label = '';
    if (uiState.view === 'dia') {
      label = `${cur.getDate()} ${MESES_CURTOS[cur.getMonth()]} ${cur.getFullYear()}`;
    } else if (uiState.view === 'semana') {
      const ws = startOfWeek(cur, config().semanaComeca);
      const we = addDays(ws, 6);
      label = ws.getMonth() === we.getMonth()
        ? `${ws.getDate()}–${we.getDate()} ${MESES_CURTOS[we.getMonth()]} ${we.getFullYear()}`
        : `${ws.getDate()} ${MESES_CURTOS[ws.getMonth()]} – ${we.getDate()} ${MESES_CURTOS[we.getMonth()]} ${we.getFullYear()}`;
    } else if (uiState.view === 'mes') {
      label = `${capFirst(MESES[cur.getMonth()])} ${cur.getFullYear()}`;
    } else {
      label = `${capFirst(MESES[cur.getMonth()])} ${cur.getFullYear()}`;
    }

    const hasFilters = uiState.statusFilter !== 'all' || uiState.onlyFavorites || uiState.hiddenTypes.size > 0;
    const todayInfo = hojeResumo();
    const todayBadge = todayInfo.pendentes > 0 ? `<span class="ag-panel-badge">${todayInfo.pendentes}</span>` : '';

    return `
      <header class="ag-header" id="ag-header">
        <div class="ag-header-left">
          <button type="button" class="ag-btn-icon-glass ${!uiState.colLeftCollapsed ? 'is-active' : ''}" id="ag-btn-toggle-left" title="Alternar barra lateral esquerda" aria-label="Barra lateral esquerda">
            ${svg('panelL', 16)}
          </button>
          <div class="ag-period-nav" role="group" aria-label="Navegação de período">
            <button type="button" class="ag-btn-nav" id="ag-btn-prev" title="Período anterior (←)" aria-label="Anterior">
              ${svg('chevL', 15)}
            </button>
            <button type="button" class="ag-btn-today" id="ag-btn-today" title="Ir para hoje (T)">Hoje</button>
            <button type="button" class="ag-btn-nav" id="ag-btn-next" title="Próximo período (→)" aria-label="Próximo">
              ${svg('chevR', 15)}
            </button>
          </div>
          <button type="button" class="ag-period-picker-btn" id="ag-period-picker-btn" title="Escolher mês e ano">
            <span>${esc(label)}</span>
            ${svg('chevD', 14)}
          </button>
        </div>

        <div class="ag-segmented" id="ag-view-segmented" role="tablist" aria-label="Visão do calendário">
          <span class="ag-seg-indicator" id="ag-seg-indicator" aria-hidden="true"></span>
          <button type="button" class="ag-seg-btn ${uiState.view === 'dia' ? 'is-active' : ''}" data-view="dia" role="tab" aria-selected="${uiState.view === 'dia'}">Dia</button>
          <button type="button" class="ag-seg-btn ${uiState.view === 'semana' ? 'is-active' : ''}" data-view="semana" role="tab" aria-selected="${uiState.view === 'semana'}">Semana</button>
          <button type="button" class="ag-seg-btn ${uiState.view === 'mes' ? 'is-active' : ''}" data-view="mes" role="tab" aria-selected="${uiState.view === 'mes'}">Mês</button>
          <button type="button" class="ag-seg-btn ${uiState.view === 'lista' ? 'is-active' : ''}" data-view="lista" role="tab" aria-selected="${uiState.view === 'lista'}">Lista</button>
        </div>

        <div class="ag-header-right">
          <div class="ag-search-box">
            <span class="ag-search-icon" aria-hidden="true">${svg('search', 14)}</span>
            <input type="text" class="ag-search-input" id="ag-search-input" placeholder="Buscar…" value="${esc(uiState.searchQuery)}" aria-label="Buscar eventos">
            ${uiState.searchQuery ? `<button type="button" class="ag-search-clear" id="ag-search-clear" title="Limpar busca" aria-label="Limpar busca">${svg('x', 12)}</button>` : ''}
          </div>
          <button type="button" class="ag-btn-icon-glass ${hasFilters ? 'is-active' : ''}" id="ag-btn-filters" title="Filtros avançados" aria-label="Filtros">
            ${svg('filter', 15)}
            ${hasFilters ? '<span class="ag-filter-dot"></span>' : ''}
          </button>
          <button type="button" class="ag-btn-icon-glass" id="ag-btn-tools" title="Ferramentas (Tema, Densidade, ICS, PDF, Atalhos)" aria-label="Ferramentas">
            ${svg('sliders', 15)}
          </button>
          <button type="button" class="ag-btn-icon-glass ag-btn-today-panel ${!uiState.colRightCollapsed ? 'is-active' : ''}" id="ag-btn-toggle-right" title="Painel Hoje${todayInfo.pendentes ? ` (${todayInfo.pendentes} hoje)` : ''}" aria-label="Painel Hoje">
            ${svg('panelR', 16)}
            ${todayBadge}
          </button>
          <button type="button" class="ag-btn-cta" id="ag-btn-new-event" title="Novo evento (N)">
            ${svg('plus', 15)}
            <span>Novo evento</span>
          </button>
        </div>
      </header>
    `;
  }

  /* --------------------------------------------------------------------------
     COLUNA ESQUERDA: MINI CALENDÁRIO + MEUS CALENDÁRIOS + MODELOS + PENDÊNCIAS
     -------------------------------------------------------------------------- */
  function renderLeftColumn() {
    const isCol = uiState.colLeftCollapsed ? 'is-collapsed' : '';
    const cur = uiState.currentDate;
    const monthStart = startOfMonth(cur);
    const monthEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0, 23, 59, 59);
    const counts = countEventsByType(monthStart, monthEnd);
    const pends = pendencias();
    const favs = favoritos();

    return `
      <aside class="ag-col-left ${isCol}" id="ag-col-left" aria-label="Navegação e filtros da agenda">
        <div class="ag-mini-cal" id="ag-mini-cal">
          ${renderMiniCalendar()}
        </div>

        <div class="ag-left-section">
          <div class="ag-left-section-title">
            <span>Meus calendários</span>
            <button type="button" class="ag-mini-action-btn" id="ag-btn-add-calendar" title="Criar novo calendário" aria-label="Criar novo calendário">
              ${svg('plus', 13)}
            </button>
          </div>
          <div class="ag-type-filter-list" role="group" aria-label="Filtrar calendários">
            ${tipos().map(t => {
              const hidden = uiState.hiddenTypes.has(t.id);
              const count = counts[t.id] || 0;
              return `
                <button type="button" class="ag-type-filter-item ${hidden ? 'is-hidden' : ''}" data-type-id="${t.id}" aria-pressed="${!hidden}">
                  <span class="ag-type-checkbox" style="--cal-color:${t.cor};">${svg('check', 9)}</span>
                  <span class="ag-type-name">${esc(t.nome)}</span>
                  ${count > 0 ? `<span class="ag-type-count">${count}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="ag-left-section">
          <div class="ag-left-section-title">
            <span>Modelos e favoritos</span>
          </div>
          <div class="ag-template-list">
            ${modelos().slice(0, 5).map(m => `
              <button type="button" class="ag-template-chip" data-template-id="${m.id}" title="Aplicar modelo ${esc(m.nome)}">
                <span class="ag-color-dot" style="background:${getTipo(m.tipo).cor};"></span>
                <span>${esc(m.nome)}</span>
              </button>
            `).join('')}
            ${favs.slice(0, 3).map(f => `
              <button type="button" class="ag-template-chip" data-fav-id="${f.id}" title="Abrir favorito">
                ${svg('star', 11)}
                <span>${esc(f.titulo || getTipo(f.tipo).nome)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="ag-left-section">
          <div class="ag-left-section-title">
            <span>Pendências (${pends.length})</span>
            <button type="button" class="ag-mini-action-btn" id="ag-btn-add-pendencia" title="Adicionar pendência sem data" aria-label="Adicionar pendência">
              ${svg('plus', 13)}
            </button>
          </div>
          <div class="ag-pendencias-list" id="ag-pendencias-container">
            ${renderPendencias(pends)}
          </div>
        </div>
      </aside>
    `;
  }

  function renderMiniCalendar() {
    const cur = uiState.currentDate;
    const y = cur.getFullYear(), m = cur.getMonth();
    const firstDay = new Date(y, m, 1);
    const startCal = startOfWeek(firstDay, config().semanaComeca);
    const endCal = addDays(startCal, 41);

    // Pré-computa contagem de eventos por dia uma única vez (performance!)
    const monthOccs = occurrences(startOfDay(startCal), endOfDay(endCal));
    const countByDay = {};
    monthOccs.forEach(o => {
      const s = startOfDay(o.start), e = startOfDay(o.end);
      for (let d = new Date(s); d <= e; d = addDays(d, 1)) {
        const k = ymd(d);
        countByDay[k] = (countByDay[k] || 0) + 1;
      }
    });

    const weekdays = Array.from({ length: 7 }, (_, i) => DIAS_CURTOS[(i + config().semanaComeca) % 7]);
    const today = new Date();
    let daysHtml = '';

    for (let i = 0; i < 42; i++) {
      const d = addDays(startCal, i);
      const k = ymd(d);
      const isOther = d.getMonth() !== m ? 'is-other-month' : '';
      const isTod = sameDay(d, today) ? 'is-today' : '';
      const isSel = sameDay(d, cur) || uiState.selectedDays.has(k) ? 'is-selected' : '';
      const cnt = countByDay[k] || 0;
      const dots = Math.min(3, cnt);

      daysHtml += `
        <button type="button" class="ag-mini-day ${isOther} ${isTod} ${isSel}" data-date="${k}" title="${fmtDataLonga(d)}${cnt ? ` · ${cnt} evento(s)` : ''}">
          <span>${d.getDate()}</span>
          ${dots > 0 ? `<span class="ag-mini-dots">${'<span class="ag-mini-dot"></span>'.repeat(dots)}</span>` : ''}
        </button>
      `;
    }

    return `
      <div class="ag-mini-header">
        <button type="button" class="ag-mini-title-btn" id="ag-mini-title-btn" title="Escolher mês/ano">
          <span>${MESES[m]} ${y}</span>
          ${svg('chevD', 11)}
        </button>
        <div class="ag-mini-nav">
          <button type="button" class="ag-btn-nav" id="ag-mini-prev" aria-label="Mês anterior">${svg('chevL', 12)}</button>
          <button type="button" class="ag-btn-nav" id="ag-mini-next" aria-label="Próximo mês">${svg('chevR', 12)}</button>
        </div>
      </div>
      <div class="ag-mini-grid" role="grid" aria-label="Mini calendário">
        ${weekdays.map(w => `<div class="ag-mini-weekday">${w[0]}</div>`).join('')}
        ${daysHtml}
      </div>
    `;
  }

  function renderPendencias(pends) {
    if (!pends.length) {
      return `
        <div class="ag-empty-state">
          <div class="ag-empty-illus">${svg('inbox', 18)}</div>
          <p class="ag-empty-title">Tudo em dia</p>
          <p class="ag-empty-desc">Arraste tarefas sem data para o calendário quando quiser agendá-las.</p>
          <button type="button" class="ag-btn-today" id="ag-empty-add-pend" style="border:1px solid var(--ag-border-default); margin-top:2px;">
            ${svg('plus', 12)} Nova pendência
          </button>
        </div>
      `;
    }
    return pends.map(p => `
      <div class="ag-pendencia-item" draggable="true" data-event-id="${p.id}" style="border-left-color:${corDe(p)};" title="Arraste para um dia no calendário ou clique para editar">
        <span class="ag-pendencia-title">${esc(p.titulo || getTipo(p.tipo).nome)}</span>
        <span class="ag-pendencia-meta">${esc(p.pacienteNome || getTipo(p.tipo).nome)}</span>
      </div>
    `).join('');
  }

  /* --------------------------------------------------------------------------
     COLUNA CENTRAL: SEMANA, DIA, MÊS (MULTI-DIA + SELEÇÃO), LISTA
     -------------------------------------------------------------------------- */
  function renderCenterColumn() {
    return `
      <main class="ag-col-center" id="ag-col-center" role="main">
        ${uiState.view === 'semana' ? renderWeekView() :
          uiState.view === 'dia' ? renderDayView() :
          uiState.view === 'mes' ? renderMonthView() : renderListView()}
      </main>
    `;
  }

  function renderWeekView() {
    const cur = uiState.currentDate;
    const ws = startOfWeek(cur, config().semanaComeca);
    const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const today = new Date();
    const hStart = config().horaInicio || 6;
    const hEnd = config().horaFim || 20;
    const totalHours = hEnd - hStart;
    const hourH = getHourHeight();

    const allOccs = occurrences(startOfDay(ws), endOfDay(addDays(ws, 6)), filterMatch);
    const hasAllDay = allOccs.some(isBannerAllDayOrMulti);

    return `
      <div class="ag-week-header">
        <div class="ag-time-gutter-header" title="${esc(core.TZ || '')}">${esc(getTimezoneLabel())}</div>
        <div class="ag-week-cols-header">
          ${days.map(d => {
            const isTod = sameDay(d, today) ? 'is-today' : '';
            const isWk = (d.getDay() === 0 || d.getDay() === 6) ? 'is-weekend' : '';
            return `
              <div class="ag-day-col-header ${isTod} ${isWk}" data-date="${ymd(d)}" title="Clique para abrir o dia">
                <div class="ag-day-name">${DIAS_CURTOS[d.getDay()]}</div>
                <div class="ag-day-number">${d.getDate()}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      ${hasAllDay ? `
        <div class="ag-allday-row">
          <div class="ag-allday-label">Dia todo</div>
          <div class="ag-allday-cols">
            ${days.map(d => {
              const adOccs = allOccs.filter(o => isBannerAllDayOrMulti(o) && startOfDay(o.start) <= startOfDay(d) && startOfDay(o.end) >= startOfDay(d));
              return `
                <div class="ag-allday-cell" data-date="${ymd(d)}">
                  ${adOccs.map(o => `
                    <div class="ag-month-event-chip is-${esc(o.data.status)} ${uiState.selectedEventIds.has(o.id) ? 'is-event-selected' : ''}" style="--ev-color:${safeColor(corDe(o.data))};" data-occ-key="${esc(o.key)}" data-event-id="${esc(o.id)}">
                      <span class="ag-chip-title">${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}</span>
                    </div>
                  `).join('')}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="ag-timeline-scroll" id="ag-timeline-scroll">
        <div class="ag-time-axis">
          ${Array.from({ length: totalHours }, (_, i) => `<div class="ag-time-slot-label">${String(hStart + i).padStart(2, '0')}:00</div>`).join('')}
        </div>

        <div class="ag-grid-days" role="grid" aria-label="Grade semanal">
          ${days.map(d => {
            const k = ymd(d);
            const isTod = sameDay(d, today) ? 'is-today' : '';
            const isWk = (d.getDay() === 0 || d.getDay() === 6) ? 'is-weekend' : '';
            const dayOccs = getTimedSegmentsForDay(allOccs, d);

            return `
              <div class="ag-grid-day-col ${isTod} ${isWk}" data-date="${k}" id="ag-col-${k}" style="height:${totalHours * hourH}px;" role="gridcell">
                ${Array.from({ length: totalHours }, (_, i) => `
                  <div class="ag-grid-hour-line" style="top:${i * hourH}px;"></div>
                  <div class="ag-grid-half-line" style="top:${i * hourH + hourH / 2}px;"></div>
                `).join('')}
                ${sameDay(d, today) ? renderNowLine(hStart, hourH) : ''}
                ${renderEventBlocks(dayOccs, hStart, hourH)}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderDayView() {
    const cur = uiState.currentDate;
    const today = new Date();
    const isTod = sameDay(cur, today) ? 'is-today' : '';
    const hStart = config().horaInicio || 6;
    const hEnd = config().horaFim || 20;
    const totalHours = hEnd - hStart;
    const hourH = getHourHeight();
    const allDayOccs = occurrences(startOfDay(cur), endOfDay(cur), filterMatch);
    const timedOccs = getTimedSegmentsForDay(allDayOccs, cur);
    const bannerOccs = allDayOccs.filter(isBannerAllDayOrMulti);

    return `
      <div class="ag-week-header">
        <div class="ag-time-gutter-header" title="${esc(core.TZ || '')}">${esc(getTimezoneLabel())}</div>
        <div class="ag-week-cols-header">
          <div class="ag-day-col-header ${isTod}" data-date="${ymd(cur)}" style="text-align:left; padding:10px 16px;">
            <span class="ag-day-name" style="font-size:13px;">${fmtDataLonga(cur)}</span>
          </div>
        </div>
      </div>

      ${bannerOccs.length ? `
        <div class="ag-allday-row">
          <div class="ag-allday-label">Dia todo</div>
          <div class="ag-allday-cols">
            <div class="ag-allday-cell" data-date="${ymd(cur)}">
              ${bannerOccs.map(o => `
                <div class="ag-month-event-chip is-${esc(o.data.status)} ${uiState.selectedEventIds.has(o.id) ? 'is-event-selected' : ''}" style="--ev-color:${safeColor(corDe(o.data))};" data-occ-key="${esc(o.key)}" data-event-id="${esc(o.id)}">
                  <span class="ag-chip-title">${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      ` : ''}

      <div class="ag-timeline-scroll" id="ag-timeline-scroll">
        <div class="ag-time-axis">
          ${Array.from({ length: totalHours }, (_, i) => `<div class="ag-time-slot-label">${String(hStart + i).padStart(2, '0')}:00</div>`).join('')}
        </div>
        <div class="ag-grid-days" role="grid" aria-label="Grade diária">
          <div class="ag-grid-day-col ${isTod}" data-date="${ymd(cur)}" id="ag-col-${ymd(cur)}" style="height:${totalHours * hourH}px;" role="gridcell">
            ${Array.from({ length: totalHours }, (_, i) => `
              <div class="ag-grid-hour-line" style="top:${i * hourH}px;"></div>
              <div class="ag-grid-half-line" style="top:${i * hourH + hourH / 2}px;"></div>
            `).join('')}
            ${sameDay(cur, today) ? renderNowLine(hStart, hourH) : ''}
            ${renderEventBlocks(timedOccs, hStart, hourH)}
          </div>
        </div>
      </div>
    `;
  }

  /* VISÃO MÊS: barras contínuas multi-dia + até 3 eventos/célula + "+N mais" */
  function renderMonthView() {
    const cur = uiState.currentDate;
    const y = cur.getFullYear(), m = cur.getMonth();
    const firstDay = new Date(y, m, 1);
    const startCal = startOfWeek(firstDay, config().semanaComeca);
    const endCal = addDays(startCal, 41);
    const today = new Date();
    const maxPerCell = core.AJUSTES.MAX_EVENTOS_POR_CELULA_MES || 3;

    // Busca todas as ocorrências do grid inteiro em uma só chamada (performance!)
    const allOccs = occurrences(startOfDay(startCal), endOfDay(endCal), filterMatch);

    // Datas de saúde (opcional)
    const healthMap = {};
    if (uiState.showHealthDates) {
      datasSaude(y).forEach(h => { healthMap[h.data] = h.nome; });
    }

    const weekdays = Array.from({ length: 7 }, (_, i) => {
      const idx = (i + config().semanaComeca) % 7;
      return { name: DIAS_CURTOS[idx], isWk: idx === 0 || idx === 6 };
    });

    let weeksHtml = '';
    for (let w = 0; w < 6; w++) {
      const weekStart = addDays(startCal, w * 7);
      const weekEnd = addDays(weekStart, 6);
      const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

      // Separa eventos multi-dia ou dia inteiro que atravessam esta semana
      const weekMulti = allOccs.filter(o => {
        const isMulti = o.data.diaInteiro || diffDays(o.start, o.end) >= 1;
        if (!isMulti) return false;
        return startOfDay(o.start) <= endOfDay(weekEnd) && startOfDay(o.end) >= startOfDay(weekStart);
      });

      // Aloca trilhas (lanes) sem colisão para as barras multi-dia nesta semana
      const lanes = []; // cada lane é array de { colStart, colEnd, occ, contL, contR }
      const laneOccupiedByDay = Array(7).fill(0);

      weekMulti.forEach(o => {
        const sDay = startOfDay(o.start);
        const eDay = startOfDay(o.end);
        const contL = sDay < weekStart;
        const contR = eDay > weekEnd;
        const colStart = contL ? 0 : Math.max(0, diffDays(weekStart, sDay));
        const colEnd = contR ? 6 : Math.min(6, diffDays(weekStart, eDay));

        let placedLane = -1;
        for (let li = 0; li < lanes.length; li++) {
          const conflict = lanes[li].some(seg => !(colEnd < seg.colStart || colStart > seg.colEnd));
          if (!conflict) { placedLane = li; break; }
        }
        if (placedLane === -1) {
          placedLane = lanes.length;
          lanes.push([]);
        }
        if (placedLane < maxPerCell) {
          lanes[placedLane].push({ colStart, colEnd, occ: o, contL, contR });
          for (let c = colStart; c <= colEnd; c++) {
            laneOccupiedByDay[c] = Math.max(laneOccupiedByDay[c], placedLane + 1);
          }
        }
      });

      const visibleLanes = lanes.slice(0, maxPerCell);
      let barsHtml = '';
      visibleLanes.forEach((lane, laneIdx) => {
        lane.forEach(seg => {
          const o = seg.occ;
          const span = seg.colEnd - seg.colStart + 1;
          const selCls = uiState.selectedEventIds.has(o.id) ? 'is-event-selected' : '';
          barsHtml += `
            <div class="ag-multiday-bar is-${esc(o.data.status)} ${seg.contL ? 'is-cont-left' : ''} ${seg.contR ? 'is-cont-right' : ''} ${selCls}"
                 style="grid-column:${seg.colStart + 1} / span ${span}; grid-row:${laneIdx + 1}; --ev-color:${safeColor(corDe(o.data))};"
                 draggable="true"
                 data-occ-key="${esc(o.key)}"
                 data-event-id="${esc(o.id)}"
                 title="${esc(o.data.titulo || getTipo(o.data.tipo).nome)}">
              ${!seg.contL ? '<span class="ag-bar-resize-l" data-resize="start" title="Arraste para alterar início"></span>' : ''}
              <span class="ag-multiday-bar-title">${!seg.contL && !o.data.diaInteiro ? `${hm(o.start)} ` : ''}${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}</span>
              ${!seg.contR ? '<span class="ag-bar-resize-r" data-resize="end" title="Arraste para alterar término"></span>' : ''}
            </div>
          `;
        });
      });

      let cellsHtml = '';
      weekDays.forEach((d, dayIdx) => {
        const k = ymd(d);
        const isOther = d.getMonth() !== m ? 'is-other-month' : '';
        const isTod = sameDay(d, today) ? 'is-today' : '';
        const isWk = (d.getDay() === 0 || d.getDay() === 6) ? 'is-weekend' : '';
        const selClasses = getDaySelectionClasses(k);

        // Eventos simples (1 dia com horário) neste dia
        const singleOccs = allOccs.filter(o => !o.data.diaInteiro && diffDays(o.start, o.end) === 0 && sameDay(o.start, d));
        // Multi-dia que ficaram além do limite maxPerCell também contam para "+N mais"
        const allDayMultiCount = weekMulti.filter(o => startOfDay(o.start) <= d && startOfDay(o.end) >= d).length;
        const usedLanes = laneOccupiedByDay[dayIdx];
        const hiddenMulti = Math.max(0, allDayMultiCount - usedLanes);
        const availSlots = Math.max(0, maxPerCell - usedLanes);
        const shownSingles = singleOccs.slice(0, availSlots);
        const restCount = (singleOccs.length - shownSingles.length) + hiddenMulti;
        const spacerPx = usedLanes * 22;

        cellsHtml += `
          <div class="ag-month-cell ${isOther} ${isTod} ${isWk} ${selClasses}"
               data-date="${k}"
               role="gridcell"
               tabindex="0"
               aria-label="${fmtDataLonga(d)}">
            <div class="ag-month-cell-top">
              ${healthMap[k] ? `<span class="ag-month-health-tag" title="${esc(healthMap[k])}">${esc(healthMap[k])}</span>` : '<span></span>'}
              <span class="ag-month-day-number">${d.getDate()}</span>
            </div>
            <div class="ag-month-events-stack" style="margin-top:${spacerPx}px;">
              ${shownSingles.map(o => `
                <div class="ag-month-event-chip is-${esc(o.data.status)} ${uiState.selectedEventIds.has(o.id) ? 'is-event-selected' : ''}"
                     style="--ev-color:${safeColor(corDe(o.data))};"
                     draggable="true"
                     data-occ-key="${esc(o.key)}"
                     data-event-id="${esc(o.id)}"
                     title="${hm(o.start)} ${esc(o.data.titulo || getTipo(o.data.tipo).nome)}">
                  <span class="ag-chip-time">${hm(o.start)}</span>
                  <span class="ag-chip-title">${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}</span>
                </div>
              `).join('')}
              ${restCount > 0 ? `<button type="button" class="ag-month-more-btn" data-more-date="${k}">+${restCount} mais</button>` : ''}
            </div>
          </div>
        `;
      });

      weeksHtml += `
        <div class="ag-month-week" role="row">
          ${cellsHtml}
          ${barsHtml ? `<div class="ag-month-multiday-layer">${barsHtml}</div>` : ''}
        </div>
      `;
    }

    return `
      <div class="ag-month-grid" id="ag-month-grid" role="grid" aria-label="Calendário mensal">
        <div class="ag-month-header-row" role="row">
          ${weekdays.map(w => `<div class="ag-month-header-cell ${w.isWk ? 'is-weekend' : ''}" role="columnheader">${w.name}</div>`).join('')}
        </div>
        <div class="ag-month-weeks">
          ${weeksHtml}
        </div>
      </div>
    `;
  }

  function getDaySelectionClasses(dateStr) {
    if (!uiState.selectedDays.has(dateStr)) return '';
    const prev = ymd(addDays(parseYmd(dateStr), -1));
    const next = ymd(addDays(parseYmd(dateStr), 1));
    const hasPrev = uiState.selectedDays.has(prev);
    const hasNext = uiState.selectedDays.has(next);
    if (!hasPrev && !hasNext) return 'is-day-selected is-range-single';
    if (!hasPrev && hasNext) return 'is-day-selected is-range-start';
    if (hasPrev && !hasNext) return 'is-day-selected is-range-end';
    return 'is-day-selected';
  }

  /* VISÃO LISTA (com barra de período, status, ordenação e estado vazio rico) */
  function renderListView() {
    const cur = uiState.currentDate;
    let start, end;
    if (uiState.listPeriod === '7d') { start = startOfDay(cur); end = endOfDay(addDays(cur, 7)); }
    else if (uiState.listPeriod === '30d') { start = startOfDay(cur); end = endOfDay(addDays(cur, 30)); }
    else if (uiState.listPeriod === 'month') { start = startOfMonth(cur); end = new Date(cur.getFullYear(), cur.getMonth() + 1, 0, 23, 59, 59); }
    else { start = addDays(startOfDay(cur), -60); end = addDays(endOfDay(cur), 180); }

    let occs = occurrences(start, end, filterMatch);
    if (uiState.listSort === 'date_desc') occs.sort((a, b) => b.start - a.start);
    else if (uiState.listSort === 'type') occs.sort((a, b) => a.data.tipo.localeCompare(b.data.tipo) || a.start - b.start);

    const toolbar = `
      <div class="ag-list-toolbar">
        <div class="ag-list-filters">
          <div id="ag-list-period-slot"></div>
          <div id="ag-list-status-slot"></div>
          <div id="ag-list-sort-slot"></div>
        </div>
        <span style="font-size:12px; color:var(--ag-text-muted);">${occs.length} compromisso(s)</span>
      </div>
    `;

    if (!occs.length) {
      return `
        ${toolbar}
        <div class="ag-list-view">
          <div class="ag-empty-state is-large">
            <div class="ag-empty-illus">${svg('calendar', 22)}</div>
            <p class="ag-empty-title">Nenhum compromisso neste período</p>
            <p class="ag-empty-desc">Ajuste os filtros ou crie um novo evento para organizar sua agenda clínica.</p>
            <button type="button" class="ag-btn-cta" id="ag-empty-list-new" style="margin-top:6px;">
              ${svg('plus', 14)} Criar evento
            </button>
          </div>
        </div>
      `;
    }

    // T07.13: quando ordenado por tipo, agrupa por tipo (em vez de embaralhar cabeçalhos de data); em agrupamento por data, ancora multi-dia dentro do período
    const groups = new Map();
    const isGroupedByType = uiState.listSort === 'type';
    const periodStartYmd = ymd(start);
    occs.forEach(o => {
      let k;
      if (isGroupedByType) {
        k = getTipo(o.data.tipo).nome;
      } else {
        const rawStartYmd = ymd(o.start);
        k = (rawStartYmd < periodStartYmd && o.end >= start) ? periodStartYmd : rawStartYmd;
      }
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(o);
    });

    let rowsHtml = '';
    groups.forEach((groupOccs, groupKey) => {
      const headerTitle = isGroupedByType ? esc(groupKey) : esc(capFirst(fmtDataLonga(parseYmd(groupKey))));
      rowsHtml += `
        <div class="ag-list-group">
          <div class="ag-list-date-header">
            <span>${headerTitle}</span>
            <span style="font-size:11px; opacity:0.75;">${groupOccs.length} ${groupOccs.length === 1 ? 'item' : 'itens'}</span>
          </div>
          ${groupOccs.map(o => {
            const st = core.STATUS.find(s => s.id === o.data.status) || core.STATUS[0];
            const durText = fmtDuration(o.start, o.end, o.data.diaInteiro);
            const startedBefore = !isGroupedByType && ymd(o.start) < periodStartYmd;
            const timeLabel = isGroupedByType
              ? `${fmt(o.start, { day: '2-digit', month: '2-digit' })} ${o.data.diaInteiro ? 'Dia' : hm(o.start)}`
              : (startedBefore
                ? `Desde ${fmt(o.start, { day: '2-digit', month: '2-digit' })}`
                : (o.data.diaInteiro ? 'Dia inteiro' : `${hm(o.start)}–${hm(o.end)}`));
            return `
              <div class="ag-list-row is-${esc(o.data.status)} ${uiState.selectedEventIds.has(o.id) ? 'is-event-selected' : ''}"
                   data-occ-key="${esc(o.key)}"
                   data-event-id="${esc(o.id)}"
                   style="--ev-color:${safeColor(corDe(o.data))};">
                <span class="ag-list-time">${esc(timeLabel)}</span>
                <div class="ag-list-title-group">
                  <span class="ag-list-title">
                    ${o.data.favorito ? svg('star', 12) : ''}
                    ${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}
                  </span>
                  <div class="ag-list-meta">
                    <span>${esc(getTipo(o.data.tipo).nome)}</span>
                    <span class="ag-meta-sep" aria-hidden="true">·</span>
                    <span>${esc(durText)}</span>
                    ${o.data.pacienteNome ? `<span class="ag-meta-sep" aria-hidden="true">·</span><span><strong>${highlightText(o.data.pacienteNome)}</strong></span>` : ''}
                    ${o.data.local || o.data.endereco ? `<span class="ag-meta-sep" aria-hidden="true">·</span><span>${esc(o.data.local || o.data.endereco)}</span>` : ''}
                  </div>
                </div>
                <span class="ag-status-pill" style="--st-color:${safeColor(st.cor || '#7cc8ff')};">
                  <span class="ag-status-dot" aria-hidden="true"></span>
                  <span>${esc(st.nome)}</span>
                </span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    });

    return `${toolbar}<div class="ag-list-view">${rowsHtml}</div>`;
  }

  function renderEventBlocks(dayOccs, hStart, hourH) {
    if (!dayOccs.length) return '';
    const cols = calculateOverlapColumns(dayOccs);
    return dayOccs.map(o => {
      const sMin = o.start.getHours() * 60 + o.start.getMinutes();
      const eMin = o.end.getHours() * 60 + o.end.getMinutes();
      const top = ((sMin - hStart * 60) / 60) * hourH;
      const height = Math.max(28, ((eMin - sMin) / 60) * hourH);
      const colInfo = cols.get(o.key) || { index: 0, total: 1 };
      const widthPct = 100 / colInfo.total;
      const leftPct = colInfo.index * widthPct;
      const atrasadoCls = isAtrasado(o) ? 'is-atrasado' : '';
      const selCls = uiState.selectedEventIds.has(o.id) ? 'is-event-selected' : '';
      const isCompactBlock = height < 42;

      return `
        <div class="ag-event-block ${isCompactBlock ? 'is-compact-block' : ''} ${atrasadoCls} is-${esc(o.data.status)} ${selCls}"
             id="ag-event-${esc(o.key)}"
             data-occ-key="${esc(o.key)}"
             data-event-id="${esc(o.id)}"
             style="top:${top}px; height:${height}px; left:${leftPct}%; width:calc(${widthPct}% - 4px); --ev-color:${safeColor(corDe(o.data))};"
             title="${esc(o.data.titulo || getTipo(o.data.tipo).nome)} · ${hm(o.start)}–${hm(o.end)}${o.data.pacienteNome ? ` · ${esc(o.data.pacienteNome)}` : ''}">
          <div class="ag-event-resize-handle-top" data-resize="top"></div>
          ${isCompactBlock ? `
            <div class="ag-event-compact-row">
              <span class="ag-event-title">${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}</span>
              <span class="ag-event-time">${hm(o.start)}</span>
            </div>
          ` : `
            <div class="ag-event-title">${highlightText(o.data.titulo || getTipo(o.data.tipo).nome)}</div>
            <div class="ag-event-time">${hm(o.start)} – ${hm(o.end)}</div>
            ${height >= 64 && o.data.pacienteNome ? `<span class="ag-event-patient-chip">${esc(o.data.pacienteNome)}</span>` : ''}
          `}
          <div class="ag-event-resize-handle" data-resize="bottom"></div>
        </div>
      `;
    }).join('');
  }

  function calculateOverlapColumns(occs) {
    const sorted = occs.slice().sort((a, b) => a.start - b.start || b.end - a.end);
    const cols = new Map();
    const active = [];
    sorted.forEach(o => {
      for (let i = active.length - 1; i >= 0; i--) {
        if (active[i].end <= o.start) active.splice(i, 1);
      }
      const used = new Set(active.map(a => cols.get(a.key).index));
      let idx = 0;
      while (used.has(idx)) idx++;
      cols.set(o.key, { index: idx, total: 1 });
      active.push(o);
      const maxC = Math.max(...active.map(a => cols.get(a.key).index)) + 1;
      active.forEach(a => { cols.get(a.key).total = Math.max(cols.get(a.key).total, maxC); });
    });
    return cols;
  }

  function renderNowLine(hStart, hourH) {
    const now = new Date();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const top = ((curMin - hStart * 60) / 60) * hourH;
    if (top < 0) return '';
    return `<div class="ag-now-line" style="top:${top}px;" id="ag-now-line"><span class="ag-now-dot"></span></div>`;
  }

  /* --------------------------------------------------------------------------
     COLUNA DIREITA ("HOJE")
     -------------------------------------------------------------------------- */
  function renderRightColumn() {
    const isCol = uiState.colRightCollapsed ? 'is-collapsed' : '';
    const prof = core.perfilAtual();
    const res = hojeResumo();
    const prox = res.proximo;
    const atrasadosList = atrasados();
    const pendsCount = pendencias().length;
    const hour = new Date().getHours();
    const saudacao = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
    const todayUpcoming = res.occs.filter(o => o.data.status !== 'cancelado').slice(0, 5);

    return `
      <aside class="ag-col-right ${isCol}" id="ag-col-right" aria-label="Resumo do dia">
        <div class="ag-greeting-card">
          <div>
            <div class="ag-greeting-title">${saudacao}, ${esc(prof.nome.split(' ')[0])}</div>
            <div class="ag-greeting-date">${fmtDataLonga(new Date())}</div>
          </div>
          <div class="ag-kpi-grid">
            <div class="ag-kpi-box">
              <span class="ag-kpi-val">${res.pendentes}</span>
              <span class="ag-kpi-lbl">Hoje</span>
            </div>
            <div class="ag-kpi-box">
              <span class="ag-kpi-val">${res.retornos}</span>
              <span class="ag-kpi-lbl">Retornos</span>
            </div>
            <div class="ag-kpi-box">
              <span class="ag-kpi-val">${pendsCount}</span>
              <span class="ag-kpi-lbl">Pendências</span>
            </div>
          </div>
        </div>

        ${prox ? `
          <div class="ag-hero-card">
            <div class="ag-hero-header">
              <span class="ag-hero-kicker">Próximo</span>
              <span class="ag-hero-countdown">${fmtRelativo(prox.start - new Date())}</span>
            </div>
            <span class="ag-hero-title">${esc(prox.data.titulo || getTipo(prox.data.tipo).nome)}</span>
            <div class="ag-hero-meta">
              <span>${hm(prox.start)} – ${hm(prox.end)} · ${esc(getTipo(prox.data.tipo).nome)}</span>
              ${prox.data.pacienteNome ? `<strong class="ag-hero-patient">${esc(prox.data.pacienteNome)}</strong>` : ''}
            </div>
            <div class="ag-hero-actions">
              <button type="button" class="ag-btn-secondary ag-hero-btn" data-hero-done="${esc(prox.key)}">Concluir</button>
              ${prox.data.pacienteNome ? `<button type="button" class="ag-btn-cta ag-hero-btn" data-hero-pront="${esc(prox.data.pacienteId || '')}" data-hero-patname="${esc(prox.data.pacienteNome)}">Prontuário</button>` : ''}
            </div>
          </div>
        ` : ''}

        <div class="ag-left-section">
          <div class="ag-left-section-title">
            <span>Agenda de hoje (${todayUpcoming.length})</span>
          </div>
          ${todayUpcoming.length ? `
            <div class="ag-today-list">
              ${todayUpcoming.map(o => `
                <div class="ag-today-item" data-occ-key="${esc(o.key)}" style="--ev-color:${safeColor(corDe(o.data))};">
                  <span class="ag-today-time">${o.data.diaInteiro ? 'Dia' : hm(o.start)}</span>
                  <div class="ag-today-info">
                    <div class="ag-today-title">${esc(o.data.titulo || getTipo(o.data.tipo).nome)}</div>
                    ${o.data.pacienteNome ? `<div class="ag-today-sub">${esc(o.data.pacienteNome)}</div>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="ag-empty-state">
              <div class="ag-empty-illus">${svg('checkCircle', 18)}</div>
              <p class="ag-empty-title">Dia livre</p>
              <p class="ag-empty-desc">Nenhum compromisso agendado para hoje até o momento.</p>
              <button type="button" class="ag-btn-secondary" id="ag-empty-today-new" style="height:34px; font-size:12px; margin-top:4px;">
                ${svg('plus', 13)} Agendar hoje
              </button>
            </div>
          `}
        </div>

        ${atrasadosList.length ? `
          <div class="ag-left-section">
            <div class="ag-left-section-title is-danger">
              <span>Atrasados (${atrasadosList.length})</span>
            </div>
            <div class="ag-pendencias-list">
              ${atrasadosList.slice(0, 4).map(a => `
                <div class="ag-pendencia-item" style="border-left-color:var(--ag-danger);" data-occ-key="${a.key}">
                  <span class="ag-pendencia-title">${esc(a.data.titulo)}</span>
                  <span class="ag-pendencia-meta">Venceu em ${fmt(a.end, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="ag-left-section">
          <div class="ag-left-section-title"><span>Ações rápidas</span></div>
          <div class="ag-quick-actions-list">
            <button type="button" class="ag-quick-action-btn" id="ag-btn-quick-retorno">
              ${svg('retorno', 15)} <span>Agendar retorno clínico</span>
            </button>
            <button type="button" class="ag-quick-action-btn" id="ag-btn-natural-text">
              ${svg('sparkle', 15)} <span>Criar por texto natural</span>
            </button>
            <button type="button" class="ag-quick-action-btn" id="ag-btn-plantao-escala">
              ${svg('moon', 15)} <span>Gerar escala de plantão</span>
            </button>
          </div>
        </div>
      </aside>
    `;
  }

  function filterMatch(occ) {
    if (uiState.hiddenTypes.has(occ.data.tipo)) return false;
    if (uiState.statusFilter !== 'all' && occ.data.status !== uiState.statusFilter) return false;
    if (uiState.onlyFavorites && !occ.data.favorito) return false;
    if (uiState.searchQuery) {
      const q = norm(uiState.searchQuery);
      const hay = norm(`${occ.data.titulo || ''} ${occ.data.pacienteNome || ''} ${occ.data.local || ''} ${occ.data.endereco || ''} ${occ.data.notas || ''} ${getTipo(occ.data.tipo).nome}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  /* --------------------------------------------------------------------------
     BARRA FLUTUANTE DE SELEÇÃO (DIAS OU MÚLTIPLOS EVENTOS)
     -------------------------------------------------------------------------- */
  function renderSelectionBar() {
    document.getElementById('ag-selection-bar')?.remove();
    const center = document.getElementById('ag-col-center');
    if (!center) return;

    // Modo 1: Múltiplos eventos selecionados
    if (uiState.selectedEventIds.size > 0) {
      const count = uiState.selectedEventIds.size;
      const bar = document.createElement('div');
      bar.id = 'ag-selection-bar';
      bar.className = 'ag-selection-bar';
      bar.innerHTML = `
        <span class="ag-selection-summary">${count} evento(s) selecionado(s)</span>
        <button type="button" class="ag-btn-secondary" style="height:30px; font-size:12px;" id="ag-sel-ev-done">${svg('check', 13)} Concluir</button>
        <button type="button" class="ag-btn-secondary" style="height:30px; font-size:12px;" id="ag-sel-ev-color">${svg('palette', 13)} Cor</button>
        <button type="button" class="ag-btn-secondary" style="height:30px; font-size:12px;" id="ag-sel-ev-move">${svg('move', 13)} Mover</button>
        <button type="button" class="ag-btn-danger-ghost" style="height:30px; font-size:12px;" id="ag-sel-ev-del">${svg('trash', 13)} Excluir</button>
        <button type="button" class="ag-btn-nav" id="ag-sel-clear" title="Limpar seleção (Esc)">${svg('x', 14)}</button>
      `;
      center.appendChild(bar);

      bar.querySelector('#ag-sel-ev-done')?.addEventListener('click', () => {
        batchUpdateEvents(Array.from(uiState.selectedEventIds), { status: 'concluido' }, 'Conclusão em lote desfeita');
        clearSelection();
        showToast('Eventos marcados como concluídos.', () => core.undo());
      });
      bar.querySelector('#ag-sel-ev-color')?.addEventListener('click', (e) => {
        openColorPickerPopover(e.currentTarget, (cor) => {
          batchUpdateEvents(Array.from(uiState.selectedEventIds), { cor }, 'Cor em lote desfeita');
          clearSelection();
          showToast('Cor atualizada.', () => core.undo());
        });
      });
      bar.querySelector('#ag-sel-ev-move')?.addEventListener('click', () => {
        openMoveDateDialog(Array.from(uiState.selectedEventIds));
      });
      bar.querySelector('#ag-sel-ev-del')?.addEventListener('click', () => {
        const ids = Array.from(uiState.selectedEventIds);
        batchDeleteEvents(ids);
        clearSelection();
        showToast(`${ids.length} evento(s) excluído(s).`, () => core.undo());
      });
      bar.querySelector('#ag-sel-clear')?.addEventListener('click', clearSelection);
      return;
    }

    // Modo 2: Dias selecionados no mês
    if (uiState.selectedDays.size > 0) {
      const sorted = Array.from(uiState.selectedDays).sort();
      const first = parseYmd(sorted[0]);
      const last = parseYmd(sorted[sorted.length - 1]);
      const summary = sorted.length === 1
        ? `${first.getDate()} ${MESES_CURTOS[first.getMonth()]}`
        : `${first.getDate()} → ${last.getDate()} ${MESES_CURTOS[last.getMonth()]} · ${sorted.length} dias`;

      const bar = document.createElement('div');
      bar.id = 'ag-selection-bar';
      bar.className = 'ag-selection-bar';
      bar.innerHTML = `
        <span class="ag-selection-summary">${esc(summary)}</span>
        <button type="button" class="ag-btn-cta" style="height:30px; font-size:12px;" id="ag-sel-create">${svg('plus', 13)} Criar evento</button>
        <button type="button" class="ag-btn-secondary" style="height:30px; font-size:12px;" id="ag-sel-block">${svg('ban', 13)} Bloquear dias</button>
        <button type="button" class="ag-btn-today" style="height:30px; font-size:12px;" id="ag-sel-clear">Limpar</button>
      `;
      center.appendChild(bar);

      bar.querySelector('#ag-sel-create')?.addEventListener('click', () => {
        const isMulti = sorted.length > 1;
        openFullEditor(null, {
          inicio: `${sorted[0]}T09:00`,
          fim: isMulti ? `${sorted[sorted.length - 1]}T18:00` : `${sorted[0]}T09:30`,
          diaInteiro: isMulti
        });
      });
      bar.querySelector('#ag-sel-block')?.addEventListener('click', () => {
        blockSelectedDays(sorted);
      });
      bar.querySelector('#ag-sel-clear')?.addEventListener('click', clearSelection);
    }
  }

  function blockSelectedDays(sortedDates) {
    if (!sortedDates.length) return;
    // Agrupa dias contíguos em blocos
    const ranges = [];
    let start = sortedDates[0], prev = sortedDates[0];
    for (let i = 1; i < sortedDates.length; i++) {
      if (diffDays(prev, sortedDates[i]) === 1) {
        prev = sortedDates[i];
      } else {
        ranges.push([start, prev]);
        start = prev = sortedDates[i];
      }
    }
    ranges.push([start, prev]);
    ranges.forEach(([s, e]) => {
      addEvent({
        titulo: 'Bloqueio de agenda',
        tipo: 'bloqueio',
        inicio: `${s}T00:00`,
        fim: `${e}T23:59`,
        diaInteiro: true
      });
    });
    clearSelection();
    showToast(`${sortedDates.length} dia(s) bloqueado(s).`, () => core.undo());
  }

  function clearSelection() {
    uiState.selectedDays.clear();
    uiState.selectedEventIds.clear();
    uiState.selectionAnchor = null;
    updateMonthSelectionDOM();
    document.querySelectorAll('.is-event-selected').forEach(el => el.classList.remove('is-event-selected'));
    renderSelectionBar();
  }

  function updateMonthSelectionDOM() {
    document.querySelectorAll('.ag-month-cell').forEach(cell => {
      const k = cell.dataset.date;
      cell.classList.remove('is-day-selected', 'is-range-start', 'is-range-end', 'is-range-single');
      const cls = getDaySelectionClasses(k);
      if (cls) cls.split(' ').forEach(c => cell.classList.add(c));
    });
  }

  /* --------------------------------------------------------------------------
     3. BINDING DE EVENTOS (HEADER, ESQUERDA, CENTRO, DIREITA)
     -------------------------------------------------------------------------- */
  function bindHeaderEvents() {
    document.getElementById('ag-btn-prev')?.addEventListener('click', () => changePeriod(-1));
    document.getElementById('ag-btn-next')?.addEventListener('click', () => changePeriod(1));
    document.getElementById('ag-btn-today')?.addEventListener('click', () => {
      uiState.currentDate = new Date();
      render();
      setTimeout(() => scrollToCurrentTime(), 60);
    });

    document.getElementById('ag-period-picker-btn')?.addEventListener('click', (e) => {
      openMonthYearPicker(e.currentTarget);
    });

    document.querySelectorAll('#ag-view-segmented .ag-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    const searchInput = document.getElementById('ag-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', core.debounce((e) => {
        uiState.searchQuery = e.target.value;
        render();
      }, 200));
    }
    document.getElementById('ag-search-clear')?.addEventListener('click', () => {
      uiState.searchQuery = '';
      render();
    });

    document.getElementById('ag-btn-filters')?.addEventListener('click', (e) => openFilterPopover(e.currentTarget));
    document.getElementById('ag-btn-tools')?.addEventListener('click', (e) => openToolsPopover(e.currentTarget));

    document.getElementById('ag-btn-toggle-left')?.addEventListener('click', () => {
      uiState.colLeftCollapsed = !uiState.colLeftCollapsed;
      if (window.innerWidth <= 1280 && !uiState.colLeftCollapsed) uiState.colRightCollapsed = true;
      saveUiPrefs();
      updateDrawerClasses();
      document.getElementById('ag-btn-toggle-left')?.classList.toggle('is-active', !uiState.colLeftCollapsed);
      document.getElementById('ag-btn-toggle-right')?.classList.toggle('is-active', !uiState.colRightCollapsed);
    });

    document.getElementById('ag-btn-toggle-right')?.addEventListener('click', () => {
      uiState.colRightCollapsed = !uiState.colRightCollapsed;
      if (window.innerWidth <= 1280 && !uiState.colRightCollapsed) uiState.colLeftCollapsed = true;
      saveUiPrefs();
      updateDrawerClasses();
      document.getElementById('ag-btn-toggle-right')?.classList.toggle('is-active', !uiState.colRightCollapsed);
      document.getElementById('ag-btn-toggle-left')?.classList.toggle('is-active', !uiState.colLeftCollapsed);
    });

    document.getElementById('ag-drawer-backdrop')?.addEventListener('click', () => {
      uiState.colLeftCollapsed = true;
      uiState.colRightCollapsed = true;
      updateDrawerClasses();
    });

    document.getElementById('ag-btn-new-event')?.addEventListener('click', () => openFullEditor());
    updateSegmentedIndicator();
  }

  let segIndRaf = 0;
  function updateSegmentedIndicator() {
    if (segIndRaf) return;
    segIndRaf = requestAnimationFrame(() => {
      segIndRaf = 0;
      const seg = document.getElementById('ag-view-segmented');
      const indicator = document.getElementById('ag-seg-indicator');
      const activeBtn = seg?.querySelector('.ag-seg-btn.is-active');
      if (seg && indicator && activeBtn) {
        const left = activeBtn.offsetLeft;
        const width = activeBtn.offsetWidth;
        indicator.style.left = `${left}px`;
        indicator.style.width = `${width}px`;
      }
    });
  }

  function switchView(targetView) {
    if (uiState.view === targetView) return;
    uiState.view = targetView;
    clearSelection();
    saveUiPrefs();
    render();
    if (targetView === 'semana' || targetView === 'dia') setTimeout(() => scrollToCurrentTime(), 60);
  }

  function changePeriod(delta) {
    const cur = uiState.currentDate;
    if (uiState.view === 'dia') uiState.currentDate = addDays(cur, delta);
    else if (uiState.view === 'semana') uiState.currentDate = addDays(cur, delta * 7);
    else if (uiState.view === 'mes') uiState.currentDate = new Date(cur.getFullYear(), cur.getMonth() + delta, 1);
    else uiState.currentDate = addDays(cur, delta * 30);
    render();
  }

  function bindLeftColEvents() {
    document.querySelectorAll('.ag-mini-day').forEach(el => {
      el.addEventListener('click', () => {
        if (el.dataset.date) {
          uiState.currentDate = parseYmd(el.dataset.date);
          render();
        }
      });
    });

    document.getElementById('ag-mini-title-btn')?.addEventListener('click', (e) => openMonthYearPicker(e.currentTarget));
    document.getElementById('ag-mini-prev')?.addEventListener('click', () => {
      uiState.currentDate = new Date(uiState.currentDate.getFullYear(), uiState.currentDate.getMonth() - 1, 1);
      render();
    });
    document.getElementById('ag-mini-next')?.addEventListener('click', () => {
      uiState.currentDate = new Date(uiState.currentDate.getFullYear(), uiState.currentDate.getMonth() + 1, 1);
      render();
    });

    // Checkboxes coloridos dos calendários
    document.querySelectorAll('.ag-type-filter-item').forEach(el => {
      el.addEventListener('click', () => {
        const tid = el.dataset.typeId;
        if (uiState.hiddenTypes.has(tid)) uiState.hiddenTypes.delete(tid);
        else uiState.hiddenTypes.add(tid);
        saveUiPrefs();
        render();
      });
    });

    // Botão "+" novo calendário
    document.getElementById('ag-btn-add-calendar')?.addEventListener('click', (e) => openNewCalendarPopover(e.currentTarget));

    // Modelos & Favoritos
    document.querySelectorAll('.ag-template-chip[data-template-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = modelos().find(x => x.id === btn.dataset.templateId);
        if (!m) return;
        const target = addDays(new Date(), m.offsetDias || 0);
        const start = `${ymd(target)}T${m.hora || '09:00'}`;
        const end = toIso(addMin(parseIso(start), m.duracao || 30));
        openFullEditor(null, { titulo: m.nome, tipo: m.tipo, inicio: start, fim: end, lembretes: (m.lembretes || [10]).map(min => ({ minutosAntes: min })) });
      });
    });
    document.querySelectorAll('.ag-template-chip[data-fav-id]').forEach(btn => {
      btn.addEventListener('click', () => openFullEditor(btn.dataset.favId));
    });

    // Pendências: criar e drag
    const addPend = () => openFullEditor(null, { tipo: 'prazo', inicio: null, fim: null, semData: true });
    document.getElementById('ag-btn-add-pendencia')?.addEventListener('click', addPend);
    document.getElementById('ag-empty-add-pend')?.addEventListener('click', addPend);

    document.querySelectorAll('.ag-pendencia-item[data-event-id]').forEach(el => {
      el.addEventListener('click', () => openFullEditor(el.dataset.eventId));
      el.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'pendencia', eventId: el.dataset.eventId }));
        e.dataTransfer.effectAllowed = 'move';
      });
    });
  }

  function bindRightColEvents() {
    document.getElementById('ag-btn-quick-retorno')?.addEventListener('click', () => {
      const slots = findFreeSlots(new Date(), 30, 1);
      const first = slots[0];
      openFullEditor(null, {
        titulo: 'Retorno Clínico',
        tipo: 'retorno',
        inicio: first ? `${first.date}T${first.time}` : toIso(new Date()),
        fim: first ? `${first.date}T${first.endTime}` : toIso(addMin(new Date(), 30))
      });
    });

    document.getElementById('ag-btn-natural-text')?.addEventListener('click', openNaturalTextDialog);
    document.getElementById('ag-btn-plantao-escala')?.addEventListener('click', openPlantaoDialog);
    document.getElementById('ag-empty-today-new')?.addEventListener('click', () => openFullEditor(null, { inicio: `${ymd(new Date())}T09:00`, fim: `${ymd(new Date())}T09:30` }));

    document.querySelector('[data-hero-done]')?.addEventListener('click', (e) => concluirEvento(e.currentTarget.dataset.heroDone));
    document.querySelector('[data-hero-pront]')?.addEventListener('click', (e) => {
      abrirProntuarioPaciente(e.currentTarget.dataset.heroPront, e.currentTarget.dataset.heroPatname);
    });

    document.querySelectorAll('.ag-today-item[data-occ-key], .ag-col-right .ag-pendencia-item[data-occ-key]').forEach(el => {
      el.addEventListener('click', () => openFullEditor(el.dataset.occKey));
    });
  }

  /* --------------------------------------------------------------------------
     4. INTERAÇÕES NO CALENDÁRIO CENTRAL (SELEÇÃO, ARRASTE, CLIQUE DIREITO)
     -------------------------------------------------------------------------- */
  function bindCenterColEvents() {
    const center = document.getElementById('ag-col-center');
    if (!center) return;

    // Cabeçalho dos dias na Semana -> abre visão Dia
    center.querySelectorAll('.ag-day-col-header[data-date]').forEach(h => {
      h.addEventListener('click', () => {
        if (uiState.view === 'semana') {
          uiState.currentDate = parseYmd(h.dataset.date);
          switchView('dia');
        }
      });
    });

    // Clique em eventos (clique normal = editar; Ctrl/Cmd+clique = multisseleção)
    center.querySelectorAll('.ag-event-block, .ag-month-event-chip, .ag-multiday-bar, .ag-list-row').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (uiState.isDragging) return;
        const evId = el.dataset.eventId || (el.dataset.occKey || '').split('@')[0];
        if (e.ctrlKey || e.metaKey) {
          uiState.selectedDays.clear();
          updateMonthSelectionDOM();
          if (uiState.selectedEventIds.has(evId)) uiState.selectedEventIds.delete(evId);
          else uiState.selectedEventIds.add(evId);
          el.classList.toggle('is-event-selected', uiState.selectedEventIds.has(evId));
          renderSelectionBar();
          return;
        }
        const occKey = el.dataset.occKey;
        if (occKey) openFullEditor(occKey);
      });
    });

    // Botão "+N mais" na visão Mês -> popover com todos os eventos do dia
    center.querySelectorAll('.ag-month-more-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDayOverflowPopover(btn.dataset.moreDate, btn);
      });
    });

    // Controles da visão Lista (Dropdowns personalizados AgSelect — zero <select> nativo)
    const pSlot = document.getElementById('ag-list-period-slot');
    if (pSlot && createSelect) {
      pSlot.appendChild(createSelect({
        id: 'ag-list-period', compact: true, searchable: false, value: uiState.listPeriod, ariaLabel: 'Período da lista',
        options: [
          { value: '7d', label: 'Próximos 7 dias' },
          { value: '30d', label: 'Próximos 30 dias' },
          { value: 'month', label: 'Mês inteiro' },
          { value: 'all', label: 'Período amplo' }
        ],
        onChange: (v) => { uiState.listPeriod = v; render(); }
      }));
    }
    const sSlot = document.getElementById('ag-list-status-slot');
    if (sSlot && createSelect) {
      sSlot.appendChild(createSelect({
        id: 'ag-list-status', compact: true, searchable: false, value: uiState.statusFilter, ariaLabel: 'Filtrar por status',
        options: [{ value: 'all', label: 'Todos os status' }].concat(core.STATUS.map(s => ({ value: s.id, label: s.nome, color: s.cor }))),
        onChange: (v) => { uiState.statusFilter = v; render(); }
      }));
    }
    const oSlot = document.getElementById('ag-list-sort-slot');
    if (oSlot && createSelect) {
      oSlot.appendChild(createSelect({
        id: 'ag-list-sort', compact: true, searchable: false, value: uiState.listSort, ariaLabel: 'Ordenação',
        options: [
          { value: 'date_asc', label: 'Data (mais próximos)' },
          { value: 'date_desc', label: 'Data (mais distantes)' },
          { value: 'type', label: 'Agrupar por tipo' }
        ],
        onChange: (v) => { uiState.listSort = v; render(); }
      }));
    }
    document.getElementById('ag-empty-list-new')?.addEventListener('click', () => openFullEditor());

    // Visão Mês: seleção por arraste, Shift+clique, Ctrl+clique, drag/drop & resize
    if (uiState.view === 'mes') {
      setupMonthInteractions(center);
    }

    // Visões Dia/Semana: arraste na grade de horas + drag/resize de blocos
    if (uiState.view === 'semana' || uiState.view === 'dia') {
      setupTimeGridInteractions(center);
    }

    // Menu de clique direito customizado (substitui o nativo somente no calendário)
    center.addEventListener('contextmenu', handleCalendarContextMenu);
  }

  /* --- INTERAÇÕES DA VISÃO MÊS --- */
  function setupMonthInteractions(center) {
    let dragStartDay = null;
    let didDragMultiple = false;
    let tooltipEl = null;

    function showDragTooltip(x, y, text) {
      if (!tooltipEl) {
        tooltipEl = createPortalEl('div', 'ag-drag-tooltip', 'ag-drag-tooltip');
        document.body.appendChild(tooltipEl);
      }
      tooltipEl.textContent = text;
      tooltipEl.style.left = `${Math.min(window.innerWidth - 180, x + 14)}px`;
      tooltipEl.style.top = `${Math.max(12, y - 34)}px`;
    }

    function hideDragTooltip() {
      tooltipEl?.remove();
      tooltipEl = null;
    }

    // Seleção de dias (Pointer Down / Move / Up + Shift + Ctrl/Cmd)
    center.querySelectorAll('.ag-month-cell').forEach(cell => {
      cell.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('.ag-month-event-chip, .ag-month-more-btn, .ag-multiday-bar')) return;

        const dateStr = cell.dataset.date;
        uiState.selectedEventIds.clear();

        // Ctrl/Cmd + clique: multisseleção não consecutiva
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          if (uiState.selectedDays.has(dateStr)) uiState.selectedDays.delete(dateStr);
          else uiState.selectedDays.add(dateStr);
          uiState.selectionAnchor = dateStr;
          updateMonthSelectionDOM();
          renderSelectionBar();
          return;
        }

        // Shift + clique: intervalo da âncora até o dia clicado
        if (e.shiftKey && uiState.selectionAnchor) {
          e.preventDefault();
          const range = daysBetween(uiState.selectionAnchor, dateStr);
          uiState.selectedDays = new Set(range);
          updateMonthSelectionDOM();
          renderSelectionBar();
          return;
        }

        // Início de clique simples ou arraste contínuo
        dragStartDay = dateStr;
        didDragMultiple = false;
        uiState.isSelectingDays = true;
        uiState.selectionAnchor = dateStr;
        uiState.selectedDays = new Set([dateStr]);
        updateMonthSelectionDOM();

        const onMove = (me) => {
          const targetEl = document.elementFromPoint(me.clientX, me.clientY);
          const overCell = targetEl?.closest('.ag-month-cell');
          if (!overCell || !overCell.dataset.date) return;
          const curDay = overCell.dataset.date;
          if (curDay !== dragStartDay) didDragMultiple = true;
          const range = daysBetween(dragStartDay, curDay);
          uiState.selectedDays = new Set(range);
          updateMonthSelectionDOM();

          if (range.length > 1) {
            const dA = parseYmd(range[0]), dB = parseYmd(range[range.length - 1]);
            const label = dA.getMonth() === dB.getMonth()
              ? `${dA.getDate()} → ${dB.getDate()} ${MESES_CURTOS[dB.getMonth()]} · ${range.length} dias`
              : `${dA.getDate()} ${MESES_CURTOS[dA.getMonth()]} → ${dB.getDate()} ${MESES_CURTOS[dB.getMonth()]} · ${range.length} dias`;
            showDragTooltip(me.clientX, me.clientY, label);
          } else {
            hideDragTooltip();
          }
        };

        const cleanupMonthDrag = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancel);
          uiState.isSelectingDays = false;
          hideDragTooltip();
        };

        const onCancel = () => {
          cleanupMonthDrag();
          renderSelectionBar();
        };

        const onUp = (ue) => {
          cleanupMonthDrag();
          renderSelectionBar();

          const sorted = Array.from(uiState.selectedDays).sort();
          if (!sorted.length) return;

          // Abre o criador rápido ancorado na célula, já preenchido com início e fim
          const anchorRect = cell.getBoundingClientRect();
          openQuickCreate({
            date: sorted[0],
            endDate: sorted[sorted.length - 1],
            allDay: sorted.length > 1,
            clientX: ue.clientX || anchorRect.left + anchorRect.width / 2,
            clientY: ue.clientY || anchorRect.top + 30
          });
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
      });

      // Drop de eventos/pendências para mover para outro dia
      cell.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        cell.classList.add('is-drop-target');
      });
      cell.addEventListener('dragleave', () => cell.classList.remove('is-drop-target'));
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('is-drop-target');
        try {
          const payload = JSON.parse(e.dataTransfer.getData('text/plain') || '{}');
          const targetDate = cell.dataset.date;
          if (!targetDate) return;
          if (payload.kind === 'pendencia' && payload.eventId) {
            updateEvent(payload.eventId, { inicio: `${targetDate}T09:00`, fim: `${targetDate}T09:30` });
            showToast('Pendência agendada!', () => core.undo());
          } else if (payload.occKey) {
            const occ = findOccByKey(payload.occKey);
            if (occ) {
              if (occ.recorrente) {
                promptRecurringScope(scope => {
                  moveEventToDate(occ, targetDate, scope);
                  showToast('Evento movido.', () => core.undo());
                });
              } else {
                moveEventToDate(occ, targetDate);
                showToast('Evento movido.', () => core.undo());
              }
            }
          }
        } catch (err) {}
      });
    });

    // Drag start em chips e barras multi-dia
    center.querySelectorAll('.ag-month-event-chip, .ag-multiday-bar').forEach(el => {
      el.addEventListener('dragstart', (e) => {
        if (e.target.closest('.ag-bar-resize-l, .ag-bar-resize-r')) { e.preventDefault(); return; }
        e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'occ', occKey: el.dataset.occKey }));
        e.dataTransfer.effectAllowed = 'move';
      });
    });

    // Redimensionamento das bordas das barras multi-dia (alterar início ou término)
    center.querySelectorAll('.ag-bar-resize-l, .ag-bar-resize-r').forEach(handle => {
      handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const bar = handle.closest('.ag-multiday-bar');
        const occ = findOccByKey(bar?.dataset.occKey);
        if (!occ) return;
        const side = handle.dataset.resize; // 'start' | 'end'
        uiState.isDragging = true;
        let lastDate = side === 'start' ? ymd(occ.start) : ymd(occ.end);

        const onMove = (me) => {
          const elUnder = document.elementFromPoint(me.clientX, me.clientY);
          const cellUnder = elUnder?.closest('.ag-month-cell');
          if (cellUnder && cellUnder.dataset.date) {
            lastDate = cellUnder.dataset.date;
            const s = side === 'start' ? lastDate : ymd(occ.start);
            const en = side === 'end' ? lastDate : ymd(occ.end);
            const range = daysBetween(s, en);
            showDragTooltip(me.clientX, me.clientY, `${range[0].slice(8)} → ${range[range.length - 1].slice(8)} · ${range.length} dia(s)`);
          }
        };

        const onCancelResize = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancelResize);
          hideDragTooltip();
          uiState.isDragging = false;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancelResize);
          hideDragTooltip();
          setTimeout(() => { uiState.isDragging = false; }, 50);

          let newStartStr = side === 'start' ? lastDate : ymd(occ.start);
          let newEndStr = side === 'end' ? lastDate : ymd(occ.end);
          if (newStartStr > newEndStr) {
            const tmp = newStartStr; newStartStr = newEndStr; newEndStr = tmp;
          }
          const patch = {
            inicio: `${newStartStr}T${occ.data.diaInteiro ? '00:00' : hm(occ.start)}`,
            fim: `${newEndStr}T${occ.data.diaInteiro ? '23:59' : hm(occ.end)}`
          };
          handleRecurrenceUpdate(occ, patch);
          showToast('Duração do evento atualizada.', () => core.undo());
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancelResize);
      });
    });
  }

  /* --- INTERAÇÕES DAS VISÕES DIA & SEMANA (ARRASTE NA GRADE + DRAG/RESIZE BLOCOS) --- */
  function setupTimeGridInteractions(center) {
    const hStart = config().horaInicio || 6;
    const hEnd = config().horaFim || 20;
    const hourH = getHourHeight();

    function yToSnappedMin(y) {
      const rawMin = Math.floor((y / hourH) * 60);
      const snapped = Math.round(rawMin / 15) * 15;
      return Math.max(0, Math.min((hEnd - hStart) * 60, snapped));
    }

    function minOffsetToHm(minOff) {
      const total = hStart * 60 + minOff;
      const h = Math.floor(total / 60);
      const m = total % 60;
      return `${String(Math.min(23, h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    // Arrastar na grade vazia para definir horário início → fim (snap 15 min)
    center.querySelectorAll('.ag-grid-day-col').forEach(col => {
      col.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('.ag-event-block')) return;
        e.preventDefault();
        const rect = col.getBoundingClientRect();
        const startMin = yToSnappedMin(e.clientY - rect.top);
        let endMin = startMin + 30;
        let moved = false;

        const ghost = document.createElement('div');
        ghost.className = 'ag-time-selection-ghost';
        const updateGhost = () => {
          const a = Math.min(startMin, endMin);
          const b = Math.max(startMin, endMin);
          const dur = Math.max(15, b - a);
          ghost.style.top = `${(a / 60) * hourH}px`;
          ghost.style.height = `${Math.max(16, (dur / 60) * hourH)}px`;
          ghost.textContent = `${minOffsetToHm(a)} → ${minOffsetToHm(a + dur)}`;
        };
        updateGhost();
        col.appendChild(ghost);

        const onMove = (me) => {
          moved = true;
          endMin = yToSnappedMin(me.clientY - rect.top);
          if (Math.abs(endMin - startMin) < 15) endMin = startMin + 15;
          updateGhost();
        };

        const onCancelGhost = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancelGhost);
          ghost.remove();
        };

        const onUp = (ue) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancelGhost);
          ghost.remove();

          const a = moved ? Math.min(startMin, endMin) : startMin;
          const b = moved ? Math.max(startMin, endMin) : startMin + 30;
          const dur = Math.max(15, b - a);
          openQuickCreate({
            date: col.dataset.date,
            endDate: col.dataset.date,
            time: minOffsetToHm(a),
            endTime: minOffsetToHm(a + dur),
            clientX: ue.clientX,
            clientY: ue.clientY
          });
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancelGhost);
      });

      // Drop de pendência na coluna de dia/hora
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('is-drop-target'); });
      col.addEventListener('dragleave', () => col.classList.remove('is-drop-target'));
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('is-drop-target');
        try {
          const payload = JSON.parse(e.dataTransfer.getData('text/plain') || '{}');
          if (payload.kind === 'pendencia' && payload.eventId) {
            const rect = col.getBoundingClientRect();
            const minOff = yToSnappedMin(e.clientY - rect.top);
            const start = `${col.dataset.date}T${minOffsetToHm(minOff)}`;
            const end = toIso(addMin(parseIso(start), 30));
            updateEvent(payload.eventId, { inicio: start, fim: end });
            showToast('Pendência agendada na grade!', () => core.undo());
          }
        } catch (err) {}
      });
    });

    // Arrastar & redimensionar blocos de eventos existentes
    center.querySelectorAll('.ag-event-block').forEach(block => {
      block.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey) return;
        const resizeSide = e.target.dataset?.resize || null;
        e.stopPropagation();
        const occ = findOccByKey(block.dataset.occKey);
        if (!occ) return;

        const startX = e.clientX, startY = e.clientY;
        const initTop = block.offsetTop, initH = block.offsetHeight;
        let hasMoved = false;

        const onMove = (me) => {
          const dy = me.clientY - startY;
          const dx = me.clientX - startX;
          if (!hasMoved && Math.hypot(dx, dy) < 5) return;
          hasMoved = true;
          uiState.isDragging = true;
          block.classList.add('is-dragging');

          if (resizeSide === 'bottom') {
            block.style.height = `${Math.max(16, initH + dy)}px`;
          } else if (resizeSide === 'top') {
            const newH = Math.max(16, initH - dy);
            block.style.top = `${initTop + (initH - newH)}px`;
            block.style.height = `${newH}px`;
          } else {
            block.style.top = `${initTop + dy}px`;
          }
        };

        const onCancelBlock = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancelBlock);
          block.classList.remove('is-dragging');
          uiState.isDragging = false;
          render();
        };

        const onUp = (ue) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancelBlock);
          block.classList.remove('is-dragging');
          if (!hasMoved) return;
          setTimeout(() => { uiState.isDragging = false; }, 50);

          const dy = ue.clientY - startY;
          const minDelta = Math.round(((dy / hourH) * 60) / 15) * 15;

          if (resizeSide === 'bottom') {
            const newEnd = addMin(occ.end, minDelta);
            if (newEnd > occ.start) handleRecurrenceUpdate(occ, { fim: toIso(newEnd) });
            else render();
          } else if (resizeSide === 'top') {
            const newStart = addMin(occ.start, minDelta);
            if (newStart < occ.end) handleRecurrenceUpdate(occ, { inicio: toIso(newStart) });
            else render();
          } else {
            const under = document.elementFromPoint(ue.clientX, ue.clientY);
            const colUnder = under?.closest('.ag-grid-day-col');
            const targetDate = colUnder ? parseYmd(colUnder.dataset.date) : occ.start;
            const dur = occ.end - occ.start;
            const ns = addMin(new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), occ.start.getHours(), occ.start.getMinutes()), minDelta);
            handleRecurrenceUpdate(occ, { inicio: toIso(ns), fim: toIso(new Date(ns.getTime() + dur)) });
          }
          showToast('Horário atualizado.', () => core.undo());
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancelBlock);
      });
    });
  }

  function scrollToCurrentTime() {
    const scrollEl = document.getElementById('ag-timeline-scroll');
    const nowLine = document.getElementById('ag-now-line');
    if (scrollEl && nowLine) scrollEl.scrollTop = Math.max(0, nowLine.offsetTop - 120);
    else if (scrollEl) scrollEl.scrollTop = 100;
  }

  function findOccByKey(occKey) {
    if (!occKey) return null;
    let [id, dateStr] = occKey.split('@');
    const ev = core.getEvent(id);
    if (!ev) return null;
    if (!dateStr && ev.inicio) dateStr = ev.inicio.slice(0, 10);
    // T07.5: se a ocorrência recorrente foi realocada ("só este"), expande pela data realocada do patch
    const relocatedPatch = dateStr && ev.recorrencia && ev.recorrencia.ocorrencias ? ev.recorrencia.ocorrencias[dateStr] : null;
    let lookupDate = dateStr ? parseYmd(dateStr) : new Date();
    if (relocatedPatch && relocatedPatch.inicio) {
      const relStart = parseIso(relocatedPatch.inicio);
      if (relStart && !isNaN(relStart.getTime())) lookupDate = relStart;
    }
    if (!lookupDate || isNaN(lookupDate.getTime())) lookupDate = new Date();
    const occs = core.expand(ev, startOfDay(lookupDate), endOfDay(lookupDate));
    const exact = occs.find(o => o.key === occKey) || occs.find(o => o.key.startsWith(id + '@'));
    if (exact) return exact;
    const baseData = relocatedPatch ? Object.assign({}, ev, relocatedPatch) : ev;
    const fbStart = (relocatedPatch && parseIso(relocatedPatch.inicio)) || (ev.inicio ? parseIso(ev.inicio) : lookupDate) || lookupDate;
    const fbEnd = (relocatedPatch && parseIso(relocatedPatch.fim)) || (ev.fim ? parseIso(ev.fim) : addMin(fbStart, 30)) || addMin(fbStart, 30);
    return {
      key: `${id}@${dateStr || ymd(lookupDate)}`,
      id,
      eventId: id,
      orig: dateStr || ymd(lookupDate),
      start: fbStart,
      end: fbEnd,
      recorrente: !!ev.recorrencia,
      temPatch: !!relocatedPatch,
      data: baseData
    };
  }

  /* --------------------------------------------------------------------------
     5. MENU DE CLIQUE DIREITO CONTEXTUAL (SEÇÃO 3 — TECLADO + SUBMENUS)
     -------------------------------------------------------------------------- */
  let ctxBindTimer = null;
  function closeContextMenu() {
    if (ctxBindTimer) { clearTimeout(ctxBindTimer); ctxBindTimer = null; }
    document.getElementById('ag-ctx-menu')?.remove();
    document.removeEventListener('pointerdown', onOutsideCtxClick);
    document.removeEventListener('keydown', onCtxKeydown);
  }

  function onOutsideCtxClick(e) {
    if (!e.target.closest('#ag-ctx-menu')) closeContextMenu();
  }

  function onCtxKeydown(e) {
    const menu = document.getElementById('ag-ctx-menu');
    if (!menu) return;
    const items = Array.from(menu.querySelectorAll(':scope > .ag-ctx-item:not(:disabled)'));
    const curIdx = items.findIndex(el => el.classList.contains('is-focused'));

    if (e.key === 'Escape') { e.preventDefault(); closeContextMenu(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items.forEach(i => i.classList.remove('is-focused', 'is-submenu-open'));
      const next = items[(curIdx + 1) % items.length];
      next?.classList.add('is-focused');
      next?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items.forEach(i => i.classList.remove('is-focused', 'is-submenu-open'));
      const prev = items[(curIdx - 1 + items.length) % items.length];
      prev?.classList.add('is-focused');
      prev?.focus();
    } else if (e.key === 'ArrowRight') {
      const active = items[curIdx];
      if (active && active.querySelector('.ag-ctx-submenu')) {
        e.preventDefault();
        active.classList.add('is-submenu-open');
        active.querySelector('.ag-ctx-submenu .ag-ctx-item')?.focus();
      }
    } else if (e.key === 'ArrowLeft') {
      const openSub = menu.querySelector('.ag-ctx-item.is-submenu-open');
      if (openSub) {
        e.preventDefault();
        openSub.classList.remove('is-submenu-open');
        openSub.focus();
      }
    } else if (e.key === 'Enter') {
      const focused = document.activeElement?.closest('.ag-ctx-item');
      if (focused) { e.preventDefault(); focused.click(); }
    }
  }

  function handleCalendarContextMenu(e) {
    e.preventDefault();
    closeContextMenu();
    closeAllModals();

    const evEl = e.target.closest('[data-occ-key]');
    const cellEl = e.target.closest('.ag-month-cell, .ag-grid-day-col, .ag-allday-cell');

    // Caso 1: Clique direito sobre vários eventos selecionados
    if (evEl && uiState.selectedEventIds.size > 1 && uiState.selectedEventIds.has(evEl.dataset.eventId || evEl.dataset.occKey.split('@')[0])) {
      const ids = Array.from(uiState.selectedEventIds);
      renderContextMenu(e.clientX, e.clientY, [
        {
          label: `Marcar ${ids.length} como concluídos`, icon: 'checkCircle',
          action: () => { batchUpdateEvents(ids, { status: 'concluido' }, 'Conclusão em lote desfeita'); clearSelection(); showToast('Eventos concluídos.', () => core.undo()); }
        },
        {
          label: 'Alterar cor dos selecionados', icon: 'palette',
          submenu: core.CORES.map(c => ({
            label: c, colorDot: c,
            action: () => { batchUpdateEvents(ids, { cor: c }, 'Cor em lote desfeita'); clearSelection(); showToast('Cor alterada.', () => core.undo()); }
          }))
        },
        {
          label: 'Mover selecionados para…', icon: 'move',
          action: () => openMoveDateDialog(ids)
        },
        { sep: true },
        {
          label: `Excluir ${ids.length} selecionados`, icon: 'trash', danger: true,
          action: () => { batchDeleteEvents(ids); clearSelection(); showToast(`${ids.length} eventos excluídos.`, () => core.undo()); }
        }
      ]);
      return;
    }

    // Caso 2: Clique direito sobre um evento específico
    if (evEl) {
      const occ = findOccByKey(evEl.dataset.occKey);
      if (!occ) return;
      const isDone = occ.data.status === 'concluido';
      const items = [
        { label: 'Abrir / Ver detalhes', icon: 'eye', action: () => openFullEditor(occ.key) },
        { label: 'Editar', icon: 'edit', action: () => openFullEditor(occ.key) },
        {
          label: 'Duplicar', icon: 'copy',
          action: () => { duplicateEvent(occ.id); showToast('Evento duplicado.', () => core.undo()); }
        },
        {
          label: 'Copiar', icon: 'copy',
          action: () => { uiState.clipboard = { mode: 'copy', eventId: occ.id, occKey: occ.key }; showToast('Evento copiado. Clique com o botão direito em outro dia para colar.'); }
        },
        {
          label: 'Recortar', icon: 'scissors',
          action: () => { uiState.clipboard = { mode: 'cut', eventId: occ.id, occKey: occ.key }; showToast('Evento recortado. Escolha um dia para colar.'); }
        },
        { label: 'Mover para…', icon: 'move', action: () => openMoveDateDialog([occ.id], occ) },
        { sep: true },
        {
          label: 'Alterar calendário / cor', icon: 'palette',
          submenu: tipos().map(t => ({
            label: t.nome, colorDot: t.cor,
            action: () => { handleRecurrenceUpdate(occ, { tipo: t.id, cor: null }); showToast(`Alterado para ${t.nome}.`, () => core.undo()); }
          }))
        },
        {
          label: isDone ? 'Reabrir evento' : 'Marcar como concluído', icon: 'checkCircle',
          action: () => { handleRecurrenceUpdate(occ, { status: isDone ? 'pendente' : 'concluido' }); showToast(isDone ? 'Evento reaberto.' : 'Marcado como concluído.', () => core.undo()); }
        },
        {
          label: 'Repetir', icon: 'repeat',
          submenu: [
            { label: 'Não repetir', action: () => { updateEvent(occ.id, { recorrencia: null }); showToast('Recorrência removida.'); } },
            { label: 'Todos os dias', action: () => { updateEvent(occ.id, { recorrencia: { freq: 'diaria', intervalo: 1, diasSemana: [], ate: null, quantidade: null, excecoes: [], ocorrencias: {} } }); showToast('Repetição diária ativada.'); } },
            { label: 'Semanalmente', action: () => { updateEvent(occ.id, { recorrencia: { freq: 'semanal', intervalo: 1, diasSemana: [occ.start.getDay()], ate: null, quantidade: null, excecoes: [], ocorrencias: {} } }); showToast('Repetição semanal ativada.'); } },
            { label: 'Mensalmente', action: () => { updateEvent(occ.id, { recorrencia: { freq: 'mensal', intervalo: 1, diasSemana: [], ate: null, quantidade: null, excecoes: [], ocorrencias: {} } }); showToast('Repetição mensal ativada.'); } },
            { label: 'Personalizada…', action: () => openFullEditor(occ.key, { focusRecurrence: true }) }
          ]
        },
        {
          label: 'Adicionar lembrete', icon: 'bell',
          submenu: [
            { label: '10 minutos antes', action: () => addReminderToEvent(occ, 10) },
            { label: '1 hora antes', action: () => addReminderToEvent(occ, 60) },
            { label: '1 dia antes', action: () => addReminderToEvent(occ, 1440) }
          ]
        }
      ];

      if (occ.data.pacienteNome) {
        items.push(
          { sep: true },
          { label: 'Abrir prontuário', icon: 'user', action: () => abrirProntuarioPaciente(occ.data.pacienteId, occ.data.pacienteNome) },
          { label: 'Nova prescrição para este paciente', icon: 'rx', action: () => switchToPrescription(occ.data.pacienteNome) }
        );
      }

      items.push(
        { sep: true },
        {
          label: 'Cancelar / Excluir', icon: 'trash', danger: true,
          action: () => confirmInlineDelete(occ)
        }
      );

      renderContextMenu(e.clientX, e.clientY, items);
      return;
    }

    // Caso 3: Clique direito sobre dia vazio ou intervalo selecionado
    const clickedDate = cellEl?.dataset.date || ymd(uiState.currentDate);
    let targetDates = uiState.selectedDays.has(clickedDate)
      ? Array.from(uiState.selectedDays).sort()
      : [clickedDate];
    const startDay = targetDates[0];
    const endDay = targetDates[targetDates.length - 1];
    const isRange = targetDates.length > 1;

    // Hora clicada se estiver na grade Dia/Semana
    let clickedTime = '09:00';
    if (cellEl && cellEl.classList.contains('ag-grid-day-col')) {
      const rect = cellEl.getBoundingClientRect();
      const hStart = config().horaInicio || 6;
      const mins = Math.round((((e.clientY - rect.top) / getHourHeight()) * 60) / 15) * 15;
      const total = hStart * 60 + Math.max(0, mins);
      clickedTime = `${String(Math.min(23, Math.floor(total / 60))).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    }

    const emptyItems = [
      {
        label: isRange ? `Novo evento (${targetDates.length} dias)` : 'Novo evento aqui', icon: 'plus',
        action: () => openFullEditor(null, {
          inicio: `${startDay}T${clickedTime}`,
          fim: isRange ? `${endDay}T18:00` : toIso(addMin(parseIso(`${startDay}T${clickedTime}`), 30)),
          diaInteiro: isRange
        })
      },
      {
        label: 'Novo evento por tipo', icon: 'calendarPlus',
        submenu: tipos().map(t => ({
          label: t.nome, colorDot: t.cor,
          action: () => openFullEditor(null, {
            tipo: t.id,
            inicio: `${startDay}T${clickedTime}`,
            fim: isRange ? `${endDay}T18:00` : toIso(addMin(parseIso(`${startDay}T${clickedTime}`), t.duracao || 30)),
            diaInteiro: isRange
          })
        }))
      },
      {
        label: 'Agendar retorno clínico', icon: 'retorno',
        action: () => openFullEditor(null, {
          titulo: 'Retorno Clínico', tipo: 'retorno',
          inicio: `${startDay}T${clickedTime}`,
          fim: toIso(addMin(parseIso(`${startDay}T${clickedTime}`), 30))
        })
      }
    ];

    if (uiState.clipboard && core.getEvent(uiState.clipboard.eventId)) {
      emptyItems.push({
        label: uiState.clipboard.mode === 'cut' ? 'Colar evento aqui (mover)' : 'Colar evento aqui',
        icon: 'clipboard',
        action: () => pasteEventToDate(startDay, clickedTime)
      });
    }

    emptyItems.push(
      { sep: true },
      {
        label: isRange ? `Bloquear ${targetDates.length} dias` : 'Bloquear este dia', icon: 'ban',
        action: () => blockSelectedDays(targetDates)
      },
      {
        label: 'Ir para a visão do dia', icon: 'today',
        action: () => { uiState.currentDate = parseYmd(clickedDate); switchView('dia'); }
      },
      {
        label: 'Selecionar semana inteira', icon: 'calendar',
        action: () => {
          const ws = startOfWeek(parseYmd(clickedDate), config().semanaComeca);
          uiState.selectedDays = new Set(Array.from({ length: 7 }, (_, i) => ymd(addDays(ws, i))));
          uiState.selectionAnchor = ymd(ws);
          if (uiState.view !== 'mes') switchView('mes');
          else { updateMonthSelectionDOM(); renderSelectionBar(); }
        }
      }
    );

    renderContextMenu(e.clientX, e.clientY, emptyItems);
  }

  function addReminderToEvent(occ, minutos) {
    const existing = (occ.data.lembretes || []).slice();
    if (!existing.some(l => l.minutosAntes === minutos)) existing.push({ minutosAntes: minutos });
    handleRecurrenceUpdate(occ, { lembretes: existing });
    showToast(`Lembrete (${fmtLembrete(minutos)}) adicionado.`);
  }

  function pasteEventToDate(dateStr, timeStr) {
    if (!uiState.clipboard) return;
    const orig = core.getEvent(uiState.clipboard.eventId);
    if (!orig) return;
    const sOrig = orig.inicio ? parseIso(orig.inicio) : null;
    const eOrig = orig.fim ? parseIso(orig.fim) : null;
    const dur = sOrig && eOrig ? (eOrig - sOrig) : 30 * 60000;
    const targetStart = parseIso(`${dateStr}T${sOrig ? hm(sOrig) : (timeStr || '09:00')}`);
    const targetEnd = orig.diaInteiro
      ? parseIso(`${ymd(addDays(startOfDay(targetStart), sOrig && eOrig ? Math.max(0, diffDays(sOrig, eOrig)) : 0))}T23:59`)
      : new Date(targetStart.getTime() + dur);

    if (uiState.clipboard.mode === 'cut') {
      const clipOcc = uiState.clipboard.occKey ? findOccByKey(uiState.clipboard.occKey) : findOccByKey(orig.id);
      if (orig.recorrencia && clipOcc) {
        uiState.clipboard = null;
        promptRecurringScope((scope) => {
          moveEventToDate(clipOcc, dateStr, scope);
          showToast('Evento movido.', () => core.undo());
        });
      } else {
        updateEvent(orig.id, { inicio: toIso(targetStart), fim: toIso(targetEnd) });
        uiState.clipboard = null;
        showToast('Evento movido.', () => core.undo());
      }
    } else {
      duplicateEvent(orig.id, { inicio: toIso(targetStart), fim: toIso(targetEnd), keepTitle: true });
      showToast('Evento colado.', () => core.undo());
    }
  }

  function renderContextMenu(x, y, items) {
    const menu = createPortalEl('div', 'ag-ctx-menu', 'ag-ctx-menu');
    menu.setAttribute('role', 'menu');

    function buildItems(list, container) {
      list.forEach(item => {
        if (item.sep) {
          const sep = document.createElement('div');
          sep.className = 'ag-ctx-sep';
          sep.setAttribute('role', 'separator');
          container.appendChild(sep);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ag-ctx-item ${item.danger ? 'is-danger' : ''}`;
        btn.setAttribute('role', 'menuitem');
        btn.innerHTML = `
          ${item.colorDot ? `<span class="ag-color-dot" style="background:${item.colorDot};"></span>` : (item.icon ? svg(item.icon, 14) : '')}
          <span class="ag-ctx-label">${esc(item.label)}</span>
          ${item.submenu ? svg('chevR', 13) : (item.kbd ? `<span class="ag-ctx-kbd">${esc(item.kbd)}</span>` : '')}
        `;
        if (item.submenu) {
          const sub = document.createElement('div');
          sub.className = 'ag-ctx-submenu';
          sub.setAttribute('role', 'menu');
          buildItems(item.submenu, sub);
          btn.appendChild(sub);
          btn.addEventListener('click', (ev) => { ev.stopPropagation(); btn.classList.toggle('is-submenu-open'); });
        } else if (item.action) {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            closeContextMenu();
            item.action();
          });
        }
        container.appendChild(btn);
      });
    }

    buildItems(items, menu);
    document.body.appendChild(menu);

    // Posição inteligente (nunca sai da tela)
    const rect = menu.getBoundingClientRect();
    const left = (x + rect.width > window.innerWidth - 12) ? Math.max(12, window.innerWidth - rect.width - 12) : x;
    const top = (y + rect.height > window.innerHeight - 12) ? Math.max(12, window.innerHeight - rect.height - 12) : y;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;

    // Se perto da borda direita, submenus abrem à esquerda
    if (left + rect.width + 215 > window.innerWidth) {
      menu.querySelectorAll('.ag-ctx-submenu').forEach(s => s.classList.add('flip-left'));
    }

    if (ctxBindTimer) { clearTimeout(ctxBindTimer); ctxBindTimer = null; }
    ctxBindTimer = setTimeout(() => {
      ctxBindTimer = null;
      if (!menu.isConnected) return;
      document.addEventListener('pointerdown', onOutsideCtxClick);
      document.addEventListener('keydown', onCtxKeydown);
      menu.querySelector('.ag-ctx-item')?.focus();
    }, 0);
  }

  /* --------------------------------------------------------------------------
     6. POPOVERS AUXILIARES (QUICK CREATE, "+N MAIS", MÊS/ANO, FILTROS, TOOLS)
     -------------------------------------------------------------------------- */
  function positionPopover(el, anchorOrCoords) {
    document.body.appendChild(el);
    const rect = el.getBoundingClientRect();
    let x, y;
    if (anchorOrCoords instanceof Element) {
      const a = anchorOrCoords.getBoundingClientRect();
      x = a.left;
      y = a.bottom + 6;
      if (y + rect.height > window.innerHeight - 12) y = Math.max(12, a.top - rect.height - 6);
    } else if (anchorOrCoords && anchorOrCoords.clientX) {
      x = anchorOrCoords.clientX - rect.width / 2;
      y = anchorOrCoords.clientY + 12;
    } else {
      x = (window.innerWidth - rect.width) / 2;
      y = Math.max(64, (window.innerHeight - rect.height) / 3);
    }
    x = Math.max(12, Math.min(window.innerWidth - rect.width - 12, x));
    y = Math.max(12, Math.min(window.innerHeight - rect.height - 12, y));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  /* ==========================================================================
     TELA A: "NOVO COMPROMISSO RÁPIDO" (POPOVER ~364px COM CARET, ZERO NATIVOS)
     ========================================================================== */
  let outsideQuickHandler = null;
  let quickOutsideTimer = null;
  function detachQuickOutside() {
    if (quickOutsideTimer) {
      clearTimeout(quickOutsideTimer);
      quickOutsideTimer = null;
    }
    if (outsideQuickHandler) {
      document.removeEventListener('pointerdown', outsideQuickHandler);
      outsideQuickHandler = null;
    }
  }

  function openQuickCreate(opts = {}) {
    closeAllModals();
    const pop = createPortalEl('div', 'ag-quick-v3', 'ag-quick-popover');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Novo compromisso rápido');

    let qStartDate = opts.date || ymd(uiState.currentDate);
    let qEndDate = opts.endDate || qStartDate;
    let qAllDay = qStartDate !== qEndDate || !!opts.allDay;
    let qStartTime = opts.time || '09:00';
    let qEndTime = opts.endTime || hm(addMin(parseIso(`${qStartDate}T${qStartTime}`), 30));
    let qType = opts.tipo || 'consulta';
    let qPatientId = opts.pacienteId || null;
    let timeExpanded = false;

    function buildSummaryLabel() {
      const d1 = parseYmd(qStartDate), d2 = parseYmd(qEndDate);
      if (!d1) return 'Definir data e horário';
      if (qAllDay || qEndDate > qStartDate) {
        const span = diffDays(qStartDate, qEndDate) + 1;
        if (span > 1) {
          return d1.getMonth() === d2.getMonth()
            ? `${d1.getDate()} → ${d2.getDate()} ${MESES_CURTOS[d2.getMonth()]} · ${span} dias`
            : `${d1.getDate()} ${MESES_CURTOS[d1.getMonth()]} → ${d2.getDate()} ${MESES_CURTOS[d2.getMonth()]} · ${span} dias`;
        }
        return `${DIAS_CURTOS[d1.getDay()].toLowerCase()}, ${d1.getDate()} ${MESES_CURTOS[d1.getMonth()]} · Dia inteiro`;
      }
      const sDt = parseIso(`${qStartDate}T${qStartTime}`);
      const eDt = parseIso(`${qEndDate}T${qEndTime}`);
      const dur = fmtDuration(sDt, eDt, false);
      return `${DIAS_CURTOS[d1.getDay()].toLowerCase()}, ${d1.getDate()} ${MESES_CURTOS[d1.getMonth()]} · ${qStartTime} – ${qEndTime} (${dur})`;
    }

    pop.innerHTML = `
      <span class="ag-pop-caret" aria-hidden="true"></span>
      <div class="ag-quick-title-row">
        <input type="text" class="ag-quick-title-input" id="ag-quick-title" placeholder="Título do compromisso" value="${esc(opts.titulo || '')}">
        <button type="button" class="ag-btn-nav" id="ag-quick-close" title="Fechar (Esc)" aria-label="Fechar">${svg('x', 14)}</button>
      </div>

      <button type="button" class="ag-quick-summary-btn" id="ag-quick-summary-btn" aria-expanded="false">
        <span class="ag-quick-summary-left">
          ${svg('clock', 14)}
          <span id="ag-quick-summary-text">${esc(buildSummaryLabel())}</span>
        </span>
        ${svg('chevD', 13)}
      </button>

      <div class="ag-quick-expand-box" id="ag-quick-expand-box" style="display:none;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="ag-label">Data e horário</span>
          <label class="ag-switch-label" style="font-size:11.5px;">
            <span>Dia inteiro</span>
            <input type="checkbox" class="ag-switch" id="ag-quick-allday" ${qAllDay ? 'checked' : ''}>
          </label>
        </div>
        <div class="ag-when-row">
          <div id="ag-q-sdate-slot" style="flex:1;"></div>
          <span class="ag-when-arrow">→</span>
          <div id="ag-q-edate-slot" style="flex:1;"></div>
        </div>
        <div class="ag-when-row" id="ag-q-times-row" style="${qAllDay ? 'display:none;' : ''}">
          <div id="ag-q-stime-slot" style="flex:1;"></div>
          <span class="ag-when-arrow">→</span>
          <div id="ag-q-etime-slot" style="flex:1;"></div>
        </div>
      </div>

      <div class="ag-quick-meta-row">
        <div id="ag-quick-type-slot" style="flex:1;"></div>
      </div>

      <div class="ag-quick-patient-wrap">
        <span class="ag-ico-lead">${svg('search', 14)}</span>
        <input type="text" class="ag-quick-patient-input" id="ag-quick-patient" placeholder="Buscar paciente (opcional)…" value="${esc(opts.patient || '')}" autocomplete="off">
        <div id="ag-quick-patient-ac" style="position:absolute; left:0; right:0; top:100%;"></div>
      </div>

      <div class="ag-quick-footer">
        <button type="button" class="ag-quick-more-link" id="ag-quick-more">Mais opções</button>
        <button type="button" class="ag-btn-cta" id="ag-quick-save" style="height:34px; padding:0 18px;">Salvar</button>
      </div>
      <div class="ag-quick-hint">Enter salvar · Esc cancelar</div>
    `;

    // Monta os componentes personalizados (ZERO nativos)
    const updateSummary = () => {
      const txt = pop.querySelector('#ag-quick-summary-text');
      if (txt) txt.textContent = buildSummaryLabel();
    };

    const getRange = () => ({ start: qStartDate, end: qEndDate, accent: getTipo(qType).cor });

    const sDateComp = createDatePicker({
      id: 'ag-quick-date', value: qStartDate, ariaLabel: 'Data de início', getRange,
      onChange: (v) => {
        if (!v) return;
        qStartDate = v;
        if (qEndDate < qStartDate) { qEndDate = qStartDate; eDateComp.setValue(qEndDate); }
        updateSummary();
      }
    });
    const eDateComp = createDatePicker({
      id: 'ag-quick-end-date', value: qEndDate, ariaLabel: 'Data de término', getRange,
      onChange: (v) => {
        if (!v) return;
        qEndDate = v < qStartDate ? qStartDate : v;
        if (qEndDate !== v) eDateComp.setValue(qEndDate);
        if (qEndDate > qStartDate) { qAllDay = true; pop.querySelector('#ag-quick-allday').checked = true; pop.querySelector('#ag-q-times-row').style.display = 'none'; }
        updateSummary();
      }
    });
    const sTimeComp = createTimePicker({
      id: 'ag-quick-time', value: qStartTime, ariaLabel: 'Hora de início',
      onChange: (v) => {
        qStartTime = v;
        const ns = parseIso(`${qStartDate}T${qStartTime}`);
        const ne = parseIso(`${qEndDate}T${qEndTime}`);
        if (ne <= ns) {
          qEndTime = hm(addMin(ns, getTipo(qType).duracao || 30));
          eTimeComp.setValue(qEndTime);
        }
        updateSummary();
      }
    });
    const eTimeComp = createTimePicker({
      id: 'ag-quick-end-time', value: qEndTime, ariaLabel: 'Hora de término',
      getStartRef: () => qStartDate === qEndDate ? qStartTime : null,
      onChange: (v) => { qEndTime = v; updateSummary(); }
    });
    const typeSelect = createSelect({
      id: 'ag-quick-type', value: qType, compact: true, ariaLabel: 'Tipo de evento',
      options: buildGroupedTypeOptions(),
      onChange: (v) => { qType = v; }
    });

    pop.querySelector('#ag-q-sdate-slot').appendChild(sDateComp);
    pop.querySelector('#ag-q-edate-slot').appendChild(eDateComp);
    pop.querySelector('#ag-q-stime-slot').appendChild(sTimeComp);
    pop.querySelector('#ag-q-etime-slot').appendChild(eTimeComp);
    pop.querySelector('#ag-quick-type-slot').appendChild(typeSelect);

    // Ancoragem inteligente com seta (caret) apontando para a célula/seleção
    document.body.appendChild(pop);
    const pr = pop.getBoundingClientRect();
    let cx = opts.clientX || window.innerWidth / 2;
    let cy = opts.clientY || window.innerHeight / 3;
    const placedAbove = (window.innerHeight - cy - 16) < pr.height && (cy - 16) > pr.height;
    const left = Math.max(12, Math.min(window.innerWidth - pr.width - 12, cx - pr.width / 2));
    const top = Math.max(12, Math.min(window.innerHeight - pr.height - 12, placedAbove ? (cy - pr.height - 12) : (cy + 12)));
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.classList.toggle('is-above', placedAbove);
    const caret = pop.querySelector('.ag-pop-caret');
    if (caret) caret.style.left = `${Math.max(18, Math.min(pr.width - 18, cx - left))}px`;

    setTimeout(() => document.getElementById('ag-quick-title')?.focus(), 30);

    // Expandir / recolher seletor de data e hora ao clicar no resumo
    pop.querySelector('#ag-quick-summary-btn')?.addEventListener('click', (e) => {
      timeExpanded = !timeExpanded;
      pop.querySelector('#ag-quick-expand-box').style.display = timeExpanded ? 'flex' : 'none';
      e.currentTarget.setAttribute('aria-expanded', String(timeExpanded));
    });

    pop.querySelector('#ag-quick-allday')?.addEventListener('change', (e) => {
      qAllDay = e.target.checked;
      pop.querySelector('#ag-q-times-row').style.display = qAllDay ? 'none' : '';
      updateSummary();
    });

    // Autocomplete de paciente
    bindPatientAutocomplete(
      pop.querySelector('#ag-quick-patient'),
      pop.querySelector('#ag-quick-patient-ac'),
      (p) => { qPatientId = p.id; },
      () => { qPatientId = null; }
    );

    const readForm = () => ({
      titulo: pop.querySelector('#ag-quick-title')?.value.trim(),
      tipo: qType,
      inicio: qAllDay ? `${qStartDate}T00:00` : `${qStartDate}T${qStartTime}`,
      fim: qAllDay ? `${qEndDate}T23:59` : `${qEndDate}T${qEndTime}`,
      diaInteiro: qAllDay,
      pacienteId: qPatientId,
      pacienteNome: pop.querySelector('#ag-quick-patient')?.value.trim() || null
    });

    pop.querySelector('#ag-quick-close')?.addEventListener('click', closeAllModals);
    pop.querySelector('#ag-quick-more')?.addEventListener('click', () => {
      const data = readForm();
      closeAllModals();
      openFullEditor(null, data);
    });
    const saveQuick = () => {
      // T07.10: bloqueia salvamento se data digitada manualmente estiver inválida
      if (sDateComp.isInvalid?.() || eDateComp.isInvalid?.()) {
        showToast('Corrija a data inválida antes de salvar.');
        if (sDateComp.isInvalid?.()) sDateComp.focusInput?.();
        else eDateComp.focusInput?.();
        return;
      }
      const data = readForm();
      const created = addEvent(Object.assign(data, { titulo: data.titulo || getTipo(data.tipo).nome }));
      if (!created) {
        showToast('Sem conexão com a nuvem — evento não salvo.');
        return;
      }
      clearSelection();
      closeAllModals();
      showToast('Compromisso agendado!', () => core.undo());
    };
    pop.querySelector('#ag-quick-save')?.addEventListener('click', saveQuick);
    pop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.target.id === 'ag-quick-title' || e.target.id === 'ag-quick-patient')) {
        e.preventDefault();
        saveQuick();
      }
    });

    // Fecha ao clicar fora (ignorando popups filhos de AgSelect/AgDatePicker/AgTimePicker)
    quickOutsideTimer = setTimeout(() => {
      quickOutsideTimer = null;
      if (!pop.isConnected) return;
      outsideQuickHandler = (ev) => {
        if (pop.contains(ev.target)) return;
        if (ev.target.closest('.ag-cselect-menu, .ag-dp-popover, .ag-tp-popover, #ag-selection-bar')) return;
        closeAllModals();
      };
      document.addEventListener('pointerdown', outsideQuickHandler);
    }, 60);
  }

  function openDayOverflowPopover(dateStr, anchor) {
    closeAllModals();
    const d = parseYmd(dateStr);
    const dayOccs = occurrences(startOfDay(d), endOfDay(d), filterMatch);
    const pop = createPortalEl('div', 'ag-popover', 'ag-quick-popover');
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-weight:600; font-size:13px; text-transform:capitalize;">${fmtDataLonga(d)}</span>
        <button type="button" class="ag-btn-nav" id="ag-over-close">${svg('x', 14)}</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:5px; max-height:260px; overflow-y:auto;">
        ${dayOccs.map(o => `
          <div class="ag-month-event-chip is-${o.data.status}" style="--ev-color:${corDe(o.data)}; height:28px; padding:0 8px;" data-occ-key="${o.key}">
            <span class="ag-chip-time">${o.data.diaInteiro ? 'Dia' : hm(o.start)}</span>
            <span class="ag-chip-title">${esc(o.data.titulo || getTipo(o.data.tipo).nome)}</span>
          </div>
        `).join('')}
      </div>
      <button type="button" class="ag-btn-secondary" style="height:30px; font-size:12px;" id="ag-over-new">${svg('plus', 13)} Novo evento neste dia</button>
    `;
    positionPopover(pop, anchor);
    pop.querySelector('#ag-over-close')?.addEventListener('click', closeAllModals);
    pop.querySelector('#ag-over-new')?.addEventListener('click', () => { closeAllModals(); openFullEditor(null, { inicio: `${dateStr}T09:00`, fim: `${dateStr}T09:30` }); });
    pop.querySelectorAll('[data-occ-key]').forEach(el => {
      el.addEventListener('click', () => { closeAllModals(); openFullEditor(el.dataset.occKey); });
    });
  }

  function openMonthYearPicker(anchor) {
    closeAllModals();
    let pickYear = uiState.currentDate.getFullYear();
    const curMonth = uiState.currentDate.getMonth();
    const curYear = uiState.currentDate.getFullYear();

    const pop = createPortalEl('div', 'ag-popover', 'ag-quick-popover');
    pop.style.width = '280px';
    const renderBody = () => {
      pop.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <button type="button" class="ag-btn-nav" id="ag-mp-prev">${svg('chevL', 14)}</button>
          <span style="font-weight:700; font-size:14px;">${pickYear}</span>
          <button type="button" class="ag-btn-nav" id="ag-mp-next">${svg('chevR', 14)}</button>
        </div>
        <div class="ag-month-picker-grid">
          ${MESES_CURTOS.map((m, idx) => `
            <button type="button" class="ag-month-pick-btn ${pickYear === curYear && idx === curMonth ? 'is-active' : ''}" data-month="${idx}">${m}</button>
          `).join('')}
        </div>
      `;
      pop.querySelector('#ag-mp-prev')?.addEventListener('click', () => { pickYear--; renderBody(); });
      pop.querySelector('#ag-mp-next')?.addEventListener('click', () => { pickYear++; renderBody(); });
      pop.querySelectorAll('[data-month]').forEach(btn => {
        btn.addEventListener('click', () => {
          uiState.currentDate = new Date(pickYear, Number(btn.dataset.month), 1);
          closeAllModals();
          render();
        });
      });
    };
    renderBody();
    positionPopover(pop, anchor);
  }

  function openNewCalendarPopover(anchor) {
    closeAllModals();
    let chosenColor = core.CORES[0];
    const pop = createPortalEl('div', 'ag-popover', 'ag-quick-popover');
    pop.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-weight:600; font-size:13.5px;">Novo calendário</span>
        <button type="button" class="ag-btn-nav" id="ag-nc-close">${svg('x', 14)}</button>
      </div>
      <div class="ag-form-row">
        <label class="ag-label">Nome</label>
        <input type="text" class="ag-input" id="ag-nc-name" placeholder="Ex: Telemedicina, Cirurgias…">
      </div>
      <div class="ag-form-row">
        <label class="ag-label">Cor</label>
        <div class="ag-color-swatches">
          ${core.CORES.map((c, idx) => `<button type="button" class="ag-swatch ${idx === 0 ? 'is-active' : ''}" data-c="${c}" style="background:${c};" aria-label="Cor ${c}"></button>`).join('')}
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:8px;">
        <button type="button" class="ag-btn-secondary" style="height:32px;" id="ag-nc-cancel">Cancelar</button>
        <button type="button" class="ag-btn-cta" style="height:32px;" id="ag-nc-save">Criar</button>
      </div>
    `;
    positionPopover(pop, anchor);
    pop.querySelector('#ag-nc-name')?.focus();
    pop.querySelector('#ag-nc-close')?.addEventListener('click', closeAllModals);
    pop.querySelector('#ag-nc-cancel')?.addEventListener('click', closeAllModals);
    pop.querySelectorAll('.ag-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        chosenColor = sw.dataset.c;
        pop.querySelectorAll('.ag-swatch').forEach(x => x.classList.toggle('is-active', x === sw));
      });
    });
    pop.querySelector('#ag-nc-save')?.addEventListener('click', () => {
      const nome = pop.querySelector('#ag-nc-name')?.value.trim();
      if (!nome) return;
      addTipo({ nome, cor: chosenColor });
      closeAllModals();
      showToast(`Calendário "${nome}" criado.`);
    });
  }

  function openFilterPopover(anchor) {
    closeAllModals();
    const pop = createPortalEl('div', 'ag-popover', 'ag-quick-popover');
    let chosenStatus = uiState.statusFilter;
    pop.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-weight:600; font-size:13.5px;">Filtros e camadas</span>
        <button type="button" class="ag-btn-nav" id="ag-flt-close">${svg('x', 14)}</button>
      </div>
      <div class="ag-form-row">
        <label class="ag-label">Status do evento</label>
        <div id="ag-flt-status-slot"></div>
      </div>
      <label class="ag-switch-label" style="justify-content:space-between;">
        <span>Somente favoritos</span>
        <input type="checkbox" class="ag-switch" id="ag-flt-fav" ${uiState.onlyFavorites ? 'checked' : ''}>
      </label>
      <label class="ag-switch-label" style="justify-content:space-between;">
        <span>Datas de saúde e feriados</span>
        <input type="checkbox" class="ag-switch" id="ag-flt-health" ${uiState.showHealthDates ? 'checked' : ''}>
      </label>
      <div style="display:flex; justify-content:space-between; margin-top:4px;">
        <button type="button" class="ag-btn-today" id="ag-flt-reset">Limpar filtros</button>
        <button type="button" class="ag-btn-cta" style="height:30px;" id="ag-flt-done">Aplicar</button>
      </div>
    `;
    pop.querySelector('#ag-flt-status-slot').appendChild(createSelect({
      id: 'ag-flt-status', value: chosenStatus, searchable: false, ariaLabel: 'Status do evento',
      options: [{ value: 'all', label: 'Todos os status' }].concat(core.STATUS.map(s => ({ value: s.id, label: s.nome, color: s.cor }))),
      onChange: (v) => { chosenStatus = v; }
    }));
    positionPopover(pop, anchor);
    pop.querySelector('#ag-flt-close')?.addEventListener('click', closeAllModals);
    pop.querySelector('#ag-flt-reset')?.addEventListener('click', () => {
      uiState.statusFilter = 'all';
      uiState.onlyFavorites = false;
      uiState.hiddenTypes.clear();
      saveUiPrefs();
      closeAllModals();
      render();
    });
    pop.querySelector('#ag-flt-done')?.addEventListener('click', () => {
      uiState.statusFilter = chosenStatus;
      uiState.onlyFavorites = pop.querySelector('#ag-flt-fav').checked;
      uiState.showHealthDates = pop.querySelector('#ag-flt-health').checked;
      saveUiPrefs();
      closeAllModals();
      render();
    });
  }

  function openToolsPopover(anchor) {
    closeAllModals();
    const pop = createPortalEl('div', 'ag-popover', 'ag-quick-popover');
    pop.style.width = '280px';
    pop.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-weight:600; font-size:13.5px;">Preferências e exportação</span>
        <button type="button" class="ag-btn-nav" id="ag-tl-close">${svg('x', 14)}</button>
      </div>
      <label class="ag-switch-label" style="justify-content:space-between;">
        <span>${uiState.theme === 'light' ? 'Tema claro' : 'Tema escuro'}</span>
        <input type="checkbox" class="ag-switch" id="ag-tl-theme" ${uiState.theme === 'light' ? 'checked' : ''}>
      </label>
      <label class="ag-switch-label" style="justify-content:space-between;">
        <span>Densidade compacta</span>
        <input type="checkbox" class="ag-switch" id="ag-tl-density" ${uiState.density === 'compact' ? 'checked' : ''}>
      </label>
      <div class="ag-ctx-sep" style="margin:2px 0;"></div>
      <button type="button" class="ag-ctx-item" id="ag-tl-undo" ${!core.canUndo() ? 'disabled' : ''}>${svg('undo', 14)} <span class="ag-ctx-label">Desfazer</span><span class="ag-ctx-kbd">Ctrl+Z</span></button>
      <button type="button" class="ag-ctx-item" id="ag-tl-redo" ${!core.canRedo() ? 'disabled' : ''}>${svg('redo', 14)} <span class="ag-ctx-label">Refazer</span><span class="ag-ctx-kbd">Ctrl+Y</span></button>
      <div class="ag-ctx-sep" style="margin:2px 0;"></div>
      <button type="button" class="ag-ctx-item" id="ag-tl-print">${svg('printer', 14)} <span class="ag-ctx-label">Imprimir / Exportar PDF</span></button>
      <button type="button" class="ag-ctx-item" id="ag-tl-export-ics">${svg('download', 14)} <span class="ag-ctx-label">Exportar .ics</span></button>
      <button type="button" class="ag-ctx-item" id="ag-tl-import-ics">${svg('upload', 14)} <span class="ag-ctx-label">Importar .ics</span></button>
      <input type="file" id="ag-ics-file-input" accept=".ics,text/calendar" style="display:none;">
      <button type="button" class="ag-ctx-item" id="ag-tl-shortcuts">${svg('help', 14)} <span class="ag-ctx-label">Atalhos de teclado</span><span class="ag-ctx-kbd">?</span></button>
    `;
    positionPopover(pop, anchor);

    pop.querySelector('#ag-tl-close')?.addEventListener('click', closeAllModals);
    pop.querySelector('#ag-tl-theme')?.addEventListener('change', (e) => {
      uiState.theme = e.target.checked ? 'light' : 'dark';
      saveUiPrefs();
      syncWorkspaceThemeClasses();
      closeAllModals();
      render();
    });
    pop.querySelector('#ag-tl-density')?.addEventListener('change', (e) => {
      uiState.density = e.target.checked ? 'compact' : 'comfortable';
      saveUiPrefs();
      syncWorkspaceThemeClasses();
      closeAllModals();
      render();
    });
    pop.querySelector('#ag-tl-undo')?.addEventListener('click', () => { closeAllModals(); const m = core.undo(); if (m) showToast(m); });
    pop.querySelector('#ag-tl-redo')?.addEventListener('click', () => { closeAllModals(); const m = core.redo(); if (m) showToast(m); });
    pop.querySelector('#ag-tl-print')?.addEventListener('click', () => { closeAllModals(); window.print(); });
    pop.querySelector('#ag-tl-export-ics')?.addEventListener('click', () => {
      const ics = exportICS(state.events, false);
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `prescript-agenda-${ymd(new Date())}.ics`;
      a.click();
      URL.revokeObjectURL(a.href);
      closeAllModals();
      showToast('Arquivo .ics exportado com sucesso!');
    });
    const fileInput = pop.querySelector('#ag-ics-file-input');
    pop.querySelector('#ag-tl-import-ics')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = importICS(reader.result);
        imported.forEach(ev => addEvent(ev, { noUndo: true }));
        closeAllModals();
        showToast(`${imported.length} evento(s) importado(s) do .ics!`);
      };
      reader.readAsText(f);
    });
    pop.querySelector('#ag-tl-shortcuts')?.addEventListener('click', () => { closeAllModals(); openShortcutsModal(); });
  }

  function openColorPickerPopover(anchor, onSelect) {
    closeAllModals();
    const pop = createPortalEl('div', 'ag-popover', 'ag-quick-popover');
    pop.style.width = '220px';
    pop.innerHTML = `
      <span style="font-size:12px; font-weight:600;">Escolha uma cor</span>
      <div class="ag-color-swatches">
        ${core.CORES.map(c => `<button type="button" class="ag-swatch" data-c="${c}" style="background:${c};"></button>`).join('')}
      </div>
    `;
    positionPopover(pop, anchor);
    pop.querySelectorAll('.ag-swatch').forEach(sw => {
      sw.addEventListener('click', () => { closeAllModals(); onSelect(sw.dataset.c); });
    });
  }

  function openMoveDateDialog(ids, singleOcc) {
    closeAllModals();
    const modal = createPortalEl('div', 'ag-modal-overlay', 'ag-move-modal');
    modal.innerHTML = `
      <div class="ag-modal-dialog" style="width:360px;">
        <header class="ag-modal-header">
          <h3 class="ag-modal-title">Mover para outra data</h3>
          <button type="button" class="ag-btn-nav" id="ag-mv-close">${svg('x', 14)}</button>
        </header>
        <div class="ag-modal-body">
          <div class="ag-form-row">
            <label class="ag-label">Nova data</label>
            <div id="ag-mv-date-slot"></div>
          </div>
        </div>
        <footer class="ag-modal-footer">
          <button type="button" class="ag-btn-secondary" id="ag-mv-cancel">Cancelar</button>
          <button type="button" class="ag-btn-cta" id="ag-mv-confirm">Mover</button>
        </footer>
      </div>
    `;
    const mvDate = createDatePicker({ id: 'ag-mv-date', value: ymd(uiState.currentDate), ariaLabel: 'Nova data' });
    modal.querySelector('#ag-mv-date-slot').appendChild(mvDate);
    document.body.appendChild(modal);
    const closeMv = () => { closeActivePopup?.(); modal.remove(); };
    modal.querySelector('#ag-mv-close')?.addEventListener('click', closeMv);
    modal.querySelector('#ag-mv-cancel')?.addEventListener('click', closeMv);
    modal.querySelector('#ag-mv-confirm')?.addEventListener('click', () => {
      if (mvDate.isInvalid?.()) {
        showToast('Informe uma data válida.');
        mvDate.focusInput?.();
        return;
      }
      const target = mvDate.getValue();
      if (!target) return;
      closeMv();
      if (singleOcc) {
        if (singleOcc.recorrente) {
          promptRecurringScope((scope) => {
            moveEventToDate(singleOcc, target, scope);
            showToast('Evento movido.', () => core.undo());
          });
        } else {
          moveEventToDate(singleOcc, target);
          showToast('Evento movido.', () => core.undo());
        }
      } else {
        const hasRecurring = ids.some(id => Boolean(core.getEvent(id)?.recorrencia));
        const runMoveBatch = (scope) => {
          ids.forEach(id => {
            const ev = core.getEvent(id);
            if (ev && ev.inicio) {
              const occ = findOccByKey(id);
              if (occ) moveEventToDate(occ, target, ev.recorrencia ? scope : undefined);
            }
          });
          clearSelection();
          showToast('Evento(s) movido(s).', () => core.undo());
        };
        if (hasRecurring) promptRecurringScope(runMoveBatch);
        else runMoveBatch();
      }
    });
  }

  /* ==========================================================================
     TELA B: REDESENHO "ADICIONAR / EDITAR EVENTO" (PAINEL ~448px, ZERO NATIVOS)
     - Cabeçalho fixo com faixa de cor, grade 2x5 de tipos, Mini Linha do Tempo
       08h-20h (sem barra amarela), AgDatePicker/AgTimePicker/AgRepeatPicker/AgSelect
     ========================================================================== */
  function openFullEditor(occKey, prefill = {}) {
    uiState.lastFocusedBeforeModal = document.activeElement;
    closeAllModals();

    const occ = occKey ? findOccByKey(occKey) : null;
    const isEdit = !!occ;
    const baseEv = occ ? occ.data : prefill;
    const savedDraft = !isEdit && !prefill.titulo && !prefill.pacienteNome ? loadDraft() : null;

    const now = new Date();
    const defaultStart = baseEv.inicio ? parseIso(baseEv.inicio) : (prefill.semData ? null : new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.max(8, now.getHours() + 1), 0));
    const defaultEnd = baseEv.fim ? parseIso(baseEv.fim) : (defaultStart ? addMin(defaultStart, getTipo(baseEv.tipo || 'consulta').duracao || 30) : null);

    let selType = baseEv.tipo || 'consulta';
    let selColor = baseEv.cor || null;
    let isFav = !!baseEv.favorito;
    let allDay = !!baseEv.diaInteiro;
    let startDateVal = defaultStart ? ymd(defaultStart) : '';
    let endDateVal = defaultEnd ? ymd(defaultEnd) : startDateVal;
    let startTimeVal = defaultStart ? hm(defaultStart) : '09:00';
    let endTimeVal = defaultEnd ? hm(defaultEnd) : '09:30';
    let reminders = Array.isArray(baseEv.lembretes)
      ? baseEv.lembretes.map(l => l.minutosAntes)
      : (getTipo(selType).lembretes || [10, 60]).slice();
    let anexos = Array.isArray(baseEv.anexos) ? baseEv.anexos.slice() : [];
    let selectedPatientId = baseEv.pacienteId || null;

    const activeAccent = () => selColor || getTipo(selType).cor;
    const allOrdered = orderedTipos();
    const gridTypes = allOrdered.slice(0, 10);
    const extraCustomTypes = allOrdered.slice(10);
    const freeSlots = findFreeSlots(defaultStart || new Date(), getTipo(selType).duracao || 30, 4);

    const overlay = createPortalEl('div', 'ag-modal-overlay is-drawer', 'ag-modal-editor');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'ag-editor-kicker-title');

    overlay.innerHTML = `
      <div class="ag-modal-dialog ag-drawer-v3">
        <div class="ag-drawer-accent-bar" id="ag-drawer-accent-bar" style="--drawer-accent:${activeAccent()};"></div>

        <header class="ag-editor-header">
          <div class="ag-editor-topbar">
            <span class="ag-editor-kicker" id="ag-editor-kicker-title">
              <span class="ag-color-dot" id="ag-ed-accent-dot" style="background:${activeAccent()};"></span>
              <span>${isEdit ? 'Editar evento' : 'Novo evento'}</span>
            </span>
            <div style="display:flex; align-items:center; gap:4px;">
              <button type="button" class="ag-btn-nav ${isFav ? 'is-active' : ''}" id="ag-ed-fav" title="Favoritar evento" aria-pressed="${isFav}" style="${isFav ? 'color:#fbbf24;' : ''}">
                ${svg('star', 15)}
              </button>
              <button type="button" class="ag-btn-nav" id="ag-editor-close" title="Fechar (Esc)" aria-label="Fechar">${svg('x', 16)}</button>
            </div>
          </div>

          ${savedDraft ? `
            <div class="ag-field-notice" id="ag-draft-banner" style="justify-content:space-between;">
              <span>Rascunho recuperável: "${esc(savedDraft.titulo || 'Sem título')}"</span>
              <div style="display:flex; gap:6px;">
                <button type="button" class="ag-btn-today" id="ag-restore-draft" style="height:22px; color:var(--ag-accent);">Restaurar</button>
                <button type="button" class="ag-btn-today" id="ag-discard-draft" style="height:22px;">Descartar</button>
              </div>
            </div>
          ` : ''}

          <div>
            <input type="text" class="ag-editor-title-input" id="ag-ed-title" value="${esc(baseEv.titulo || '')}" placeholder="Adicionar título">
            <div class="ag-field-error" id="ag-ed-title-err" style="display:none;"></div>
          </div>
          <input type="hidden" id="ag-ed-type" value="${esc(selType)}">
        </header>

        <div class="ag-editor-body">
          <!-- 1. TIPO DE EVENTO (GRADE 2x5 COMPACTA DE ÍCONE + NOME) -->
          <div class="ag-clean-section">
            <div class="ag-sec-head">
              <span class="ag-sec-kicker">Tipo de evento</span>
            </div>
            <div class="ag-type-grid" id="ag-ed-type-grid" role="radiogroup" aria-label="Tipo de evento">
              ${gridTypes.map(t => `
                <button type="button" class="ag-type-tile ${t.id === selType ? 'is-active' : ''}" data-type="${t.id}" style="--tile-color:${t.cor};" role="radio" aria-checked="${t.id === selType}" title="${esc(t.nome)}">
                  ${svg(t.icone || 'calendar', 15)}
                  <span>${esc(SHORT_TYPE_NAMES[t.id] || t.nome)}</span>
                </button>
              `).join('')}
            </div>
            ${extraCustomTypes.length ? `<div id="ag-ed-extra-types-slot" style="margin-top:4px;"></div>` : ''}
          </div>

          <!-- 2. BLOCO QUANDO (REORGANIZADO + MINI LINHA DO TEMPO 08h-20h) -->
          <div class="ag-clean-section">
            <div class="ag-sec-head">
              <span class="ag-sec-kicker">Quando</span>
              <label class="ag-switch-label" style="font-size:12px;">
                <span>Dia inteiro</span>
                <input type="checkbox" class="ag-switch" id="ag-ed-allday" ${allDay ? 'checked' : ''}>
              </label>
            </div>

            <!-- Linha 1: Data início -> Data término -->
            <div class="ag-when-row">
              <div id="ag-ed-sdate-slot" style="flex:1;"></div>
              <span class="ag-when-arrow">→</span>
              <div id="ag-ed-edate-slot" style="flex:1;"></div>
            </div>

            <!-- Linha 2: Hora início -> Hora término + duração calculada -->
            <div class="ag-when-row" id="ag-ed-time-row" style="${allDay ? 'display:none;' : ''}">
              <div id="ag-ed-stime-slot" style="flex:1;"></div>
              <span class="ag-when-arrow">→</span>
              <div id="ag-ed-etime-slot" style="flex:1;"></div>
              <span class="ag-duration-badge" id="ag-ed-duration" style="flex-shrink:0;">${defaultStart && defaultEnd ? fmtDuration(defaultStart, defaultEnd, allDay) : '30 min'}</span>
            </div>

            <div id="ag-ed-date-notice" style="display:none; font-size:11.5px; color:var(--ag-text-muted);"></div>

            <!-- Mini Linha do Tempo do Dia (08h-20h) substituindo a barra amarela -->
            <div class="ag-mini-timeline-card" id="ag-ed-timeline-card" style="${allDay || !startDateVal ? 'display:none;' : ''}">
              <div class="ag-mt-head">
                <span id="ag-mt-day-label">Agenda do dia</span>
                <span id="ag-mt-status-label" style="font-weight:500;">Sem conflitos</span>
              </div>
              <div class="ag-mt-track" id="ag-mt-track"></div>
              <div class="ag-mt-ticks">
                <span>08h</span><span>10h</span><span>12h</span><span>14h</span><span>16h</span><span>18h</span><span>20h</span>
              </div>
            </div>

            <!-- Aviso amigável de conflito -->
            <div id="ag-conflict-warning" style="display:none;"></div>

            <!-- Horários livres sugeridos -->
            ${!isEdit && freeSlots.length ? `
              <div class="ag-form-row" id="ag-free-slots-wrap" style="${(selType === 'retorno' || selType === 'consulta') ? '' : 'display:none;'}">
                <span style="font-size:11px; color:var(--ag-text-muted);">Horários livres sugeridos</span>
                <div class="ag-chip-group">
                  ${freeSlots.map(s => `
                    <button type="button" class="ag-toggle-chip" data-free-date="${s.date}" data-free-start="${s.time}" data-free-end="${s.endTime}">
                      ${s.date.slice(8)}/${s.date.slice(5, 7)} · ${s.time}
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <!-- Repetir (AgRepeatPicker com divulgação progressiva) -->
            <div class="ag-form-row">
              <label class="ag-label">Repetir</label>
              <div id="ag-ed-repeat-slot"></div>
            </div>
          </div>

          <!-- 3. BLOCO PACIENTE & LOCAL -->
          <div class="ag-clean-section" id="ag-ed-patient-section">
            <div class="ag-sec-head">
              <span class="ag-sec-kicker">Paciente e local</span>
              ${isEdit && baseEv.pacienteNome ? `
                <div style="display:flex; gap:6px;">
                  <button type="button" class="ag-btn-today" id="ag-ed-open-pront" style="height:22px; font-size:11px; color:var(--ag-accent);">Abrir prontuário</button>
                  <button type="button" class="ag-btn-today" id="ag-ed-new-rx" style="height:22px; font-size:11px; color:var(--ag-accent);">Nova prescrição</button>
                </div>
              ` : ''}
            </div>

            <div class="ag-quick-patient-wrap" id="ag-ed-patient-field">
              <span class="ag-ico-lead">${svg('search', 14)}</span>
              <input type="text" class="ag-quick-patient-input" id="ag-ed-patient" value="${esc(baseEv.pacienteNome || '')}" placeholder="Buscar paciente no prontuário…" autocomplete="off">
              <div id="ag-ed-patient-ac" style="position:absolute; left:0; right:0; top:100%; z-index:40;"></div>
            </div>

            <div class="ag-form-row" id="ag-ed-address-field" style="${selType === 'visita' ? '' : 'display:none;'}">
              <label class="ag-label" for="ag-ed-address">Endereço da visita domiciliar</label>
              <input type="text" class="ag-input" id="ag-ed-address" value="${esc(baseEv.endereco || '')}" placeholder="Rua, número, bairro, referência…">
            </div>

            <div class="ag-form-row">
              <input type="text" class="ag-input" id="ag-ed-local" value="${esc(baseEv.local || '')}" placeholder="Sala, consultório ou unidade…">
            </div>
          </div>

          <!-- 4. BLOCO DETALHES & LEMBRETES -->
          <div class="ag-clean-section">
            <div class="ag-sec-head">
              <span class="ag-sec-kicker">Detalhes</span>
              <div class="ag-mini-toolbar" style="margin:0;">
                <button type="button" class="ag-mini-tool-btn" id="ag-fmt-bold" title="Negrito">${svg('bold', 12)}</button>
                <button type="button" class="ag-mini-tool-btn" id="ag-fmt-list" title="Lista">${svg('list', 12)}</button>
                <button type="button" class="ag-mini-tool-btn" id="ag-ed-add-att" title="Adicionar anexo">${svg('paperclip', 12)} Anexo</button>
              </div>
            </div>

            <textarea class="ag-textarea" id="ag-ed-notes" rows="3" placeholder="Descrição, conduta ou observações clínicas…">${esc(baseEv.notas || '')}</textarea>
            <div class="ag-chip-group" id="ag-ed-att-list"></div>
            <input type="url" class="ag-input" id="ag-ed-link" value="${esc(baseEv.link || '')}" placeholder="Link (teleconsulta, exame, documento)…">

            <div class="ag-form-row" style="margin-top:4px;">
              <span style="font-size:11px; color:var(--ag-text-muted);">Lembretes</span>
              <div class="ag-chip-group" id="ag-ed-rem-chips">
                ${[10, 60, 1440].map(min => `
                  <button type="button" class="ag-toggle-chip ${reminders.includes(min) ? 'is-active' : ''}" data-rem-min="${min}">${fmtLembrete(min)}</button>
                `).join('')}
                <button type="button" class="ag-toggle-chip" id="ag-ed-rem-custom">+ Outro</button>
              </div>
              <div id="ag-ed-rem-custom-row" style="display:none; gap:6px; align-items:center; margin-top:4px;">
                <input type="number" min="1" max="10080" class="ag-input" id="ag-ed-rem-custom-val" placeholder="Minutos antes" style="width:130px !important;">
                <button type="button" class="ag-btn-secondary" id="ag-ed-rem-custom-add" style="height:34px;">Adicionar</button>
              </div>
            </div>
          </div>

          <!-- 5. MAIS OPÇÕES (RECOLHÍVEL) -->
          <div class="ag-clean-section">
            <button type="button" class="ag-collapsible-trigger" id="ag-ed-more-toggle" aria-expanded="false">
              <span>Mais opções (cor, prioridade, status, visibilidade)</span>
              ${svg('chevD', 14)}
            </button>
            <div id="ag-ed-more-body" style="display:none; flex-direction:column; gap:12px; padding-top:8px;">
              <div class="ag-form-grid-2">
                <div class="ag-form-row">
                  <label class="ag-label">Status</label>
                  <div id="ag-ed-status-slot"></div>
                </div>
                <div class="ag-form-row">
                  <label class="ag-label">Prioridade</label>
                  <div id="ag-ed-priority-slot"></div>
                </div>
              </div>
              <div class="ag-form-row">
                <label class="ag-label">Visibilidade</label>
                <div id="ag-ed-vis-slot"></div>
              </div>
              <div class="ag-form-row">
                <label class="ag-label" for="ag-ed-participants">Participantes</label>
                <input type="text" class="ag-input" id="ag-ed-participants" value="${esc(baseEv.participantes || '')}" placeholder="Nomes ou e-mails separados por vírgula">
              </div>
              <div class="ag-form-row">
                <label class="ag-label">Cor personalizada</label>
                <div class="ag-color-swatches" id="ag-ed-swatches">
                  <button type="button" class="ag-swatch ${!selColor ? 'is-active' : ''}" data-c="" style="background:${getTipo(selType).cor};" title="Cor padrão do tipo"></button>
                  ${core.CORES.map(c => `<button type="button" class="ag-swatch ${selColor === c ? 'is-active' : ''}" data-c="${c}" style="background:${c};"></button>`).join('')}
                </div>
              </div>
              <button type="button" class="ag-btn-secondary" id="ag-ed-save-template" style="height:32px; font-size:12px; width:fit-content;">
                ${svg('template', 13)} Salvar como modelo
              </button>
            </div>
          </div>
        </div>

        <footer class="ag-modal-footer">
          <div>
            ${isEdit
              ? `<button type="button" class="ag-btn-danger-ghost" id="ag-ed-delete">${svg('trash', 14)} <span>Excluir</span></button>`
              : `<button type="button" class="ag-btn-today" id="ag-ed-cancel" style="height:36px;">Cancelar</button>`}
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            ${isEdit ? `<button type="button" class="ag-btn-today" id="ag-ed-cancel" style="height:36px;">Cancelar</button>` : `<button type="button" class="ag-btn-secondary" id="ag-ed-save-another" style="height:36px; font-size:12.5px;">Salvar e criar outro</button>`}
            <button type="button" class="ag-btn-cta" id="ag-ed-save" style="height:36px; padding:0 18px;" title="Salvar (Ctrl+Enter)">Salvar</button>
          </div>
        </footer>
      </div>
    `;

    // Monta TODOS os componentes personalizados (ZERO nativos)
    const getRange = () => ({ start: startDateVal, end: endDateVal, accent: activeAccent() });

    const sDateComp = createDatePicker({
      id: 'ag-ed-start-date', value: startDateVal, ariaLabel: 'Data de início', getRange,
      onChange: (v) => { startDateVal = v; syncWhenAndTimeline(); }
    });
    const eDateComp = createDatePicker({
      id: 'ag-ed-end-date', value: endDateVal, ariaLabel: 'Data de término', getRange,
      onChange: (v) => { endDateVal = v; syncWhenAndTimeline(); }
    });
    const sTimeComp = createTimePicker({
      id: 'ag-ed-start-time', value: startTimeVal, ariaLabel: 'Hora de início',
      onChange: (v) => {
        startTimeVal = v;
        if (startDateVal === endDateVal && parseIso(`${startDateVal}T${endTimeVal}`) <= parseIso(`${startDateVal}T${startTimeVal}`)) {
          endTimeVal = hm(addMin(parseIso(`${startDateVal}T${startTimeVal}`), getTipo(selType).duracao || 30));
          eTimeComp.setValue(endTimeVal);
        }
        syncWhenAndTimeline();
      }
    });
    const eTimeComp = createTimePicker({
      id: 'ag-ed-end-time', value: endTimeVal, ariaLabel: 'Hora de término',
      getStartRef: () => startDateVal === endDateVal ? startTimeVal : null,
      onChange: (v) => { endTimeVal = v; syncWhenAndTimeline(); }
    });
    const repeatComp = createRepeatPicker({
      value: baseEv.recorrencia || null,
      getRefDate: () => startDateVal ? parseYmd(startDateVal) : new Date()
    });
    const statusSelect = createSelect({
      id: 'ag-ed-status', value: baseEv.status || 'pendente', searchable: false, ariaLabel: 'Status',
      options: core.STATUS.map(s => ({ value: s.id, label: s.nome, color: s.cor }))
    });
    const prioritySelect = createSelect({
      id: 'ag-ed-priority', value: baseEv.prioridade || 'normal', searchable: false, ariaLabel: 'Prioridade',
      options: [
        { value: 'baixa', label: 'Baixa', color: '#94a3b8' },
        { value: 'normal', label: 'Normal', color: '#38bdf8' },
        { value: 'alta', label: 'Alta', color: '#fb7185' }
      ]
    });
    const visSelect = createSelect({
      id: 'ag-ed-vis', value: baseEv.visibilidade || 'pessoal', searchable: false, ariaLabel: 'Visibilidade',
      options: [
        { value: 'pessoal', label: 'Pessoal (somente você)' },
        { value: 'unidade', label: 'Da unidade (equipe)' }
      ]
    });

    overlay.querySelector('#ag-ed-sdate-slot').appendChild(sDateComp);
    overlay.querySelector('#ag-ed-edate-slot').appendChild(eDateComp);
    overlay.querySelector('#ag-ed-stime-slot').appendChild(sTimeComp);
    overlay.querySelector('#ag-ed-etime-slot').appendChild(eTimeComp);
    overlay.querySelector('#ag-ed-repeat-slot').appendChild(repeatComp);
    overlay.querySelector('#ag-ed-status-slot').appendChild(statusSelect);
    overlay.querySelector('#ag-ed-priority-slot').appendChild(prioritySelect);
    overlay.querySelector('#ag-ed-vis-slot').appendChild(visSelect);

    // Calendários personalizados extras se existirem além dos 10
    if (extraCustomTypes.length) {
      overlay.querySelector('#ag-ed-extra-types-slot').appendChild(createSelect({
        value: extraCustomTypes.some(t => t.id === selType) ? selType : '',
        compact: true, placeholder: 'Outros calendários…',
        options: extraCustomTypes.map(t => ({ value: t.id, label: t.nome, color: t.cor })),
        onChange: (v) => applySelectedType(v)
      }));
    }

    document.body.appendChild(overlay);
    setTimeout(() => document.getElementById('ag-ed-title')?.focus(), 35);

    const renderAttachments = () => {
      const box = overlay.querySelector('#ag-ed-att-list');
      if (!box) return;
      if (!anexos.length) { box.innerHTML = ''; return; }
      box.innerHTML = anexos.map((a, i) => `
        <span class="ag-toggle-chip is-active" style="display:inline-flex; align-items:center; gap:5px;">
          ${svg('paperclip', 11)} ${esc(a.nome)}
          <button type="button" data-del-att="${i}" style="border:none; background:none; color:inherit; cursor:pointer; padding:0;">×</button>
        </span>
      `).join('');
      box.querySelectorAll('[data-del-att]').forEach(b => {
        b.addEventListener('click', () => { anexos.splice(Number(b.dataset.delAtt), 1); renderAttachments(); });
      });
    };
    renderAttachments();

    /* Atualiza duração, auto-correção de datas, conflitos e Mini Linha do Tempo (08h-20h) */
    function syncWhenAndTimeline() {
      startDateVal = overlay.querySelector('#ag-ed-start-date').value;
      endDateVal = overlay.querySelector('#ag-ed-end-date').value;
      startTimeVal = overlay.querySelector('#ag-ed-start-time').value || '09:00';
      endTimeVal = overlay.querySelector('#ag-ed-end-time').value || '09:30';
      const isAll = overlay.querySelector('#ag-ed-allday').checked;
      const noticeEl = overlay.querySelector('#ag-ed-date-notice');
      const durEl = overlay.querySelector('#ag-ed-duration');
      const confEl = overlay.querySelector('#ag-conflict-warning');
      const tlCard = overlay.querySelector('#ag-ed-timeline-card');

      noticeEl.style.display = 'none';
      if (!startDateVal) {
        if (durEl) durEl.textContent = 'Sem data';
        confEl.style.display = 'none';
        tlCard.style.display = 'none';
        return;
      }

      if (!endDateVal || endDateVal < startDateVal) {
        if (endDateVal && endDateVal < startDateVal) {
          noticeEl.style.display = 'block';
          noticeEl.textContent = 'Data de término ajustada para acompanhar o início.';
        }
        endDateVal = startDateVal;
        eDateComp.setValue(endDateVal);
      }

      const dStart = parseIso(`${startDateVal}T${isAll ? '00:00' : startTimeVal}`);
      let dEnd = parseIso(`${endDateVal}T${isAll ? '23:59' : endTimeVal}`);
      if (!isAll && dEnd <= dStart) {
        dEnd = addMin(dStart, 30);
        endDateVal = ymd(dEnd);
        endTimeVal = hm(dEnd);
        eDateComp.setValue(endDateVal);
        eTimeComp.setValue(endTimeVal);
        noticeEl.style.display = 'block';
        noticeEl.textContent = 'Hora de término ajustada automaticamente (+30 min).';
      }

      if (durEl) durEl.textContent = fmtDuration(dStart, dEnd, isAll);

      // Conflitos & Mini Linha do Tempo (08h–20h = 720 min)
      if (!isAll) {
        const confs = conflitos(toIso(dStart), toIso(dEnd), occ?.key, occ?.id);
        tlCard.style.display = 'flex';
        const d0 = parseYmd(startDateVal);
        overlay.querySelector('#ag-mt-day-label').textContent = `Linha do tempo · ${d0.getDate()} ${MESES_CURTOS[d0.getMonth()]}`;
        const stLbl = overlay.querySelector('#ag-mt-status-label');

        const dayOccs = occurrences(startOfDay(d0), endOfDay(d0), o => !o.data.diaInteiro && o.data.status !== 'cancelado' && o.key !== occ?.key && o.id !== occ?.id);
        const min0 = 8 * 60, spanMin = 12 * 60; // 08h -> 20h
        const toPct = (dateObj) => Math.max(0, Math.min(100, (((dateObj.getHours() * 60 + dateObj.getMinutes()) - min0) / spanMin) * 100));

        let trackHtml = dayOccs.map(o => {
          const l = toPct(o.start), r = toPct(o.end);
          if (r <= l) return '';
          return `<div class="ag-mt-existing" style="left:${l}%; width:${Math.max(2, r - l)}%;" title="${hm(o.start)}–${hm(o.end)} ${esc(o.data.titulo || getTipo(o.data.tipo).nome)}"></div>`;
        }).join('');

        const curL = toPct(dStart), curR = toPct(dEnd);
        trackHtml += `<div class="ag-mt-current ${confs.length ? 'has-conflict' : ''}" style="left:${curL}%; width:${Math.max(2.5, curR - curL)}%; --mt-color:${activeAccent()};" title="Novo horário: ${startTimeVal}–${endTimeVal}"></div>`;
        overlay.querySelector('#ag-mt-track').innerHTML = trackHtml;

        if (confs.length) {
          stLbl.textContent = `${confs.length} conflito(s)`;
          stLbl.style.color = 'var(--ag-danger)';
          confEl.style.display = 'flex';
          confEl.className = 'ag-conflict-banner';
          const firstC = confs[0];
          confEl.innerHTML = `
            <span style="display:flex; align-items:center; gap:6px;">${svg('alertTriangle', 14)} Conflito com "${esc(firstC.data.titulo || getTipo(firstC.data.tipo).nome)}" (${hm(firstC.start)}–${hm(firstC.end)})</span>
            <button type="button" class="ag-btn-today" id="ag-view-confs" style="height:22px; color:var(--ag-danger); text-decoration:underline;">Ver</button>
          `;
          confEl.querySelector('#ag-view-confs')?.addEventListener('click', () => {
            showToast(`Conflito(s): ${confs.map(c => `${hm(c.start)} ${c.data.titulo || ''}`).join(' | ')}`);
          });
        } else {
          stLbl.textContent = 'Horário livre';
          stLbl.style.color = 'var(--ag-success)';
          confEl.style.display = 'none';
        }
      } else {
        tlCard.style.display = 'none';
        confEl.style.display = 'none';
      }
    }
    syncWhenAndTimeline();

    // Permite que alterações programáticas nos hidden inputs também disparem syncWhenAndTimeline
    ['#ag-ed-start-date', '#ag-ed-end-date', '#ag-ed-start-time', '#ag-ed-end-time'].forEach(sel => {
      overlay.querySelector(sel)?.addEventListener('change', syncWhenAndTimeline);
    });

    const persistDraft = core.debounce(() => {
      if (isEdit) return;
      saveDraft({
        titulo: overlay.querySelector('#ag-ed-title')?.value,
        tipo: selType,
        pacienteNome: overlay.querySelector('#ag-ed-patient')?.value,
        local: overlay.querySelector('#ag-ed-local')?.value,
        notas: overlay.querySelector('#ag-ed-notes')?.value
      });
    }, 350);

    overlay.querySelector('#ag-restore-draft')?.addEventListener('click', () => {
      if (!savedDraft) return;
      overlay.querySelector('#ag-ed-title').value = savedDraft.titulo || '';
      overlay.querySelector('#ag-ed-patient').value = savedDraft.pacienteNome || '';
      overlay.querySelector('#ag-ed-local').value = savedDraft.local || '';
      overlay.querySelector('#ag-ed-notes').value = savedDraft.notas || '';
      overlay.querySelector('#ag-draft-banner')?.remove();
    });
    overlay.querySelector('#ag-discard-draft')?.addEventListener('click', () => { clearDraft(); overlay.querySelector('#ag-draft-banner')?.remove(); });

    function applySelectedType(tid) {
      selType = tid;
      overlay.querySelector('#ag-ed-type').value = selType;
      overlay.querySelectorAll('#ag-ed-type-grid .ag-type-tile').forEach(tile => {
        const active = tile.dataset.type === selType;
        tile.classList.toggle('is-active', active);
        tile.setAttribute('aria-checked', String(active));
      });
      const tObj = getTipo(selType);
      const acc = activeAccent();
      overlay.querySelector('#ag-ed-accent-dot').style.background = acc;
      overlay.querySelector('#ag-drawer-accent-bar').style.setProperty('--drawer-accent', acc);
      const addrField = overlay.querySelector('#ag-ed-address-field');
      if (addrField) addrField.style.display = selType === 'visita' ? '' : 'none';
      const fsWrap = overlay.querySelector('#ag-free-slots-wrap');
      if (fsWrap) fsWrap.style.display = (selType === 'retorno' || selType === 'consulta') ? '' : 'none';
      if (!isEdit && !overlay.querySelector('#ag-ed-allday').checked && startDateVal && startTimeVal) {
        const endD = addMin(parseIso(`${startDateVal}T${startTimeVal}`), tObj.duracao || 30);
        endDateVal = ymd(endD); endTimeVal = hm(endD);
        eDateComp.setValue(endDateVal);
        eTimeComp.setValue(endTimeVal);
      }
      syncWhenAndTimeline();
      persistDraft();
    }

    overlay.querySelectorAll('#ag-ed-type-grid .ag-type-tile').forEach(tile => {
      tile.addEventListener('click', () => applySelectedType(tile.dataset.type));
    });

    overlay.querySelector('#ag-ed-fav')?.addEventListener('click', (e) => {
      isFav = !isFav;
      e.currentTarget.setAttribute('aria-pressed', String(isFav));
      e.currentTarget.style.color = isFav ? '#fbbf24' : '';
    });

    overlay.querySelector('#ag-ed-allday')?.addEventListener('change', (e) => {
      allDay = e.target.checked;
      overlay.querySelector('#ag-ed-time-row').style.display = allDay ? 'none' : '';
      syncWhenAndTimeline();
    });

    overlay.querySelectorAll('[data-free-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.querySelector('#ag-ed-allday').checked = false;
        allDay = false;
        overlay.querySelector('#ag-ed-time-row').style.display = '';
        startDateVal = btn.dataset.freeDate;
        endDateVal = btn.dataset.freeDate;
        startTimeVal = btn.dataset.freeStart;
        endTimeVal = btn.dataset.freeEnd;
        sDateComp.setValue(startDateVal);
        eDateComp.setValue(endDateVal);
        sTimeComp.setValue(startTimeVal);
        eTimeComp.setValue(endTimeVal);
        syncWhenAndTimeline();
      });
    });

    bindPatientAutocomplete(
      overlay.querySelector('#ag-ed-patient'),
      overlay.querySelector('#ag-ed-patient-ac'),
      (p) => { selectedPatientId = p.id; persistDraft(); },
      () => { selectedPatientId = null; persistDraft(); }
    );

    overlay.querySelector('#ag-ed-open-pront')?.addEventListener('click', () => { closeAllModals(); abrirProntuarioPaciente(baseEv.pacienteId, baseEv.pacienteNome); });
    overlay.querySelector('#ag-ed-new-rx')?.addEventListener('click', () => { closeAllModals(); switchToPrescription(baseEv.pacienteNome); });

    const notesEl = overlay.querySelector('#ag-ed-notes');
    overlay.querySelector('#ag-fmt-bold')?.addEventListener('click', () => {
      const s = notesEl.selectionStart, e = notesEl.selectionEnd;
      notesEl.value = notesEl.value.slice(0, s) + `**${notesEl.value.slice(s, e) || 'texto'}**` + notesEl.value.slice(e);
      notesEl.focus();
    });
    overlay.querySelector('#ag-fmt-list')?.addEventListener('click', () => {
      const s = notesEl.selectionStart;
      notesEl.value = notesEl.value.slice(0, s) + `\n- ` + notesEl.value.slice(s);
      notesEl.focus();
    });
    overlay.querySelector('#ag-ed-add-att')?.addEventListener('click', () => {
      anexos.push({ id: uid('att_'), nome: `Anexo ${anexos.length + 1}.pdf` });
      renderAttachments();
    });

    overlay.querySelectorAll('#ag-ed-rem-chips [data-rem-min]').forEach(chip => {
      chip.addEventListener('click', () => {
        const min = Number(chip.dataset.remMin);
        if (reminders.includes(min)) reminders = reminders.filter(x => x !== min);
        else reminders.push(min);
        chip.classList.toggle('is-active', reminders.includes(min));
      });
    });
    overlay.querySelector('#ag-ed-rem-custom')?.addEventListener('click', () => {
      const r = overlay.querySelector('#ag-ed-rem-custom-row');
      r.style.display = r.style.display === 'none' ? 'flex' : 'none';
    });
    overlay.querySelector('#ag-ed-rem-custom-add')?.addEventListener('click', () => {
      const val = parseInt(overlay.querySelector('#ag-ed-rem-custom-val').value, 10);
      if (val > 0 && !reminders.includes(val)) {
        reminders.push(val);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-toggle-chip is-active';
        btn.textContent = fmtLembrete(val);
        btn.addEventListener('click', () => { reminders = reminders.filter(x => x !== val); btn.remove(); });
        overlay.querySelector('#ag-ed-rem-custom').before(btn);
        overlay.querySelector('#ag-ed-rem-custom-val').value = '';
      }
    });

    overlay.querySelector('#ag-ed-more-toggle')?.addEventListener('click', (e) => {
      const body = overlay.querySelector('#ag-ed-more-body');
      const openNow = body.style.display === 'none';
      body.style.display = openNow ? 'flex' : 'none';
      e.currentTarget.setAttribute('aria-expanded', String(openNow));
    });

    overlay.querySelectorAll('#ag-ed-swatches .ag-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        selColor = sw.dataset.c || null;
        overlay.querySelectorAll('#ag-ed-swatches .ag-swatch').forEach(x => x.classList.toggle('is-active', x === sw));
        const acc = activeAccent();
        overlay.querySelector('#ag-ed-accent-dot').style.background = acc;
        overlay.querySelector('#ag-drawer-accent-bar').style.setProperty('--drawer-accent', acc);
        syncWhenAndTimeline();
      });
    });

    overlay.querySelector('#ag-ed-save-template')?.addEventListener('click', () => {
      const t = overlay.querySelector('#ag-ed-title').value.trim() || getTipo(selType).nome;
      addModelo({ nome: t, tipo: selType, hora: startTimeVal || '09:00', duracao: 30, lembretes: reminders });
      showToast(`Modelo "${t}" salvo!`);
    });

    ['#ag-ed-title', '#ag-ed-local', '#ag-ed-notes'].forEach(sel => overlay.querySelector(sel)?.addEventListener('input', persistDraft));

    const submitForm = (createAnother) => {
      const titleInput = overlay.querySelector('#ag-ed-title');
      const titleErr = overlay.querySelector('#ag-ed-title-err');
      const title = titleInput.value.trim();
      if (!title) {
        titleInput.classList.add('is-invalid');
        titleErr.textContent = 'Informe um título para o evento.';
        titleErr.style.display = 'block';
        titleInput.focus();
        return;
      }
      titleInput.classList.remove('is-invalid');
      titleErr.style.display = 'none';

      // T07.10: bloqueia submit se data digitada manualmente no AgDatePicker estiver inválida
      if (sDateComp.isInvalid?.() || eDateComp.isInvalid?.()) {
        showToast('Corrija a data inválida antes de salvar.');
        if (sDateComp.isInvalid?.()) sDateComp.focusInput?.();
        else eDateComp.focusInput?.();
        return;
      }

      const sd = sDateComp.getValue();
      const ed = eDateComp.getValue() || sd;
      const st = sTimeComp.getValue() || '09:00';
      const et = eTimeComp.getValue() || '09:30';
      const isAll = overlay.querySelector('#ag-ed-allday').checked;

      const patch = {
        titulo: title,
        tipo: selType,
        cor: selColor,
        favorito: isFav,
        diaInteiro: isAll,
        inicio: sd ? `${sd}T${isAll ? '00:00' : st}` : null,
        fim: sd ? `${ed}T${isAll ? '23:59' : et}` : null,
        recorrencia: repeatComp.getValue(),
        pacienteId: selectedPatientId,
        pacienteNome: overlay.querySelector('#ag-ed-patient').value.trim() || null,
        endereco: overlay.querySelector('#ag-ed-address').value.trim(),
        local: overlay.querySelector('#ag-ed-local').value.trim(),
        notas: overlay.querySelector('#ag-ed-notes').value.trim(),
        link: overlay.querySelector('#ag-ed-link').value.trim(),
        anexos,
        lembretes: reminders.map(m => ({ minutosAntes: m })),
        status: statusSelect.getValue(),
        prioridade: prioritySelect.getValue(),
        visibilidade: visSelect.getValue(),
        participantes: overlay.querySelector('#ag-ed-participants').value.trim()
      };

      if (isEdit) {
        // T07.1: para eventos recorrentes, fecha apenas o editor antes de abrir #ag-scope-modal (nunca destrói o modal de escopo)
        if (occ.recorrente) {
          overlay.remove();
          handleRecurrenceUpdate(occ, patch, (updatedRes) => {
            if (!updatedRes) {
              showToast('Não foi possível salvar a alteração (verifique sua conexão). Rascunho mantido.');
              return;
            }
            clearSelection();
            if (createAnother) {
              showToast('Evento salvo! Pronto para o próximo.');
              openFullEditor(null, { tipo: selType, inicio: patch.inicio, fim: patch.fim });
            } else {
              showToast('Evento atualizado!', () => core.undo());
            }
          });
          return;
        }
        const updated = handleRecurrenceUpdate(occ, patch);
        if (!updated) {
          showToast('Não foi possível salvar a alteração (verifique sua conexão). Rascunho mantido.');
          return;
        }
      } else {
        const created = addEvent(patch);
        if (!created) {
          showToast('Sem conexão com a nuvem — evento não salvo. Rascunho preservado.');
          return;
        }
        clearDraft();
      }
      clearSelection();

      if (createAnother) {
        showToast('Evento salvo! Pronto para o próximo.');
        openFullEditor(null, { tipo: selType, inicio: patch.inicio, fim: patch.fim });
      } else {
        closeAllModals();
        showToast(isEdit ? 'Evento atualizado!' : 'Evento criado com sucesso!', () => core.undo());
      }
    };

    overlay.querySelector('#ag-editor-close')?.addEventListener('click', closeAllModals);
    overlay.querySelector('#ag-ed-cancel')?.addEventListener('click', closeAllModals);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeAllModals(); });
    overlay.querySelector('#ag-ed-save')?.addEventListener('click', () => submitForm(false));
    overlay.querySelector('#ag-ed-save-another')?.addEventListener('click', () => submitForm(true));

    let deleteArmed = false;
    overlay.querySelector('#ag-ed-delete')?.addEventListener('click', (e) => {
      if (!deleteArmed) {
        deleteArmed = true;
        e.currentTarget.innerHTML = `${svg('alertTriangle', 14)} <span>Confirmar?</span>`;
        e.currentTarget.style.background = 'var(--ag-danger-bg)';
        setTimeout(() => { deleteArmed = false; }, 4000);
        return;
      }
      // T07.2: fecha apenas o editor para não destruir #ag-scope-modal em eventos recorrentes
      overlay.remove();
      handleRecurrenceDelete(occ);
    });

    overlay.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submitForm(false); }
    });
  }

  function confirmInlineDelete(occ) {
    handleRecurrenceDelete(occ);
  }

  function handleRecurrenceUpdate(occ, patch, onDone) {
    if (occ.recorrente) {
      promptRecurringScope((scope) => {
        const res = applyToOccurrence(occ, patch, scope);
        if (typeof onDone === 'function') onDone(res);
      });
      return 'prompting';
    }
    const res = updateEvent(occ.id, patch);
    if (typeof onDone === 'function') onDone(res);
    return res;
  }

  function handleRecurrenceDelete(occ) {
    const doDelete = () => {
      if (occ.recorrente) {
        promptRecurringScope((scope) => {
          const res = deleteOccurrence(occ, scope);
          if (res !== null) showToast('Evento excluído.', () => core.undo());
        });
      } else {
        const res = deleteEvent(occ.id);
        if (res !== null) showToast('Evento excluído.', () => core.undo());
      }
    };
    const evTitle = (occ && occ.data && occ.data.titulo) || (occ && occ.titulo) || '';
    if (window.PrescriptAdminGuard && typeof window.PrescriptAdminGuard.requireAuth === 'function') {
      window.PrescriptAdminGuard.requireAuth(
        `Excluir agendamento${evTitle ? ` "${evTitle}"` : ''}`,
        doDelete
      );
    } else {
      doDelete();
    }
  }

  function promptRecurringScope(callback) {
    const modal = createPortalEl('div', 'ag-modal-overlay', 'ag-scope-modal');
    modal.innerHTML = `
      <div class="ag-modal-dialog" style="width:380px;">
        <header class="ag-modal-header">
          <h3 class="ag-modal-title">Evento recorrente</h3>
          <button type="button" class="ag-btn-nav" id="scope-close">${svg('x', 14)}</button>
        </header>
        <div class="ag-modal-body">
          <p style="font-size:13px; color:var(--ag-text-secondary); margin:0;">Deseja aplicar esta ação em:</p>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <button type="button" class="ag-btn-secondary" style="justify-content:flex-start;" id="scope-este">Apenas esta ocorrência</button>
            <button type="button" class="ag-btn-secondary" style="justify-content:flex-start;" id="scope-seguintes">Esta e todas as seguintes</button>
            <button type="button" class="ag-btn-secondary" style="justify-content:flex-start;" id="scope-todos">Todas as ocorrências da série</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const done = (sc) => { modal.remove(); if (sc) callback(sc); };
    modal.querySelector('#scope-close')?.addEventListener('click', () => done(null));
    modal.querySelector('#scope-este')?.addEventListener('click', () => done('este'));
    modal.querySelector('#scope-seguintes')?.addEventListener('click', () => done('seguintes'));
    modal.querySelector('#scope-todos')?.addEventListener('click', () => done('todos'));
  }

  function closeAllModals() {
    detachQuickOutside();
    closeActivePopup?.();
    ['ag-quick-popover', 'ag-modal-editor', 'ag-briefing-modal', 'ag-natural-modal', 'ag-shortcuts-modal', 'ag-plantao-modal', 'ag-move-modal', 'ag-scope-modal'].forEach(id => {
      document.getElementById(id)?.remove();
    });
    if (uiState.lastFocusedBeforeModal && typeof uiState.lastFocusedBeforeModal.focus === 'function') {
      try { uiState.lastFocusedBeforeModal.focus(); } catch (e) {}
      uiState.lastFocusedBeforeModal = null;
    }
  }

  /* --------------------------------------------------------------------------
     8. DIÁLOGOS ESPECIAIS: TEXTO NATURAL, PLANTÃO, ATALHOS (?), BRIEFING, LEMBRETES
     -------------------------------------------------------------------------- */
  function openNaturalTextDialog() {
    closeAllModals();
    const modal = createPortalEl('div', 'ag-modal-overlay', 'ag-natural-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="ag-modal-dialog" style="width:480px;">
        <header class="ag-modal-header">
          <h3 class="ag-modal-title">${svg('sparkle', 16)} Criar por Texto Natural</h3>
          <button type="button" class="ag-btn-nav" id="ag-nat-close">${svg('x', 14)}</button>
        </header>
        <div class="ag-modal-body">
          <p style="font-size:12.5px; color:var(--ag-text-secondary); margin:0;">
            Digite em português livre: <em>"Retorno da Maria dia 12 às 14h por 30 min"</em> ou <em>"Visita domiciliar amanhã às 10h"</em>.
          </p>
          <input type="text" class="ag-input" id="ag-natural-input" placeholder="Ex: Retorno da Maria dia 12 às 14h por 30 min">
          <div id="ag-natural-preview" class="ag-editor-section" style="display:none;"></div>
        </div>
        <footer class="ag-modal-footer">
          <button type="button" class="ag-btn-secondary" id="ag-nat-edit">Editar completo</button>
          <div style="display:flex; gap:8px;">
            <button type="button" class="ag-btn-secondary" id="ag-nat-cancel">Cancelar</button>
            <button type="button" class="ag-btn-cta" id="ag-natural-confirm">Criar evento</button>
          </div>
        </footer>
      </div>
    `;
    document.body.appendChild(modal);
    const input = modal.querySelector('#ag-natural-input');
    const prev = modal.querySelector('#ag-natural-preview');
    setTimeout(() => input?.focus(), 30);

    const buildEventData = () => {
      const parsed = parseNatural(input.value);
      const start = parsed.data ? `${parsed.data}T${parsed.hora || '09:00'}` : toIso(new Date());
      const dur = parsed.duracao || getTipo(parsed.tipo).duracao || 30;
      const end = parsed.diaInteiro ? `${(parsed.data || ymd(new Date()))}T23:59` : toIso(addMin(parseIso(start), dur));
      return { parsed, ev: { titulo: parsed.titulo || input.value.trim(), tipo: parsed.tipo, inicio: start, fim: end, diaInteiro: parsed.diaInteiro, pacienteId: parsed.pacienteId, pacienteNome: parsed.pacienteNome } };
    };

    input?.addEventListener('input', () => {
      if (!input.value.trim()) { prev.style.display = 'none'; return; }
      const { parsed, ev } = buildEventData();
      const t = getTipo(ev.tipo);
      prev.style.display = 'flex';
      prev.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <strong style="font-size:14px;">${esc(ev.titulo)}</strong>
          <span class="ag-status-pill" style="--st-color:${t.cor};">${esc(t.nome)}</span>
        </div>
        <div style="font-size:12px; color:var(--ag-text-secondary); display:flex; flex-wrap:wrap; gap:10px;">
          <span>Data: <strong>${parsed.data ? fmt(parseYmd(parsed.data), { day: '2-digit', month: 'short' }) : 'Hoje'}</strong></span>
          <span>Hora: <strong>${parsed.diaInteiro ? 'Dia inteiro' : (parsed.hora || '09:00')}</strong></span>
          <span>Duração: <strong>${parsed.duracao || t.duracao || 30} min</strong></span>
          ${parsed.pacienteNome ? `<span>Paciente: <strong>${esc(parsed.pacienteNome)}</strong></span>` : ''}
        </div>
      `;
    });

    const closeNat = () => modal.remove();
    modal.querySelector('#ag-nat-close')?.addEventListener('click', closeNat);
    modal.querySelector('#ag-nat-cancel')?.addEventListener('click', closeNat);
    modal.querySelector('#ag-nat-edit')?.addEventListener('click', () => {
      const { ev } = buildEventData();
      closeNat();
      openFullEditor(null, ev);
    });
    const confirmNat = () => {
      if (!input.value.trim()) return;
      const { ev } = buildEventData();
      addEvent(ev);
      closeNat();
      showToast('Evento criado por texto natural!', () => core.undo());
    };
    modal.querySelector('#ag-natural-confirm')?.addEventListener('click', confirmNat);
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmNat(); } });
  }

  function openPlantaoDialog() {
    closeAllModals();
    const modal = createPortalEl('div', 'ag-modal-overlay', 'ag-plantao-modal');
    modal.innerHTML = `
      <div class="ag-modal-dialog" style="width:420px;">
        <header class="ag-modal-header">
          <h3 class="ag-modal-title">${svg('moon', 15)} Gerar Escala de Plantão</h3>
          <button type="button" class="ag-btn-nav" id="ag-pl-close">${svg('x', 14)}</button>
        </header>
        <div class="ag-modal-body">
          <div class="ag-form-grid-2">
            <div class="ag-form-row">
              <label class="ag-label">Regime</label>
              <div id="ag-pl-tipo-slot"></div>
            </div>
            <div class="ag-form-row">
              <label class="ag-label">Quantidade de ciclos</label>
              <input type="number" min="1" max="30" class="ag-input" id="ag-pl-qtd" value="6">
            </div>
          </div>
          <div class="ag-form-grid-2">
            <div class="ag-form-row">
              <label class="ag-label">Data de início</label>
              <div id="ag-pl-date-slot"></div>
            </div>
            <div class="ag-form-row">
              <label class="ag-label">Hora de início</label>
              <div id="ag-pl-hora-slot"></div>
            </div>
          </div>
        </div>
        <footer class="ag-modal-footer">
          <button type="button" class="ag-btn-secondary" id="ag-pl-cancel">Cancelar</button>
          <button type="button" class="ag-btn-cta" id="ag-pl-save">Gerar escala</button>
        </footer>
      </div>
    `;
    const plTipo = createSelect({
      id: 'ag-pl-tipo', value: '12x36', searchable: false, ariaLabel: 'Regime de plantão',
      options: [
        { value: '12x36', label: '12x36 (12h)' },
        { value: '24x48', label: '24x48 (24h)' },
        { value: '24x72', label: '24x72 (24h)' },
        { value: '6x1', label: '6x1 (8h)' }
      ]
    });
    const plDate = createDatePicker({ id: 'ag-pl-date', value: ymd(uiState.currentDate), ariaLabel: 'Data de início do plantão' });
    const plHora = createTimePicker({ id: 'ag-pl-hora', value: '07:00', ariaLabel: 'Hora de início do plantão' });
    modal.querySelector('#ag-pl-tipo-slot').appendChild(plTipo);
    modal.querySelector('#ag-pl-date-slot').appendChild(plDate);
    modal.querySelector('#ag-pl-hora-slot').appendChild(plHora);

    document.body.appendChild(modal);
    const closePl = () => { closeActivePopup?.(); modal.remove(); };
    modal.querySelector('#ag-pl-close')?.addEventListener('click', closePl);
    modal.querySelector('#ag-pl-cancel')?.addEventListener('click', closePl);
    modal.querySelector('#ag-pl-save')?.addEventListener('click', () => {
      if (plDate.isInvalid?.() || !plDate.getValue()) {
        showToast('Informe uma data de início válida para o plantão.');
        plDate.focusInput?.();
        return;
      }
      const res = gerarEscala({
        tipoEscala: plTipo.getValue(),
        dataInicio: plDate.getValue(),
        horaInicio: plHora.getValue(),
        quantidade: parseInt(modal.querySelector('#ag-pl-qtd').value, 10) || 6
      });
      if (res && res.evento) {
        addEvent(res.evento);
        closePl();
        showToast(`Escala criada (${res.length} plantões).${res.conflitos.length ? ` Atenção: ${res.conflitos.length} conflito(s).` : ''}`, () => core.undo());
      }
    });
  }

  function openShortcutsModal() {
    closeAllModals();
    const modal = createPortalEl('div', 'ag-modal-overlay', 'ag-shortcuts-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const rows = [
      ['Novo evento', 'N'],
      ['Ir para hoje', 'T'],
      ['Visões: Dia / Semana / Mês / Lista', 'D · S · M · L'],
      ['Período anterior / próximo', '← · →'],
      ['Focar busca', '/'],
      ['Excluir evento(s) selecionado(s)', 'Del'],
      ['Desfazer / Refazer', 'Ctrl+Z · Ctrl+Y'],
      ['Selecionar intervalo de dias (Mês)', 'Arrastar ou Shift+Clique'],
      ['Selecionar dias ou eventos avulsos', 'Ctrl/Cmd+Clique'],
      ['Menu contextual completo', 'Botão direito'],
      ['Cancelar seleção / fechar modal', 'Esc'],
      ['Alternar Prescrição ↔ Agenda', 'Alt+A']
    ];
    modal.innerHTML = `
      <div class="ag-modal-dialog" style="width:440px;">
        <header class="ag-modal-header">
          <h3 class="ag-modal-title">${svg('help', 15)} Atalhos de Teclado</h3>
          <button type="button" class="ag-btn-nav" id="ag-kb-close">${svg('x', 14)}</button>
        </header>
        <div class="ag-modal-body" style="gap:2px;">
          ${rows.map(([desc, key]) => `<div class="ag-kbd-row"><span>${esc(desc)}</span><kbd class="ag-kbd">${esc(key)}</kbd></div>`).join('')}
        </div>
        <footer class="ag-modal-footer">
          <button type="button" class="ag-btn-cta" style="margin-left:auto;" id="ag-kb-ok">Fechar</button>
        </footer>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#ag-kb-close')?.addEventListener('click', closeAllModals);
    modal.querySelector('#ag-kb-ok')?.addEventListener('click', closeAllModals);
  }

  function checkDailyBriefing() {
    // Resumo do dia já está sempre acessível no painel lateral "Hoje" sem interromper o fluxo com modal bloqueante
    const todayStr = ymd(new Date());
    if (uiState.briefingShownDate === todayStr) return;
    uiState.briefingShownDate = todayStr;
    saveUiPrefs();
  }

  function setupReminders() {
    reminder.handler = (occ) => {
      const toast = createPortalEl('div', 'ag-reminder-toast');
      toast.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:11px; font-weight:600; text-transform:uppercase; color:var(--ag-accent);">Lembrete da Agenda</span>
          <button type="button" class="ag-btn-nav" id="rem-close">${svg('x', 12)}</button>
        </div>
        <span style="font-weight:600; font-size:13.5px;">${esc(occ.data.titulo || getTipo(occ.data.tipo).nome)}</span>
        <span style="font-size:12px; color:var(--ag-text-secondary);">${hm(occ.start)}${occ.data.pacienteNome ? ` · ${esc(occ.data.pacienteNome)}` : ''}</span>
        <div style="display:flex; gap:6px;">
          <button type="button" class="ag-btn-cta" style="height:30px; flex:1; font-size:12px;" id="rem-concluir">Concluir</button>
          <button type="button" class="ag-btn-secondary" style="height:30px; flex:1; font-size:12px;" id="rem-snooze">Soneca 10m</button>
        </div>
      `;
      document.body.appendChild(toast);
      toast.querySelector('#rem-close')?.addEventListener('click', () => toast.remove());
      toast.querySelector('#rem-concluir')?.addEventListener('click', () => { applyToOccurrence(occ, { status: 'concluido' }); toast.remove(); });
      toast.querySelector('#rem-snooze')?.addEventListener('click', () => { reminder.snooze(occ, 10); toast.remove(); });
    };
    reminder.schedule();
  }

  /* --------------------------------------------------------------------------
     9. INTEGRAÇÃO COM PRESCRIÇÃO / PRONTUÁRIO & ATALHOS GLOBAIS
     -------------------------------------------------------------------------- */
  function setupAppIntegration() {
    if (window.App && typeof window.App.confirmPrintSuccess === 'function') {
      const origConfirm = window.App.confirmPrintSuccess;
      window.App.confirmPrintSuccess = function () {
        const patInput = document.getElementById('patient-name');
        const patName = patInput ? patInput.value.trim() : '';
        const res = origConfirm.apply(this, arguments);
        if (res === true && patName && core.FLAGS.SUGESTAO_RENOVACAO) {
          setTimeout(() => showReturnSuggestionToast({ nome: patName }), 1100);
        }
        return res;
      };
    }

    if (window.ProntuarioPanel && typeof window.ProntuarioPanel.renderPatientDetail === 'function') {
      const origRenderDetail = window.ProntuarioPanel.renderPatientDetail;
      window.ProntuarioPanel.renderPatientDetail = function () {
        origRenderDetail.apply(this, arguments);
        const cardEl = document.getElementById('pront-patient-card');
        if (cardEl && !cardEl.querySelector('#pront-btn-agendar')) {
          const pat = window.ProntuarioPanel.patientsCache?.find(p => p.id === window.ProntuarioPanel.selectedPatientId);
          if (pat) {
            const btn = document.createElement('button');
            btn.id = 'pront-btn-agendar';
            btn.type = 'button';
            btn.className = 'ag-btn-today';
            btn.style.cssText = 'background:rgba(47,125,255,0.25); border:1px solid rgba(124,200,255,0.3); margin-top:8px; padding:4px 10px; font-size:11.5px; border-radius:8px; color:#fff;';
            btn.innerHTML = `${svg('calendar', 13)} <span>Agendar consulta/retorno</span>`;
            btn.onclick = () => scheduleForPatient(pat);
            cardEl.querySelector('.pront-patient-card-body')?.appendChild(btn);
          }
        }
      };
    }
  }

  function bindKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Alt+A alterna Agenda em qualquer tela
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        if (uiState.active) switchToPrescription();
        else open();
        return;
      }

      if (!uiState.active) return;

      const activeEl = document.activeElement;
      const isTyping = Boolean(activeEl && (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) || activeEl.isContentEditable));
      const hasOpenOverlay = Boolean(document.querySelector('.ag-modal-overlay, .ag-quick-popover, .ag-popover, #ag-ctx-menu'));

      if (e.key === 'Escape') {
        if (document.getElementById('ag-ctx-menu')) { closeContextMenu(); return; }
        if (document.querySelector('.ag-modal-overlay, .ag-quick-popover, .ag-popover')) { closeAllModals(); return; }
        if (uiState.selectedDays.size || uiState.selectedEventIds.size) { clearSelection(); return; }
        return;
      }

      if (isTyping || hasOpenOverlay) return;

      // Undo / Redo global
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        const msg = core.undo();
        if (msg) showToast(msg);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && ((e.key === 'y' || e.key === 'Y') || (e.shiftKey && (e.key === 'z' || e.key === 'Z')))) {
        e.preventDefault();
        const msg = core.redo();
        if (msg) showToast(msg);
        return;
      }

      if (e.key === 't' || e.key === 'T') {
        uiState.currentDate = new Date();
        render();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openFullEditor();
      } else if (e.key === 'd' || e.key === 'D') {
        switchView('dia');
      } else if (e.key === 's' || e.key === 'S') {
        switchView('semana');
      } else if (e.key === 'm' || e.key === 'M') {
        switchView('mes');
      } else if (e.key === 'l' || e.key === 'L') {
        switchView('lista');
      } else if (e.key === 'ArrowLeft' && !document.getElementById('ag-ctx-menu')) {
        e.preventDefault();
        changePeriod(-1);
      } else if (e.key === 'ArrowRight' && !document.getElementById('ag-ctx-menu')) {
        e.preventDefault();
        changePeriod(1);
      } else if (e.key === '/') {
        e.preventDefault();
        document.getElementById('ag-search-input')?.focus();
      } else if (e.key === '?') {
        e.preventDefault();
        openShortcutsModal();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && uiState.selectedEventIds.size > 0) {
        e.preventDefault();
        const ids = Array.from(uiState.selectedEventIds);
        batchDeleteEvents(ids);
        clearSelection();
        showToast(`${ids.length} evento(s) excluído(s).`, () => core.undo());
      }
    });
  }

  function showToast(msg, onAction, actionLabel = 'Desfazer') {
    const notify = window.PrescriptNotify || window.App?.showNotification;
    if (typeof notify === 'function') {
      notify(
        msg,
        'info',
        typeof onAction === 'function'
          ? { actionLabel: actionLabel || 'Desfazer', onAction, duration: 6000 }
          : { duration: 4000 }
      );
    }
  }

  function abrirProntuarioPaciente(patientId, patientName) {
    close();
    if (window.ProntuarioPanel) {
      if (patientId) window.ProntuarioPanel.open({ patientId });
      else window.ProntuarioPanel.open({ patientName });
    }
  }

  function scheduleForPatient(patient) {
    const patName = typeof patient === 'string' ? patient : (patient && (patient.nome || patient.name || patient.displayName));
    const patId = patient && patient.id ? patient.id : null;
    open();
    openFullEditor(null, { pacienteNome: patName, pacienteId: patId, tipo: 'retorno' });
  }

  function showReturnSuggestionToast(opts = {}) {
    const nome = opts.nome || opts.name || 'Paciente';
    showToast(`Deseja agendar o retorno de ${esc(nome)}?`, () => scheduleForPatient(opts), 'Agendar retorno');
  }

  function concluirEvento(occKey) {
    const occ = findOccByKey(occKey);
    if (!occ) return;
    applyToOccurrence(occ, { status: 'concluido' });
    showToast('Compromisso marcado como concluído.', () => core.undo());
  }

  function revealReminder(occKey) {
    open();
    openFullEditor(occKey);
  }

  /* --------------------------------------------------------------------------
     EXPORTAÇÃO DA API PÚBLICA (100% COMPATÍVEL)
     -------------------------------------------------------------------------- */
  window.PrescriptAgenda = window.PrescriptAgenda || {};
  window.PrescriptAgenda.ui = {
    init,
    open,
    close,
    render,
    switchView,
    openQuickCreate,
    openFullEditor,
    openEditor: openFullEditor,
    closeEditor: closeAllModals,
    openNaturalTextDialog,
    openShortcutsModal,
    openPlantaoDialog,
    scheduleForPatient,
    newPrescriptionForPatient: switchToPrescription,
    switchToPrescription,
    abrirProntuarioPaciente,
    openProntuarioForPatient: abrirProntuarioPaciente,
    showReturnSuggestionToast,
    updateSidebarCounter,
    getCurrentView: () => uiState.view,
    concluirEvento,
    revealReminder,
    showToast,
    clearSelection,
    uiState
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
