/**
 * ============================================================================
 * PRESCRIPT CLOUD — SIDEBAR OPTICAL MOTION & INSTANT SWITCH MICRO-REVEAL
 * ============================================================================
 * - Pílula ativa deslizante na barra lateral (200ms, interruptível)
 * - Transição entre abas: Instant Switch + Unified Micro-Reveal (170ms, 1 bloco coeso)
 * - ZERO ghosting, ZERO staggers por filho, ZERO flicker no container .glass pai
 * ============================================================================
 */
(function () {
  'use strict';

  const reducedMotion = () =>
    window.PrescriptMotion
      ? window.PrescriptMotion.isReduced()
      : !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let lastActiveEl = null;

  /* --------------------------------------------------------------------------
     1. PÍLULA ATIVA DESLIZANTE (200ms, INTERRUPTÍVEL)
     -------------------------------------------------------------------------- */
  function getSidebarEls() {
    const sidebar = document.getElementById('prescript-nav-sidebar');
    const navList = document.getElementById('sidebar-nav-list');
    const indicator = document.getElementById('sidebar-active-indicator');
    return { sidebar, navList, indicator };
  }

  const railEase = 'cubic-bezier(.22,1,.36,1)';
  const springSnappy = 'cubic-bezier(.22,1.12,.36,1)';
  let indicatorRaf = 0;
  let indicatorPendingImmediate = false;

  function applyActiveIndicator(immediate) {
    const { sidebar, navList, indicator } = getSidebarEls();
    if (!sidebar || !navList || !indicator) return;
    const allSelected = Array.from(navList.querySelectorAll('.sidebar-nav-item:is(.active,.is-active)'));
    const selected = allSelected[allSelected.length - 1] || null;
    if (allSelected.length > 1) {
      allSelected.forEach((el) => {
        if (el !== selected) el.classList.remove('active', 'is-active');
      });
    }
    const item = selected;

    // Fase READ via getBoundingClientRect (preciso mesmo com grupos <div>/<ul>/<li> e scroll interno)
    const itemRect = item ? item.getBoundingClientRect() : null;
    const navRect = navList.getBoundingClientRect();
    const itemH = itemRect ? Math.round(itemRect.height) : 0;
    const itemW = itemRect ? Math.round(itemRect.width) : 0;
    const navW = Math.round(navRect.width);
    const x = (itemRect && itemH && navW) ? Math.round(itemRect.left - navRect.left) : 0;
    const y = (itemRect && itemH && navW) ? Math.round(itemRect.top - navRect.top + navList.scrollTop) : 0;

    const key = [x, y, itemW, itemH].join(',');
    const rectChanged = itemH && navW && indicator.dataset.rect !== key;
    const slide = rectChanged && lastActiveEl && item !== lastActiveEl && !immediate && !reducedMotion();
    const from = slide ? new DOMMatrixReadOnly(getComputedStyle(indicator).transform).m42 : y;

    // Fase WRITE unificada (garante exatamente 1 aria-current="page")
    navList.querySelectorAll('[aria-current]').forEach((el) => {
      if (el !== selected) el.removeAttribute('aria-current');
    });
    if (selected && selected.getAttribute('aria-current') !== 'page') {
      selected.setAttribute('aria-current', 'page');
    }
    if (!itemH || !navW) {
      indicator.classList.remove('is-ready');
      lastActiveEl = null;
      return;
    }

    if (rectChanged) {
      indicator.travel?.cancel();
      indicator.dataset.rect = key;
      indicator.style.width = itemW + 'px';
      indicator.style.height = itemH + 'px';
      const at = (top) => 'translate3d(' + x + 'px,' + top + 'px,0)';
      indicator.style.transform = at(y);
      if (Math.abs(y - from) > 0.5) {
        indicator.travel = indicator.animate([{ transform: at(from) }, { transform: at(y) }],
          { duration: 220, easing: springSnappy });
      }
    }
    indicator.classList.add('is-ready');
    lastActiveEl = item;
  }

  function updateActiveIndicator(immediate) {
    if (immediate) indicatorPendingImmediate = true;
    if (indicatorRaf) return;
    indicatorRaf = requestAnimationFrame(() => {
      indicatorRaf = 0;
      const imm = indicatorPendingImmediate;
      indicatorPendingImmediate = false;
      applyActiveIndicator(imm);
    });
  }

  function beginResize() {
    const { sidebar, navList, indicator } = getSidebarEls();
    if (!sidebar || reducedMotion()) return () => updateActiveIndicator(true);
    const closing = !sidebar.classList.contains('is-collapsed');
    const prevRailRect = sidebar.getBoundingClientRect();
    const labels = '.sidebar-brand-text,.sidebar-unit-label,.sidebar-unit-name,.sidebar-search-placeholder,' +
      '.sidebar-nav-text,.sidebar-nav-section-title,.sidebar-profile-name,.sidebar-profile-crm,kbd,.sidebar-counter-pill';
    const nodes = sidebar.querySelectorAll('#sidebar-brand-btn,#sidebar-collapse-btn,#sidebar-unit-btn,' +
      '.sidebar-search-box,#sidebar-profile-avatar,#sidebar-nav-list .sidebar-nav-item,#sidebar-nav-list .sidebar-nav-section-title');
    const first = new Map([...nodes].map((el) => [el, el.getBoundingClientRect()]));
    const panel = document.getElementById('prescription-pro-sidebar');
    const preview = document.querySelector('#app-interface > .preview-pane');
    const fullWs = document.querySelector('#agenda-workspace, #rt-workspace, #manual-workspace');
    for (const el of [panel, preview, fullWs, indicator]) {
      if (el) first.set(el, el.getBoundingClientRect());
    }
    sidebar.classList.add('ps-rail-changing');
    clearTimeout(sidebar.resizeTimer);
    sidebar.querySelector('.ps-labels-out')?.remove();
    if (closing) {
      const root = prevRailRect;
      const layer = document.createElement('div');
      layer.className = 'ps-labels-out';
      layer.setAttribute('aria-hidden', 'true');
      const nav = navList.getBoundingClientRect();
      for (const label of sidebar.querySelectorAll(labels)) {
        const r = label.getBoundingClientRect();
        if (!r.width || !r.height || (navList.contains(label) && (r.top < nav.top || r.bottom > nav.bottom))) continue;
        const copy = document.createElement('span');
        const style = getComputedStyle(label);
        if (Number(style.opacity) === 0) continue;
        copy.textContent = label.textContent.trim();
        Object.assign(copy.style, {
          position: 'absolute', left: r.left - root.left + 'px', top: r.top - root.top + 'px',
          width: r.width + 'px', height: r.height + 'px', color: style.color,
          fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
          overflow: 'hidden', boxSizing: 'border-box', padding: style.padding,
          whiteSpace: style.whiteSpace, letterSpacing: style.letterSpacing, lineHeight: style.lineHeight, opacity: style.opacity
        });
        layer.append(copy);
      }
      sidebar.append(layer);
      const out = layer.animate([{ opacity: 1, transform: 'translate3d(0,0,0)' }, { opacity: 0, transform: 'translate3d(6px,0,0)' }],
        { duration: 95, easing: 'ease-out', fill: 'forwards' });
      out.onfinish = () => layer.remove();
    }
    return () => {
      updateActiveIndicator(true);
      const nextRailRect = sidebar.getBoundingClientRect();
      // Animação GPU pura via clip-path ao expandir/recolher (zero animação de width por quadro)
      sidebar.clipAnim?.cancel();
      if (!closing && nextRailRect.width > prevRailRect.width) {
        const rightInset = Math.max(0, Math.round(nextRailRect.width - prevRailRect.width));
        sidebar.clipAnim = sidebar.animate(
          [
            { clipPath: `inset(0 ${rightInset}px 0 0 round 22px)` },
            { clipPath: 'inset(0 0px 0 0 round 22px)' }
          ],
          { duration: 240, easing: railEase }
        );
      }
      for (const el of first.keys()) el.settle?.cancel();
      const moves = [];
      first.forEach((rect, el) => {
        const next = el.getBoundingClientRect();
        if (!rect.height || !next.height) return;
        const center = el === preview ? (rect.width - next.width) / 2 : 0;
        const x = rect.left - next.left + center;
        const y = rect.top - next.top;
        if (Math.abs(x) + Math.abs(y) >= 0.5) moves.push({ el, x, y });
      });
      for (const { el, x, y } of moves) {
        el.settle = el.animate([{ transform: `translate3d(${x}px,${y}px,0)` }, { transform: 'translate3d(0,0,0)' }],
          { duration: 240, easing: railEase });
      }
      sidebar.resizeTimer = setTimeout(() => sidebar.classList.remove('ps-rail-changing'), 260);
      if (!closing) {
        for (const el of sidebar.querySelectorAll(labels + ',.sidebar-chevron-icon,.sidebar-profile-more-btn')) {
          el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130, delay: 90, easing: 'ease-out', fill: 'backwards' });
        }
      }
    };
  }

  function bindSidebarInteractions() {
    const { sidebar, navList } = getSidebarEls();
    if (!sidebar || !navList || sidebar.__sbMotionBound) return;
    sidebar.__sbMotionBound = true;
    const snap = () => updateActiveIndicator(true);
    const selection = new MutationObserver(changes => {
      if (changes.some(m => m.target.matches('.sidebar-nav-item') &&
        /(^|\s)(is-)?active(\s|$)/.test(m.oldValue) !== m.target.matches('.active,.is-active'))) {
        updateActiveIndicator(false);
      }
    });
    selection.observe(navList, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
    new MutationObserver(snap).observe(sidebar, { attributes: true, attributeFilter: ['class'] });
    const resize = new ResizeObserver(snap);
    resize.observe(navList);
    const toolsEl = document.getElementById('ps-tools');
    if (toolsEl) resize.observe(toolsEl);
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
      if (reducedMotion()) {
        sidebar.getAnimations({ subtree: true }).forEach(anim => anim.cancel());
        document.querySelectorAll('#app-interface > :is(#prescription-pro-sidebar,.preview-pane)')
          .forEach(el => el.settle?.cancel());
      }
      sidebar.querySelector('.ps-labels-out')?.remove();
      snap();
    });
    if (window.PrescriptSidebar) window.PrescriptSidebar.updateActiveIndicator = () => updateActiveIndicator(false);
  }

  /* --------------------------------------------------------------------------
     3. INSTANT SWITCH + UNIFIED MICRO-REVEAL (Padrão Linear / Raycast / macOS)
        - Exclusividade absoluta: 1 única aba visível por vez (ZERO ghosting)
        - Moldura .glass (#prescription-pro-sidebar) 100% imóvel (ZERO flicker)
        - Container interno inteiro entra como UM ÚNICO BLOCO COESO (170ms, ±8px)
        - Sem stagger em cards/colunas individuais (ZERO buracos em listas/colunas)
        - Palco direito (A4): micro-fade de 0.65 -> 1 + scale(0.992 -> 1) em 150ms
        - 100% interrompível via Web Animations API
     -------------------------------------------------------------------------- */
  const ROUTE_INDEX = {
    prescription: 0,
    patients: 1,
    rt: 2,
    renewals: 3,
    agenda: 4,
    lme: 5,
    internamento: 6,
    meds: 7,
    reports: 8,
    notifications: 9,
    settings: 10,
    help: 11
  };

  const A4_ROUTES = new Set(['prescription', 'lme', 'internamento']);
  const FULL_WORKSPACE_ROUTES = new Set(['rt', 'agenda', 'meds']);
  const VT_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const replayTimers = new WeakMap();

  function replayClass(el, cls, durationMs) {
    if (!el || reducedMotion()) return;
    const prevMap = replayTimers.get(el) || {};
    if (prevMap[cls]) {
      clearTimeout(prevMap[cls]);
      delete prevMap[cls];
    }
    el.classList.remove(cls);
    requestAnimationFrame(() => {
      if (!el.isConnected) return;
      el.classList.add(cls);
      prevMap[cls] = setTimeout(() => {
        el.classList.remove(cls);
        delete prevMap[cls];
      }, durationMs);
      replayTimers.set(el, prevMap);
    });
  }

  function detectCurrentRoute() {
    const body = document.body;
    if (!body) return 'prescription';
    if (body.classList.contains('manual-mode-active')) return 'meds';
    if (body.classList.contains('agenda-mode-active')) return 'agenda';
    if (body.classList.contains('rt-mode-active')) return 'rt';
    const proSb = document.getElementById('prescription-pro-sidebar');
    const lmePanel = document.getElementById('lme-inline-panel');
    if (
      body.classList.contains('lme-mode-active') ||
      (proSb && proSb.classList.contains('is-lme-active')) ||
      (lmePanel && !lmePanel.classList.contains('hidden'))
    ) {
      return 'lme';
    }
    const prontPane = document.getElementById('panel-view-prontuario');
    if ((proSb && proSb.classList.contains('is-prontuario-active')) || (prontPane && !prontPane.hidden)) {
      return 'patients';
    }
    const navWard = document.getElementById('nav-item-internamento');
    if ((navWard && navWard.classList.contains('active')) || body.classList.contains('ward-mode-active')) {
      return 'internamento';
    }
    return 'prescription';
  }

  function bindPageChoreography() {
    if (document.__psPageMotionBound) return;
    document.__psPageMotionBound = true;

    let currentRoute = detectCurrentRoute();
    const activeAnims = new Set();

    function cancelAllTransitions() {
      activeAnims.forEach((entry) => {
        try { entry.anim.cancel(); } catch (_) {}
        if (entry.el && entry.el.style) {
          entry.el.style.willChange = '';
        }
      });
      activeAnims.clear();
    }

    function runTrackedAnim(el, keyframes, options) {
      if (!el || typeof el.animate !== 'function') return null;
      el.style.willChange = 'transform, opacity';
      const anim = el.animate(keyframes, options);
      const entry = { el, anim };
      activeAnims.add(entry);
      const cleanup = () => {
        activeAnims.delete(entry);
        if (el.isConnected && el.style) {
          el.style.willChange = '';
        }
      };
      anim.onfinish = cleanup;
      anim.oncancel = cleanup;
      return anim;
    }

    function animateRightStage(prevRoute, nextRoute) {
      if (reducedMotion()) return;
      const bothA4 = A4_ROUTES.has(prevRoute) && A4_ROUTES.has(nextRoute);
      const target = bothA4
        ? document.getElementById('preview-container')
        : document.querySelector('.preview-pane');
      if (!target) return;
      // Começa em opacity 0.65 (nunca 0) para eliminar 100% do flash preto entre folhas
      runTrackedAnim(
        target,
        [
          { opacity: 0.65, transform: 'scale(0.992)' },
          { opacity: 1, transform: 'scale(1)' }
        ],
        { duration: 150, easing: VT_EASE }
      );
    }

    function runScreenTransition(nextRoute) {
      if (!nextRoute || nextRoute === currentRoute) return;
      const appEl = document.getElementById('app-interface');
      if (!appEl || appEl.classList.contains('hidden')) {
        currentRoute = nextRoute;
        return;
      }
      const navSb = document.getElementById('prescript-nav-sidebar');
      if (navSb && navSb.getAttribute('data-ps-skeleton')) {
        currentRoute = nextRoute;
        return;
      }

      const prevRoute = currentRoute;
      currentRoute = nextRoute;

      const prevIdx = ROUTE_INDEX[prevRoute] ?? 0;
      const nextIdx = ROUTE_INDEX[nextRoute] ?? 0;
      const dirSign = nextIdx >= prevIdx ? 1 : -1;
      document.documentElement.setAttribute('data-ps-nav-dir', dirSign > 0 ? 'down' : 'up');

      // Cancela qualquer transição anterior imediatamente (100% interrompível)
      cancelAllTransitions();

      // Sincroniza pílula deslizante dos filtros de Pacientes
      if (nextRoute === 'patients' && window.ProntuarioPanel && typeof window.ProntuarioPanel.syncFilterPill === 'function') {
        window.ProntuarioPanel.syncFilterPill(true);
      }

      // Sincroniza pílula ativa da sidebar no mesmo instante da troca
      updateActiveIndicator(false);

      const wasFull = FULL_WORKSPACE_ROUTES.has(prevRoute);
      const isFull = FULL_WORKSPACE_ROUTES.has(nextRoute);

      if (wasFull && !isFull) {
        if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
          window.PreviewZoom.syncVisibleLayout(true);
        }
      }

      if (reducedMotion()) return;

      // 1. Telas Full-Width (Residências / Agenda / Medicamentos): UM ÚNICO BLOCO COESO (170ms, 6px)
      if (isFull) {
        const wsId = nextRoute === 'agenda'
          ? 'agenda-workspace'
          : nextRoute === 'rt'
            ? 'rt-workspace'
            : 'manual-workspace';
        const ws = document.getElementById(wsId);
        if (ws) {
          runTrackedAnim(
            ws,
            [
              { opacity: 0.01, transform: 'translate3d(0, 6px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            { duration: 170, easing: VT_EASE }
          );
        }
        return;
      }

      // 2. Prescrição ↔ Internamento compartilha #panel-view-prescricao:
      //    mantém formulário vivo, micro-reveal no cabeçalho + barra inline + palco A4
      const isWardIntraSwitch =
        (prevRoute === 'prescription' && nextRoute === 'internamento') ||
        (prevRoute === 'internamento' && nextRoute === 'prescription');

      if (isWardIntraSwitch) {
        const titleEl = document.getElementById('panel-header-title');
        if (titleEl) {
          runTrackedAnim(
            titleEl,
            [
              { opacity: 0.01, transform: `translate3d(0, ${dirSign * 6}px, 0)` },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            { duration: 150, easing: VT_EASE }
          );
        }
        if (nextRoute === 'internamento') {
          const wardBar = document.getElementById('ward-inline-bar');
          if (wardBar && !wardBar.classList.contains('hidden')) {
            runTrackedAnim(
              wardBar,
              [
                { opacity: 0.01, transform: 'translate3d(0, -6px, 0)' },
                { opacity: 1, transform: 'translate3d(0, 0, 0)' }
              ],
              { duration: 170, easing: VT_EASE }
            );
          }
        }
        animateRightStage(prevRoute, nextRoute);
        return;
      }

      // 3. Split-View (Prescrição / Pacientes / Alto-Custo / Internamento):
      //    Moldura .glass pai (#prescription-pro-sidebar) permanece 100% estática.
      //    Container interno inteiro entra como UM ÚNICO BLOCO COESO (170ms, ±8px, sem stagger).
      let innerContainer = null;
      if (nextRoute === 'lme') {
        innerContainer = document.getElementById('lme-inline-panel');
      } else if (nextRoute === 'patients') {
        innerContainer = document.getElementById('panel-view-prontuario');
      } else {
        innerContainer = document.getElementById('panel-view-prescricao');
      }

      if (innerContainer) {
        runTrackedAnim(
          innerContainer,
          [
            { opacity: 0.01, transform: `translate3d(0, ${dirSign * 8}px, 0)` },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: 170, easing: VT_EASE }
        );
      }

      // Se voltou do LME (que tem cabeçalho próprio), revela o cabeçalho compartilhado sincronizado
      if (prevRoute === 'lme' && nextRoute !== 'lme') {
        const hdr = document.querySelector('#prescription-pro-sidebar > .pro-sidebar-header');
        if (hdr) {
          runTrackedAnim(
            hdr,
            [
              { opacity: 0.01, transform: `translate3d(0, ${dirSign * 6}px, 0)` },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            { duration: 170, easing: VT_EASE }
          );
        }
      }

      // 4. Palco direito (A4 / estado de Pacientes): micro-fade de 0.65 -> 1 (150ms, ZERO flash preto)
      animateRightStage(prevRoute, nextRoute);
    }

    // Executa na microtask imediatamente após a mutação/clique (ANTES do próximo frame de pintura!)
    let routeCheckQueued = false;
    const scheduleRouteCheck = () => {
      if (routeCheckQueued) return;
      routeCheckQueued = true;
      queueMicrotask(() => {
        routeCheckQueued = false;
        const next = detectCurrentRoute();
        if (next !== currentRoute) {
          runScreenTransition(next);
        }
      });
    };

    // 1. Observa modos no body (Agenda / Residências / Medicamentos / Internamento / Alto-Custo)
    let lastBodySig = '';
    const getBodySig = () => {
      const cl = document.body.classList;
      return (cl.contains('agenda-mode-active') ? '1' : '0') +
             (cl.contains('rt-mode-active') ? '1' : '0') +
             (cl.contains('manual-mode-active') ? '1' : '0') +
             (cl.contains('lme-mode-active') ? '1' : '0') +
             (cl.contains('ward-mode-active') ? '1' : '0');
    };
    lastBodySig = getBodySig();
    const bodyModeObs = new MutationObserver(() => {
      const sig = getBodySig();
      if (sig !== lastBodySig) {
        lastBodySig = sig;
        scheduleRouteCheck();
      }
    });
    bodyModeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // 2. Observa alternância Prescrição ↔ Pacientes no #panel-views-stage
    const stage = document.getElementById('panel-views-stage');
    if (stage) {
      const paneObs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === 'attributes' && m.attributeName === 'hidden') {
            const pane = m.target;
            if (pane.classList && pane.classList.contains('panel-view-pane') && !pane.hidden) {
              scheduleRouteCheck();
              break;
            }
          }
        }
      });
      paneObs.observe(stage, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
    }

    // 3. Dispara checagem na microtask imediata após cliques nos itens da barra lateral
    document.addEventListener('click', (e) => {
      const btn = e.target.closest(
        '#nav-item-prescription, #nav-item-patients, #nav-item-lme, #nav-item-internamento, #nav-item-rt, #nav-item-renewals, #nav-item-agenda, #nav-item-meds, #btn-ward-detach, #tab-prescricao, #tab-prontuario, #panel-header-back-btn'
      );
      if (!btn) return;
      Promise.resolve().then(scheduleRouteCheck);
    }, false);

    // 4. Micro-feedback tátil discreto nos contadores (- 0 +) e toggles (Frações / Data)
    function bindFormMicroInteractions() {
      if (document.__psFormMicroBound) return;
      document.__psFormMicroBound = true;

      const prevVals = new WeakMap();
      const pulseNumeric = (input, dirSign) => {
        if (!input || reducedMotion() || typeof input.animate !== 'function') return;
        input.__psNumAnim?.cancel();
        const dy = dirSign >= 0 ? -2 : 2;
        input.__psNumAnim = input.animate(
          [
            { transform: `translate3d(0, ${dy}px, 0) scale(1.06)` },
            { transform: 'translate3d(0, 0, 0) scale(1)' }
          ],
          { duration: 120, easing: VT_EASE }
        );
      };

      document.addEventListener('click', (e) => {
        const spinBtn = e.target.closest('.spin-btn-circle, .lme-step-ctrl-btn, [data-dose-delta]');
        if (!spinBtn || reducedMotion()) return;
        const wrap = spinBtn.closest('.custom-spin-wrapper, .lme-dose-stepper, .lme-pro-stepper-ctrl');
        const numInput = wrap ? wrap.querySelector('input[type="number"], .lme-dose-val, .lme-pro-stepper-val') : null;
        if (!numInput) return;
        const txt = (spinBtn.textContent || spinBtn.getAttribute('aria-label') || '').trim();
        const isMinus = txt.includes('-') || txt.includes('−') || /diminuir|menos|dec/i.test(txt);
        requestAnimationFrame(() => pulseNumeric(numInput, isMinus ? -1 : 1));
      }, false);

      ['dose-m', 'dose-t', 'dose-n'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        prevVals.set(el, parseFloat(el.value) || 0);
        el.addEventListener('input', () => {
          const next = parseFloat(el.value) || 0;
          const prev = prevVals.get(el) ?? 0;
          prevVals.set(el, next);
          if (next !== prev) pulseNumeric(el, next > prev ? 1 : -1);
        });
      });

      ['mode-fraction', 'check-date'].forEach((id) => {
        const chk = document.getElementById(id);
        if (!chk) return;
        chk.addEventListener('change', () => {
          const lbl = chk.nextElementSibling;
          if (lbl && !reducedMotion()) replayClass(lbl, 'ps-seg-pop', 200);
        });
      });
    }
    bindFormMicroInteractions();

    window.PrescriptViewTransition = {
      getCurrentRoute: () => currentRoute,
      getRouteIndex: (r) => ROUTE_INDEX[r] ?? -1,
      cancelAll: cancelAllTransitions
    };
  }

  /* --------------------------------------------------------------------------
     4. TRANSIÇÃO FLUIDA MODO LOTE ↔ PRESCRIÇÃO PADRÃO (MANHÃ / TARDE / NOITE)
     -------------------------------------------------------------------------- */
  function bindLoteModeChoreography() {
    const modeFast = document.getElementById('mode-fast');
    if (!modeFast || modeFast.__psLoteMotionBound) return;
    modeFast.__psLoteMotionBound = true;

    const flipTimers = new WeakMap();
    let capturedBefore = null;

    function runFlipY(el, beforeTop) {
      if (!el || beforeTop == null || reducedMotion()) return;
      const prevTimer = flipTimers.get(el);
      if (prevTimer) clearTimeout(prevTimer);

      el.style.transition = 'none';
      el.style.transform = '';
      const afterTop = el.getBoundingClientRect().top;
      const dy = Math.round(beforeTop - afterTop);
      if (Math.abs(dy) < 2) {
        el.style.transition = '';
        return;
      }

      el.style.transform = `translate3d(0, ${dy}px, 0)`;
      el.style.willChange = 'transform';

      requestAnimationFrame(() => {
        el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      });

      const cleanupTimer = setTimeout(() => {
        el.style.transition = '';
        el.style.transform = '';
        el.style.willChange = '';
        flipTimers.delete(el);
      }, 250);
      flipTimers.set(el, cleanupTimer);
    }

    modeFast.addEventListener('change', () => {
      if (reducedMotion()) return;
      const cardItems = document.getElementById('card-items');
      const addBtn = document.getElementById('add-btn');
      capturedBefore = {
        itemsTop: cardItems ? cardItems.getBoundingClientRect().top : null,
        addBtnTop: addBtn ? addBtn.getBoundingClientRect().top : null
      };
    }, true);

    modeFast.addEventListener('change', () => {
      const isLote = !!modeFast.checked;
      const before = capturedBefore;
      capturedBefore = null;

      Promise.resolve().then(() => {
        const mainSection = document.getElementById('section-prescription-main');
        const medBox = document.getElementById('region-medication-box');
        const manualUi = document.getElementById('manual-ui');
        const fastUi = document.getElementById('fast-ui');
        const packObsRow = mainSection ? mainSection.querySelector('.pro-pack-obs-row') : null;
        const cardItems = document.getElementById('card-items');
        const addBtn = document.getElementById('add-btn');
        const loteSegLabel = modeFast.nextElementSibling;

        if (mainSection) mainSection.classList.toggle('modo-lote-active-card', isLote);
        if (manualUi) manualUi.classList.toggle('hidden', isLote);
        if (fastUi) fastUi.classList.toggle('hidden', !isLote);

        if (reducedMotion()) return;

        if (before) {
          runFlipY(cardItems, before.itemsTop);
          runFlipY(addBtn, before.addBtnTop);
        }

        if (loteSegLabel) replayClass(loteSegLabel, 'ps-seg-pop', 220);
        if (medBox) {
          medBox.classList.remove('ps-mode-to-lote', 'ps-mode-to-standard');
          replayClass(medBox, isLote ? 'ps-mode-to-lote' : 'ps-mode-to-standard', 260);
        }

        if (isLote) {
          if (manualUi) manualUi.classList.remove('ps-standard-enter');
          if (packObsRow) packObsRow.classList.remove('ps-standard-pack-enter');
          if (fastUi) replayClass(fastUi, 'ps-lote-enter', 240);
        } else {
          if (fastUi) fastUi.classList.remove('ps-lote-enter');
          if (manualUi) replayClass(manualUi, 'ps-standard-enter', 240);
          if (packObsRow) replayClass(packObsRow, 'ps-standard-pack-enter', 240);
        }

        if (addBtn) replayClass(addBtn, 'ps-btn-morph', 240);
      });
    }, false);
  }

  function boot() {
    bindSidebarInteractions();
    bindPageChoreography();
    bindLoteModeChoreography();
    updateActiveIndicator(true);
    [300, 900, 2200].forEach((ms) => setTimeout(() => updateActiveIndicator(true), ms));

    const appEl = document.getElementById('app-interface');
    if (appEl && !appEl.__sbVisibleObs) {
      appEl.__sbVisibleObs = true;
      const obs = new MutationObserver(() => {
        if (!appEl.classList.contains('hidden')) {
          requestAnimationFrame(() => updateActiveIndicator(true));
          setTimeout(() => updateActiveIndicator(true), 220);
        }
      });
      obs.observe(appEl, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  window.PrescriptSidebarMotion = {
    beginResize,
    refresh: () => updateActiveIndicator(false),
    snap: () => updateActiveIndicator(true),
    syncIndicator: () => updateActiveIndicator(false)
  };
})();
