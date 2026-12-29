/**
 * ============================================================================
 * PRESCRIPT CLOUD — SILKY OPTICAL LIQUID GLASS ENGINE (visionOS / Tahoe)
 * ============================================================================
 * - Refração óptica polida e equilibrada (sem franjas neon exageradas e sem
 *   contraste agressivo): Bezel 44px + difusão sedosa + micro-dispersão sutil
 * - Iluminação especular suave acompanhando o ponteiro no card e nos botões
 * - Atmosfera volumétrica reativa ao cursor no fundo do menu inicial
 * - ResizeObserver automático para manter o mapa SDF sincronizado nos estados A e B
 * ============================================================================
 */
(function () {
    'use strict';

    const CARD_ID = 'prescript-login-card';
    const FE_IMAGE_ID = 'liquid-lens-map-img';
    const ACTION_BTN_SELECTOR = '#prescript-login-card #btn-google-login, #prescript-login-card #btn-local-profiles, #prescript-login-card #btn-quick-login';

    // Lente óptica Liquid Glass real (cristalina, sem blur, refração & RGB equilibrados)
    let currentRefraction = 42;
    let currentChromatic = 2;
    let currentBezel = 54;
    const REFRACTION_POWER = 1.95;

    let offscreenCanvas = null;
    let lastKey = '';
    let pendingRaf = null;
    let frostAmount = 0; // 0 = vidro cristalino puro, 1 = vidro fosco suave em transição
    let frostRaf = null;
    let revealFactor = 1; // 0 -> 1 rampa suave caso a lente hidrate com o card já visível (evita estalo seco)
    let revealRaf = null;
    const MAX_FROST_BLUR = 11;

    function syncDisplacementScales() {
        const crystalFactor = (1 - frostAmount * 0.74) * revealFactor;
        const refNow = currentRefraction * crystalFactor;
        const chrNow = currentChromatic * (1 - frostAmount * 0.85) * revealFactor;
        const dispR = document.getElementById('disp-r');
        const dispG = document.getElementById('disp-g');
        const dispB = document.getElementById('disp-b');
        const dispLite = document.getElementById('disp-lite');
        if (dispR) dispR.setAttribute('scale', (refNow + chrNow).toFixed(2));
        if (dispG) dispG.setAttribute('scale', refNow.toFixed(2));
        if (dispB) dispB.setAttribute('scale', Math.max(0, refNow - chrNow).toFixed(2));
        if (dispLite) dispLite.setAttribute('scale', refNow.toFixed(2));
    }

    function animateRevealIn(durationMs = 380) {
        if (revealRaf) {
            cancelAnimationFrame(revealRaf);
            revealRaf = null;
        }
        if (isReducedMotionLens() || durationMs <= 0) {
            revealFactor = 1;
            syncDisplacementScales();
            return;
        }
        revealFactor = 0;
        syncDisplacementScales();
        const startTime = performance.now();
        const step = (now) => {
            const t = Math.min(1, (now - startTime) / durationMs);
            // Ease-out cúbico orgânico: refração entra de forma contínua, sem estalo em 1 frame
            revealFactor = 1 - Math.pow(1 - t, 3);
            syncDisplacementScales();
            if (t < 1) {
                revealRaf = requestAnimationFrame(step);
            } else {
                revealRaf = null;
                revealFactor = 1;
                syncDisplacementScales();
            }
        };
        revealRaf = requestAnimationFrame(step);
    }

    function applyFrostVisuals(amount) {
        frostAmount = Math.max(0, Math.min(1, Number(amount) || 0));
        const std = frostAmount * MAX_FROST_BLUR;
        const blurNode = document.getElementById('liquid-lens-morph-blur');
        const blurLite = document.getElementById('liquid-lens-morph-blur-lite');
        const stdStr = std < 0.04 ? '0' : std.toFixed(2);
        if (blurNode) blurNode.setAttribute('stdDeviation', stdStr);
        if (blurLite) blurLite.setAttribute('stdDeviation', stdStr);

        // Suaviza progressivamente a refração de borda durante o fosco e restaura cristalina ao assentar
        syncDisplacementScales();

        const card = document.getElementById(CARD_ID);
        if (card) {
            card.style.setProperty('--lg-frost-mix', frostAmount.toFixed(3));
        }
    }

    function isReducedMotionLens() {
        if (window.PrescriptMotion && typeof window.PrescriptMotion.isReduced === 'function') {
            return window.PrescriptMotion.isReduced();
        }
        return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function animateFrostTo(target, durationMs, easingFn) {
        if (frostRaf) {
            cancelAnimationFrame(frostRaf);
            frostRaf = null;
        }
        const reduced = isReducedMotionLens();
        if (reduced || durationMs <= 0) {
            applyFrostVisuals(target);
            return;
        }

        const startVal = frostAmount;
        const delta = target - startVal;
        if (Math.abs(delta) < 0.002) {
            applyFrostVisuals(target);
            return;
        }

        const startTime = performance.now();
        const ease = easingFn || ((t) => 1 - Math.pow(1 - t, 3));

        const step = (now) => {
            const t = Math.min(1, (now - startTime) / durationMs);
            applyFrostVisuals(startVal + delta * ease(t));
            if (t < 1) {
                frostRaf = requestAnimationFrame(step);
            } else {
                frostRaf = null;
                applyFrostVisuals(target);
            }
        };
        frostRaf = requestAnimationFrame(step);
    }

    function buildLensDisplacementMap(w, h, radius, bezel) {
        const lowTier = !!(window.PrescriptGraphics && window.PrescriptGraphics.isLowTier());
        const scale = Math.max(w, h) > 300 ? (lowTier ? 0.35 : 0.5) : 1;
        const cw = Math.max(24, Math.round(w * scale));
        const ch = Math.max(24, Math.round(h * scale));
        const cr = Math.min(Math.round(radius * scale), Math.floor(Math.min(cw, ch) / 2));
        const cb = Math.max(4, Math.min(Math.round(bezel * scale), Math.floor(Math.min(cw, ch) / 2)));

        if (!offscreenCanvas) {
            offscreenCanvas = document.createElement('canvas');
        }
        offscreenCanvas.width = cw;
        offscreenCanvas.height = ch;

        const ctx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return '';

        const img = ctx.createImageData(cw, ch);
        const data = img.data;

        const halfW = cw / 2;
        const halfH = ch / 2;
        const bx = Math.max(0, halfW - cr);
        const by = Math.max(0, halfH - cr);

        const innerX = Math.max(0, bx - cb);
        const innerY = Math.max(0, by - cb);

        for (let y = 0; y < ch; y++) {
            const py = y - halfH;
            const apy = Math.abs(py);
            const rowOffset = y * cw * 4;
            for (let x = 0; x < cw; x++) {
                const px = x - halfW;
                const apx = Math.abs(px);
                const idx = rowOffset + x * 4;

                // Centro plano do vidro (fora do bisel): evita Math.hypot/Math.pow em >55% dos pixels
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
                    const strength = Math.pow(t, REFRACTION_POWER);

                    r = Math.max(0, Math.min(255, Math.round(128 + nx * strength * 127)));
                    g = Math.max(0, Math.min(255, Math.round(128 + ny * strength * 127)));
                }

                data[idx] = r;
                data[idx + 1] = g;
                data[idx + 2] = 128;
                data[idx + 3] = 255;
            }
        }

        ctx.putImageData(img, 0, 0);
        return offscreenCanvas.toDataURL();
    }

    function isLoginHidden() {
        if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return true;
        if (document.body && document.body.classList.contains('logged-in')) return true;
        if (document.documentElement.getAttribute('data-screen') === 'app') return true;
        const ls = document.getElementById('login-screen');
        return !!(ls && ls.classList.contains('hidden'));
    }

    function updateOptics(card) {
        if (!card || isLoginHidden()) return;
        // Usa offsetWidth/offsetHeight (layout real, imune ao scale: 0.975 -> 1 do psCardArrive)
        // evitando reconstrução tardia do mapa SDF e o estalo seco da refração após o pouso do card
        const w = Math.round(card.offsetWidth || card.getBoundingClientRect().width);
        const h = Math.round(card.offsetHeight || card.getBoundingClientRect().height);
        if (w < 16 || h < 16) return;

        const cs = window.getComputedStyle(card);
        const parsedRadius = parseFloat(cs.borderTopLeftRadius) || 30;
        const r = Math.round(Math.max(0, Math.min(parsedRadius, Math.min(w, h) / 2)));
        const bezel = Math.min(currentBezel, Math.floor(Math.min(w, h) / 2));

        syncDisplacementScales();

        const key = `${w}x${h}@${r}:${bezel}:${currentRefraction}:${currentChromatic}`;
        if (key === lastKey) return;

        const lensMap = document.getElementById(FE_IMAGE_ID);
        const lensMapLite = document.getElementById('liquid-lens-map-img-lite');
        if (!lensMap && !lensMapLite) return;

        // Durante morphing contínuo (A ↔ B), NÃO muta <feImage> (evita re-upload de textura Skia por frame!)
        // A textura SDF nítida é regenerada uma única vez ao assentar (prescript-lens-settle)
        if (card.getAttribute('data-morphing') === 'true' && !card.__allowSilentOpticsUpdate) {
            return;
        }

        const hadMapBefore = Boolean(
            (lensMap && lensMap.getAttribute('href')) ||
            (lensMapLite && lensMapLite.getAttribute('href'))
        );
        const cardAlreadyVisible = Boolean(
            document.documentElement.getAttribute('data-boot') === 'ready' &&
            parseFloat(cs.opacity || '1') > 0.08
        );

        const dataUrl = buildLensDisplacementMap(w, h, r, bezel);
        if (!dataUrl) return;

        lastKey = key;
        // Se o mapa SDF estiver nascendo com o card já visível (ex.: sair do Modo PC Fraco),
        // inicia em scale=0 e rampa suavemente em 380ms para eliminar qualquer salto seco no comprimido
        const shouldRamp = !hadMapBefore && cardAlreadyVisible;
        if (shouldRamp) {
            revealFactor = 0;
            syncDisplacementScales();
        }

        // Mantém width/height em 100% (preserveAspectRatio="none") para acompanhar o resize sem recorte nem salto
        if (lensMap) {
            lensMap.setAttribute('width', '100%');
            lensMap.setAttribute('height', '100%');
            lensMap.setAttribute('href', dataUrl);
        }
        if (lensMapLite) {
            lensMapLite.setAttribute('width', '100%');
            lensMapLite.setAttribute('height', '100%');
            lensMapLite.setAttribute('href', dataUrl);
        }

        card.setAttribute('data-lens-ready', 'true');
        document.documentElement.classList.add('has-liquid-lens');

        if (shouldRamp) {
            requestAnimationFrame(() => animateRevealIn(380));
        }
    }

    function scheduleUpdate(card) {
        if (!card || isLoginHidden()) return;
        if (pendingRaf) cancelAnimationFrame(pendingRaf);
        pendingRaf = requestAnimationFrame(() => {
            pendingRaf = null;
            updateOptics(card);
        });
    }

    function bindSpecularTracking(card) {
        if (!card || card.dataset.lensPointerBound === '1') return;
        card.dataset.lensPointerBound = '1';

        card.style.setProperty('--mx', '50%');
        card.style.setProperty('--my', '12%');

        let cardRect = null;
        let cardRaf = 0;
        let cardPx = 0, cardPy = 0;

        card.addEventListener('pointerenter', () => {
            cardRect = card.getBoundingClientRect();
        }, { passive: true });

        card.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            cardPx = e.clientX;
            cardPy = e.clientY;
            if (!cardRaf) {
                cardRaf = requestAnimationFrame(() => {
                    cardRaf = 0;
                    const rect = cardRect || card.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) return;
                    const mx = ((cardPx - rect.left) / rect.width) * 100;
                    const my = ((cardPy - rect.top) / rect.height) * 100;
                    card.style.setProperty('--mx', `${mx.toFixed(1)}%`);
                    card.style.setProperty('--my', `${my.toFixed(1)}%`);
                });
            }
        }, { passive: true });

        card.addEventListener('pointerleave', () => {
            cardRect = null;
            if (cardRaf) { cancelAnimationFrame(cardRaf); cardRaf = 0; }
            card.style.setProperty('--mx', '50%');
            card.style.setProperty('--my', '12%');
        }, { passive: true });

        const btns = document.querySelectorAll(ACTION_BTN_SELECTOR);
        btns.forEach((btn) => {
            if (btn.dataset.bubbleBound === '1') return;
            btn.dataset.bubbleBound = '1';
            btn.style.setProperty('--bmx', '50%');
            btn.style.setProperty('--bmy', '0%');

            let btnRect = null;
            let btnRaf = 0;
            let bx = 0, by = 0;

            btn.addEventListener('pointerenter', () => { btnRect = btn.getBoundingClientRect(); }, { passive: true });
            btn.addEventListener('pointermove', (e) => {
                bx = e.clientX; by = e.clientY;
                if (!btnRaf) {
                    btnRaf = requestAnimationFrame(() => {
                        btnRaf = 0;
                        const r = btnRect || btn.getBoundingClientRect();
                        if (r.width <= 0 || r.height <= 0) return;
                        btn.style.setProperty('--bmx', `${(((bx - r.left) / r.width) * 100).toFixed(1)}%`);
                        btn.style.setProperty('--bmy', `${(((by - r.top) / r.height) * 100).toFixed(1)}%`);
                    });
                }
            }, { passive: true });

            btn.addEventListener('pointerleave', () => {
                btnRect = null;
                if (btnRaf) { cancelAnimationFrame(btnRaf); btnRaf = 0; }
                btn.style.setProperty('--bmx', '50%');
                btn.style.setProperty('--bmy', '0%');
            }, { passive: true });
        });
    }

    function bindAmbientStageLight() {
        const mesh = document.getElementById('layer-chess-mesh');
        if (!mesh || mesh.dataset.meshBound === '1') return;
        mesh.dataset.meshBound = '1';

        let meshRaf = 0;
        let mxPos = 0, myPos = 0;

        window.addEventListener('pointermove', (e) => {
            if (document.body.classList.contains('logged-in')) return;
            if (document.documentElement.getAttribute('data-screen') === 'app') return;
            mxPos = e.clientX;
            myPos = e.clientY;
            if (!meshRaf) {
                meshRaf = requestAnimationFrame(() => {
                    meshRaf = 0;
                    const w = window.innerWidth || 1;
                    const h = window.innerHeight || 1;
                    const nx = (mxPos / w) * 2 - 1;
                    const ny = (myPos / h) * 2 - 1;
                    mesh.style.setProperty('--mesh-mx', `${((mxPos / w) * 100).toFixed(1)}%`);
                    mesh.style.setProperty('--mesh-my', `${((myPos / h) * 100).toFixed(1)}%`);
                    mesh.style.setProperty('--mesh-tx', `${(-nx * 10).toFixed(1)}px`);
                    mesh.style.setProperty('--mesh-ty', `${(-ny * 8).toFixed(1)}px`);
                });
            }
        }, { passive: true });
    }

    function initPortalClock() {
        const timeEl = document.getElementById('portal-live-clock');
        const pillEl = document.getElementById('portal-ambient-topbar');

        if (pillEl && !pillEl.__psSpecularBound) {
            pillEl.__psSpecularBound = true;
            pillEl.addEventListener('pointermove', (e) => {
                const r = pillEl.getBoundingClientRect();
                if (r.width <= 0) return;
                const mx = ((e.clientX - r.left) / r.width) * 100;
                pillEl.style.setProperty('--pill-mx', `${mx.toFixed(1)}%`);
            }, { passive: true });
        }

        if (!timeEl) return;
        let clockInterval = null;
        const tick = () => {
            if (isLoginHidden()) {
                if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
                return;
            }
            const now = new Date();
            const hh = String(now.getHours()).padStart(2, '0');
            const mm = String(now.getMinutes()).padStart(2, '0');
            timeEl.innerHTML = `${hh}<span class="portal-clock-sep">:</span>${mm}`;
        };
        const ensureClockRunning = () => {
            if (isLoginHidden()) {
                if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
                return;
            }
            tick();
            if (!clockInterval) clockInterval = setInterval(tick, 30000);
        };
        ensureClockRunning();
        window.__prescriptSyncPortalClock = ensureClockRunning;
    }

    function buildSwitchDomeMap(w, h) {
        const cw = Math.max(32, Math.round(w * 2));
        const ch = Math.max(32, Math.round(h * 2));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return '';

        const img = ctx.createImageData(cw, ch);
        const data = img.data;
        const halfW = cw / 2;
        const halfH = ch / 2;
        const radius = Math.min(halfW, halfH);
        const bx = Math.max(0, halfW - radius);
        const by = Math.max(0, halfH - radius);

        for (let y = 0; y < ch; y++) {
            for (let x = 0; x < cw; x++) {
                const px = x - halfW;
                const py = y - halfH;
                const qx = Math.abs(px) - bx;
                const qy = Math.abs(py) - by;
                const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
                const inDist = Math.min(Math.max(qx, qy), 0);
                const sdf = outDist + inDist - radius;

                let r = 128;
                let g = 128;
                if (sdf < 0) {
                    const edgeRatio = Math.max(0, Math.min(1, 1 + sdf / radius)); // 0 no centro, 1 na borda
                    let nx = 0;
                    let ny = 0;
                    if (qx > 0 && qy > 0) {
                        const len = Math.hypot(qx, qy) || 1;
                        nx = (qx / len) * Math.sign(px);
                        ny = (qy / len) * Math.sign(py);
                    } else if (qx > qy) {
                        nx = Math.sign(px);
                    } else if (qy > qx) {
                        ny = Math.sign(py);
                    } else {
                        const len = Math.hypot(px, py) || 1;
                        nx = px / len;
                        ny = py / len;
                    }
                    // Curva óptica convexa de gota (ampliação sutil no centro + refração forte na borda)
                    const bend = Math.pow(edgeRatio, 1.55) * 0.92 + edgeRatio * 0.14;
                    r = Math.max(0, Math.min(255, Math.round(128 + nx * bend * 124)));
                    g = Math.max(0, Math.min(255, Math.round(128 + ny * bend * 124)));
                }
                const idx = (y * cw + x) * 4;
                data[idx] = r;
                data[idx + 1] = g;
                data[idx + 2] = 128;
                data[idx + 3] = 255;
            }
        }

        ctx.putImageData(img, 0, 0);
        return canvas.toDataURL();
    }

    function initLiquidGlassSwitch() {
        const checkbox = document.getElementById('keep-login-checkbox');
        const label = document.getElementById('keep-login-label');
        const track = document.getElementById('liquid-switch-track');
        const thumb = document.getElementById('liquid-switch-thumb');
        const fill = track ? track.querySelector('.liquid-switch-fill') : null;
        if (!checkbox || !label || !track || !thumb || track.dataset.lensSwitchBound === '1') return;
        track.dataset.lensSwitchBound = '1';

        // Injeta o mapa SDF esférico convexo no filtro SVG dedicado da gota Liquid Glass (respeita Modo PC Fraco — T09.8)
        const swMap = document.getElementById('liquid-switch-lens-map');
        if (swMap && !(window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec())) {
            const domeUrl = buildSwitchDomeMap(34, 28);
            if (domeUrl) {
                swMap.setAttribute('width', '68');
                swMap.setAttribute('height', '56');
                swMap.setAttribute('href', domeUrl);
                document.documentElement.classList.add('has-switch-liquid-lens');
            }
        }

        const MAX_TRAVEL_REST = 24;
        const MAX_TRAVEL_ACTIVE = 18;
        let drag = null;
        let suppressNextClick = false;
        let settleTimer = null;

        const syncCheckedVisual = () => {
            const on = !!checkbox.checked;
            checkbox.setAttribute('aria-checked', on ? 'true' : 'false');
            track.classList.toggle('is-checked', on);
            thumb.style.removeProperty('--sw-drag-x');
            if (fill) fill.style.removeProperty('opacity');
        };

        syncCheckedVisual();
        checkbox.addEventListener('change', () => {
            syncCheckedVisual();
            // Micro-squash elástico de gota líquida ao pousar
            if (!isReducedMotionLens()) {
                track.classList.add('is-lens-settling');
                clearTimeout(settleTimer);
                settleTimer = setTimeout(() => track.classList.remove('is-lens-settling'), 260);
            }
        });

        // Arrasto tátil e inflação da lente Liquid Glass (estilo Apple iOS 26)
        track.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const rect = track.getBoundingClientRect();
            const startOn = !!checkbox.checked;
            drag = {
                pointerId: e.pointerId,
                startX: e.clientX,
                rect,
                startOn,
                baseX: startOn ? MAX_TRAVEL_ACTIVE : 0,
                moved: false,
                curP: startOn ? 1 : 0
            };
            track.classList.add('is-lens-active');
            try { track.setPointerCapture(e.pointerId); } catch (_) {}
        });

        track.addEventListener('pointermove', (e) => {
            const r = track.getBoundingClientRect();
            if (r.width > 0) {
                const rx = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
                track.style.setProperty('--sw-mx', `${rx.toFixed(1)}%`);
            }
            if (!drag || e.pointerId !== drag.pointerId) return;
            const dx = e.clientX - drag.startX;
            if (Math.abs(dx) > 4) drag.moved = true;
            if (!drag.moved) return;

            const nextX = Math.max(-2, Math.min(MAX_TRAVEL_ACTIVE + 2, drag.baseX + dx));
            const p = Math.max(0, Math.min(1, nextX / MAX_TRAVEL_ACTIVE));
            drag.curP = p;
            track.classList.add('is-lens-dragging');
            thumb.style.setProperty('--sw-drag-x', `${nextX.toFixed(1)}px`);
            if (fill) fill.style.opacity = p.toFixed(3);
        });

        const endDrag = (e, cancelled) => {
            if (!drag || (e && e.pointerId !== drag.pointerId)) return;
            const d = drag;
            drag = null;
            try {
                if (track.hasPointerCapture && track.hasPointerCapture(d.pointerId)) {
                    track.releasePointerCapture(d.pointerId);
                }
            } catch (_) {}

            track.classList.remove('is-lens-active', 'is-lens-dragging');
            thumb.style.removeProperty('--sw-drag-x');
            if (fill) fill.style.removeProperty('opacity');

            if (!cancelled && d.moved) {
                suppressNextClick = true;
                setTimeout(() => { suppressNextClick = false; }, 120);
                const nextChecked = d.curP >= 0.5;
                if (checkbox.checked !== nextChecked) {
                    checkbox.checked = nextChecked;
                    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                } else {
                    syncCheckedVisual();
                }
            } else {
                syncCheckedVisual();
            }
        };

        track.addEventListener('pointerup', (e) => endDrag(e, false));
        track.addEventListener('pointercancel', (e) => endDrag(e, true));

        label.addEventListener('click', (e) => {
            if (suppressNextClick) {
                e.preventDefault();
                e.stopPropagation();
            }
        }, true);
    }

    function initLiquidLens() {
        const card = document.getElementById(CARD_ID);
        if (!card) return;

        bindSpecularTracking(card);
        bindAmbientStageLight();
        initPortalClock();

        let switchTimer = null;
        let opticsTimer = null;
        const hydrateOptics = () => {
            clearTimeout(opticsTimer);
            opticsTimer = null;
            updateOptics(card);
        };
        const hydrateSwitch = () => {
            clearTimeout(switchTimer);
            switchTimer = null;
            initLiquidGlassSwitch();
        };

        const splashPlaying =
            document.documentElement.getAttribute('data-boot') === 'loading' ||
            document.documentElement.dataset.splashOpen === 'true';

        if (splashPlaying) {
            // Pré-hidrata o mapa SDF da lente ENQUANTO o card ainda está invisível (opacity: 0) sob a Splash:
            // assim o card já surge com a refração pronta desde o 1º quadro visível, sem estalo seco no comprimido!
            opticsTimer = setTimeout(hydrateOptics, 280);
            switchTimer = setTimeout(hydrateSwitch, 420);
        } else {
            initLiquidGlassSwitch();
            updateOptics(card);
        }

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(() => {
                if (opticsTimer || isLoginHidden()) return;
                scheduleUpdate(card);
            });
            ro.observe(card);
        } else {
            window.addEventListener('resize', () => {
                if (!isLoginHidden()) scheduleUpdate(card);
            }, { passive: true });
        }

        const mo = new MutationObserver(() => {
            if (typeof window.__prescriptSyncPortalClock === 'function') window.__prescriptSyncPortalClock();
            if (isLoginHidden()) return;
            if (card.getAttribute('data-morphing') === 'true') return;
            const bootReady = document.documentElement.getAttribute('data-boot') === 'ready';
            const flying = document.documentElement.dataset.magicMove === 'flying';
            if (bootReady && !flying) {
                if (switchTimer) hydrateSwitch();
                if (opticsTimer) hydrateOptics();
                else scheduleUpdate(card);
            } else if (!opticsTimer && !flying) {
                scheduleUpdate(card);
            }
        });
        mo.observe(card, { attributes: true, attributeFilter: ['data-state', 'data-morphing', 'class'] });
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-boot', 'data-screen', 'data-magic-move'] });
        if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        window.addEventListener('prescript-lens-settle', () => {
            if (!isLoginHidden()) scheduleUpdate(card);
        });
        window.PrescriptGraphics?.onChange?.((_tier, _mode, lowSpec) => {
            if (lowSpec) {
                // T09.8: remove imediatamente filtros ópticos e classes de lente no login ao ativar Modo PC Fraco
                document.documentElement.classList.remove('has-liquid-lens', 'has-switch-liquid-lens');
                card.removeAttribute('data-lens-ready');
                const lensMap = document.getElementById(FE_IMAGE_ID);
                const lensMapLite = document.getElementById('liquid-lens-map-img-lite');
                if (lensMap) lensMap.removeAttribute('href');
                if (lensMapLite) lensMapLite.removeAttribute('href');
                lastKey = '';
                applyFrostVisuals(0);
            } else if (!isLoginHidden()) {
                lastKey = '';
                const swMap = document.getElementById('liquid-switch-lens-map');
                if (swMap && !swMap.getAttribute('href')) {
                    const domeUrl = buildSwitchDomeMap(34, 28);
                    if (domeUrl) {
                        swMap.setAttribute('width', '68');
                        swMap.setAttribute('height', '56');
                        swMap.setAttribute('href', domeUrl);
                    }
                }
                document.documentElement.classList.add('has-switch-liquid-lens');
                scheduleUpdate(card);
            }
        });

        window.PrescriptLiquidLens = {
            refresh: () => {
                lastKey = '';
                updateOptics(card);
            },
            refreshSilently: () => {
                lastKey = '';
                card.__allowSilentOpticsUpdate = true;
                try { updateOptics(card); } finally { card.__allowSilentOpticsUpdate = false; }
            },
            morphFrostIn: (durationMs = 220) => {
                // Curva senoidal orgânica (0 -> 1) para embaçamento líquido progressivo
                animateFrostTo(1, durationMs, (t) => 0.5 - 0.5 * Math.cos(Math.PI * t));
            },
            morphFrostOut: (durationMs = 520) => {
                // Curva senoidal suave (1 -> 0) com passagem perceptualmente uniforme na faixa crítica de nitidez
                animateFrostTo(0, durationMs, (t) => 0.5 - 0.5 * Math.cos(Math.PI * t));
            },
            setFrostImmediate: (val = 0) => {
                animateFrostTo(val, 0);
            },
            getFrostAmount: () => frostAmount,
            setOptics: ({ refraction, chromatic, bezel } = {}) => {
                if (typeof refraction === 'number') currentRefraction = refraction;
                if (typeof chromatic === 'number') currentChromatic = chromatic;
                if (typeof bezel === 'number') currentBezel = bezel;
                lastKey = '';
                updateOptics(card);
            },
            buildLensDisplacementMap
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLiquidLens, { once: true });
    } else {
        initLiquidLens();
    }
})();
