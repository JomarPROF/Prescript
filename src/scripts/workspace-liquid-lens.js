/**
 * ============================================================================
 * PRESCRIPT CLOUD — WORKSPACE OPTICAL LIQUID GLASS LENS ENGINE
 * ============================================================================
 * Aplica lentes ópticas reais (SDF Displacement Map + RGB Chromatic Split)
 * nos 2 cards principais do Gerador de Receituário:
 *   1) Barra lateral de navegação (#prescript-nav-sidebar  -> #ws-lens-nav)
 *   2) Painel de prescrição médica (#prescription-pro-sidebar -> #ws-lens-pro)
 * ============================================================================
 */
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const REFRACTION_POWER = 1.9;

  const TARGETS = [
    {
      cardId: 'prescript-nav-sidebar',
      filterId: 'ws-lens-nav',
      feImageId: 'ws-lens-nav-map',
      bezel: 42,
      refraction: 46,
      chromatic: 14,
      lastKey: '',
      raf: null
    },
    {
      cardId: 'prescription-pro-sidebar',
      filterId: 'ws-lens-pro',
      feImageId: 'ws-lens-pro-map',
      bezel: 46,
      refraction: 52,
      chromatic: 16,
      lastKey: '',
      raf: null
    }
  ];

  let sharedCanvas = null;

  function ensureSvgFilters() {
    if (document.getElementById('ws-liquid-lens-svg')) return;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('id', 'ws-liquid-lens-svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none;overflow:hidden;';

    const defs = document.createElementNS(SVG_NS, 'defs');

    TARGETS.forEach((t) => {
      const filter = document.createElementNS(SVG_NS, 'filter');
      filter.setAttribute('id', t.filterId);
      filter.setAttribute('x', '0%');
      filter.setAttribute('y', '0%');
      filter.setAttribute('width', '100%');
      filter.setAttribute('height', '100%');
      filter.setAttribute('color-interpolation-filters', 'sRGB');

      filter.innerHTML = `
        <feImage id="${t.feImageId}" result="map" width="100%" height="100%" preserveAspectRatio="none" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="${t.refraction}" xChannelSelector="R" yChannelSelector="G" />
      `;
      defs.appendChild(filter);
    });

    svg.appendChild(defs);
    document.body.appendChild(svg);
  }

  function ensureBackdrop() {
    const app = document.getElementById('app-interface');
    if (!app || document.getElementById('ws-lens-backdrop')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'ws-lens-backdrop';
    backdrop.className = 'ws-lens-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.innerHTML = `
      <div class="ws-lens-mesh"></div>
      <div class="ws-lens-orb ws-lens-orb-tl"></div>
      <div class="ws-lens-orb ws-lens-orb-seam"></div>
      <div class="ws-lens-orb ws-lens-orb-br"></div>
      <div class="ws-lens-orb ws-lens-orb-bl"></div>
    `;
    app.insertBefore(backdrop, app.firstChild);
  }

  function buildSDFMap(w, h, radius, bezel) {
    // 0.35x em GPU fraca / 0.5x padrão mantém o bisel curvo idêntico cortando custo de textura e raster
    const lowTier = !!(window.PrescriptGraphics && window.PrescriptGraphics.isLowTier());
    const scale = Math.max(w, h) > 300 ? (lowTier ? 0.35 : 0.5) : 1;
    const cw = Math.max(24, Math.round(w * scale));
    const ch = Math.max(24, Math.round(h * scale));
    const cr = Math.min(Math.round(radius * scale), Math.floor(Math.min(cw, ch) / 2));
    const cb = Math.max(4, Math.min(Math.round(bezel * scale), Math.floor(Math.min(cw, ch) / 2.2)));

    if (!sharedCanvas) {
      sharedCanvas = document.createElement('canvas');
    }
    sharedCanvas.width = cw;
    sharedCanvas.height = ch;
    const ctx = sharedCanvas.getContext('2d');
    if (!ctx) return '';

    const img = ctx.createImageData(cw, ch);
    const data = img.data;
    const halfW = cw / 2;
    const halfH = ch / 2;
    const bx = Math.max(0, halfW - cr);
    const by = Math.max(0, halfH - cr);

    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const px = x - halfW;
        const py = y - halfH;
        const qx = Math.abs(px) - bx;
        const qy = Math.abs(py) - by;

        const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
        const inDist = Math.min(Math.max(qx, qy), 0);
        const sdf = outDist + inDist - cr;

        let r = 128;
        let g = 128;

        if (sdf < 0 && sdf > -cb) {
          let nx = 0;
          let ny = 0;
          if (qx > 0 && qy > 0) {
            const len = Math.hypot(qx, qy) || 1;
            nx = (qx / len) * Math.sign(px);
            ny = (qy / len) * Math.sign(py);
          } else if (qx > qy) {
            nx = Math.sign(px);
          } else {
            ny = Math.sign(py);
          }

          const t = 1 - (-sdf / cb);
          const strength = Math.pow(t, REFRACTION_POWER);
          r = Math.max(0, Math.min(255, Math.round(128 + nx * strength * 127)));
          g = Math.max(0, Math.min(255, Math.round(128 + ny * strength * 127)));
        }

        const idx = (y * cw + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return sharedCanvas.toDataURL();
  }

  function updateTarget(target) {
    if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return;
    const el = document.getElementById(target.cardId);
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w < 32 || h < 32) return;

    const cs = window.getComputedStyle(el);
    const parsedRadius = parseFloat(cs.borderTopLeftRadius) || 26;
    const radius = Math.round(Math.max(0, Math.min(parsedRadius, Math.min(w, h) / 2)));
    const bezel = Math.min(target.bezel, Math.floor(Math.min(w, h) / 2.2));

    const key = `${w}x${h}@${radius}:${bezel}`;
    if (key === target.lastKey) return;

    const feImage = document.getElementById(target.feImageId);
    if (!feImage) return;

    const dataUrl = buildSDFMap(w, h, radius, bezel);
    if (!dataUrl) return;

    target.lastKey = key;
    feImage.setAttribute('width', String(w));
    feImage.setAttribute('height', String(h));
    feImage.setAttribute('href', dataUrl);
    el.setAttribute('data-ws-lens-ready', 'true');
  }

  function disableAllLenses() {
    TARGETS.forEach((t) => {
      if (t.raf) {
        cancelAnimationFrame(t.raf);
        t.raf = null;
      }
      t.lastKey = '';
      const el = document.getElementById(t.cardId);
      if (el) {
        el.removeAttribute('data-ws-lens-ready');
        const spot = el.querySelector(':scope > .ws-lens-specular-spot');
        if (spot) spot.style.opacity = '0';
      }
    });
  }

  function scheduleTarget(target) {
    if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) {
      if (target.raf) {
        cancelAnimationFrame(target.raf);
        target.raf = null;
      }
      return;
    }
    if (target.raf) cancelAnimationFrame(target.raf);
    target.raf = requestAnimationFrame(() => {
      target.raf = null;
      updateTarget(target);
    });
  }

  function refreshAll() {
    if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) {
      disableAllLenses();
      return;
    }
    ensureSvgFilters();
    ensureBackdrop();
    TARGETS.forEach(scheduleTarget);
  }

  function bindPointerHighlight(el) {
    if (!el || el.dataset.wsLensPointer === '1') return;
    el.dataset.wsLensPointer = '1';

    // Usa um nó folha GPU-composited (transform: translate3d) em vez de variáveis CSS herdadas no <aside>,
    // eliminando 100% do RecalcStyle em cascata nos ~500 elementos filhos a cada movimento do mouse.
    let spot = el.querySelector(':scope > .ws-lens-specular-spot');
    if (!spot) {
      spot = document.createElement('div');
      spot.className = 'ws-lens-specular-spot';
      spot.setAttribute('aria-hidden', 'true');
      el.appendChild(spot);
    }

    let cachedRect = null;
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;
    let isInside = false;

    const commitSpot = () => {
      rafId = 0;
      if (!isInside || !cachedRect) return;
      const tx = Math.round(lastX - cachedRect.left - 240);
      const ty = Math.round(lastY - cachedRect.top - 240);
      spot.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    };

    const invalidateRect = () => { cachedRect = null; };
    window.addEventListener('resize', invalidateRect, { passive: true });
    el.addEventListener('prescript:rail-change', invalidateRect);

    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) {
        spot.style.opacity = '0';
        return;
      }
      cachedRect = el.getBoundingClientRect();
      isInside = true;
      lastX = e.clientX;
      lastY = e.clientY;
      spot.style.opacity = '1';
      if (!rafId) rafId = requestAnimationFrame(commitSpot);
    }, { passive: true });

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) {
        spot.style.opacity = '0';
        return;
      }
      if (!cachedRect) cachedRect = el.getBoundingClientRect();
      isInside = true;
      lastX = e.clientX;
      lastY = e.clientY;
      if (spot.style.opacity !== '1') spot.style.opacity = '1';
      if (!rafId) rafId = requestAnimationFrame(commitSpot);
    }, { passive: true });

    el.addEventListener('pointerleave', () => {
      isInside = false;
      cachedRect = null;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      spot.style.opacity = '0';
    }, { passive: true });
  }

  function init() {
    ensureSvgFilters();
    ensureBackdrop();

    TARGETS.forEach((t) => {
      const el = document.getElementById(t.cardId);
      if (!el) return;
      bindPointerHighlight(el);

      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => scheduleTarget(t));
        ro.observe(el);
      }
    });

    const app = document.getElementById('app-interface');
    if (app) {
      const mo = new MutationObserver(() => {
        if (!app.classList.contains('hidden')) {
          refreshAll();
        }
      });
      mo.observe(app, { attributes: true, attributeFilter: ['class'] });
    }

    window.addEventListener('resize', refreshAll, { passive: true });
    window.PrescriptGraphics?.onChange?.((_tier, _mode, lowSpec) => {
      if (lowSpec) {
        disableAllLenses();
      } else {
        TARGETS.forEach((t) => { t.lastKey = ''; });
        refreshAll();
      }
    });
    window.PrescriptWorkspaceLens = { refresh: refreshAll };
    refreshAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
