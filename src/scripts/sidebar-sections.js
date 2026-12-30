/**
 * ============================================================================
 * PRESCRIPT — BARRA LATERAL REFINADA (CONFIGURAÇÃO, ESTADOS, TECLADO E SELOS)
 * ============================================================================
 * - Arquitetura orientada por configuração (NAV_GROUPS / NAV_ITEMS)
 * - Sem grupo recolhível "Ferramentas" (AGRUPAR_FERRAMENTAS = false)
 * - Exatamente 1 item ativo por vez (aria-current="page") + indicador deslizante
 * - Roving tabindex (↑/↓/Home/End/Enter) + sem estado hover/foco grudado após clique
 * - Selos exclusivamente numéricos (pílula ciano 20px / ponto 8px recolhido) com
 *   contador rolante e rótulo acessível ("Renovações, 3 pendentes")
 * - Máscara de fade 16px e barra fina 8px somente na lista rolável
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ---------------- AJUSTES (CONSTANTES NO TOPO) ---------------- */
  const AGRUPAR_FERRAMENTAS = false;
  const DIAS_ALERTA_RENOVACAO = 7;
  const MAX_ITENS_POR_GRUPO = 7;
  const ALTURA_ITEM = 44;
  const LARGURA_EXPANDIDA = 248;
  const LARGURA_RECOLHIDA = 72;
  const MOSTRAR_ATALHOS = true;
  const LOGO_COMPACTO_ATE_PX = 48;

  const COMPACT_LOGO_SRC = 'assets/img/prescript-mark-compact.svg';

  /* ---------------- FAMÍLIA ÚNICA DE ÍCONES SVG (stroke 1.6, 0 repetições) ---------------- */
  const NAV_ICONS = {
    filePen: '<path d="M12.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.5"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M18.37 2.63a2.12 2.12 0 1 1 3 3L14 13l-4 1 1-4Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6"/>',
    refreshCw: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    fileBadge: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h6"/><path d="M14 2v6h6"/><path d="M20 11V8l-6-6"/><circle cx="17" cy="16" r="3"/><path d="m15.5 18.6-.7 3.4 2.2-1.2 2.2 1.2-.7-3.4"/>',
    bed: '<path d="M3 7v11"/><path d="M21 18v-5a4 4 0 0 0-4-4H3"/><path d="M3 14h18"/><path d="M7 11V9a2 2 0 0 1 2-2h2"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    barChart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="3" y1="20" x2="21" y2="20"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    lifeBuoy: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"/><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"/><line x1="14.83" y1="9.17" x2="19.07" y2="4.93"/><line x1="4.93" y1="19.07" x2="9.17" y2="14.83"/>'
  };

  /* ---------------- CONFIGURAÇÃO CANÔNICA DA NAVEGAÇÃO ---------------- */
  const NAV_GROUPS = [
    { key: 'principal', label: 'Principal' },
    { key: 'recursos', label: 'Recursos' },
    { key: 'sistema', label: 'Sistema' }
  ];

  const NAV_ITEMS = [
    {
      id: 'nav-item-prescription',
      group: 'principal',
      rotulo: 'Prescrição',
      tooltip: 'Prescrição',
      icone: 'filePen',
      atalho: null,
      rota: '#/',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-patients',
      group: 'principal',
      rotulo: 'Pacientes',
      tooltip: 'Pacientes',
      icone: 'users',
      atalho: 'Ctrl H',
      rota: '#/prontuario',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-rt',
      group: 'principal',
      rotulo: 'Residências',
      tooltip: 'Residências terapêuticas',
      icone: 'home',
      atalho: 'Alt M',
      rota: '#/residencia',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-renewals',
      group: 'principal',
      rotulo: 'Renovações',
      tooltip: 'Histórico e pendências de renovação',
      icone: 'refreshCw',
      atalho: null,
      rota: '#/renovacoes',
      selo: { id: 'renewals-sidebar-counter', key: 'renewals', singular: 'pendente', plural: 'pendentes' },
      permissao: 'all'
    },
    {
      id: 'nav-item-agenda',
      group: 'principal',
      rotulo: 'Agenda',
      tooltip: 'Agenda',
      icone: 'calendar',
      atalho: 'Alt A',
      rota: '#/agenda',
      selo: { id: 'agenda-sidebar-counter', key: 'agenda', singular: 'evento hoje', plural: 'eventos hoje' },
      permissao: 'all'
    },
    {
      id: 'nav-item-lme',
      group: 'principal',
      rotulo: 'Alto custo (LME)',
      tooltip: 'Laudo de medicamentos de alto custo',
      icone: 'fileBadge',
      atalho: null,
      rota: '#/alto-custo',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-internamento',
      group: 'principal',
      rotulo: 'Internamento',
      tooltip: 'Internamento',
      icone: 'bed',
      atalho: null,
      rota: '#/internamento',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-meds',
      group: 'recursos',
      rotulo: 'Medicamentos',
      tooltip: 'Guia, minhas medicações e guia de horários',
      icone: 'pill',
      atalho: null,
      rota: '#/medicamentos',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-reports',
      group: 'recursos',
      rotulo: 'Relatórios',
      tooltip: 'Relatórios',
      icone: 'barChart',
      atalho: 'Alt R',
      rota: '#/relatorios',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-notifications',
      group: 'sistema',
      rotulo: 'Notificações',
      tooltip: 'Central de notificações',
      icone: 'bell',
      atalho: null,
      rota: '#/notificacoes',
      selo: { id: 'sidebar-notif-badge', key: 'notifications', singular: 'não lida', plural: 'não lidas' },
      permissao: 'all'
    },
    {
      id: 'nav-item-settings',
      group: 'sistema',
      rotulo: 'Configurações',
      tooltip: 'Configurações',
      icone: 'settings',
      atalho: 'Alt C',
      rota: '#/configuracoes',
      selo: null,
      permissao: 'all'
    },
    {
      id: 'nav-item-help',
      group: 'sistema',
      rotulo: 'Ajuda e suporte',
      tooltip: 'Ajuda e suporte',
      icone: 'lifeBuoy',
      atalho: null,
      rota: '#/suporte',
      selo: null,
      permissao: 'all'
    }
  ];

  const ITEMS_BY_ID = new Map(NAV_ITEMS.map((item) => [item.id, item]));
  const badgeCounts = new Map();
  let scrollHideTimer = null;
  let enforcingActive = false;

  const isReducedMotion = () => (
    global.PrescriptMotion
      ? global.PrescriptMotion.isReduced()
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );

  function getNavEl() {
    return document.getElementById('sidebar-nav-list');
  }

  function getNavButtons() {
    const nav = getNavEl();
    if (!nav) return [];
    return Array.from(nav.querySelectorAll('.sidebar-nav-item'));
  }

  function getVisibleNavButtons() {
    return getNavButtons().filter((btn) => btn.offsetParent !== null && !btn.disabled && !btn.hidden);
  }

  function applyDesignTokens() {
    const root = document.documentElement;
    if (!root) return;
    root.style.setProperty('--sb-item-h', `${ALTURA_ITEM}px`);
    root.style.setProperty('--sb-w-expanded', `${LARGURA_EXPANDIDA}px`);
    root.style.setProperty('--sb-w-collapsed', `${LARGURA_RECOLHIDA}px`);
  }

  /* ---------------- 1. GARANTIA ESTRITA DE 1 ÚNICO ITEM ATIVO ---------------- */
  function syncRovingTabindex(focusedBtn) {
    const visible = getVisibleNavButtons();
    if (!visible.length) return;
    const active = focusedBtn && visible.includes(focusedBtn)
      ? focusedBtn
      : (visible.find((b) => b.classList.contains('active') || b.getAttribute('aria-current') === 'page') || visible[0]);
    visible.forEach((btn) => {
      btn.tabIndex = btn === active ? 0 : -1;
    });
  }

  function setActiveItem(targetId) {
    const nav = getNavEl();
    if (!nav) return;
    const buttons = getNavButtons();
    const target = document.getElementById(targetId) || buttons.find((b) => b.id === 'nav-item-prescription') || buttons[0];
    if (!target) return;

    enforcingActive = true;
    try {
      buttons.forEach((btn) => {
        const isTarget = btn === target;
        btn.classList.toggle('active', isTarget);
        btn.classList.remove('is-active');
        if (isTarget) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      });
      syncRovingTabindex(target);
    } finally {
      enforcingActive = false;
    }

    global.PrescriptSidebarMotion?.refresh?.();
  }

  function enforceSingleActive(preferredEl) {
    if (enforcingActive) return;
    const nav = getNavEl();
    if (!nav) return;
    const actives = Array.from(nav.querySelectorAll('.sidebar-nav-item:is(.active,.is-active,[aria-current="page"])'));
    if (actives.length === 1) {
      const only = actives[0];
      if (!only.classList.contains('active')) only.classList.add('active');
      if (only.getAttribute('aria-current') !== 'page') only.setAttribute('aria-current', 'page');
      syncRovingTabindex(only);
      return;
    }
    const winner = (preferredEl && actives.includes(preferredEl))
      ? preferredEl
      : (actives[actives.length - 1] || document.getElementById('nav-item-prescription'));
    if (winner) setActiveItem(winner.id);
  }

  /* ---------------- 2. SELOS NUMÉRICOS + CONTADOR ROLANTE + A11Y ---------------- */
  function formatBadgeNumber(rawCount) {
    const n = Math.max(0, parseInt(rawCount, 10) || 0);
    if (n > 99) return '99+';
    return String(n);
  }

  function updateItemAccessibleLabel(btn, cfg, numericCount) {
    if (!btn || !cfg) return;
    const baseTip = cfg.tooltip || cfg.rotulo;
    const count = Math.max(0, parseInt(numericCount, 10) || 0);
    let aria = cfg.rotulo;
    let tip = baseTip;
    if (cfg.selo && count > 0) {
      const unit = count === 1 ? cfg.selo.singular : cfg.selo.plural;
      aria = `${cfg.rotulo}, ${count} ${unit}`;
      tip = `${baseTip} · ${count} ${unit}`;
    }
    if (cfg.atalho && MOSTRAR_ATALHOS) {
      tip = `${tip} (${cfg.atalho})`;
    }
    btn.setAttribute('aria-label', aria);
    btn.setAttribute('data-lg-tooltip', tip);
    btn.removeAttribute('title');
  }

  function setBadge(itemId, rawCount) {
    const cfg = ITEMS_BY_ID.get(itemId);
    const btn = document.getElementById(itemId);
    if (!cfg || !cfg.selo || !btn) return;
    const pill = document.getElementById(cfg.selo.id);
    if (!pill) return;

    const count = Math.max(0, parseInt(rawCount, 10) || 0);
    const prev = badgeCounts.get(itemId);
    badgeCounts.set(itemId, count);

    const formatted = formatBadgeNumber(count);
    pill.setAttribute('data-badge', cfg.selo.key);
    pill.textContent = formatted;

    if (count > 0) {
      pill.classList.remove('hidden');
      pill.style.removeProperty('display');
      btn.classList.add('has-badge');
      if (prev !== undefined && prev !== count && !isReducedMotion()) {
        pill.classList.remove('is-rolling');
        void pill.offsetWidth;
        pill.classList.add('is-rolling');
        setTimeout(() => pill.classList.remove('is-rolling'), 220);
      }
    } else {
      pill.classList.add('hidden');
      pill.style.display = 'none';
      btn.classList.remove('has-badge');
    }

    updateItemAccessibleLabel(btn, cfg, count);
  }

  function syncObservedBadges() {
    NAV_ITEMS.forEach((cfg) => {
      if (!cfg.selo) return;
      const pill = document.getElementById(cfg.selo.id);
      if (!pill) return;
      const rawText = (pill.textContent || '').trim();
      const hidden = pill.classList.contains('hidden') || pill.style.display === 'none';
      const parsed = hidden ? 0 : (parseInt(rawText, 10) || 0);
      const btn = document.getElementById(cfg.id);
      if (btn) {
        btn.classList.toggle('has-badge', parsed > 0);
        updateItemAccessibleLabel(btn, cfg, parsed);
      }
      if (!/^\d+\+?$/.test(rawText)) {
        pill.textContent = String(parsed);
      }
    });
  }

  /* ---------------- 3. PERMISSÕES & VISIBILIDADE DE ATALHOS ---------------- */
  function checkPermission(perm, profile) {
    if (!perm || perm === 'all') return true;
    const role = (profile && profile.role) || (global.App?.currentProfile?.role) || 'medico';
    if (typeof perm === 'function') return !!perm(profile || global.App?.currentProfile, role);
    if (Array.isArray(perm)) return perm.includes(role);
    return true;
  }

  function applyPermissions(profile) {
    NAV_ITEMS.forEach((cfg) => {
      const btn = document.getElementById(cfg.id);
      if (!btn) return;
      const allowed = checkPermission(cfg.permissao, profile);
      const li = btn.closest('li') || btn;
      li.hidden = !allowed;
      btn.hidden = !allowed;
      const kbd = btn.querySelector('.sidebar-nav-kbd');
      if (kbd) kbd.hidden = !MOSTRAR_ATALHOS;
    });
    syncRovingTabindex();
  }

  /* ---------------- 4. LOGO COMPACTA <= 48PX ---------------- */
  function syncCompactLogo() {
    const tile = document.getElementById('sidebar-logo-tile');
    const img = tile ? tile.querySelector('.sidebar-logo-img') : null;
    if (!tile || !img) return;
    const size = Math.max(tile.offsetWidth || 40, tile.offsetHeight || 40);
    if (size <= LOGO_COMPACTO_ATE_PX && !img.getAttribute('src')?.includes('prescript-mark-compact.svg')) {
      img.setAttribute('src', COMPACT_LOGO_SRC);
    }
  }

  /* ---------------- 5. MÁSCARA DE FADE 16PX E SCROLLBAR 8PX ---------------- */
  function updateNavScrollMask() {
    const nav = getNavEl();
    if (!nav) return;
    const maxScroll = Math.max(0, nav.scrollHeight - nav.clientHeight);
    nav.classList.toggle('has-scroll-top', maxScroll > 4 && nav.scrollTop > 4);
    nav.classList.toggle('has-scroll-bottom', maxScroll > 4 && nav.scrollTop < maxScroll - 4);
  }

  function bindNavScroll() {
    const nav = getNavEl();
    if (!nav || nav.__sbScrollBound) return;
    nav.__sbScrollBound = true;

    nav.addEventListener('scroll', () => {
      nav.classList.add('is-scrolling');
      updateNavScrollMask();
      clearTimeout(scrollHideTimer);
      scrollHideTimer = setTimeout(() => nav.classList.remove('is-scrolling'), 750);
    }, { passive: true });

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(updateNavScrollMask).observe(nav);
    }
    updateNavScrollMask();
  }

  /* ---------------- 6. NAVEGAÇÃO POR TECLADO (ROVING TABINDEX) + SEM FOCO GRUDADO ---------------- */
  function bindKeyboardAndClickBehavior() {
    const nav = getNavEl();
    if (!nav || nav.__sbKbBound) return;
    nav.__sbKbBound = true;

    nav.addEventListener('keydown', (e) => {
      const current = e.target.closest('.sidebar-nav-item');
      if (!current || !nav.contains(current)) return;

      const visible = getVisibleNavButtons();
      if (!visible.length) return;
      const idx = visible.indexOf(current);

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        let nextIdx = idx;
        if (e.key === 'ArrowDown') nextIdx = (idx + 1) % visible.length;
        else if (e.key === 'ArrowUp') nextIdx = (idx - 1 + visible.length) % visible.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = visible.length - 1;

        const target = visible[nextIdx];
        if (target) {
          syncRovingTabindex(target);
          target.focus({ preventScroll: false });
        }
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        current.click();
      }
    });

    // Impede hover/foco "grudado" após clique com mouse/toque
    nav.addEventListener('click', (e) => {
      const btn = e.target.closest('.sidebar-nav-item');
      if (!btn) return;
      if (e.detail > 0 && document.activeElement === btn) {
        btn.blur();
      }
      // Fecha drawer mobile ao navegar
      global.PrescriptSidebar?.closeDrawer?.();
    });

    // Observa classes e badges mutados por módulos externos
    const obs = new MutationObserver((mutations) => {
      let activeCandidate = null;
      let badgeTouched = false;
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'class') {
          const el = m.target;
          if (el.matches?.('.sidebar-nav-item') && el.matches('.active,.is-active')) {
            activeCandidate = el;
          }
          if (el.matches?.('[data-badge]')) {
            badgeTouched = true;
          }
        } else if (m.type === 'characterData' || m.type === 'childList') {
          const b = m.target.nodeType === 1 ? m.target.closest?.('[data-badge]') : m.target.parentElement?.closest?.('[data-badge]');
          if (b) badgeTouched = true;
        }
      }
      if (activeCandidate) enforceSingleActive(activeCandidate);
      if (badgeTouched) syncObservedBadges();
    });
    obs.observe(nav, { subtree: true, attributes: true, attributeFilter: ['class', 'style'], childList: true, characterData: true });
  }

  /* ---------------- 7. REDIRECIONAMENTO DE ROTAS ANTIGAS ---------------- */
  function bindLegacyHashRedirects() {
    const handleHash = () => {
      const h = (global.location.hash || '').toLowerCase();
      if (!h) return;
      if (h === '#/guia' || h === '#/guia-medicamentos') {
        global.PrescriptManual?.open?.({ tab: 'horarios', skipHistory: true });
      } else if (h === '#/minhas-medicacoes') {
        global.PrescriptManual?.open?.({ tab: 'minhas', skipHistory: true });
      } else if (h === '#/renovacoes') {
        global.ResidenciaTerapeutica?.open?.({ onlyRenewal: true, skipHistory: true });
      }
    };
    global.addEventListener('hashchange', handleHash);
  }

  function hydrateItemsFromConfig() {
    NAV_ITEMS.forEach((cfg) => {
      const btn = document.getElementById(cfg.id);
      if (!btn) return;
      const textEl = btn.querySelector('.sidebar-nav-text');
      if (textEl && textEl.textContent.trim() !== cfg.rotulo) {
        textEl.textContent = cfg.rotulo;
      }
      const svg = btn.querySelector('svg.sidebar-nav-icon');
      if (svg && NAV_ICONS[cfg.icone]) {
        svg.innerHTML = NAV_ICONS[cfg.icone];
      }
      updateItemAccessibleLabel(btn, cfg, badgeCounts.get(cfg.id) || 0);
    });
  }

  function boot() {
    applyDesignTokens();
    hydrateItemsFromConfig();
    applyPermissions();
    syncCompactLogo();
    bindNavScroll();
    bindKeyboardAndClickBehavior();
    bindLegacyHashRedirects();
    enforceSingleActive(document.getElementById('nav-item-prescription'));
    syncObservedBadges();

    if (global.PrescriptSidebar) {
      global.PrescriptSidebar.setActiveItem = setActiveItem;
    }

    // Atualiza contagem de pendências de renovação assim que ResidenciaTerapeutica estiver pronta
    setTimeout(() => {
      if (global.ResidenciaTerapeutica && typeof global.ResidenciaTerapeutica.updateSidebarBadge === 'function') {
        global.ResidenciaTerapeutica.updateSidebarBadge();
      }
      syncObservedBadges();
      updateNavScrollMask();
    }, 260);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  global.PrescriptSidebarNav = {
    CONFIG: {
      AGRUPAR_FERRAMENTAS,
      DIAS_ALERTA_RENOVACAO,
      MAX_ITENS_POR_GRUPO,
      ALTURA_ITEM,
      LARGURA_EXPANDIDA,
      LARGURA_RECOLHIDA,
      MOSTRAR_ATALHOS,
      LOGO_COMPACTO_ATE_PX
    },
    NAV_GROUPS,
    NAV_ITEMS,
    NAV_ICONS,
    setActiveItem,
    setBadge,
    applyPermissions,
    syncCompactLogo,
    updateNavScrollMask
  };
})(window);
