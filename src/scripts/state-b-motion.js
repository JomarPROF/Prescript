/* ==========================================================================
   PRESCRIPT — STATE B MOTION & LIQUID GLASS LENS ENGINE
   1. Lentes ópticas SDF reais (refração + micro-dispersão RGB) para:
      - #selected-profile-inner-card (Card do Profissional)
      - #discrete-unit-selector (Seletor de Unidades)
   2. Correção definitiva da transição Estado A <-> Estado B:
      - Medição FLIP síncrona exata (0.0px de salto ao encerrar o morph!)
      - Início imediato (0ms delay), curva spring criticamente amortecida (460ms)
      - Zero filter:blur durante o morph (60fps lisos sem congelamento no meio)
   3. Anel óptico deslizante na seleção de perfis + CTA OKLCH + microfeedback
   ========================================================================== */

(function initPrescriptStateBMotion() {
    'use strict';

    const MOTION_EASE_GLIDE = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const SVG_NS = 'http://www.w3.org/2000/svg';

    let switchSequenceId = 0;
    let switchOutTimer = null;
    let switchCleanTimer = null;
    let ctaSyncTimer = null;
    let ringAnim = null;
    let ringPos = null;
    let trackResizeObserver = null;
    let wrapperMutationObserver = null;
    let lensCanvas = null;

    const lensCache = {
        profile: { key: '', filterId: 'sb-profile-lens-filter', imgId: 'sb-profile-lens-map', htmlClass: 'has-sb-profile-lens', bezel: 26, refraction: 22, chromatic: 1.5 },
        unit: { key: '', filterId: 'sb-unit-lens-filter', imgId: 'sb-unit-lens-map', htmlClass: 'has-sb-unit-lens', bezel: 16, refraction: 16, chromatic: 1 }
    };

    function isReducedMotion() {
        if (window.PrescriptMotion) return window.PrescriptMotion.isReduced();
        return Boolean(
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        );
    }

    /* ========================================================================
       A. MOTOR DE LENTE ÓPTICA SDF (REFRATAÇÃO REAL EM VIDRO LÍQUIDO)
       ======================================================================== */
    function ensureSvgLensFilter(cfg) {
        let svg = document.getElementById('liquid-lens-svg');
        if (!svg) {
            svg = document.createElementNS(SVG_NS, 'svg');
            svg.id = 'liquid-lens-svg';
            svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none;';
            svg.setAttribute('aria-hidden', 'true');
            const defsNew = document.createElementNS(SVG_NS, 'defs');
            svg.appendChild(defsNew);
            document.body.appendChild(svg);
        }
        let defs = svg.querySelector('defs');
        if (!defs) {
            defs = document.createElementNS(SVG_NS, 'defs');
            svg.appendChild(defs);
        }

        let img = document.getElementById(cfg.imgId);
        if (img) return img;

        const filter = document.createElementNS(SVG_NS, 'filter');
        filter.setAttribute('id', cfg.filterId);
        filter.setAttribute('x', '0%');
        filter.setAttribute('y', '0%');
        filter.setAttribute('width', '100%');
        filter.setAttribute('height', '100%');
        filter.setAttribute('color-interpolation-filters', 'sRGB');

        img = document.createElementNS(SVG_NS, 'feImage');
        img.setAttribute('id', cfg.imgId);
        img.setAttribute('result', 'map');
        img.setAttribute('width', '100%');
        img.setAttribute('height', '100%');
        img.setAttribute('preserveAspectRatio', 'none');
        filter.appendChild(img);

        const channels = [
            { id: 'R', scale: cfg.refraction + cfg.chromatic, mat: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
            { id: 'G', scale: cfg.refraction,                 mat: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
            { id: 'B', scale: Math.max(0, cfg.refraction - cfg.chromatic), mat: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' }
        ];

        channels.forEach((ch) => {
            const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
            disp.setAttribute('in', 'SourceGraphic');
            disp.setAttribute('in2', 'map');
            disp.setAttribute('scale', String(ch.scale));
            disp.setAttribute('xChannelSelector', 'R');
            disp.setAttribute('yChannelSelector', 'G');
            disp.setAttribute('result', `${ch.id}Disp`);
            filter.appendChild(disp);

            const cm = document.createElementNS(SVG_NS, 'feColorMatrix');
            cm.setAttribute('in', `${ch.id}Disp`);
            cm.setAttribute('type', 'matrix');
            cm.setAttribute('values', ch.mat);
            cm.setAttribute('result', ch.id);
            filter.appendChild(cm);
        });

        const blend1 = document.createElementNS(SVG_NS, 'feBlend');
        blend1.setAttribute('in', 'R');
        blend1.setAttribute('in2', 'G');
        blend1.setAttribute('mode', 'screen');
        blend1.setAttribute('result', 'RG');
        filter.appendChild(blend1);

        const blend2 = document.createElementNS(SVG_NS, 'feBlend');
        blend2.setAttribute('in', 'RG');
        blend2.setAttribute('in2', 'B');
        blend2.setAttribute('mode', 'screen');
        filter.appendChild(blend2);

        defs.appendChild(filter);
        return img;
    }

    function buildSdfMapDataUrl(w, h, radius, bezel) {
        const scale = Math.max(w, h) > 260 ? 0.5 : 1;
        const cw = Math.max(24, Math.round(w * scale));
        const ch = Math.max(16, Math.round(h * scale));
        const cr = Math.min(Math.round(radius * scale), Math.floor(Math.min(cw, ch) / 2));
        const cb = Math.max(4, Math.min(Math.round(bezel * scale), Math.floor(Math.min(cw, ch) / 2)));

        if (!lensCanvas) lensCanvas = document.createElement('canvas');
        lensCanvas.width = cw;
        lensCanvas.height = ch;

        const ctx = lensCanvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return '';

        const imgData = ctx.createImageData(cw, ch);
        const data = imgData.data;

        const halfW = cw / 2;
        const halfH = ch / 2;
        const bx = Math.max(0, halfW - cr);
        const by = Math.max(0, halfH - cr);
        const innerX = Math.max(0, bx - cb);
        const innerY = Math.max(0, by - cb);

        for (let y = 0; y < ch; y++) {
            const py = y - halfH;
            const apy = Math.abs(py);
            const row = y * cw * 4;
            for (let x = 0; x < cw; x++) {
                const px = x - halfW;
                const apx = Math.abs(px);
                const idx = row + x * 4;

                if (apx < innerX && apy < innerY) {
                    data[idx] = 128;
                    data[idx + 1] = 128;
                    data[idx + 2] = 128;
                    data[idx + 3] = 255;
                    continue;
                }

                const qx = apx - bx;
                const qy = apy - by;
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
                    const strength = Math.pow(t, 1.85);
                    r = Math.max(0, Math.min(255, Math.round(128 + nx * strength * 126)));
                    g = Math.max(0, Math.min(255, Math.round(128 + ny * strength * 126)));
                }

                data[idx] = r;
                data[idx + 1] = g;
                data[idx + 2] = 128;
                data[idx + 3] = 255;
            }
        }

        ctx.putImageData(imgData, 0, 0);
        return lensCanvas.toDataURL();
    }

    function updateElementLens(el, cfg) {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (w < 24 || h < 16) return;

        const card = document.getElementById('prescript-login-card');
        // Nunca compila mapas SDF / filtros SVG no meio do morph (evita travamento de GPU!)
        if (card && card.getAttribute('data-morphing') === 'true') return;

        const cs = window.getComputedStyle(el);
        const radius = Math.round(parseFloat(cs.borderTopLeftRadius) || 16);
        const key = `${w}x${h}@${radius}`;
        const feImg = ensureSvgLensFilter(cfg);
        if (!feImg) return;

        if (cfg.key === key) {
            document.documentElement.classList.add(cfg.htmlClass);
            return;
        }

        const url = buildSdfMapDataUrl(w, h, radius, cfg.bezel);
        if (!url) return;

        cfg.key = key;
        feImg.setAttribute('width', String(w));
        feImg.setAttribute('height', String(h));
        feImg.setAttribute('href', url);
        document.documentElement.classList.add(cfg.htmlClass);
    }

    function refreshStateBLenses() {
        const profileCard = document.getElementById('selected-profile-inner-card');
        const unitBtn = document.getElementById('discrete-unit-selector');
        if (profileCard) updateElementLens(profileCard, lensCache.profile);
        if (unitBtn) updateElementLens(unitBtn, lensCache.unit);
    }

    /* ========================================================================
       B. ANEL ÓPTICO DESLIZANTE (SELEÇÃO DE PERFIS)
       ======================================================================== */
    function measureChipAvatarCenter(track, chipEl) {
        if (!track || !chipEl) return null;
        const avatar = chipEl.querySelector('.chip-avatar-circle');
        if (!avatar) return null;
        if (chipEl.offsetWidth === 0 || avatar.offsetWidth === 0) return null;

        let x = avatar.offsetWidth / 2;
        let y = avatar.offsetHeight / 2;
        let el = avatar;
        while (el && el !== track) {
            x += el.offsetLeft;
            y += el.offsetTop;
            el = el.offsetParent;
        }
        if (el !== track) {
            const tr = track.getBoundingClientRect();
            const ar = avatar.getBoundingClientRect();
            if (!tr.width || !ar.width) return null;
            x = (ar.left - tr.left) + track.scrollLeft + ar.width / 2;
            y = (ar.top - tr.top) + track.scrollTop + ar.height / 2;
        }
        return { x, y };
    }

    function syncLensRing(animate) {
        const track = document.getElementById('profile-chips-track');
        if (!track) return;

        let ring = track.querySelector('.sb-profile-lens-ring');
        if (!ring) {
            ring = document.createElement('div');
            ring.className = 'sb-profile-lens-ring';
            ring.setAttribute('aria-hidden', 'true');
            track.insertBefore(ring, track.firstChild);
        }

        const selectedChip = track.querySelector('.profile-chip-item.is-selected:not(.chip-add-item)');
        if (!selectedChip) {
            ring.classList.remove('is-visible');
            ringPos = null;
            return;
        }

        const target = measureChipAvatarCenter(track, selectedChip);
        if (!target) return;

        const shouldAnimate = animate && !isReducedMotion() && ringPos !== null;

        if (ringAnim) {
            try { ringAnim.cancel(); } catch (e) {}
            ringAnim = null;
        }

        if (!shouldAnimate || (Math.abs(target.x - ringPos.x) < 0.5 && Math.abs(target.y - ringPos.y) < 0.5)) {
            ring.style.transform = `translate3d(${target.x.toFixed(1)}px, ${target.y.toFixed(1)}px, 0) scale(1, 1)`;
            ring.classList.add('is-visible');
            ringPos = target;
            return;
        }

        const from = ringPos;
        const dx = target.x - from.x;
        const dy = target.y - from.y;
        const dist = Math.hypot(dx, dy);
        const dir = dx >= 0 ? 1 : -1;

        const stretchX = Math.min(1.15, 1.05 + dist / 1400);
        const squashY = 1 / Math.sqrt(stretchX);
        const midX = from.x + dx * 0.48;
        const midY = from.y + dy * 0.48 - Math.min(3.5, 1.4 + dist * 0.008);
        const overshootX = target.x + dir * Math.min(2.2, 0.8 + dist * 0.006);
        const duration = Math.round(Math.min(350, 255 + dist * 0.24));

        ring.classList.add('is-visible');

        if (typeof ring.animate === 'function') {
            ringAnim = ring.animate(
                [
                    { transform: `translate3d(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px, 0) scale(1, 1)`, offset: 0 },
                    { transform: `translate3d(${midX.toFixed(1)}px, ${midY.toFixed(1)}px, 0) scale(${stretchX.toFixed(3)}, ${squashY.toFixed(3)})`, offset: 0.36 },
                    { transform: `translate3d(${overshootX.toFixed(1)}px, ${target.y.toFixed(1)}px, 0) scale(0.975, 1.025)`, offset: 0.78 },
                    { transform: `translate3d(${target.x.toFixed(1)}px, ${target.y.toFixed(1)}px, 0) scale(1, 1)`, offset: 1 }
                ],
                { duration, easing: MOTION_EASE_GLIDE, fill: 'forwards' }
            );
            ringAnim.onfinish = () => {
                ring.style.transform = `translate3d(${target.x.toFixed(1)}px, ${target.y.toFixed(1)}px, 0) scale(1, 1)`;
                try { ringAnim.cancel(); } catch (e) {}
                ringAnim = null;
            };
        } else {
            ring.style.transform = `translate3d(${target.x.toFixed(1)}px, ${target.y.toFixed(1)}px, 0) scale(1, 1)`;
        }

        ringPos = target;
    }

    /* ========================================================================
       C. SPOTLIGHT ÓPTICO rAF & CTA LIQUID GLASS
       ======================================================================== */
    function attachSpotlight(el, varX, varY) {
        if (!el || el.dataset.sbSpotlightBound === '1') return;
        el.dataset.sbSpotlightBound = '1';

        let rafId = null;
        let lastEvent = null;

        const updateCoords = () => {
            rafId = null;
            if (!lastEvent) return;
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const x = ((lastEvent.clientX - rect.left) / rect.width) * 100;
            const y = ((lastEvent.clientY - rect.top) / rect.height) * 100;
            el.style.setProperty(varX, `${Math.max(0, Math.min(100, x)).toFixed(1)}%`);
            el.style.setProperty(varY, `${Math.max(0, Math.min(100, y)).toFixed(1)}%`);
        };

        el.addEventListener('pointermove', (e) => {
            if (isReducedMotion() || e.pointerType === 'touch') return;
            lastEvent = e;
            if (!rafId) rafId = requestAnimationFrame(updateCoords);
        }, { passive: true });
    }

    function upgradeEnterButton(firstName) {
        const btn = document.getElementById('btn-enter-profile');
        if (!btn) return;

        let resolvedName = firstName;
        if (!resolvedName) {
            const rawText = (btn.textContent || '').trim();
            const match = rawText.match(/^Entrar como\s+(.+)$/i);
            resolvedName = match ? match[1].trim() : 'Profissional';
        }

        btn.classList.remove('is-launching', 'is-profile-synced');

        // T09.9: monta CTA sem interpolar resolvedName em innerHTML (zero risco de XSS DOM)
        btn.innerHTML = `
            <span class="sb-cta-sheen" aria-hidden="true"></span>
            <span class="sb-cta-label-wrap">
                <span class="sb-cta-prefix">Entrar como</span>
                <span class="sb-cta-name-slot" id="sb-cta-name-slot"></span>
            </span>
            <span class="sb-cta-icon-slot" aria-hidden="true">
                <svg class="btn-arrow-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
                <span class="sb-cta-spinner"></span>
            </span>
        `;
        const nameSlotEl = btn.querySelector('#sb-cta-name-slot');
        if (nameSlotEl) nameSlotEl.textContent = resolvedName;

        attachSpotlight(btn, '--cta-mx', '--cta-my');
    }

    function spawnCtaRipple(btn, event) {
        if (!btn || isReducedMotion()) return;
        const rect = btn.getBoundingClientRect();
        let x = rect.width / 2;
        let y = rect.height / 2;

        if (event && typeof event.clientX === 'number' && event.clientX > 0) {
            const relX = event.clientX - rect.left;
            const relY = event.clientY - rect.top;
            if (relX >= 0 && relX <= rect.width && relY >= 0 && relY <= rect.height) {
                x = relX;
                y = relY;
            }
        }

        const ripple = document.createElement('span');
        ripple.className = 'sb-cta-ripple';
        ripple.setAttribute('aria-hidden', 'true');
        ripple.style.left = `${x.toFixed(1)}px`;
        ripple.style.top = `${y.toFixed(1)}px`;
        btn.appendChild(ripple);

        setTimeout(() => {
            if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
        }, 520);
    }

    function bindObservers() {
        const track = document.getElementById('profile-chips-track');
        if (track && typeof ResizeObserver === 'function') {
            if (trackResizeObserver) trackResizeObserver.disconnect();
            trackResizeObserver = new ResizeObserver(() => {
                requestAnimationFrame(() => {
                    syncLensRing(false);
                    refreshStateBLenses();
                });
            });
            trackResizeObserver.observe(track);
        }

        const wrapper = document.getElementById('local-profiles-wrapper');
        if (wrapper && !wrapperMutationObserver && typeof MutationObserver === 'function') {
            wrapperMutationObserver = new MutationObserver(() => {
                if (!wrapper.classList.contains('hidden')) {
                    requestAnimationFrame(() => {
                        syncLensRing(false);
                        refreshStateBLenses();
                    });
                }
            });
            wrapperMutationObserver.observe(wrapper, {
                attributes: true,
                attributeFilter: ['class']
            });
        }
    }

    /* ========================================================================
       D. CORREÇÃO DEFINITIVA DO MORPHING DO CARD CENTRAL (ESTADO A <-> B)
          - Medição FLIP síncrona exata (0.0px de salto ao encerrar!)
          - Início imediato (0ms delay), mola criticamente amortecida (460ms)
          - Sem blur congelando a GPU no meio do percurso
       ======================================================================== */
    function evalSmoothSpring(tNorm) {
        if (tNorm <= 0) return 0;
        if (tNorm >= 1) return 1;
        // Mola criticamente amortecida normalizada para [0, 1] exato (sem salto no final)
        const k = 6.8;
        const raw = (u) => 1 - Math.exp(-k * u) * (1 + k * u);
        return raw(tNorm) / raw(1);
    }

    /**
     * Mede de forma síncrona (dentro do mesmo frame JS, invisível ao usuário)
     * as dimensões EXATAS finais (largura e altura) do card em um estado alvo.
     */
    function measureExactCardTarget(card, targetState, stateA, stateB) {
        const prevDataState = card.getAttribute('data-state');
        const prevMorphing = card.getAttribute('data-morphing');
        const prevInlineHeight = card.style.height;
        const prevInlineWidth = card.style.width;
        const prevAHidden = stateA ? stateA.classList.contains('hidden') : true;
        const prevBHidden = stateB ? stateB.classList.contains('hidden') : true;

        card.classList.add('sb-measuring-target');
        card.removeAttribute('data-morphing');
        card.style.height = 'auto';
        card.style.width = '';
        card.setAttribute('data-state', targetState);

        if (targetState === 'B') {
            if (stateA) stateA.classList.add('hidden');
            if (stateB) stateB.classList.remove('hidden');
        } else {
            if (stateB) stateB.classList.add('hidden');
            if (stateA) stateA.classList.remove('hidden');
        }

        // Força layout síncrono com transition:none!important para leitura exata de width/height
        void card.offsetHeight;
        const rect = card.getBoundingClientRect();
        const result = {
            width: rect.width,
            height: rect.height
        };

        // Restaura imediatamente antes de qualquer paint do navegador
        if (prevDataState !== null) card.setAttribute('data-state', prevDataState);
        else card.removeAttribute('data-state');
        if (prevMorphing !== null) card.setAttribute('data-morphing', prevMorphing);
        if (stateA) stateA.classList.toggle('hidden', prevAHidden);
        if (stateB) stateB.classList.toggle('hidden', prevBHidden);
        card.style.height = prevInlineHeight;
        card.style.width = prevInlineWidth;
        void card.offsetHeight;
        card.classList.remove('sb-measuring-target');

        return result;
    }

    function enhanceCardTransition(ct) {
        if (!ct || ct._sbZeroSnapEnhanced) return;
        ct._sbZeroSnapEnhanced = true;

        const MORPH_DURATION = 460;
        const HANDOFF_MS = 108;
        const FROST_IN_MS = 220;
        const FROST_OUT_MS = 520;

        ct.runSmoothMorph = function (card, hStart, hTarget, yStart, yTarget, wStart, wTarget, onComplete) {
            if (this.springRafId) cancelAnimationFrame(this.springRafId);
            let startTime = null;

            const step = (now) => {
                if (startTime === null) startTime = now;
                const elapsed = now - startTime;
                const tNorm = Math.min(1, elapsed / MORPH_DURATION);
                const p = evalSmoothSpring(tNorm);

                const curH = hStart + (hTarget - hStart) * p;
                const curW = wStart + (wTarget - wStart) * p;
                const curY = yStart + (yTarget - yStart) * p;

                card.style.setProperty('--card-height', `${curH.toFixed(2)}px`);
                card.style.setProperty('--card-width', `${curW.toFixed(2)}px`);
                card.style.setProperty('--card-offset-y', `${curY.toFixed(2)}px`);

                if (tNorm < 1) {
                    this.springRafId = requestAnimationFrame(step);
                } else {
                    card.style.setProperty('--card-height', `${hTarget.toFixed(2)}px`);
                    card.style.setProperty('--card-width', `${wTarget.toFixed(2)}px`);
                    card.style.setProperty('--card-offset-y', `${yTarget.toFixed(2)}px`);
                    this.springRafId = null;
                    if (typeof onComplete === 'function') onComplete();
                }
            };

            this.springRafId = requestAnimationFrame(step);
        };

        ct.toStateB = function (event) {
            if (this.isTransitioning) return;
            if (this.currentState === 'B') {
                this.showStateBDirect();
                return;
            }
            this.isTransitioning = true;

            const card = document.getElementById('prescript-login-card');
            if (!card) {
                this.isTransitioning = false;
                return;
            }

            if (isReducedMotion()) {
                if (window.PrescriptLiquidLens && typeof window.PrescriptLiquidLens.setFrostImmediate === 'function') {
                    window.PrescriptLiquidLens.setFrostImmediate(0);
                }
                this.executeReducedMotionTransition('B');
                requestAnimationFrame(() => {
                    syncLensRing(false);
                    refreshStateBLenses();
                });
                return;
            }

            const clickedBtn = event?.currentTarget || document.getElementById('btn-local-profiles');
            if (clickedBtn) {
                clickedBtn.style.transform = 'scale(0.975)';
                setTimeout(() => { if (clickedBtn) clickedBtn.style.transform = ''; }, 110);
            }

            const stateA = document.getElementById('google-login-section');
            const stateB = document.getElementById('local-profiles-wrapper');

            // 1. Renderiza o Estado B antes de medir o destino
            if (window.App && typeof window.App.renderIntegratedStateB === 'function') {
                window.App.renderIntegratedStateB();
            }

            // 2. Mede origem (Estado A) e destino EXATO (Estado B) sem paint intermediário
            const rectStart = card.getBoundingClientRect();
            const wStart = rectStart.width || Math.min(444, window.innerWidth - 32);
            const hStart = rectStart.height || 556;
            this._measuredStateAWidth = wStart;
            this._measuredStateAHeight = hStart;

            const targetRect = measureExactCardTarget(card, 'B', stateA, stateB);
            const wTarget = targetRect.width || Math.min(460, Math.round(window.innerWidth * 0.92));
            const hTarget = targetRect.height || 700;

            // 3. Fixa dimensões exatas iniciais ANTES de ativar data-morphing (0.0px salto no frame 0)
            card.style.pointerEvents = 'none';
            card.setAttribute('aria-busy', 'true');
            card.style.setProperty('--card-width', `${wStart.toFixed(2)}px`);
            card.style.setProperty('--card-height', `${hStart.toFixed(2)}px`);
            card.style.setProperty('--card-offset-y', `${this.CONFIG.OFFSET_Y_A}px`);
            card.setAttribute('data-morphing', 'true');

            // Transição óptica contínua: cristalino -> fosco aveludado (sem troca brusca de backdrop-filter)
            if (window.PrescriptLiquidLens && typeof window.PrescriptLiquidLens.morphFrostIn === 'function') {
                window.PrescriptLiquidLens.morphFrostIn(FROST_IN_MS);
            }

            // 4. Shimmer especular + parallax
            const sweep = document.getElementById('liquid-specular-sweep');
            if (sweep) {
                sweep.classList.remove('sweeping');
                void sweep.offsetWidth;
                sweep.classList.add('sweeping');
            }
            const clickX = event?.clientX ?? window.innerWidth / 2;
            const clickY = event?.clientY ?? window.innerHeight / 2;
            if (window.prescriptParallax && typeof window.prescriptParallax.triggerTransitionEffect === 'function') {
                window.prescriptParallax.triggerTransitionEffect(1, clickX, clickY);
            }

            // 5. Prepara itens do Estado B e inicia saída limpa do Estado A
            const itemsA = stateA ? Array.from(stateA.querySelectorAll('.morph-item-a')) : [];
            const itemsB = stateB ? Array.from(stateB.querySelectorAll('.morph-item-b')) : [];
            itemsB.forEach((el) => {
                el.classList.add('is-entering-prep');
                el.classList.remove('is-entering-active', 'is-exiting');
            });

            [...itemsA].reverse().forEach((el, idx) => {
                setTimeout(() => {
                    if (this.isTransitioning) el.classList.add('is-exiting');
                }, idx * 14);
            });

            let handoffDone = false;
            const performHandoff = () => {
                if (handoffDone || !this.isTransitioning) return;
                handoffDone = true;
                card.setAttribute('data-state', 'B');

                if (stateA) {
                    stateA.classList.add('hidden');
                    stateA.setAttribute('inert', '');
                    stateA.setAttribute('aria-hidden', 'true');
                }
                if (stateB) {
                    stateB.classList.remove('hidden');
                    stateB.removeAttribute('inert');
                    stateB.removeAttribute('aria-hidden');

                    itemsB.forEach((el, idx) => {
                        setTimeout(() => {
                            el.classList.remove('is-entering-prep');
                            el.classList.add('is-entering-active');
                        }, idx * 20);
                    });
                }
                requestAnimationFrame(() => syncLensRing(false));
            };

            setTimeout(performHandoff, HANDOFF_MS);

            // 6. Inicia morph IMEDIATAMENTE e assenta SOMENTE no onComplete exato (0.0px de salto!)
            card.style.setProperty('--brand-rim-rot', '180deg');
            this.runSmoothMorph(card, hStart, hTarget, this.CONFIG.OFFSET_Y_A, this.CONFIG.OFFSET_Y_B, wStart, wTarget, () => {
                performHandoff();
                card.style.pointerEvents = 'auto';
                card.removeAttribute('aria-busy');
                card.removeAttribute('data-morphing');
                card.style.height = 'auto';
                // T09.22: limpa custom properties inline do card para não sobrescrever :root em showStateADirect/showStateBDirect
                card.style.removeProperty('--card-width');
                card.style.removeProperty('--card-height');
                card.style.removeProperty('--card-offset-y');
                card.style.removeProperty('--brand-rim-rot');
                document.documentElement.style.setProperty('--card-width', `${wTarget.toFixed(2)}px`);
                document.documentElement.style.setProperty('--card-height', `${hTarget.toFixed(2)}px`);
                document.documentElement.style.setProperty('--card-offset-y', `${this.CONFIG.OFFSET_Y_B}px`);
                this.currentState = 'B';
                this.isTransitioning = false;

                itemsA.forEach((el) => el.classList.remove('is-exiting', 'is-entering-prep', 'is-entering-active'));
                itemsB.forEach((el) => el.classList.remove('is-entering-prep', 'is-entering-active', 'is-exiting'));

                // Atualiza o mapa SDF para a altura final de forma invisível sob o vidro fosco
                // e desembaça suavemente de volta ao vidro cristalino puro (zero estalo abrupto!)
                if (window.PrescriptLiquidLens) {
                    if (typeof window.PrescriptLiquidLens.refreshSilently === 'function') {
                        window.PrescriptLiquidLens.refreshSilently();
                    }
                    if (typeof window.PrescriptLiquidLens.morphFrostOut === 'function') {
                        window.PrescriptLiquidLens.morphFrostOut(FROST_OUT_MS);
                    }
                }

                window.dispatchEvent(new Event('prescript-lens-settle'));
                requestAnimationFrame(() => {
                    syncLensRing(false);
                    refreshStateBLenses();
                });

                const live = document.getElementById('transicao-live-region');
                if (live) live.textContent = 'Seleção de conta local';
            });
        };

        ct.toStateA = function (event) {
            if (this.isTransitioning || this.currentState === 'A') return;
            this.isTransitioning = true;

            const card = document.getElementById('prescript-login-card');
            if (!card) {
                this.isTransitioning = false;
                return;
            }

            // T09.27: fecha popovers do Estado B antes mesmo do retorno antecipado de movimento reduzido
            if (window.PrescriptProfileCarousel) {
                window.PrescriptProfileCarousel.closeUnitPopover();
                window.PrescriptProfileCarousel.closeMoreMenu();
                window.PrescriptProfileCarousel.closeProfileContextMenu();
            }

            if (isReducedMotion()) {
                if (window.PrescriptLiquidLens && typeof window.PrescriptLiquidLens.setFrostImmediate === 'function') {
                    window.PrescriptLiquidLens.setFrostImmediate(0);
                }
                this.executeReducedMotionTransition('A');
                return;
            }

            const stateA = document.getElementById('google-login-section');
            const stateB = document.getElementById('local-profiles-wrapper');

            const rectStart = card.getBoundingClientRect();
            const wStart = rectStart.width || Math.min(460, Math.round(window.innerWidth * 0.92));
            const hStart = rectStart.height || 700;

            const targetRect = measureExactCardTarget(card, 'A', stateA, stateB);
            const wTarget = targetRect.width || this._measuredStateAWidth || Math.min(444, window.innerWidth - 32);
            const hTarget = targetRect.height || this._measuredStateAHeight || 556;

            card.style.pointerEvents = 'none';
            card.setAttribute('aria-busy', 'true');
            card.style.setProperty('--card-width', `${wStart.toFixed(2)}px`);
            card.style.setProperty('--card-height', `${hStart.toFixed(2)}px`);
            card.style.setProperty('--card-offset-y', `${this.CONFIG.OFFSET_Y_B}px`);
            card.setAttribute('data-morphing', 'true');

            // Transição óptica contínua: cristalino -> fosco aveludado (sem troca brusca de backdrop-filter)
            if (window.PrescriptLiquidLens && typeof window.PrescriptLiquidLens.morphFrostIn === 'function') {
                window.PrescriptLiquidLens.morphFrostIn(FROST_IN_MS);
            }

            const sweep = document.getElementById('liquid-specular-sweep');
            if (sweep) {
                sweep.classList.remove('sweeping');
                void sweep.offsetWidth;
                sweep.classList.add('sweeping');
            }
            const clickX = event?.clientX ?? window.innerWidth / 2;
            const clickY = event?.clientY ?? window.innerHeight / 2;
            if (window.prescriptParallax && typeof window.prescriptParallax.triggerTransitionEffect === 'function') {
                window.prescriptParallax.triggerTransitionEffect(-1, clickX, clickY);
            }

            const itemsA = stateA ? Array.from(stateA.querySelectorAll('.morph-item-a')) : [];
            const itemsB = stateB ? Array.from(stateB.querySelectorAll('.morph-item-b')) : [];
            itemsA.forEach((el) => {
                el.classList.add('is-entering-prep');
                el.classList.remove('is-entering-active', 'is-exiting');
            });

            [...itemsB].reverse().forEach((el, idx) => {
                setTimeout(() => {
                    if (this.isTransitioning) el.classList.add('is-exiting');
                }, idx * 14);
            });

            let handoffDone = false;
            const performHandoff = () => {
                if (handoffDone || !this.isTransitioning) return;
                handoffDone = true;
                card.setAttribute('data-state', 'A');

                if (stateB) {
                    stateB.classList.add('hidden');
                    stateB.setAttribute('inert', '');
                    stateB.setAttribute('aria-hidden', 'true');
                }
                if (stateA) {
                    stateA.classList.remove('hidden');
                    stateA.removeAttribute('inert');
                    stateA.removeAttribute('aria-hidden');

                    itemsA.forEach((el, idx) => {
                        setTimeout(() => {
                            el.classList.remove('is-entering-prep');
                            el.classList.add('is-entering-active');
                        }, idx * 20);
                    });
                }
            };

            setTimeout(performHandoff, HANDOFF_MS);

            card.style.setProperty('--brand-rim-rot', '0deg');
            this.runSmoothMorph(card, hStart, hTarget, this.CONFIG.OFFSET_Y_B, this.CONFIG.OFFSET_Y_A, wStart, wTarget, () => {
                performHandoff();
                card.style.pointerEvents = 'auto';
                card.removeAttribute('aria-busy');
                card.removeAttribute('data-morphing');
                card.style.height = '';
                // T09.22: limpa custom properties inline do card para não sobrescrever :root em showStateBDirect/showStateADirect
                card.style.removeProperty('--card-width');
                card.style.removeProperty('--card-height');
                card.style.removeProperty('--card-offset-y');
                card.style.removeProperty('--brand-rim-rot');
                document.documentElement.style.setProperty('--card-width', `${wTarget.toFixed(2)}px`);
                document.documentElement.style.setProperty('--card-height', `${hTarget.toFixed(2)}px`);
                document.documentElement.style.setProperty('--card-offset-y', `${this.CONFIG.OFFSET_Y_A}px`);
                this.currentState = 'A';
                this.isTransitioning = false;

                itemsB.forEach((el) => el.classList.remove('is-exiting', 'is-entering-prep', 'is-entering-active'));
                itemsA.forEach((el) => el.classList.remove('is-entering-prep', 'is-entering-active', 'is-exiting'));

                // Atualiza o mapa SDF para a altura final de forma invisível sob o vidro fosco
                // e desembaça suavemente de volta ao vidro cristalino puro (zero estalo abrupto!)
                if (window.PrescriptLiquidLens) {
                    if (typeof window.PrescriptLiquidLens.refreshSilently === 'function') {
                        window.PrescriptLiquidLens.refreshSilently();
                    }
                    if (typeof window.PrescriptLiquidLens.morphFrostOut === 'function') {
                        window.PrescriptLiquidLens.morphFrostOut(FROST_OUT_MS);
                    }
                }

                window.dispatchEvent(new Event('prescript-lens-settle'));

                const live = document.getElementById('transicao-live-region');
                if (live) live.textContent = 'Tela de login';
                const btnGoogle = document.getElementById('btn-google-login');
                if (btnGoogle && typeof btnGoogle.focus === 'function') btnGoogle.focus();
            });
        };
    }

    /* ========================================================================
       E. APRIMORAMENTO DO PrescriptProfileCarousel
       ======================================================================== */
    function enhanceCarousel(carousel) {
        if (!carousel || carousel._sbMotionEnhanced) return;
        carousel._sbMotionEnhanced = true;

        const origRenderStage = carousel.renderStage.bind(carousel);
        const origToggleCnsMask = carousel.toggleCnsMask.bind(carousel);
        const origCopyText = carousel.copyText.bind(carousel);

        carousel.renderStage = function () {
            ringPos = null;
            origRenderStage();

            const profiles = (window.App && window.App.profiles) || [];
            const selP = profiles[this.selectedIndex] || profiles[0];
            const firstName = selP ? this.getFirstName(selP.name) : null;

            if (selP) {
                upgradeEnterButton(firstName);
            }

            const innerCard = document.getElementById('selected-profile-inner-card');
            if (innerCard) {
                attachSpotlight(innerCard, '--sb-card-mx', '--sb-card-my');
            }
            const unitBtn = document.getElementById('discrete-unit-selector');
            if (unitBtn) {
                attachSpotlight(unitBtn, '--sb-unit-mx', '--sb-unit-my');
            }

            bindObservers();
            requestAnimationFrame(() => {
                syncLensRing(false);
                refreshStateBLenses();
            });
        };

        carousel.selectProfile = function (index, event) {
            if (event) event.preventDefault();
            const profiles = (window.App && window.App.profiles) || [];
            if (index === this.selectedIndex || index < 0 || index >= profiles.length) return;

            const prevIndex = this.selectedIndex;
            const dir = index > prevIndex ? 1 : -1;

            this.selectedIndex = index;
            if (window.App) window.App.localProfileIdx = index;

            const reduced = isReducedMotion();
            const seq = ++switchSequenceId;

            if (switchOutTimer) { clearTimeout(switchOutTimer); switchOutTimer = null; }
            if (switchCleanTimer) { clearTimeout(switchCleanTimer); switchCleanTimer = null; }

            const chipsTrack = document.getElementById('profile-chips-track');
            if (chipsTrack) {
                const chips = chipsTrack.querySelectorAll('.profile-chip-item:not(.chip-add-item)');
                chips.forEach((chip, idx) => {
                    const isSel = idx === index;
                    chip.classList.toggle('is-selected', isSel);
                    chip.classList.remove('is-just-selected');
                    chip.setAttribute('aria-checked', isSel ? 'true' : 'false');
                    chip.setAttribute('tabindex', isSel ? '0' : '-1');
                    if (isSel) {
                        if (!reduced) {
                            void chip.offsetWidth;
                            chip.classList.add('is-just-selected');
                            setTimeout(() => chip.classList.remove('is-just-selected'), 520);
                        }
                        chip.focus({ preventScroll: true });
                        chip.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
                    }
                });
            }

            syncLensRing(true);

            const p = profiles[index];
            const titleName = this.toTitleCase(p.name);
            const firstName = this.getFirstName(p.name);
            const roleSentence = this.getRoleSentence(p);
            const crmDisplay = this.formatCrm(p.crm);
            const cnsDisplay = this.formatCns(p.cns, this.isCnsMasked);
            const hasCrm = Boolean(p.crm && String(p.crm).trim().length > 0);
            const hasCns = Boolean(p.cns && String(p.cns).trim().length > 0);
            const selGrad = this.getProfileGradient(p.name);
            const selInits = this.getProfileInitials(p.name);

            const content = document.getElementById('card-profile-content');
            if (content) {
                content.style.setProperty('--sb-dir', String(dir));
                if (reduced) {
                    this.updateCardProfileContent(content, p, titleName, roleSentence, crmDisplay, cnsDisplay, hasCrm, hasCns, selGrad, selInits);
                } else {
                    content.classList.remove('sb-entering', 'switching-in');
                    content.classList.add('switching-out');

                    switchOutTimer = setTimeout(() => {
                        if (seq !== switchSequenceId) return;
                        this.updateCardProfileContent(content, p, titleName, roleSentence, crmDisplay, cnsDisplay, hasCrm, hasCns, selGrad, selInits);
                        content.classList.remove('switching-out');
                        void content.offsetWidth;
                        content.classList.add('sb-entering');

                        switchCleanTimer = setTimeout(() => {
                            if (seq !== switchSequenceId) return;
                            content.classList.remove('sb-entering');
                        }, 440);
                    }, 92);
                }
            }

            const enterBtn = document.getElementById('btn-enter-profile');
            if (enterBtn) {
                let nameSlot = document.getElementById('sb-cta-name-slot');
                if (!nameSlot) {
                    upgradeEnterButton(firstName);
                    nameSlot = document.getElementById('sb-cta-name-slot');
                } else {
                    nameSlot.style.setProperty('--sb-dir', String(dir));
                    nameSlot.textContent = firstName;
                    if (!reduced) {
                        nameSlot.classList.remove('is-morphing');
                        void nameSlot.offsetWidth;
                        nameSlot.classList.add('is-morphing');
                    }
                }

                if (!reduced) {
                    enterBtn.classList.remove('is-profile-synced');
                    void enterBtn.offsetWidth;
                    enterBtn.classList.add('is-profile-synced');
                    if (ctaSyncTimer) clearTimeout(ctaSyncTimer);
                    ctaSyncTimer = setTimeout(() => {
                        enterBtn.classList.remove('is-profile-synced');
                    }, 560);
                }
            }

            const live = document.getElementById('transicao-live-region');
            if (live) {
                live.textContent = `Perfil selecionado: ${titleName}${roleSentence ? `, ${roleSentence}` : ''}`;
            }
        };

        carousel.toggleCnsMask = function (event) {
            origToggleCnsMask(event);
            if (isReducedMotion()) return;
            const cnsTextEl = document.getElementById('cns-val-text');
            if (cnsTextEl) {
                cnsTextEl.classList.remove('sb-cns-flip');
                void cnsTextEl.offsetWidth;
                cnsTextEl.classList.add('sb-cns-flip');
                setTimeout(() => cnsTextEl.classList.remove('sb-cns-flip'), 220);
            }
        };

        carousel.copyText = function (text, label, event) {
            const btn = event && event.currentTarget ? event.currentTarget : null;
            origCopyText(text, label, event);

            if (!btn || !text || text === '—') return;
            if (!btn.dataset.sbOrigIcon) {
                btn.dataset.sbOrigIcon = btn.innerHTML;
            }
            if (btn._sbCopyTimer) clearTimeout(btn._sbCopyTimer);

            btn.classList.remove('is-copied');
            void btn.offsetWidth;
            btn.classList.add('is-copied');
            btn.innerHTML = `
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polyline class="sb-check-path" points="20 6 9 17 4 12"></polyline>
                </svg>
            `;

            btn._sbCopyTimer = setTimeout(() => {
                btn.classList.remove('is-copied');
                if (btn.dataset.sbOrigIcon) {
                    btn.innerHTML = btn.dataset.sbOrigIcon;
                }
            }, 1500);
        };

        const origEnterProfile = carousel.enterProfile.bind(carousel);
        carousel.enterProfile = function (index, event) {
            const btn = document.getElementById('btn-enter-profile');
            if (btn) spawnCtaRipple(btn, event);
            origEnterProfile(index, event);
        };

        carousel.executeSuccessEntry = function (originalIndex, event) {
            if (this.isEntering) return;
            this.isEntering = true;

            const card = document.getElementById('prescript-login-card');
            const enterBtn = document.getElementById('btn-enter-profile');
            const reduced = isReducedMotion();

            if (card) {
                card.style.pointerEvents = 'none';
                card.setAttribute('aria-busy', 'true');
            }
            if (enterBtn) {
                enterBtn.classList.add('is-launching');
            }

            const sweep = document.getElementById('liquid-specular-sweep');
            if (sweep) {
                sweep.classList.remove('sweeping');
                void sweep.offsetWidth;
                sweep.classList.add('sweeping');
            }

            const clickX = event?.clientX ?? (window.innerWidth / 2);
            const clickY = event?.clientY ?? (window.innerHeight / 2);
            if (
                window.prescriptParallax &&
                window.prescriptParallax.waterRipple &&
                window.prescriptParallax.waterRipple.isSupported
            ) {
                window.prescriptParallax.waterRipple.injectDrop(clickX, clickY, 32, 1.0);
            }

            if (reduced) {
                if (window.App && typeof window.App.executeProfileLoginTransition === 'function') {
                    window.App.executeProfileLoginTransition(originalIndex);
                }
                if (enterBtn) enterBtn.classList.remove('is-launching');
                this.isEntering = false;
                return;
            }

            // Seção 03: Dissolução coordenada e sobreposta (cartão 1 -> 0.975 + cenário 3D perde nitidez + loading emerge sem corte seco)
            document.documentElement.classList.add('rx-login-receding');

            setTimeout(() => {
                if (window.App && typeof window.App.executeProfileLoginTransition === 'function') {
                    window.App.executeProfileLoginTransition(originalIndex);
                }
                if (enterBtn) enterBtn.classList.remove('is-launching');
                this.isEntering = false;
            }, 55);
        };

        // Upgrade imediato caso Estado B já esteja montado
        if (document.getElementById('btn-enter-profile')) {
            const profiles = (window.App && window.App.profiles) || [];
            const selP = profiles[carousel.selectedIndex] || profiles[0];
            upgradeEnterButton(selP ? carousel.getFirstName(selP.name) : null);
            const innerCard = document.getElementById('selected-profile-inner-card');
            if (innerCard) attachSpotlight(innerCard, '--sb-card-mx', '--sb-card-my');
            const unitBtn = document.getElementById('discrete-unit-selector');
            if (unitBtn) attachSpotlight(unitBtn, '--sb-unit-mx', '--sb-unit-my');
            bindObservers();
            requestAnimationFrame(() => {
                syncLensRing(false);
                refreshStateBLenses();
            });
        }
    }

    // Boot defensivo aguardando script.js (type="module") registrar os controladores
    let tries = 0;
    function bootstrap() {
        if (window.PrescriptProfileCarousel) enhanceCarousel(window.PrescriptProfileCarousel);
        if (window.PrescriptCardTransition) enhanceCardTransition(window.PrescriptCardTransition);

        if (
            window.PrescriptProfileCarousel && window.PrescriptProfileCarousel._sbMotionEnhanced &&
            window.PrescriptCardTransition && window.PrescriptCardTransition._sbZeroSnapEnhanced
        ) {
            return;
        }
        if (tries++ < 150) {
            requestAnimationFrame(bootstrap);
        }
    }

    bootstrap();
    window.addEventListener('prescript-lens-settle', () => {
        requestAnimationFrame(() => {
            syncLensRing(false);
            refreshStateBLenses();
        });
    });
    window.addEventListener('resize', () => {
        syncLensRing(false);
        refreshStateBLenses();
    }, { passive: true });
})();
