/**
 * ==========================================================================
 * PRESCRIPT — APPLE LIQUID GLASS OPTICAL & MOTION ENGINE
 * - Real Chromium SVG feDisplacementMap convex squircle bezel refraction
 * - 1-2px chromatic dispersion ONLY on small controls (never text panels)
 * - Size-bucketed ResizeObserver cache + 6-8 layer simultaneous budget
 * - Pointer-reactive specular conic rim (--rim-angle) & highlight (--mx/--my)
 * - Elastic liquid lens stretch (scaleX 1.12), press inflate (scale 1.04)
 * - Adaptive over-paper contrast tone (--lg-over-paper)
 * - Automatic Safari / Firefox / low-end / reduced-transparency fallback
 * ==========================================================================
 */

(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const XLINK_NS = 'http://www.w3.org/1999/xlink';

    // Feature detection: Chromium supports SVG url(#id) inside backdrop-filter; Safari/Firefox do not.
    function detectBrowserSvgCapability() {
        try {
            const ua = navigator.userAgent || '';
            const isChromium = /Chrome|Chromium|Edg|OPR|Brave/i.test(ua) && !/Firefox|FxiOS/i.test(ua);
            const hasBackdrop = typeof CSS !== 'undefined' &&
                (CSS.supports('backdrop-filter', 'blur(2px)') || CSS.supports('-webkit-backdrop-filter', 'blur(2px)'));
            const lowEnd = (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 2) ||
                (navigator.deviceMemory && navigator.deviceMemory < 2);
            return Boolean(isChromium && hasBackdrop && !lowEnd);
        } catch (e) {
            return false;
        }
    }

    const browserCapable = detectBrowserSvgCapability();

    function isReducedTransparency() {
        return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches);
    }

    function isSvgRefractionActive() {
        if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return false;
        return browserCapable && !isReducedTransparency() && !isBlurDisabled();
    }
    const mapCache = new Map();       // key -> { dataUrl, filterId, scaleNodes }
    const elementFilters = new WeakMap();
    const pointerTargets = new Set();
    let svgDefs = null;
    let filterSeq = 0;
    let resizeObs = null;
    let rafPointer = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;

    function isReducedMotion() {
        if (window.PrescriptMotion) return window.PrescriptMotion.isReduced();
        return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function isBlurDisabled() {
        return (document.body && document.body.classList.contains('sp-disable-blur')) ||
            (window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches);
    }

    function ensureSvgDefs() {
        if (svgDefs && document.body && document.body.contains(svgDefs.parentNode)) return svgDefs;
        const existing = document.getElementById('lg-svg-refract-host');
        if (existing) {
            svgDefs = existing.querySelector('defs');
            return svgDefs;
        }
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.id = 'lg-svg-refract-host';
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;';
        const defs = document.createElementNS(SVG_NS, 'defs');
        svg.appendChild(defs);
        (document.body || document.documentElement).appendChild(svg);
        svgDefs = defs;
        return defs;
    }

    function ensureSceneStage() {
        // Efeitos de brilho/arcos no fundo desativados para manter máxima legibilidade clínica
        const existing = document.getElementById('lg-scene-stage');
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    }

    /**
     * Generates a convex squircle-bezel optical displacement map PNG DataURL.
     * Center region is strictly neutral (128, 128) so text stays 100% crisp.
     * Only pixels within `bezel` px of the rounded rim bend light outward/inward.
     */
    function buildDisplacementMap(w, h, radius, bezel) {
        // Clamp internal canvas resolution for instant generation & crisp smooth gradients
        const scaleDown = Math.max(w, h) > 360 ? 0.5 : 1;
        const cw = Math.max(24, Math.round(w * scaleDown));
        const ch = Math.max(24, Math.round(h * scaleDown));
        const cr = Math.min(Math.round(radius * scaleDown), Math.floor(Math.min(cw, ch) / 2));
        const cb = Math.max(3, Math.min(Math.round(bezel * scaleDown), Math.floor(Math.min(cw, ch) / 2)));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(cw, ch);
        const data = img.data;

        const halfW = cw / 2;
        const halfH = ch / 2;
        const innerW = Math.max(1, halfW - cr);
        const innerH = Math.max(1, halfH - cr);

        for (let y = 0; y < ch; y++) {
            const py = y + 0.5 - halfH;
            const ay = Math.abs(py);
            const qy = ay - innerH;

            for (let x = 0; x < cw; x++) {
                const px = x + 0.5 - halfW;
                const ax = Math.abs(px);
                const qx = ax - innerW;

                // Signed distance to rounded-rect boundary (negative inside)
                const ox = Math.max(qx, 0);
                const oy = Math.max(qy, 0);
                const outsideDist = Math.hypot(ox, oy);
                const insideDist = Math.min(Math.max(qx, qy), 0);
                const sdf = outsideDist + insideDist - cr;

                let dx = 0;
                let dy = 0;

                if (sdf <= 0 && sdf > -cb) {
                    // Normalized distance from outer rim (0 at rim, 1 at flat interior)
                    const t = -sdf / cb;
                    // Smooth convex Apple squircle lens profile (steep near rim, zero slope at interior)
                    const mag = Math.pow(1 - t, 2.15);

                    // Compute outward normal
                    let nx = 0;
                    let ny = 0;
                    if (ox > 0 || oy > 0) {
                        const len = outsideDist || 1;
                        nx = (px >= 0 ? ox : -ox) / len;
                        ny = (py >= 0 ? oy : -oy) / len;
                    } else if (qx > qy) {
                        nx = px >= 0 ? 1 : -1;
                    } else {
                        ny = py >= 0 ? 1 : -1;
                    }

                    // Magnifying convex bezel pulls edge backdrop slightly inward
                    dx = -nx * mag;
                    dy = -ny * mag;
                }

                const idx = (y * cw + x) * 4;
                data[idx]     = Math.max(0, Math.min(255, Math.round(128 + dx * 127))); // R -> X displacement
                data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dy * 127))); // G -> Y displacement
                data[idx + 2] = 128;
                data[idx + 3] = 255;
            }
        }

        ctx.putImageData(img, 0, 0);
        return canvas.toDataURL('image/png');
    }

    function createOrGetFilter(w, h, radius, bezel, refractScale, chromatic) {
        const bw = Math.max(24, Math.round(w / 8) * 8);
        const bh = Math.max(24, Math.round(h / 8) * 8);
        const br = Math.min(Math.round(radius / 2) * 2, Math.floor(Math.min(bw, bh) / 2));
        const bb = Math.max(4, Math.round(bezel));
        const bs = Math.max(0, Math.round(refractScale));
        const key = `${bw}x${bh}:r${br}:b${bb}:s${bs}:c${chromatic ? 1 : 0}`;

        if (mapCache.has(key)) return mapCache.get(key);

        // Keep cache compact (< 48 filters)
        if (mapCache.size > 48) {
            const firstKey = mapCache.keys().next().value;
            const old = mapCache.get(firstKey);
            if (old && old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
            mapCache.delete(firstKey);
        }

        const defs = ensureSvgDefs();
        const dataUrl = buildDisplacementMap(bw, bh, br, bb);
        const id = `lg-refract-${++filterSeq}`;

        const filter = document.createElementNS(SVG_NS, 'filter');
        filter.id = id;
        filter.setAttribute('x', '0%');
        filter.setAttribute('y', '0%');
        filter.setAttribute('width', '100%');
        filter.setAttribute('height', '100%');
        filter.setAttribute('color-interpolation-filters', 'sRGB');

        const feImg = document.createElementNS(SVG_NS, 'feImage');
        feImg.setAttribute('href', dataUrl);
        feImg.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);
        feImg.setAttribute('x', '0');
        feImg.setAttribute('y', '0');
        feImg.setAttribute('width', '100%');
        feImg.setAttribute('height', '100%');
        feImg.setAttribute('preserveAspectRatio', 'none');
        feImg.setAttribute('result', 'lg-map');
        filter.appendChild(feImg);

        const scaleNodes = [];

        if (chromatic) {
            // Subtle 1.5px RGB chromatic dispersion for small controls (buttons, zoom HUD, active lenses)
            const channels = [
                { name: 'r', matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', delta: 1.6 },
                { name: 'g', matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', delta: 0 },
                { name: 'b', matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', delta: -1.6 }
            ];

            channels.forEach(ch => {
                const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
                disp.setAttribute('in', 'SourceGraphic');
                disp.setAttribute('in2', 'lg-map');
                disp.setAttribute('scale', String(Math.max(1, bs + ch.delta)));
                disp.setAttribute('xChannelSelector', 'R');
                disp.setAttribute('yChannelSelector', 'G');
                disp.setAttribute('result', `disp-${ch.name}`);
                filter.appendChild(disp);
                scaleNodes.push({ node: disp, base: Math.max(1, bs + ch.delta) });

                const mat = document.createElementNS(SVG_NS, 'feColorMatrix');
                mat.setAttribute('in', `disp-${ch.name}`);
                mat.setAttribute('type', 'matrix');
                mat.setAttribute('values', ch.matrix);
                mat.setAttribute('result', `ch-${ch.name}`);
                filter.appendChild(mat);
            });

            const blendRG = document.createElementNS(SVG_NS, 'feBlend');
            blendRG.setAttribute('in', 'ch-r');
            blendRG.setAttribute('in2', 'ch-g');
            blendRG.setAttribute('mode', 'screen');
            blendRG.setAttribute('result', 'rg');
            filter.appendChild(blendRG);

            const blendRGB = document.createElementNS(SVG_NS, 'feBlend');
            blendRGB.setAttribute('in', 'rg');
            blendRGB.setAttribute('in2', 'ch-b');
            blendRGB.setAttribute('mode', 'screen');
            filter.appendChild(blendRGB);
        } else {
            // Pure optical refraction (zero chromatic fringing on text panels)
            const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
            disp.setAttribute('in', 'SourceGraphic');
            disp.setAttribute('in2', 'lg-map');
            disp.setAttribute('scale', String(bs));
            disp.setAttribute('xChannelSelector', 'R');
            disp.setAttribute('yChannelSelector', 'G');
            filter.appendChild(disp);
            scaleNodes.push({ node: disp, base: bs });
        }

        defs.appendChild(filter);
        const entry = { id, el: filter, scaleNodes };
        mapCache.set(key, entry);
        return entry;
    }

    function readGlassParams(el) {
        const cs = getComputedStyle(el);
        const kind = el.dataset.lgMaterial || 'regular';
        const theme = (el.closest('[data-theme]') || document.documentElement).getAttribute('data-theme') || 'modern-executive';

        // True Black: large panels get NO SVG refraction and NO blur
        if (theme === 'true-black' && kind === 'regular') {
            return { refract: 0, bezel: 0, chromatic: false };
        }

        const rootCs = getComputedStyle(el.closest('[data-theme]') || document.documentElement);
        let refract = parseFloat(rootCs.getPropertyValue('--lg-refract')) || 12;
        let bezel = parseFloat(rootCs.getPropertyValue('--lg-bezel')) || 14;
        let chromatic = false;

        if (kind === 'clear') {
            refract = parseFloat(rootCs.getPropertyValue('--lg-refract-clear')) || 28;
            bezel = parseFloat(rootCs.getPropertyValue('--lg-bezel-clear')) || 20;
            chromatic = el.dataset.lgDispersion !== 'false';
        } else if (kind === 'tinted') {
            refract = parseFloat(rootCs.getPropertyValue('--lg-refract-tinted')) || 20;
            bezel = parseFloat(rootCs.getPropertyValue('--lg-bezel-clear')) || 18;
            chromatic = el.dataset.lgDispersion !== 'false';
        }

        const radius = parseFloat(cs.borderTopLeftRadius) || 18;
        return { refract, bezel, radius, chromatic };
    }

    function applyFilterToElement(el) {
        if (!el || !el.isConnected) return;
        if (!isSvgRefractionActive()) {
            el.style.removeProperty('--lg-filter-url');
            return;
        }

        const rect = el.getBoundingClientRect();
        if (rect.width < 16 || rect.height < 16) return;

        const { refract, bezel, radius, chromatic } = readGlassParams(el);
        if (refract <= 0) {
            el.style.removeProperty('--lg-filter-url');
            return;
        }

        const entry = createOrGetFilter(rect.width, rect.height, radius, bezel, refract, chromatic);
        el.style.setProperty('--lg-filter-url', `url(#${entry.id})`);
        elementFilters.set(el, entry);
    }

    function boostElementRefraction(el, mult) {
        const entry = elementFilters.get(el);
        if (!entry || !entry.scaleNodes) return;
        entry.scaleNodes.forEach(({ node, base }) => {
            node.setAttribute('scale', String((base * mult).toFixed(1)));
        });
    }

    function attachPointerTracking(el) {
        if (!el || pointerTargets.has(el)) return;
        pointerTargets.add(el);

        // Remove qualquer overlay de varredura/brilho ao passar o cursor
        const oldSweep = el.querySelector(':scope > .lg-sweep-overlay');
        if (oldSweep) oldSweep.remove();

        if (el.classList.contains('lg-tactile')) {
            el.addEventListener('pointerdown', () => {
                if (el.disabled) return;
                el.classList.add('is-lg-pressed');
                boostElementRefraction(el, 1.22);
            }, { passive: true });
            const release = () => {
                el.classList.remove('is-lg-pressed');
                boostElementRefraction(el, 1);
            };
            el.addEventListener('pointerup', release, { passive: true });
            el.addEventListener('pointercancel', release, { passive: true });
            el.addEventListener('pointerleave', release, { passive: true });
        }
    }

    function bindGlobalPointer() {
        // Brilho reativo ao cursor desativado a pedido do usuário para evitar distrações visuais
    }

    // Elastic liquid lens stretch on segmented tabs & sidebar nav items
    function bindLiquidLensMotion() {
        document.addEventListener('change', (e) => {
            if (isReducedMotion()) return;
            const input = e.target;
            if (input && input.closest('.pro-segmented')) {
                const lbl = input.nextElementSibling;
                if (lbl && lbl.classList.contains('pro-segment-label')) {
                    lbl.classList.remove('lg-stretch-x');
                    void lbl.offsetWidth;
                    lbl.classList.add('lg-stretch-x');
                }
            }
        }, true);

        document.addEventListener('click', (e) => {
            if (isReducedMotion()) return;
            const navItem = e.target.closest('.sp-nav-item, .qa-seg-btn');
            if (navItem) {
                const isHorizontal = navItem.classList.contains('qa-seg-btn');
                const cls = isHorizontal ? 'lg-stretch-x' : 'lg-stretch-y';
                navItem.classList.remove(cls);
                void navItem.offsetWidth;
                navItem.classList.add(cls);
            }
        }, true);

        // Switch & Slider thumb Clear glass lens on active drag
        document.addEventListener('pointerdown', (e) => {
            const sw = e.target.closest('.sp-switch, .lg-switch');
            if (sw) {
                sw.classList.add('is-lg-dragging');
                const end = () => {
                    sw.classList.remove('is-lg-dragging');
                    window.removeEventListener('pointerup', end);
                    window.removeEventListener('pointercancel', end);
                };
                window.addEventListener('pointerup', end, { passive: true });
                window.addEventListener('pointercancel', end, { passive: true });
            }
        }, { passive: true });
    }

    // Adaptive over-paper contrast tone for zoom HUD & page nav pill (coalesced & skipped when preview hidden)
    let overPaperRaf = 0;
    function syncOverPaperToneImmediate() {
        overPaperRaf = 0;
        if (!document.body || !document.body.classList.contains('logged-in')) return;
        const cl = document.body.classList;
        if (cl.contains('agenda-mode-active') || cl.contains('rt-mode-active') || cl.contains('manual-mode-active')) return;
        const pane = document.querySelector('#app-interface > .preview-pane');
        if (!pane || pane.offsetWidth === 0) return;

        const a4 = pane.querySelector('.a4-page:not(.hidden):not(.page-inactive-pro), .lme-bg-page:not(.hidden):not(.page-inactive-pro), .a4-page-pro:not(.hidden):not(.page-inactive-pro)');
        const huds = [
            document.getElementById('pz-hud'),
            document.getElementById('pz-page-nav-hud')
        ].filter(Boolean);

        if (!a4 || huds.length === 0) return;
        const a4Rect = a4.getBoundingClientRect();
        const hudRects = huds.map(h => h.getBoundingClientRect());

        huds.forEach((hud, idx) => {
            const r = hudRects[idx];
            const overlaps =
                r.width > 0 && a4Rect.width > 0 &&
                r.left < a4Rect.right + 16 &&
                r.right > a4Rect.left - 16 &&
                r.top < a4Rect.bottom + 28 &&
                r.bottom > a4Rect.top - 16;
            hud.classList.toggle('lg-over-paper', overlaps);
        });
    }
    function syncOverPaperTone() {
        if (overPaperRaf) return;
        overPaperRaf = requestAnimationFrame(syncOverPaperToneImmediate);
    }

    function registerElement(el, opts = {}) {
        if (!el) return;
        const { material = 'regular', tactile = false, sweep = false, dispersion = true, refract = true } = opts;
        el.dataset.lgMaterial = material;
        el.dataset.lgDispersion = dispersion ? 'true' : 'false';
        if (sweep) el.dataset.lgSweep = 'true';
        if (tactile) el.classList.add('lg-tactile');

        attachPointerTracking(el);

        if (refract) {
            applyFilterToElement(el);
            if (resizeObs) resizeObs.observe(el);
        }
    }

    function registerCoreSurfaces() {
        // Strict performance budget: skip duplicate SVG filters on panels already driven by workspace-liquid-lens.js
        const specs = [
            { sel: '#prescript-nav-sidebar',  material: 'regular', sweep: false, dispersion: false, refract: false },
            { sel: '#prescription-pro-sidebar', material: 'regular', sweep: false, dispersion: false, refract: false },
            { sel: '#prescription-pro-sidebar .pro-sidebar-header', material: 'clear', sweep: false, dispersion: false, refract: false },
            { sel: '#prescription-pro-sidebar footer#pro-dock-container', material: 'clear', sweep: false, dispersion: false, refract: false },
            { sel: '#pz-hud',                 material: 'clear',   sweep: true,  dispersion: true,  refract: true },
            { sel: '#btn-print',              material: 'tinted',  tactile: true, sweep: true, dispersion: false, refract: false },
            { sel: '#add-btn',                material: 'tinted',  tactile: true, sweep: true, dispersion: false, refract: false },
            { sel: '#pz-lock-btn',            material: 'clear',   tactile: true, sweep: false, dispersion: false, refract: false }
        ];

        specs.forEach(spec => {
            document.querySelectorAll(spec.sel).forEach(el => registerElement(el, spec));
        });

        // Also register declarative [data-lg-surface] elements (e.g., on /tema-teste)
        document.querySelectorAll('[data-lg-surface]').forEach(el => {
            registerElement(el, {
                material: el.getAttribute('data-lg-surface') || 'regular',
                tactile: el.hasAttribute('data-lg-tactile'),
                sweep: el.hasAttribute('data-lg-sweep'),
                dispersion: el.getAttribute('data-lg-dispersion') !== 'false',
                refract: el.getAttribute('data-lg-refract') !== 'false'
            });
        });

        syncOverPaperTone();
    }

    function unregisterElement(el) {
        if (!el) return;
        pointerTargets.delete(el);
        elementFilters.delete(el);
        if (resizeObs) {
            try { resizeObs.unobserve(el); } catch (_) {}
        }
    }

    function unregisterTree(node) {
        if (!node || node.nodeType !== 1) return;
        if (pointerTargets.has(node)) unregisterElement(node);
        if (typeof node.querySelectorAll === 'function') {
            node.querySelectorAll('.cyber-toast, [data-lg-surface], #pz-hud').forEach((child) => {
                if (pointerTargets.has(child)) unregisterElement(child);
            });
        }
    }

    function refreshAll() {
        const active = isSvgRefractionActive();
        document.documentElement.classList.toggle('lg-fallback', !active);
        document.documentElement.classList.toggle('supports-svg-backdrop', active);

        for (const el of Array.from(pointerTargets)) {
            if (!el || !el.isConnected) {
                unregisterElement(el);
                continue;
            }
            if (el.dataset.lgMaterial) {
                applyFilterToElement(el);
            }
        }
        syncOverPaperTone();
    }

    function init() {
        const active = isSvgRefractionActive();
        document.documentElement.classList.toggle('lg-fallback', !active);
        document.documentElement.classList.toggle('supports-svg-backdrop', active);

        if (window.matchMedia) {
            const mqTransp = window.matchMedia('(prefers-reduced-transparency: reduce)');
            if (typeof mqTransp.addEventListener === 'function') {
                mqTransp.addEventListener('change', () => setTimeout(refreshAll, 20));
            }
        }

        ensureSceneStage();

        if (typeof ResizeObserver !== 'undefined') {
            const pendingResizeTargets = new Set();
            let resizeDebounceTimer = null;
            resizeObs = new ResizeObserver((entries) => {
                for (const entry of entries) pendingResizeTargets.add(entry.target);
                if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer);
                resizeDebounceTimer = setTimeout(() => {
                    resizeDebounceTimer = null;
                    requestAnimationFrame(() => {
                        pendingResizeTargets.forEach((t) => applyFilterToElement(t));
                        pendingResizeTargets.clear();
                        syncOverPaperTone();
                    });
                }, 90);
            });
        }

        bindGlobalPointer();
        bindLiquidLensMotion();
        registerCoreSurfaces();

        // React cleanly to theme/accent/blur/gpu changes
        window.addEventListener('prescript:themechange', () => setTimeout(refreshAll, 20));
        window.addEventListener('prescript:accentchange', () => setTimeout(refreshAll, 20));
        window.addEventListener('prescript:blurchange', () => setTimeout(refreshAll, 20));
        if (window.PrescriptGraphics && typeof window.PrescriptGraphics.onChange === 'function') {
            window.PrescriptGraphics.onChange(() => setTimeout(refreshAll, 20));
        }
        let winResizeToneTimer = null;
        window.addEventListener('resize', () => {
            if (winResizeToneTimer) clearTimeout(winResizeToneTimer);
            winResizeToneTimer = setTimeout(() => {
                winResizeToneTimer = null;
                syncOverPaperTone();
            }, 110);
        }, { passive: true });
        let wheelToneTimer = null;
        window.addEventListener('wheel', () => {
            if (wheelToneTimer) return;
            wheelToneTimer = setTimeout(() => {
                wheelToneTimer = null;
                syncOverPaperTone();
            }, 140);
        }, { passive: true });

        // Observe dynamic HUD or toast additions and removals (T09.4: evita vazamento de memória em pointerTargets/ResizeObserver)
        if (typeof MutationObserver !== 'undefined' && document.body) {
            const handleMutations = (mutations) => {
                let needsOverPaper = false;
                for (const m of mutations) {
                    for (const node of m.removedNodes) {
                        if (node.nodeType === 1) unregisterTree(node);
                    }
                    for (const node of m.addedNodes) {
                        if (node.nodeType !== 1) continue;
                        if (node.id === 'pz-hud') {
                            registerElement(node, { material: 'clear', sweep: true, dispersion: true, refract: true });
                            needsOverPaper = true;
                        } else if (node.classList && node.classList.contains('cyber-toast')) {
                            registerElement(node, { material: 'clear', sweep: false, dispersion: true, refract: true });
                        } else if (node.matches && node.matches('[data-lg-surface]')) {
                            registerElement(node, {
                                material: node.getAttribute('data-lg-surface') || 'regular',
                                tactile: node.hasAttribute('data-lg-tactile'),
                                sweep: node.hasAttribute('data-lg-sweep'),
                                dispersion: node.getAttribute('data-lg-dispersion') !== 'false',
                                refract: node.getAttribute('data-lg-refract') !== 'false'
                            });
                        }
                    }
                }
                if (needsOverPaper) syncOverPaperTone();
            };
            const mo = new MutationObserver(handleMutations);
            mo.observe(document.body, { childList: true });
            const pane = document.querySelector('#app-interface > .preview-pane');
            if (pane) mo.observe(pane, { childList: true });
            const toastHost = document.getElementById('cyber-toast-container');
            if (toastHost) mo.observe(toastHost, { childList: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }

    window.PrescriptLiquidGlass = {
        get supportsSvgRefraction() { return isSvgRefractionActive(); },
        registerElement,
        unregisterElement,
        registerCoreSurfaces,
        refreshAll,
        syncOverPaperTone,
        getStats() {
            return {
                supportsSvgRefraction: isSvgRefractionActive(),
                fallbackActive: document.documentElement.classList.contains('lg-fallback'),
                cachedFilters: mapCache.size,
                trackedElements: pointerTargets.size
            };
        }
    };
})();
