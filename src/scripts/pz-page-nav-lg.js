/* ============================================================================
   PRESCRIPT — NAVEGADOR DE PÁGINAS APPLE LIQUID GLASS (DYNAMIC ISLAND)
   1. Zero popover / balão de hover (limpo e direto)
   2. Bisel calibrado para pílula fina (bezel=9, refraction=24, dispersion=0, magnify=1.02)
      e re-render limpo do filtro SVG ao expandir/retrair
   3. Auto-retração estilo Dynamic Island por proximidade do cursor (~82px),
      histerese anti-tremida (420ms), expansão por teclado (Alt+←/→ / foco) e touch
   ============================================================================ */
(function () {
  'use strict';

  const PROXIMITY_PX = 82;
  const RETRACT_DELAY_MS = 420;
  const KEYBOARD_HOLD_MS = 1400;

  const DOC_TYPES = {
    rx:    { label: 'Receita',      short: 'Receita', full: 'Receituário Médico',         collapsible: true  },
    guide: { label: 'Guia',         short: 'Guia',    full: 'Guia Visual de Medicação',   collapsible: false },
    lme:   { label: 'LME',          short: 'LME',     full: 'Laudo LME (SUS)',            collapsible: false },
    '6m':  { label: '6 meses',      short: '6 meses', full: 'Receita Médica — 6 meses',   collapsible: false },
    ward:  { label: 'Internamento', short: 'Intern.', full: 'Prescrição de Internamento', collapsible: false },
    exams: { label: 'Exames',       short: 'Exames',  full: 'Solicitação de Exames',      collapsible: false },
    ctrl:  { label: 'Especial',     short: 'Espec.',  full: 'Receita Controle Especial',  collapsible: false }
  };

  const ICON_PREV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>';
  const ICON_NEXT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';

  function prefersReducedMotion() {
    if (window.PrescriptMotion) return window.PrescriptMotion.isReduced();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function isTouchOnlyDevice() {
    return !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isLightTheme() {
    const t = document.documentElement.getAttribute('data-theme') || '';
    return t === 'classic-light' || t === 'light' || t === 'apple-light' || document.body.classList.contains('theme-light');
  }

  function FallbackSpring(value, cfg) {
    this.value = this.target = value || 0;
    this.velocity = 0;
    this.stiffness = (cfg && cfg.stiffness) || 400;
    this.damping = (cfg && cfg.damping) || 30;
    this.mass = (cfg && cfg.mass) || 1;
  }
  FallbackSpring.prototype.to = function (t) {
    this.target = t;
    if (prefersReducedMotion()) this.set(t);
    return this;
  };
  FallbackSpring.prototype.set = function (v) {
    this.value = this.target = v;
    this.velocity = 0;
    return this;
  };
  FallbackSpring.prototype.step = function (dt) {
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = Math.min(dt, 0.05) / steps;
    for (let i = 0; i < steps; i++) {
      const f = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += (f / this.mass) * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.value - this.target) < 0.05 && Math.abs(this.velocity) < 0.05) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    return true;
  };

  function createSpring(val, cfg) {
    if (window.LiquidGlass && typeof window.LiquidGlass.Spring === 'function') {
      return new window.LiquidGlass.Spring(val, cfg);
    }
    return new FallbackSpring(val, cfg);
  }

  function getPageNodes() {
    const container = document.getElementById('preview-container');
    if (!container) return [];
    return Array.from(
      container.querySelectorAll(':scope > .a4-page, :scope > .lme-bg-page, :scope > .a4-page-pro, :scope > .ward-print-wrapper, :scope > .vsg-a4-page')
    );
  }

  function detectPageKind(idx) {
    const nodes = getPageNodes();
    const node = nodes[idx];
    const inLmeMode = document.body.classList.contains('lme-mode-active');
    if (!node) return { kind: 'rx', spec: DOC_TYPES.rx };

    const upper = (node.innerText || node.textContent || '').toUpperCase();
    let kind = 'rx';

    if (node.classList.contains('ward-print-wrapper')) {
      kind = 'ward';
    } else if (node.classList.contains('vsg-a4-page')) {
      kind = 'guide';
    } else if (node.classList.contains('lme-bg-page') || node.classList.contains('lme-live-vec-page')) {
      const isLmeForm = !!(
        node.classList.contains('lme-live-vec-page') ||
        node.querySelector('.lme-overlay-field, .lme-img-layer, .lme-v-med-name') ||
        upper.includes('LAUDO DE SOLICITAÇÃO')
      );
      kind = isLmeForm ? 'lme' : 'exams';
    } else if (
      upper.includes('6 MESES') ||
      upper.includes('SEIS MESES') ||
      upper.includes('RECEITA DE ALTO CUSTO') ||
      (inLmeMode && idx % 2 === 1)
    ) {
      kind = '6m';
    } else if (upper.includes('CONTROLE ESPECIAL') || upper.includes('NOTIFICAÇÃO DE RECEITA')) {
      kind = 'ctrl';
    }

    return { kind, spec: DOC_TYPES[kind] || DOC_TYPES.rx };
  }

  const Nav = {
    pane: null,
    anchor: null,
    hud: null,
    el: null,
    scrollWrap: null,
    track: null,
    pill: null,
    prevBtn: null,
    nextBtn: null,
    currentIdx: 0,
    totalPages: 0,
    lastSig: '',
    // Dynamic Island proximity / auto-retract state
    isExpanded: false,
    suppressed: false,
    pointerInZone: false,
    focusInside: false,
    retractTimer: null,
    keyboardHoldTimer: null,
    settlePillTimer: null,
    proxRaf: 0,
    lastPtrX: -9999,
    lastPtrY: -9999,
    // Dual-edge liquid spring pill
    springA: null,
    springB: null,
    springScale: null,
    animId: 0,
    lastFrameTs: 0,
    scrub: null,
    glassApplied: false,

    init(pane, pageNavHud, pageNavAnchor) {
      if (!pane || !pageNavHud || pageNavHud.dataset.pzLgReady === '1') return;
      pageNavHud.dataset.pzLgReady = '1';

      // Remove qualquer resquício de popover antigo caso exista no DOM
      const oldPop = document.getElementById('pz-page-hover-popover');
      if (oldPop) oldPop.remove();

      this.pane = pane;
      this.anchor = pageNavAnchor || pageNavHud.parentElement;
      this.el = pageNavHud;
      this.hud = document.getElementById('pz-hud');

      this.springA = createSpring(0, { stiffness: 520, damping: 34 });
      this.springB = createSpring(40, { stiffness: 520, damping: 34 });
      this.springScale = createSpring(0, { stiffness: 360, damping: 26 });

      // Calibração cirúrgica para pílula fina (38px): bisel=9, refração=24, dispersão=0, magnify=1.02
      pageNavHud.classList.add('glass', 'pz-lg-nav', 'is-collapsed');
      pageNavHud.setAttribute('data-glass', 'clear');
      pageNavHud.setAttribute('data-glass-appearance', isLightTheme() ? 'light' : 'dark');
      pageNavHud.setAttribute('data-glass-bezel', '9');
      pageNavHud.setAttribute('data-glass-refraction', '24');
      pageNavHud.setAttribute('data-glass-dispersion', '0');
      pageNavHud.setAttribute('data-glass-magnify', '1.02');
      pageNavHud.setAttribute('data-glass-mode', 'backdrop');
      pageNavHud.setAttribute('aria-label', 'Navegação entre páginas do documento');

      this.bindProximityAndGlobalEvents();
      this.applyLiquidGlass();
    },

    destroyLiquidGlass() {
      if (!this.el) return;
      this.glassApplied = false;
      try {
        if (window.LiquidGlass && typeof window.LiquidGlass.destroy === 'function') {
          window.LiquidGlass.destroy(this.el);
        }
      } catch (_) {}
    },

    applyLiquidGlass() {
      if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) {
        this.destroyLiquidGlass();
        return;
      }
      if (!this.el || !window.LiquidGlass || typeof window.LiquidGlass.apply !== 'function') return;
      this.el.setAttribute('data-glass-appearance', isLightTheme() ? 'light' : 'dark');
      try {
        window.LiquidGlass.apply(this.el, {
          variant: 'clear',
          bezel: 9,
          refraction: 24,
          dispersion: 0,
          magnify: 1.02,
          mode: 'backdrop'
        });
        this.glassApplied = true;
      } catch (_) {}
    },

    refreshLiquidGlass(force) {
      if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return;
      if (!this.el) return;
      if (!this.glassApplied) {
        this.applyLiquidGlass();
        return;
      }
      if (!window.LiquidGlass) return;
      try {
        // Evita reconstruir canvas/toDataURL quando dimensões e tema não mudaram!
        if (!force && typeof window.LiquidGlass.get === 'function') {
          const inst = window.LiquidGlass.get(this.el);
          if (inst && typeof inst.schedule === 'function') {
            inst.schedule();
            return;
          }
        }
        if (typeof window.LiquidGlass.refresh === 'function') {
          window.LiquidGlass.refresh(this.el);
        }
      } catch (_) {}
    },

    /* ---------------- Supressão Coordenada para Popovers (ex.: "Itens por folha") ---------------- */
    setSuppressed(flag) {
      const next = !!flag;
      this.suppressed = next;
      if (this.anchor) {
        this.anchor.classList.toggle('is-suppressed', next);
      }
      if (this.pane) {
        if (next) this.pane.setAttribute('data-popover-open', 'true');
        else this.pane.removeAttribute('data-popover-open');
      }
      if (next) {
        if (this.retractTimer) { clearTimeout(this.retractTimer); this.retractTimer = null; }
        if (this.keyboardHoldTimer) { clearTimeout(this.keyboardHoldTimer); this.keyboardHoldTimer = null; }
        this.pointerInZone = false;
        this.isExpanded = false;
        if (this.el) {
          this.el.classList.add('is-collapsed');
          this.el.classList.remove('is-expanded');
        }
      } else {
        requestAnimationFrame(() => {
          if (this.totalPages > 1 && this.el && this.el.classList.contains('has-pages')) {
            this.syncFadeMasks();
            this.aimPillAtIndex(this.currentIdx, true);
            this.syncOverPaperState();
            this.refreshLiquidGlass();
          }
        });
      }
    },

    /* ---------------- Dynamic Island Expand / Retract (Histerese) ---------------- */
    setExpanded(expand, reason) {
      if (!this.el || !this.el.classList.contains('has-pages')) return;
      if (this.suppressed && expand) return;
      const next = !!expand;

      if (next) {
        if (this.retractTimer) {
          clearTimeout(this.retractTimer);
          this.retractTimer = null;
        }
        if (reason === 'keyboard') {
          if (this.keyboardHoldTimer) clearTimeout(this.keyboardHoldTimer);
          this.keyboardHoldTimer = setTimeout(() => {
            this.keyboardHoldTimer = null;
            if (!this.pointerInZone && !this.focusInside && !this.scrub) {
              this.setExpanded(false);
            }
          }, KEYBOARD_HOLD_MS);
        }
      }

      if (this.isExpanded === next) return;
      this.isExpanded = next;
      this.el.classList.toggle('is-collapsed', !next);
      this.el.classList.toggle('is-expanded', next);

      // Re-alinha a pílula ativa durante a transição e reconstrói o mapa SVG apenas 1x após assentar (T09.14)
      if (this.settlePillTimer) clearTimeout(this.settlePillTimer);
      requestAnimationFrame(() => {
        this.aimPillAtIndex(this.currentIdx, true);
        this.syncFadeMasks();
        this.syncOverPaperState();
      });
      this.settlePillTimer = setTimeout(() => {
        if (!this.el || this.totalPages <= 1) return;
        this.aimPillAtIndex(this.currentIdx, true);
        this.syncFadeMasks();
        this.syncOverPaperState();
        this.refreshLiquidGlass();
      }, 275);
    },

    scheduleRetract() {
      if (this.retractTimer) clearTimeout(this.retractTimer);
      this.retractTimer = setTimeout(() => {
        this.retractTimer = null;
        if (!this.pointerInZone && !this.focusInside && !this.scrub && !this.keyboardHoldTimer) {
          this.setExpanded(false);
        }
      }, RETRACT_DELAY_MS);
    },

    evaluateProximity(x, y) {
      if (this.suppressed) return;
      if (!this.el || !this.el.classList.contains('has-pages')) return;
      const navRect = this.el.getBoundingClientRect();
      const hudRect = this.hud ? this.hud.getBoundingClientRect() : null;

      let near = false;
      if (navRect && navRect.width > 0) {
        const dx = Math.max(navRect.left - x, 0, x - navRect.right);
        const dy = Math.max(navRect.top - y, 0, y - navRect.bottom);
        if (Math.hypot(dx, dy) <= PROXIMITY_PX) near = true;
      }
      if (!near && hudRect && hudRect.width > 0) {
        const dxH = Math.max(hudRect.left - x, 0, x - hudRect.right);
        const dyH = Math.max(hudRect.top - y, 0, y - hudRect.bottom);
        // Também abre quando o cursor está sobre ou muito próximo da barra de zoom logo abaixo
        if (Math.hypot(dxH, dyH) <= 28) near = true;
      }

      this.pointerInZone = near;
      if (near) {
        if (this.keyboardHoldTimer) {
          clearTimeout(this.keyboardHoldTimer);
          this.keyboardHoldTimer = null;
        }
        this.setExpanded(true, 'proximity');
      } else if (this.isExpanded && !this.focusInside && !this.scrub && !this.keyboardHoldTimer) {
        this.scheduleRetract();
      }
    },

    ensureShellDOM() {
      if (this.track && this.el.contains(this.track)) return;
      const layers = this.el.querySelector(':scope > .lg-layers');
      Array.from(this.el.children).forEach((child) => {
        if (child !== layers) child.remove();
      });

      const veil = document.createElement('span');
      veil.className = 'pz-lg-veil';
      veil.setAttribute('aria-hidden', 'true');
      this.el.appendChild(veil);

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'pz-lg-arrow';
      prevBtn.setAttribute('aria-label', 'Página anterior (Alt + ←)');
      prevBtn.innerHTML = ICON_PREV;
      prevBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.goToPage(this.currentIdx - 1);
      });

      const scrollWrap = document.createElement('div');
      scrollWrap.className = 'pz-lg-scroll-wrap';

      const track = document.createElement('div');
      track.className = 'pz-lg-track';
      track.setAttribute('role', 'tablist');
      track.setAttribute('aria-label', 'Páginas da prescrição');

      const pill = document.createElement('span');
      pill.className = 'pz-lg-pill';
      pill.setAttribute('aria-hidden', 'true');
      track.appendChild(pill);
      scrollWrap.appendChild(track);

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'pz-lg-arrow';
      nextBtn.setAttribute('aria-label', 'Próxima página (Alt + →)');
      nextBtn.innerHTML = ICON_NEXT;
      nextBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.goToPage(this.currentIdx + 1);
      });

      this.el.appendChild(prevBtn);
      this.el.appendChild(scrollWrap);
      this.el.appendChild(nextBtn);

      this.prevBtn = prevBtn;
      this.nextBtn = nextBtn;
      this.scrollWrap = scrollWrap;
      this.track = track;
      this.pill = pill;

      scrollWrap.addEventListener('scroll', () => this.syncFadeMasks(), { passive: true });
      this.bindScrubbing(track);
    },

    /* ---------------- Motor de Mola Dual-Edge + Scrubbing Horizontal ---------------- */
    startAnim() {
      if (this.animId) return;
      this.lastFrameTs = performance.now();
      const step = (ts) => {
        const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
        this.lastFrameTs = ts;
        const mA = this.springA.step(dt);
        const mB = this.springB.step(dt);
        const mS = this.springScale.step(dt);
        this.paintPill();
        if (mA || mB || mS || this.scrub) {
          this.animId = requestAnimationFrame(step);
        } else {
          this.animId = 0;
        }
      };
      this.animId = requestAnimationFrame(step);
    },

    paintPill() {
      if (!this.pill) return;
      const trackW = this._cachedTrackW || (this.track ? this.track.clientWidth : 0);
      let L = this.springA.value;
      let R = this.springB.value;
      // Limita estritamente dentro da trilha para nunca estourar scrollWidth nem disparar scrollbar
      if (trackW > 0) {
        L = Math.max(0, Math.min(trackW - 24, L));
        R = Math.max(L + 24, Math.min(trackW, R));
      }
      const w = Math.max(24, R - L);
      this.pill.style.width = `${w.toFixed(2)}px`;
      this.pill.style.transform = `translate3d(${L.toFixed(2)}px, 0, 0)`;
    },

    aimPillAtIndex(idx, immediate) {
      if (!this.track) return;
      const tabs = this.track.querySelectorAll('.pz-lg-tab');
      const tab = tabs[idx];
      if (!tab) return;
      this._cachedTrackW = this.track.clientWidth || 0;
      const L = tab.offsetLeft;
      const R = L + tab.offsetWidth;
      if (R <= L) return;

      if (immediate || prefersReducedMotion()) {
        this.springA.set(L);
        this.springB.set(R);
        this.springScale.set(0);
        this.paintPill();
        return;
      }

      const curCenter = (this.springA.target + this.springB.target) / 2;
      const nextCenter = (L + R) / 2;
      const dir = nextCenter - curCenter;
      // Molas criticamente amortecidas: rápidas e líquidas sem overshoot para fora da cápsula
      const FAST = [460, 38];
      const SLOW = [240, 28];

      if (Math.abs(dir) > 0.5) {
        const lead = dir > 0 ? this.springB : this.springA;
        const trail = dir > 0 ? this.springA : this.springB;
        lead.stiffness = FAST[0]; lead.damping = FAST[1];
        trail.stiffness = SLOW[0]; trail.damping = SLOW[1];
      } else {
        this.springA.stiffness = FAST[0]; this.springA.damping = FAST[1];
        this.springB.stiffness = FAST[0]; this.springB.damping = FAST[1];
      }

      this.springA.to(L);
      this.springB.to(R);
      this.springScale.set(0);
      this.startAnim();
    },

    bindScrubbing(track) {
      const onMove = (e) => {
        if (!this.scrub) return;
        const dx = e.clientX - this.scrub.x0;
        if (!this.scrub.moved && Math.abs(dx) > 5) {
          this.scrub.moved = true;
          if (this.pill) this.pill.classList.add('is-scrubbing');
        }
        if (!this.scrub.moved) return;

        const tabs = Array.from(track.querySelectorAll('.pz-lg-tab'));
        if (!tabs.length) return;
        const tr = track.getBoundingClientRect();
        const relX = e.clientX - tr.left;
        const first = tabs[0];
        const last = tabs[tabs.length - 1];
        const activeW = tabs[this.currentIdx]?.offsetWidth || 64;

        let c = relX;
        const minC = first.offsetLeft + activeW / 2;
        const maxC = last.offsetLeft + last.offsetWidth - activeW / 2;
        if (c < minC) c = minC - Math.sqrt(minC - c) * 2;
        if (c > maxC) c = maxC + Math.sqrt(c - maxC) * 2;

        this.springA.stiffness = 620; this.springA.damping = 38;
        this.springB.stiffness = 620; this.springB.damping = 38;
        this.springA.to(c - activeW / 2);
        this.springB.to(c + activeW / 2);
        this.startAnim();

        let best = 0;
        let bestD = Infinity;
        tabs.forEach((t, j) => {
          const tc = t.offsetLeft + t.offsetWidth / 2;
          const d = Math.abs(tc - relX);
          if (d < bestD) { bestD = d; best = j; }
        });
        if (best !== this.scrub.lastIdx) {
          this.scrub.lastIdx = best;
          this.goToPage(best, true);
        }
      };

      const onEnd = (e) => {
        if (!this.scrub) return;
        const s = this.scrub;
        this.scrub = null;
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onEnd, true);
        window.removeEventListener('pointercancel', onEnd, true);
        if (this.pill) this.pill.classList.remove('is-scrubbing');
        this.springScale.to(0);

        if (s.moved) {
          this.aimPillAtIndex(this.currentIdx, false);
        } else {
          const tab = e && e.target && e.target.closest ? e.target.closest('.pz-lg-tab') : null;
          if (tab && tab.dataset.page !== undefined) {
            const pIdx = parseInt(tab.dataset.page, 10);
            if (!Number.isNaN(pIdx)) {
              this.goToPage(pIdx);
              if (s.isTouch) {
                setTimeout(() => this.setExpanded(false), 420);
              }
            }
          }
        }
        this.startAnim();
      };

      track.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();

        // Em toque ou se a barra estiver retraída, primeiro toque expande suavemente
        if (!this.isExpanded) {
          this.setExpanded(true, 'tap');
          return;
        }

        this.scrub = {
          x0: e.clientX,
          moved: false,
          lastIdx: this.currentIdx,
          isTouch: e.pointerType === 'touch' || isTouchOnlyDevice()
        };
        this.springScale.to(1);
        this.startAnim();
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onEnd, true);
        window.addEventListener('pointercancel', onEnd, true);
      });
    },

    /* ---------------- Navegação & Transição Zero-Blink na Folha A4 ---------------- */
    sheetTransitionTimer: null,

    getActiveSheetEl() {
      const container = document.getElementById('preview-container');
      if (!container) return null;
      return container.querySelector(
        ':scope > .ward-print-wrapper:not(.hidden):not(.page-inactive-pro):not(.pz-sheet-outgoing), ' +
        ':scope > .a4-page:not(.hidden):not(.page-inactive-pro):not(.pz-sheet-outgoing), ' +
        ':scope > .lme-bg-page:not(.hidden):not(.page-inactive-pro):not(.pz-sheet-outgoing), ' +
        ':scope > .a4-page-pro:not(.hidden):not(.page-inactive-pro):not(.pz-sheet-outgoing), ' +
        ':scope > .vsg-a4-page:not(.hidden):not(.page-inactive-pro):not(.pz-sheet-outgoing)'
      );
    },

    getSheetVisualKind(sheet) {
      if (!sheet || !sheet.classList) return 'none';
      if (sheet.classList.contains('ward-print-wrapper') || sheet.classList.contains('ward-landscape-page')) return 'ward';
      if (sheet.classList.contains('vsg-a4-page')) {
        return sheet.querySelector(':scope > .pq-sheet') ? 'guide-single' : 'a4-full';
      }
      if (sheet.classList.contains('lme-bg-page')) return 'a4-full';
      return 'a4-half';
    },

    cancelSheetTransition() {
      if (this.sheetTransitionTimer) {
        clearTimeout(this.sheetTransitionTimer);
        this.sheetTransitionTimer = null;
      }
      const container = document.getElementById('preview-container');
      if (!container) return;
      container.querySelectorAll(':scope > .pz-sheet-outgoing, :scope > .pz-sheet-entering-next, :scope > .pz-sheet-entering-prev')
        .forEach((el) => {
          el.classList.remove('pz-sheet-outgoing', 'pz-sheet-entering-next', 'pz-sheet-entering-prev');
        });
    },

    decodePreviewImages() {
      const container = document.getElementById('preview-container');
      if (!container) return;
      container.querySelectorAll('img').forEach((img) => {
        if (img.dataset.pzDecoded === '1') return;
        img.dataset.pzDecoded = '1';
        img.decoding = 'sync';
        img.loading = 'eager';
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {});
        }
      });
    },

    startStackedSheetTransition(prevSheet, nextSheet, dir) {
      if (prefersReducedMotion() || !dir || !prevSheet || !nextSheet || prevSheet === nextSheet) return;
      // Só aplica cross-fade empilhado quando ambas as folhas têm a MESMA escala/dimensão física.
      // Quando muda de escala (ex.: LME 794x1123 <-> 6m 397x561 ou Receita <-> Guia), a troca síncrona
      // em opacity: 1 garante zero piscada e zero salto de zoom.
      if (this.getSheetVisualKind(prevSheet) !== this.getSheetVisualKind(nextSheet)) return;

      const enterCls = dir > 0 ? 'pz-sheet-entering-next' : 'pz-sheet-entering-prev';
      prevSheet.classList.add('pz-sheet-outgoing');
      nextSheet.classList.remove('pz-sheet-entering-next', 'pz-sheet-entering-prev');
      void nextSheet.offsetWidth;
      nextSheet.classList.add(enterCls);

      this.sheetTransitionTimer = setTimeout(() => {
        this.sheetTransitionTimer = null;
        prevSheet.classList.remove('pz-sheet-outgoing');
        nextSheet.classList.remove('pz-sheet-entering-next', 'pz-sheet-entering-prev');
      }, 155);
    },

    goToPage(pIdx, fromScrub) {
      const clamped = Math.max(0, Math.min(this.totalPages - 1, pIdx));
      if (clamped === this.currentIdx) return;
      const dir = clamped > this.currentIdx ? 1 : -1;

      // Proteção contra cliques rápidos: cancela qualquer transição pendente antes da troca
      this.cancelSheetTransition();
      const prevSheet = this.getActiveSheetEl();

      if (document.body.classList.contains('lme-mode-active') && window.LmeStudio && typeof window.LmeStudio.setPreviewTab === 'function') {
        window.LmeStudio.setPreviewTab(clamped);
      } else if (window.App) {
        if (typeof window.App.goToPage === 'function') {
          window.App.goToPage(clamped);
        } else if (typeof window.App.changePage === 'function') {
          window.App.changePage(clamped - (window.App.currentPage || 0));
        } else {
          window.App.currentPage = clamped;
          if (typeof window.App.render === 'function') window.App.render();
        }
      }

      // Garante sincronia imediata da escala vetorial no mesmo frame (zero 1-frame jump)
      if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
        window.PreviewZoom.syncVisibleLayout(true);
      }

      const nextSheet = this.getActiveSheetEl();
      if (!fromScrub) {
        this.startStackedSheetTransition(prevSheet, nextSheet, dir);
      }
    },

    syncFadeMasks() {
      if (!this.scrollWrap) return;
      const sw = this.scrollWrap;
      const tr = this.track;
      // Fase READ única (evita Read -> Write -> Read layout thrashing)
      const contentW = tr ? tr.scrollWidth : sw.scrollWidth;
      const clientW = sw.clientWidth;
      const scrollL = sw.scrollLeft;
      const canScroll = this.totalPages > 5 && contentW > clientW + 4;
      const maxScroll = Math.max(0, contentW - clientW);
      // Fase WRITE única
      sw.classList.toggle('is-scrollable', canScroll);
      if (!canScroll) {
        if (scrollL !== 0) sw.scrollLeft = 0;
        sw.classList.remove('has-fade-left', 'has-fade-right');
        return;
      }
      sw.classList.toggle('has-fade-left', scrollL > 4);
      sw.classList.toggle('has-fade-right', scrollL < maxScroll - 4);
    },

    syncOverPaperState() {
      if (!this.el || !this.el.classList.contains('has-pages')) return;
      const navRect = this.el.getBoundingClientRect();
      if (!navRect.width || !navRect.height) return;

      const container = document.getElementById('preview-container');
      if (!container) return;
      const activeSheet = container.querySelector(
        ':scope > .ward-print-wrapper:not(.hidden):not(.page-inactive-pro), ' +
        ':scope > .a4-page:not(.hidden):not(.page-inactive-pro), ' +
        ':scope > .lme-bg-page:not(.hidden):not(.page-inactive-pro), ' +
        ':scope > .a4-page-pro:not(.hidden):not(.page-inactive-pro), ' +
        ':scope > .vsg-a4-page:not(.hidden):not(.page-inactive-pro)'
      );
      if (!activeSheet) {
        this.el.classList.remove('is-over-paper');
        return;
      }
      const sRect = activeSheet.getBoundingClientRect();
      const overlaps =
        sRect.right > navRect.left + 4 &&
        sRect.left < navRect.right - 4 &&
        sRect.bottom > navRect.top + 4 &&
        sRect.top < navRect.bottom - 4;
      this.el.classList.toggle('is-over-paper', overlaps);
    },

    update(current1Based, total) {
      if (!this.el || !this.pane) return;

      if (!total || total <= 1) {
        this.totalPages = total || 0;
        this.currentIdx = 0;
        this.lastSig = '';
        this.isExpanded = false;
        this.el.classList.remove('has-pages', 'is-visible', 'is-over-paper', 'is-expanded');
        this.el.classList.add('is-collapsed');
        this.pane.classList.remove('has-multi-pages');
        return;
      }

      const wasMulti = this.pane.classList.contains('has-multi-pages');
      this.totalPages = total;
      const nextIdx = Math.max(0, Math.min(total - 1, (current1Based || 1) - 1));
      const compact = total >= 4;

      this.ensureShellDOM();

      const infos = [];
      const sigParts = [String(total), compact ? 'C' : 'N'];
      for (let i = 0; i < total; i++) {
        const info = detectPageKind(i);
        infos.push(info);
        sigParts.push(info.kind);
      }
      const sig = sigParts.join('|');
      const rebuilt = sig !== this.lastSig || this.track.querySelectorAll('.pz-lg-tab').length !== total;
      const changedIdx = nextIdx !== this.currentIdx;
      this.currentIdx = nextIdx;

      this.track.classList.toggle('is-compact-mode', compact);

      if (rebuilt) {
        this.lastSig = sig;
        this.track.querySelectorAll('.pz-lg-tab').forEach((n) => n.remove());

        infos.forEach((info, i) => {
          const isAct = i === nextIdx;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pz-lg-tab' + (isAct ? ' is-active' : '');
          btn.dataset.page = String(i);
          btn.dataset.kind = info.kind;
          btn.setAttribute('role', 'tab');
          btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
          btn.setAttribute('tabindex', isAct ? '0' : '-1');
          btn.setAttribute('aria-label', `Página ${pad2(i + 1)} de ${pad2(total)}: ${info.spec.full}`);

          const labelText = compact && info.kind === 'ward' ? info.spec.short : info.spec.label;
          const collapsibleCls = info.spec.collapsible ? ' is-collapsible' : '';

          btn.innerHTML =
            `<span class="pz-lg-num">${pad2(i + 1)}</span>` +
            `<span class="pz-lg-dot" aria-hidden="true"></span>` +
            `<span class="pz-lg-label${collapsibleCls}">${escapeHTML(labelText)}</span>`;

          btn.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              this.goToPage(Math.min(this.totalPages - 1, i + 1));
              this.track.querySelectorAll('.pz-lg-tab')[Math.min(this.totalPages - 1, i + 1)]?.focus();
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              this.goToPage(Math.max(0, i - 1));
              this.track.querySelectorAll('.pz-lg-tab')[Math.max(0, i - 1)]?.focus();
            } else if (e.key === 'Home') {
              e.preventDefault();
              this.goToPage(0);
              this.track.querySelectorAll('.pz-lg-tab')[0]?.focus();
            } else if (e.key === 'End') {
              e.preventDefault();
              this.goToPage(this.totalPages - 1);
              this.track.querySelectorAll('.pz-lg-tab')[this.totalPages - 1]?.focus();
            }
          });

          this.track.appendChild(btn);
        });
      } else {
        this.track.querySelectorAll('.pz-lg-tab').forEach((btn, i) => {
          const isAct = i === nextIdx;
          btn.classList.toggle('is-active', isAct);
          btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
          btn.setAttribute('tabindex', isAct ? '0' : '-1');
        });
      }

      if (this.prevBtn) this.prevBtn.disabled = nextIdx <= 0;
      if (this.nextBtn) this.nextBtn.disabled = nextIdx >= total - 1;

      this.el.classList.add('has-pages', 'is-visible');
      this.el.classList.toggle('is-collapsed', !this.isExpanded);
      this.el.classList.toggle('is-expanded', this.isExpanded);
      this.pane.classList.add('has-multi-pages');

      if (!wasMulti && window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
        requestAnimationFrame(() => window.PreviewZoom.syncVisibleLayout(true));
      }

      if (this._updateRaf) cancelAnimationFrame(this._updateRaf);
      this._updateRaf = requestAnimationFrame(() => {
        this._updateRaf = 0;
        this.decodePreviewImages();
        this.syncFadeMasks();
        this.aimPillAtIndex(nextIdx, rebuilt && !changedIdx);
        this.syncOverPaperState();
        this.refreshLiquidGlass(false);

        if (this.isExpanded) {
          const activeTab = this.track.querySelectorAll('.pz-lg-tab')[nextIdx];
          if (activeTab && this.scrollWrap.classList.contains('is-scrollable') && this.scrollWrap.scrollWidth > this.scrollWrap.clientWidth + 2) {
            try {
              activeTab.scrollIntoView({ inline: 'center', block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
            } catch (_) {}
          }
        }
      });

      if (this._compactSettleTimer) {
        clearTimeout(this._compactSettleTimer);
        this._compactSettleTimer = null;
      }
      if (compact && (changedIdx || rebuilt)) {
        this._compactSettleTimer = setTimeout(() => {
          this._compactSettleTimer = null;
          if (!this.scrub && this.totalPages > 1) {
            this.aimPillAtIndex(this.currentIdx, false);
            this.syncFadeMasks();
            this.refreshLiquidGlass(false);
          }
        }, 260);
      }
    },

    bindProximityAndGlobalEvents() {
      // 1. Proximidade do cursor otimizada via requestAnimationFrame (60 FPS, zero cálculo pesado)
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        if (this.totalPages <= 1 || !this.el.classList.contains('has-pages')) return;
        this.lastPtrX = e.clientX;
        this.lastPtrY = e.clientY;
        if (!this.proxRaf) {
          this.proxRaf = requestAnimationFrame(() => {
            this.proxRaf = 0;
            this.evaluateProximity(this.lastPtrX, this.lastPtrY);
          });
        }
      }, { passive: true });

      document.addEventListener('pointerleave', () => {
        this.pointerInZone = false;
        if (this.isExpanded && !this.focusInside && !this.scrub) {
          this.scheduleRetract();
        }
      }, { passive: true });

      // 2. Toque fora recolhe em dispositivos touch
      document.addEventListener('pointerdown', (e) => {
        if (!this.isExpanded) return;
        if (e.pointerType !== 'touch' && !isTouchOnlyDevice()) return;
        if (!this.el.contains(e.target)) {
          this.setExpanded(false);
        }
      }, { passive: true });

      // 3. Foco por teclado (Tab) mantém expandido e retrai com histerese ao sair
      this.el.addEventListener('focusin', () => {
        this.focusInside = true;
        this.setExpanded(true, 'focus');
      });
      this.el.addEventListener('focusout', (e) => {
        if (!this.el.contains(e.relatedTarget)) {
          this.focusInside = false;
          if (!this.pointerInZone && !this.scrub) {
            this.scheduleRetract();
          }
        }
      });

      // 4. Atalho Alt + ← / Alt + →: expande brevemente (1.4s) para feedback visual ao folhear
      document.addEventListener('keydown', (e) => {
        if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (this.totalPages <= 1 || !this.el.classList.contains('has-pages')) return;

        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.setExpanded(true, 'keyboard');
        this.goToPage(this.currentIdx + (e.key === 'ArrowRight' ? 1 : -1));
      });

      // 5. Sincroniza aparência claro/escuro com LiquidGlass
      const themeObs = new MutationObserver(() => {
        if (!this.el) return;
        this.el.setAttribute('data-glass-appearance', isLightTheme() ? 'light' : 'dark');
        this.applyLiquidGlass();
        this.syncOverPaperState();
      });
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      // 6. Contraste sobre papel branco A4 ao dar zoom/arrastar
      const container = document.getElementById('preview-container');
      if (container && typeof MutationObserver !== 'undefined') {
        const sheetObs = new MutationObserver(() => {
          requestAnimationFrame(() => this.syncOverPaperState());
        });
        sheetObs.observe(container, { attributes: true, attributeFilter: ['style', 'class'] });
      }

      window.addEventListener('beforeprint', () => {
        this.cancelSheetTransition();
      });

      window.addEventListener('resize', () => {
        if (this.totalPages > 1) {
          this.syncFadeMasks();
          this.aimPillAtIndex(this.currentIdx, true);
          this.syncOverPaperState();
          this.refreshLiquidGlass();
        }
      }, { passive: true });

      // T09.7: destrói/recria instância LiquidGlass dinamicamente ao alternar Modo PC Fraco
      window.PrescriptGraphics?.onChange?.((_tier, _mode, lowSpec) => {
        if (lowSpec) this.destroyLiquidGlass();
        else this.applyLiquidGlass();
      });
    }
  };

  window.PrescriptPageNavLG = Nav;
})();
