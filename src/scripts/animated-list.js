/* ============================================================================
   PRESCRIPT — ANIMATED LIST ENGINE (Port vanilla do Magic UI AnimatedList)
   ----------------------------------------------------------------------------
   Física exata do componente original:
     • initial:    { scale: 0 -> 1, opacity: 0 -> 1, originY: 0 }
     • exit:       { scale: 1 -> 0, opacity: 1 -> 0, originY: 0 }
     • transition: { type: "spring", stiffness: 350, damping: 40, mass: 1 }
     • layout:     FLIP 60fps nos irmãos (deslizamento suave para baixo/cima)
   100% GPU-composited (transform + opacity via Web Animations API),
   com respeito automático a prefers-reduced-motion, PrescriptMotion e Modo PC Fraco.
   ============================================================================ */
(function (global) {
  'use strict';

  const SPRING_STIFFNESS = 350;
  const SPRING_DAMPING = 40;
  const SPRING_DURATION_MS = 420;
  const EXIT_DURATION_MS = 220;
  const EXIT_FAST_MS = 145;
  const SAMPLES = 24;

  // Pré-calcula a curva analítica da mola (stiffness=350, damping=40, mass=1) uma única vez
  const SPRING_CURVE = (function computeSpringSamples() {
    const k = SPRING_STIFFNESS;
    const c = SPRING_DAMPING;
    const totalSec = SPRING_DURATION_MS / 1000;
    const steps = 160;
    const dt = totalSec / steps;
    let x = 0;
    let v = 0;
    const trajectory = [0];
    for (let i = 1; i <= steps; i++) {
      const a = -k * (x - 1) - c * v;
      v += a * dt;
      x += v * dt;
      trajectory.push(x);
    }
    const out = [];
    for (let s = 0; s <= SAMPLES; s++) {
      const idx = Math.min(steps, Math.round((s / SAMPLES) * steps));
      out.push(s === 0 ? 0 : s === SAMPLES ? 1 : trajectory[idx]);
    }
    return out;
  })();

  function isDisabled() {
    if (global.PrescriptGraphics && typeof global.PrescriptGraphics.isLowSpec === 'function' && global.PrescriptGraphics.isLowSpec()) {
      return true;
    }
    if (document.documentElement.getAttribute('data-low-spec') === 'true') {
      return true;
    }
    if (global.PrescriptMotion && typeof global.PrescriptMotion.isReduced === 'function') {
      return global.PrescriptMotion.isReduced();
    }
    if (document.documentElement.getAttribute('data-motion') === 'reduced') {
      return true;
    }
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function cancelActiveAnim(el) {
    if (!el) return;
    if (el.__psAlAnim) {
      try { el.__psAlAnim.cancel(); } catch (_) {}
      el.__psAlAnim = null;
    }
  }

  /**
   * Anima entrada de um único elemento com a mola do Magic UI AnimatedListItem
   * (scale + opacity a partir de originY: 0).
   */
  function animateEnter(el, opts = {}) {
    if (!el || typeof el.animate !== 'function') return null;
    cancelActiveAnim(el);
    if (isDisabled()) {
      el.style.opacity = '';
      el.style.transform = '';
      return null;
    }

    const fromScale = typeof opts.fromScale === 'number' ? opts.fromScale : 0.25;
    const delay = Math.max(0, opts.delay || 0);
    const duration = opts.duration || SPRING_DURATION_MS;
    const translateY = typeof opts.fromY === 'number' ? opts.fromY : -6;

    el.classList.add('ps-anim-list-item');
    el.style.transformOrigin = '50% 0%';

    const keyframes = SPRING_CURVE.map((p, idx) => {
      const u = idx / SAMPLES;
      const sc = fromScale + (1 - fromScale) * p;
      const ty = translateY * (1 - p);
      // Opacidade atinge 1 um pouco antes do fim para manter texto nítido rapidamente
      const op = idx === 0 ? 0 : Math.min(1, u * 2.15);
      return {
        opacity: Number(op.toFixed(3)),
        transform: `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`
      };
    });

    const anim = el.animate(keyframes, {
      duration,
      delay,
      easing: 'linear',
      fill: delay > 0 ? 'backwards' : 'none'
    });
    el.__psAlAnim = anim;
    anim.onfinish = () => {
      if (el.__psAlAnim === anim) el.__psAlAnim = null;
    };
    anim.oncancel = () => {
      if (el.__psAlAnim === anim) el.__psAlAnim = null;
    };
    return anim;
  }

  /**
   * Anima saída de um elemento (exit: { scale: 0, opacity: 0 }, originY: 0).
   * Retorna uma Promise resolvida ao concluir.
   */
  function animateExit(el, opts = {}) {
    if (!el || typeof el.animate !== 'function' || isDisabled()) {
      return Promise.resolve();
    }
    cancelActiveAnim(el);

    const fast = Boolean(opts.fast);
    const duration = opts.duration || (fast ? EXIT_FAST_MS : EXIT_DURATION_MS);
    const toScale = typeof opts.toScale === 'number' ? opts.toScale : 0.22;
    el.style.transformOrigin = '50% 0%';

    return new Promise((resolve) => {
      const anim = el.animate(
        [
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          { opacity: 0, transform: `translate3d(0, -4px, 0) scale(${toScale})` }
        ],
        {
          duration,
          easing: 'cubic-bezier(0.4, 0, 1, 1)',
          fill: 'forwards'
        }
      );
      el.__psAlAnim = anim;
      const done = () => {
        if (el.__psAlAnim === anim) el.__psAlAnim = null;
        resolve();
      };
      anim.onfinish = done;
      anim.oncancel = done;
    });
  }

  /**
   * Anima deslocamento FLIP (layout) de um elemento de dy px até 0 usando a mesma mola (350/40).
   */
  function animateFlipShift(el, dy, opts = {}) {
    if (!el || typeof el.animate !== 'function' || isDisabled() || Math.abs(dy) < 0.75) return null;
    cancelActiveAnim(el);

    const duration = opts.duration || SPRING_DURATION_MS;
    const keyframes = SPRING_CURVE.map((p) => {
      const curY = dy * (1 - p);
      return { transform: `translate3d(0, ${curY.toFixed(2)}px, 0)` };
    });

    const anim = el.animate(keyframes, {
      duration,
      easing: 'linear',
      fill: 'none'
    });
    el.__psAlAnim = anim;
    anim.onfinish = () => {
      if (el.__psAlAnim === anim) el.__psAlAnim = null;
    };
    anim.oncancel = () => {
      if (el.__psAlAnim === anim) el.__psAlAnim = null;
    };
    return anim;
  }

  /**
   * FLIP — Fase 1 (FIRST): captura posição vertical de cada item atual por chave.
   */
  function capturePositions(container, selector, keyFn) {
    const map = new Map();
    if (!container || isDisabled()) return map;
    const nodes = container.querySelectorAll(selector);
    // T09.25: cancela animações WAAPI ativas antes de medir getBoundingClientRect()
    for (let i = 0; i < nodes.length; i++) cancelActiveAnim(nodes[i]);
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const key = keyFn ? keyFn(el, i) : el;
      if (key == null) continue;
      const top = el.getBoundingClientRect().top;
      if (typeof map.get(key) === 'undefined') {
        map.set(key, top);
      }
    }
    return map;
  }

  /**
   * FLIP — Fases 2 & 3 (LAST + INVERT + PLAY):
   * - Itens novos (presentes em enterKeys ou ausentes em prevRects) entram com mola + stagger.
   * - Itens que permaneceram na lista deslizam suavemente para a nova posição Y.
   */
  function playFlip(container, prevRects, selector, keyFn, opts = {}) {
    if (!container || isDisabled()) return;
    const nodes = Array.from(container.querySelectorAll(selector));
    if (nodes.length === 0) return;

    const enterKeys = opts.enterKeys instanceof Set ? opts.enterKeys : null;
    const maxAnimatedEnters = typeof opts.maxAnimated === 'number' ? opts.maxAnimated : 10;
    const baseStagger = typeof opts.staggerMs === 'number' ? opts.staggerMs : 60;
    const maxTotalMs = typeof opts.maxTotalMs === 'number' ? opts.maxTotalMs : 520;
    const fromScale = typeof opts.fromScale === 'number' ? opts.fromScale : 0.28;
    const markFresh = Boolean(opts.markFresh);

    // T09.25: garante medição sem transform/scale intermediário de animação anterior
    for (let i = 0; i < nodes.length; i++) cancelActiveAnim(nodes[i]);

    // Fase READ única (zero layout thrashing)
    const entries = [];
    let newCount = 0;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const key = keyFn ? keyFn(el, i) : el;
      const isNew = enterKeys
        ? enterKeys.has(key)
        : (prevRects instanceof Map && !prevRects.has(key));
      const nextTop = el.getBoundingClientRect().top;
      const prevTop = prevRects instanceof Map ? prevRects.get(key) : undefined;
      if (isNew) newCount++;
      entries.push({ el, key, isNew, prevTop, nextTop });
    }

    const effectiveStagger = newCount > 1
      ? Math.min(baseStagger, Math.floor(maxTotalMs / Math.max(1, Math.min(newCount, maxAnimatedEnters) - 1)))
      : 0;

    // Fase WRITE única
    let enterIdx = 0;
    for (let i = 0; i < entries.length; i++) {
      const { el, isNew, prevTop, nextTop } = entries[i];
      if (isNew) {
        if (enterIdx < maxAnimatedEnters) {
          animateEnter(el, {
            delay: enterIdx * effectiveStagger,
            fromScale,
            duration: opts.duration || SPRING_DURATION_MS
          });
          if (markFresh) {
            el.classList.remove('ps-al-fresh');
            el.classList.add('ps-al-fresh');
          }
          enterIdx++;
        }
      } else if (typeof prevTop === 'number') {
        const dy = prevTop - nextTop;
        if (Math.abs(dy) >= 0.75) {
          animateFlipShift(el, dy, { duration: opts.duration || SPRING_DURATION_MS });
        }
      }
    }
  }

  /**
   * Revelação sequencial estilo <AnimatedList delay={...}> (entrada item a item
   * do topo para a base com mola 350/40 e teto total para nunca atrasar listas longas).
   */
  function revealSequence(container, selector, opts = {}) {
    if (!container || isDisabled()) return;
    const nodes = Array.from(container.querySelectorAll(selector));
    if (nodes.length === 0) return;

    const maxAnimated = typeof opts.maxAnimated === 'number' ? opts.maxAnimated : 10;
    const baseDelay = typeof opts.delay === 'number' ? opts.delay : 55;
    const maxTotalMs = typeof opts.maxTotalMs === 'number' ? opts.maxTotalMs : 480;
    const fromScale = typeof opts.fromScale === 'number' ? opts.fromScale : 0.34;

    const count = Math.min(nodes.length, maxAnimated);
    const step = count > 1 ? Math.min(baseDelay, Math.floor(maxTotalMs / (count - 1))) : 0;

    for (let i = 0; i < count; i++) {
      animateEnter(nodes[i], {
        delay: i * step,
        fromScale,
        duration: opts.duration || SPRING_DURATION_MS
      });
    }
  }

  /**
   * FLIP leve de elementos já existentes no DOM (útil para toasts que entram com prepend
   * ou saem do container sem reconstruir innerHTML).
   */
  function captureElements(elements) {
    const map = new Map();
    if (isDisabled() || !elements) return map;
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (!el || !el.isConnected) continue;
      cancelActiveAnim(el);
    }
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (!el || !el.isConnected) continue;
      map.set(el, el.getBoundingClientRect().top);
    }
    return map;
  }

  function flipElements(prevMap, opts = {}) {
    if (isDisabled() || !(prevMap instanceof Map) || prevMap.size === 0) return;
    prevMap.forEach((_prevTop, el) => {
      if (el && el.isConnected) cancelActiveAnim(el);
    });
    const deltas = [];
    prevMap.forEach((prevTop, el) => {
      if (!el || !el.isConnected) return;
      const nextTop = el.getBoundingClientRect().top;
      const dy = prevTop - nextTop;
      if (Math.abs(dy) >= 0.75) deltas.push({ el, dy });
    });
    for (let i = 0; i < deltas.length; i++) {
      animateFlipShift(deltas[i].el, deltas[i].dy, opts);
    }
  }

  global.PrescriptAnimatedList = {
    SPRING_STIFFNESS,
    SPRING_DAMPING,
    SPRING_DURATION_MS,
    isDisabled,
    animateEnter,
    animateExit,
    animateFlipShift,
    capturePositions,
    playFlip,
    revealSequence,
    captureElements,
    flipElements
  };
})(window);
