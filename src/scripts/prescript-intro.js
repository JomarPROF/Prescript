/* Prescript • Motor Cinematográfico de Abertura Caligráfica + Transição FLIP 4 Fases (60fps GPU) */
(function () {
    'use strict';

    // Proteção idempotente contra dupla inicialização
    if (window.__prescriptIntroMounted) return;
    window.__prescriptIntroMounted = true;

    const root = document.documentElement;
    const byId = id => document.getElementById(id);
    const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
    const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
    const easeOutExpo = u => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u));
    const easeOutCubic = u => 1 - Math.pow(1 - clamp(u), 3);
    const easeInOutCubic = u => {
        const t = clamp(u);
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    };
    const mix = (a, b, u) => a + (b - a) * u;
    const wrapAngleRad = a => {
        let d = (a + Math.PI) % (Math.PI * 2);
        if (d < 0) d += Math.PI * 2;
        return d - Math.PI;
    };

    // =========================================================================
    // CONFIGURAÇÃO CENTRALIZADA (Cronograma de referência ~3,10 s + Modos)
    // =========================================================================
    const CONFIG = Object.freeze({
        timeline: Object.freeze({
            ambientStart: 0,
            arriveEnd: 100,
            pStart: 100,
            pEnd: 420,            // Construção do P: 100–420 ms
            x1Start: 428,
            x1End: 504,
            x2Start: 516,
            x2End: 590,           // Construção do X: 420–590 ms
            diveStart: 590,
            sigStart: 740,        // Deslocamento da caneta: 590–740 ms
            sigEnd: 1650,         // Assinatura Prescript: 740–1650 ms
            arcFlyStart: 1650,    // Retorno aéreo em Bézier: 1650–1860 ms (210 ms)
            arcDrawStart: 1860,   // Finalização do arco azul: 1860–2100 ms (240 ms)
            arcEnd: 2100,
            gleamStart: 2100,     // Reflexo de acabamento (P + arco azul): 2100–2300 ms
            gleamEnd: 2300,
            holdEnd: 2500,        // Contemplação da marca (200 ms reais de estabilidade)
            anticipateMs: 65,     // Micro-antecipação sutil (2500–2565 ms)
            flightMs: 410,        // Transformação FLIP para o login (2565–2975 ms)
            returnFlightMs: 360,  // Transição suave no modo retorno
            revealTailMs: 215,    // Fechamento da cascata dos controles (~2975–3150 ms)
            exitFadeMs: 480,
            refreshFadeMs: 320,
            skipFadeMs: 140,      // Resposta visual < 200 ms ao pular
            reducedFadeMs: 155,
            appFadeMs: 260,
            parallaxSettleMs: 2750,
            parallaxSkipMs: 240
        }),
        adaptive: Object.freeze({
            alwaysPlayFull: true, // Sempre executa a abertura animada completa em cada acesso/F5
            dayStorageKey: 'prescript_intro_day_v3',
            returnHoldMs: 340,    // Total retorno (quando acionado explicitamente)
            refreshHoldMs: 175,   // Total F5 compacto (quando acionado explicitamente)
            reducedHoldMs: 165,   // Total reduzido: ~165 + 155 = ~320 ms
            maxSlowWaitMs: 4200,  // Espera máxima se recursos externos demorarem
            failsafeMarginMs: 1800
        }),
        spring: Object.freeze({
            // Mola quase criticamente amortecida (zeta ≈ 0.975): desaceleração sedosa, 0 overshoot artificial
            stiffness: 295,
            damping: 33.5,
            mass: 0.9,
            samples: 34
        }),
        clearance: Object.freeze({
            minEyebrowProgress: 0.56,
            minSubtitleProgress: 0.64,
            minControlsProgress: 0.72,
            marginPx: 3
        }),
        inkUnits: 1480,
        skipClickGuardMs: 320
    });

    const STATES = Object.freeze({
        INITIALIZING: 'INITIALIZING',
        DRAWING: 'DRAWING',
        SIGNING: 'SIGNING',
        SETTLING: 'SETTLING',
        ANTICIPATING: 'ANTICIPATING',
        TRANSITIONING: 'TRANSITIONING',
        COMPLETED: 'COMPLETED',
        INTERRUPTED: 'INTERRUPTED'
    });

    let active = null;
    let currentState = STATES.INITIALIZING;
    let template = null;
    let inkStrokes = null;
    let parallaxTimer = null;
    let skipGuardCleanup = null;

    // Pausa animações ambientais quando a aba fica oculta (economia de bateria/GPU)
    const syncVisibilityAttr = () => {
        root.dataset.pageHidden = document.hidden ? 'true' : 'false';
    };
    syncVisibilityAttr();
    document.addEventListener('visibilitychange', syncVisibilityAttr);

    // =========================================================================
    // UTILITÁRIOS SEGUROS DE ARMAZENAMENTO E MODO ADAPTATIVO (Seção 14)
    // =========================================================================
    function getLocalDateKey() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function safeStorageGet(key) {
        try {
            return window.localStorage ? window.localStorage.getItem(key) : null;
        } catch {
            return null;
        }
    }

    function safeStorageSet(key, val) {
        try {
            if (window.localStorage) window.localStorage.setItem(key, val);
            return true;
        } catch {
            return false;
        }
    }

    function isPageReload() {
        try {
            const entries = performance.getEntriesByType?.('navigation');
            if (entries && entries.length && entries[0].type) {
                return entries[0].type === 'reload';
            }
            if (performance.navigation && typeof performance.navigation.type === 'number') {
                return performance.navigation.type === 1;
            }
        } catch {}
        return false;
    }

    function isAuthenticatedDestination() {
        if (root.dataset.screen === 'app') return true;
        return !!(document.body?.classList.contains('logged-in') && window.App?.currentProfile);
    }

    function resolvePresentationMode(options, reducedMatches) {
        const allowed = new Set(['full', 'return', 'refresh', 'reduced']);
        if (options.mode && allowed.has(options.mode)) return options.mode;
        if (reducedMatches) return 'reduced';
        if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return 'return';
        if (options.replay) return 'full';

        // Suporte a ?intro=full|return|refresh|reduced para inspeção e QA
        try {
            const forced = new URLSearchParams(window.location.search).get('intro');
            if (forced && allowed.has(forced)) {
                if (forced === 'full') safeStorageSet(CONFIG.adaptive.dayStorageKey, getLocalDateKey());
                return forced;
            }
        } catch {}

        if (CONFIG.adaptive.alwaysPlayFull) {
            try { window.localStorage?.removeItem(CONFIG.adaptive.dayStorageKey); } catch {}
            return 'full';
        }

        const today = getLocalDateKey();
        const lastPlayedDay = safeStorageGet(CONFIG.adaptive.dayStorageKey);
        const reload = isPageReload();

        if (lastPlayedDay === today) {
            return reload ? 'refresh' : 'return';
        }

        // Primeira abertura do dia (ou armazenamento indisponível): registra marcador sem apagá-lo
        safeStorageSet(CONFIG.adaptive.dayStorageKey, today);
        return reload && lastPlayedDay !== null ? 'refresh' : 'full';
    }

    // =========================================================================
    // FÍSICA DE MOLA ANALÍTICA & PERFIL DE CURVATURA DA CANETA
    // =========================================================================
    function sampleSpringValues(steps, durationMs, stiffness, damping, mass) {
        const w0 = Math.sqrt(stiffness / mass);
        const zeta = damping / (2 * Math.sqrt(stiffness * mass));
        const durSec = durationMs / 1000;
        const vals = new Array(steps + 1);
        for (let i = 0; i <= steps; i++) {
            const t = (i / steps) * durSec;
            let p;
            if (i === 0) p = 0;
            else if (i === steps) p = 1;
            else if (zeta < 1) {
                const wd = w0 * Math.sqrt(1 - zeta * zeta);
                p = 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
            } else {
                p = 1 - Math.exp(-w0 * t) * (1 + w0 * t);
            }
            vals[i] = p;
        }
        return vals;
    }

    // Mapeia tempo normalizado u -> fração de comprimento s, desacelerando em curvas fechadas
    // e acelerando em trechos abertos (cinemática orgânica de escrita manual — Seções 4 e 5).
    function buildCurvatureLUTFromAngles(angles, curveWeight = 2.4, edgeSoftness = 0.34) {
        const n = angles.length - 1;
        if (n <= 1) return { lut: [0, 1], speeds: [1, 1] };
        const speeds = new Array(n + 1);
        const cumTime = new Array(n + 1);
        cumTime[0] = 0;

        for (let i = 0; i <= n; i++) {
            const u = i / n;
            const prevA = angles[Math.max(0, i - 1)];
            const nextA = angles[Math.min(n, i + 1)];
            const dTheta = Math.abs(wrapAngleRad(nextA - prevA));
            const curvatureSlow = 1 / (1 + curveWeight * dTheta);
            const gestureEnv = (1 - edgeSoftness) + edgeSoftness * Math.sin(Math.PI * clamp(u));
            const spd = Math.max(0.24, curvatureSlow * gestureEnv);
            speeds[i] = spd;
            if (i > 0) {
                const avgSpd = 0.5 * (speeds[i - 1] + spd);
                cumTime[i] = cumTime[i - 1] + (1 / avgSpd);
            }
        }
        const total = cumTime[n] || 1;
        for (let i = 0; i <= n; i++) cumTime[i] /= total;
        cumTime[n] = 1;
        return { lut: cumTime, speeds };
    }

    function lookupCurvatureTime(lut, speeds, u) {
        const t = clamp(u);
        if (t <= 0) return { s: 0, speed: speeds[0] || 1 };
        if (t >= 1) return { s: 1, speed: speeds[speeds.length - 1] || 1 };
        let lo = 0;
        let hi = lut.length - 1;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (lut[mid] <= t) lo = mid;
            else hi = mid;
        }
        const span = Math.max(1e-6, lut[hi] - lut[lo]);
        const frac = (t - lut[lo]) / span;
        const n = lut.length - 1;
        return {
            s: (lo + frac) / n,
            speed: mix(speeds[lo], speeds[hi], frac)
        };
    }

    // =========================================================================
    // MOTOR ANALÍTICO PURO DE CURVAS BÉZIER (ZERO DOM getPointAtLength -> 500x MAIS RÁPIDO)
    // =========================================================================
    function compileAnalyticPath(d, subsPerSeg = 20) {
        const tokens = (d || '').match(/[MLQC]|-?\d*\.?\d+/g) || [];
        const ptsX = [];
        const ptsY = [];
        const cumLen = [];
        let cx = 0, cy = 0, cmd = '', i = 0;

        const pushPt = (x, y) => {
            const len = ptsX.length;
            if (!len) {
                ptsX.push(x); ptsY.push(y); cumLen.push(0);
            } else {
                const dist = Math.hypot(x - ptsX[len - 1], y - ptsY[len - 1]);
                if (dist > 1e-4) {
                    ptsX.push(x); ptsY.push(y); cumLen.push(cumLen[len - 1] + dist);
                }
            }
        };

        while (i < tokens.length) {
            const tk = tokens[i];
            if (tk === 'M' || tk === 'L' || tk === 'Q' || tk === 'C') {
                cmd = tk; i++; continue;
            }
            if (cmd === 'M') {
                cx = parseFloat(tokens[i++]);
                cy = parseFloat(tokens[i++]);
                pushPt(cx, cy);
                cmd = 'L';
            } else if (cmd === 'L') {
                const x1 = parseFloat(tokens[i++]);
                const y1 = parseFloat(tokens[i++]);
                const steps = Math.max(2, Math.ceil(Math.hypot(x1 - cx, y1 - cy) / 14));
                for (let k = 1; k <= steps; k++) {
                    const t = k / steps;
                    pushPt(cx + (x1 - cx) * t, cy + (y1 - cy) * t);
                }
                cx = x1; cy = y1;
            } else if (cmd === 'Q') {
                const qx = parseFloat(tokens[i++]);
                const qy = parseFloat(tokens[i++]);
                const x2 = parseFloat(tokens[i++]);
                const y2 = parseFloat(tokens[i++]);
                for (let k = 1; k <= subsPerSeg; k++) {
                    const t = k / subsPerSeg;
                    const inv = 1 - t;
                    pushPt(
                        inv * inv * cx + 2 * inv * t * qx + t * t * x2,
                        inv * inv * cy + 2 * inv * t * qy + t * t * y2
                    );
                }
                cx = x2; cy = y2;
            } else if (cmd === 'C') {
                const x1 = parseFloat(tokens[i++]);
                const y1 = parseFloat(tokens[i++]);
                const x2 = parseFloat(tokens[i++]);
                const y2 = parseFloat(tokens[i++]);
                const x3 = parseFloat(tokens[i++]);
                const y3 = parseFloat(tokens[i++]);
                for (let k = 1; k <= subsPerSeg; k++) {
                    const t = k / subsPerSeg;
                    const inv = 1 - t;
                    const inv2 = inv * inv;
                    const t2 = t * t;
                    pushPt(
                        inv2 * inv * cx + 3 * inv2 * t * x1 + 3 * inv * t2 * x2 + t2 * t * x3,
                        inv2 * inv * cy + 3 * inv2 * t * y1 + 3 * inv * t2 * y2 + t2 * t * y3
                    );
                }
                cx = x3; cy = y3;
            } else {
                i++;
            }
        }
        const totalLength = cumLen.length ? cumLen[cumLen.length - 1] : 0;
        return { ptsX, ptsY, cumLen, totalLength };
    }

    function evalAnalyticPoint(compiled, targetDist) {
        const { ptsX, ptsY, cumLen, totalLength } = compiled;
        const last = cumLen.length - 1;
        if (last <= 0 || totalLength <= 0) return { x: ptsX[0] || 0, y: ptsY[0] || 0 };
        const d = clamp(targetDist, 0, totalLength);
        if (d <= 0) return { x: ptsX[0], y: ptsY[0] };
        if (d >= totalLength) return { x: ptsX[last], y: ptsY[last] };
        let lo = 0, hi = last;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (cumLen[mid] <= d) lo = mid;
            else hi = mid;
        }
        const span = Math.max(1e-6, cumLen[hi] - cumLen[lo]);
        const frac = (d - cumLen[lo]) / span;
        return {
            x: ptsX[lo] + (ptsX[hi] - ptsX[lo]) * frac,
            y: ptsY[lo] + (ptsY[hi] - ptsY[lo]) * frac
        };
    }

    function sampleAnalyticPath(compiled, s) {
        const totalLen = compiled.totalLength;
        const dist = clamp(s) * totalLen;
        const p = evalAnalyticPoint(compiled, dist);
        const delta = Math.max(1.5, totalLen * 0.008);
        const pPrev = evalAnalyticPoint(compiled, dist - delta);
        const pNext = evalAnalyticPoint(compiled, dist + delta);
        const vx = pNext.x - pPrev.x;
        const vy = pNext.y - pPrev.y;
        const norm = Math.hypot(vx, vy) || 1;
        const angleRad = Math.atan2(vy, vx);
        return { x: p.x, y: p.y, vx: vx / norm, vy: vy / norm, angleDeg: (angleRad * 180) / Math.PI };
    }

    function sampleAnalyticUniform(compiled, count) {
        const { ptsX, ptsY, cumLen, totalLength } = compiled;
        const last = cumLen.length - 1;
        const raw = new Array(count + 1);
        if (last <= 0 || totalLength <= 0) {
            for (let i = 0; i <= count; i++) raw[i] = { x: ptsX[0] || 0, y: ptsY[0] || 0 };
            return raw;
        }
        let seg = 0;
        for (let i = 0; i <= count; i++) {
            const target = (i / count) * totalLength;
            while (seg < last - 1 && cumLen[seg + 1] < target) seg++;
            const span = Math.max(1e-6, cumLen[seg + 1] - cumLen[seg]);
            const frac = clamp((target - cumLen[seg]) / span);
            raw[i] = {
                x: ptsX[seg] + (ptsX[seg + 1] - ptsX[seg]) * frac,
                y: ptsY[seg] + (ptsY[seg + 1] - ptsY[seg]) * frac
            };
        }
        return raw;
    }

    function buildPathCurvatureProfile(compiled, curveWeight = 2.4, samples = 64, edgeSoftness = 0.36) {
        const angles = new Array(samples + 1);
        for (let i = 0; i <= samples; i++) {
            const pt = sampleAnalyticPath(compiled, i / samples);
            angles[i] = (pt.angleDeg * Math.PI) / 180;
        }
        return buildCurvatureLUTFromAngles(angles, curveWeight, edgeSoftness);
    }

    // =========================================================================
    // CONTROLE DE ENTRADA DO CENÁRIO 3D PARALLAX
    // =========================================================================
    function triggerParallaxEntrance(isCompact, startTimer = true, isReplay = false) {
        clearTimeout(parallaxTimer);
        if (isCompact) {
            root.dataset.parallaxIntro = 'done';
            return;
        }
        if (isReplay) {
            root.dataset.parallaxIntro = 'pending';
            const stage3d = byId('prescript-parallax-stage');
            if (stage3d) void stage3d.offsetWidth;
        }
        root.dataset.parallaxIntro = 'active';
        if (startTimer) scheduleParallaxDone();
    }

    function scheduleParallaxDone() {
        clearTimeout(parallaxTimer);
        parallaxTimer = setTimeout(() => {
            if (root.dataset.parallaxIntro === 'active') {
                root.dataset.parallaxIntro = 'done';
            }
        }, CONFIG.timeline.parallaxSettleMs);
    }

    function settleParallaxOnSkip() {
        if (root.dataset.parallaxIntro !== 'active') return;
        clearTimeout(parallaxTimer);
        root.dataset.parallaxIntro = 'skip-settle';
        parallaxTimer = setTimeout(() => {
            if (root.dataset.parallaxIntro === 'skip-settle') {
                root.dataset.parallaxIntro = 'done';
            }
        }, CONFIG.timeline.parallaxSkipMs);
    }

    function decodeSplashAssets(stageEl, onBrokenImage) {
        const imgs = Array.from(stageEl.querySelectorAll('img'));
        const svgImgs = Array.from(stageEl.querySelectorAll('image')).map((el) => {
            const href = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
            if (!href) return null;
            const i = new Image();
            i.src = href;
            return i;
        }).filter(Boolean);

        const all = [...imgs, ...svgImgs];
        return Promise.all(all.map((img) => {
            if (onBrokenImage) {
                img.addEventListener('error', onBrokenImage, { once: true });
            }
            if (img.decode) return img.decode().catch(() => {});
            if (img.complete) return Promise.resolve();
            return new Promise((res) => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
            });
        }));
    }

    // =========================================================================
    // ATMOSFERA ÓPTICA MODERADA EM CANVAS (Seções 5, 8 e 18)
    // =========================================================================
    function createWaves(canvas, mark) {
        if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) {
            return { draw() {}, resize() {} };
        }
        const ctx = canvas?.getContext('2d');
        if (!ctx) return { draw() {}, resize() {} };

        const GRID_STEP = 48;
        const NODE_RADIUS = 176;
        // Quantidade adaptativa por viewport (Seção 12: Desktop 18, Tablet 11, Mobile 6)
        const getAdaptiveDustCount = (w, lvl) => {
            if (w < 640) return Math.min(6, lvl ? 6 : 4);
            if (w < 1100) return Math.min(12, lvl ? 11 : 8);
            return lvl >= 2 ? 18 : (lvl === 1 ? 14 : 10);
        };
        const levels = [
            { ratio: 1 },
            { ratio: 1.5 },
            { ratio: 1.75 }
        ];
        const lowTier = !!(window.PrescriptGraphics && window.PrescriptGraphics.isLowTier());
        let level = (lowTier || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)) ? 0 : 2;
        let width = 1, height = 1, cx = 0, cy = 0, size = 160, ratio = 1, dustCount = 18;
        let last = 0, slow = 0;

        // Sementes determinísticas em múltiplas profundidades (z) sem competir com a assinatura
        const motes = Array.from({ length: 20 }, (_, i) => ({
            x: ((i * 0.6180339887) % 1),
            y: (((i * 0.3819660113) + 0.14) % 1),
            z: (i % 5) / 4,
            phase: i * 1.17
        }));
        const flecks = [];

        const glow = document.createElement('canvas');
        glow.width = glow.height = 64;
        const light = glow.getContext('2d');
        const halo = light.createRadialGradient(32, 32, 0, 32, 32, 32);
        halo.addColorStop(0, '#f4f7ff');
        halo.addColorStop(0.14, 'rgba(124, 200, 255, 0.72)');
        halo.addColorStop(0.38, 'rgba(0, 184, 230, 0.26)');
        halo.addColorStop(1, 'rgba(0, 184, 230, 0)');
        light.fillStyle = halo;
        light.fillRect(0, 0, 64, 64);

        function resize() {
            width = Math.max(1, canvas.clientWidth);
            height = Math.max(1, canvas.clientHeight);
            size = mark?.offsetWidth || 160;
            dustCount = getAdaptiveDustCount(width, level);
            const center = mark?.parentElement?.getBoundingClientRect();
            cx = center ? center.left + center.width / 2 : width / 2;
            cy = center ? center.top + size / 2 : height * 0.44;
            ratio = Math.min(
                window.devicePixelRatio || 1,
                levels[level].ratio,
                Math.sqrt(3600000 / Math.max(1, width * height))
            );
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            flecks.length = 0;
        }
        resize();

        function point(x, y, radius, opacity) {
            const a = clamp(opacity);
            if (a <= 0.005) return;
            ctx.globalAlpha = a;
            ctx.drawImage(glow, x - radius, y - radius, 2 * radius, 2 * radius);
        }

        function drawMeshNodes(fx, fy, intensity) {
            if (intensity <= 0.02) return;
            const offset = 16;
            const minX = Math.max(0, Math.floor((fx - NODE_RADIUS - offset) / GRID_STEP) * GRID_STEP + offset);
            const maxX = Math.min(width, Math.ceil((fx + NODE_RADIUS - offset) / GRID_STEP) * GRID_STEP + offset);
            const minY = Math.max(0, Math.floor((fy - NODE_RADIUS - offset) / GRID_STEP) * GRID_STEP + offset);
            const maxY = Math.min(height, Math.ceil((fy + NODE_RADIUS - offset) / GRID_STEP) * GRID_STEP + offset);

            ctx.save();
            ctx.lineCap = 'round';
            for (let gx = minX; gx <= maxX; gx += GRID_STEP) {
                for (let gy = minY; gy <= maxY; gy += GRID_STEP) {
                    const dist = Math.hypot(gx - fx, gy - fy);
                    if (dist > NODE_RADIUS) continue;
                    const falloff = (1 - dist / NODE_RADIUS) ** 2;
                    const alpha = falloff * intensity * 0.42;
                    if (alpha < 0.018) continue;
                    const arm = 2.4 + falloff * 2.1;
                    ctx.strokeStyle = `rgba(174, 214, 255, ${alpha.toFixed(3)})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(gx - arm, gy);
                    ctx.lineTo(gx + arm, gy);
                    ctx.moveTo(gx, gy - arm);
                    ctx.lineTo(gx, gy + arm);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        function draw(ms, tip) {
            const dt = last ? ms - last : 16;
            last = ms;
            slow = dt > 24 ? slow + 1 : Math.max(0, slow - 1);
            if (level && slow >= 6) {
                level--;
                slow = 0;
                resize();
            }
            const time = ms * 0.001;
            ctx.clearRect(0, 0, width, height);
            ctx.globalCompositeOperation = 'lighter';

            // Poeira atmosférica microscópica (0.45–1.6px, baixa opacidade, zona central limpa — Seção 12)
            for (let i = 0; i < dustCount; i++) {
                const p = motes[i];
                const driftX = (3 + p.z * 6) * Math.sin(time * (0.24 + p.z * 0.18) + p.phase);
                const x = p.x * width + driftX;
                const y = (p.y * height - time * (0.9 + p.z * 2.8) + height * 4) % height;
                if (Math.abs(x - cx) < size * 1.18 && Math.abs(y - cy) < size * 1.25) continue;
                const radius = 0.45 + (p.z ** 1.7) * 1.15;
                const opacity = (0.040 + p.z * 0.034) + 0.020 * Math.sin(p.phase + time * 1.05);
                point(x, y, radius, opacity);
            }

            if (tip) {
                const x = tip.screen ? tip.x : cx + (tip.x / 1024 - 0.5) * size;
                const y = tip.screen ? tip.y : cy + (tip.y / 1024 - 0.5) * size;
                const meshPower = tip.airborne ? 0.28 : (tip.intensity ?? 0.72);
                drawMeshNodes(x, y, meshPower);
                const haloR = tip.screen ? (tip.radius || 24) : (tip.radius || size * 0.21);
                const haloA = tip.alpha ?? (tip.airborne ? 0.12 : 0.28);
                point(x, y, haloR, haloA);

                // Micro-faíscas sutis SOMENTE durante contato real com a superfície (zero durante voo aéreo)
                if (!tip.airborne && (!flecks.length || ms - flecks[flecks.length - 1].born > (level ? 44 : 84))) {
                    const angle = (tip.angleDeg || 0) * Math.PI / 180 + (Math.random() - 0.5) * 1.1;
                    flecks.push({
                        x, y, born: ms,
                        vx: -Math.cos(angle),
                        vy: -Math.sin(angle),
                        scale: tip.screen ? 0.56 : 0.76
                    });
                }
            } else {
                const calm = smooth(clamp(ms / 520)) * 0.30;
                drawMeshNodes(cx, cy + size * 0.12, calm);
            }

            while (flecks.length && ms - flecks[0].born > 210) flecks.shift();
            for (const p of flecks) {
                const age = (ms - p.born) / 210;
                const distance = size * 0.105 * p.scale * age * (2 - age);
                point(
                    p.x + distance * p.vx,
                    p.y + distance * p.vy,
                    (3.4 - age * 2.1) * p.scale,
                    (1 - age) * 0.46
                );
            }
            ctx.globalAlpha = 1;
        }
        return { draw, resize };
    }

    // =========================================================================
    // TRAJETÓRIAS CALIGRÁFICAS OFICIAIS DA ASSINATURA "Prescript"
    // =========================================================================
    const lettering = [
        [0, 96, 10.2, 'M100 33 C89 46 63 95 41 127'],
        [114, 156, 7.9, 'M17 78 C-6 52 75 9 119 18 C174 29 122 92 66 80 C57 78 57 72 70 69'],
        // r, e, s
        [294, 304, 7.7, 'M78 106 C94 98 121 73 123 63 C124 54 110 69 117 73 C122 76 132 70 137 68 C127 82 115 103 128 103 C137 103 148 92 155 88 C185 76 183 55 164 68 C147 79 136 111 161 103 C180 97 201 76 211 60 C205 73 218 91 198 101 C185 107 177 100 187 94 C203 106 223 93 236 81'],
        // c aberto, r, i
        [598, 270, 7.6, 'M236 81 C248 68 263 59 258 72 C256 78 264 65 254 65 C232 65 213 113 245 102 C262 96 289 73 291 61 C292 54 277 68 284 72 C289 75 301 69 305 67 C296 81 281 106 296 102 C310 98 327 78 337 65 C327 81 312 107 330 101 C342 96 359 77 370 65'],
        // p descendente, t e arremate
        [868, 278, 7.9, 'M370 65 C360 85 330 144 318 148 C306 152 353 86 377 70 C409 48 387 99 363 101 C358 101 357 98 363 96 C390 105 432 54 446 29 C438 40 392 105 413 101 C431 98 451 75 486 68'],
        // Corte do t
        [1158, 74, 5.9, 'M399 63 Q434 56 473 56'],
        // Pingo do i
        [1250, 44, 8.7, 'M350 44 L347 49'],
        // Sublinhado fluido em ciano — termina exatamente em 1480 (= sigEnd) com overlapping action orgânico
        [1215, 265, 4.2, 'M56 138 C130 119 254 113 326 116']
    ];

    function prepareInk([start, duration, weight, d], index) {
        const compiled = compileAnalyticPath(d, 20);
        const length = compiled.totalLength;
        // Alta densidade de amostragem vetorial para curvas perfeitamente suaves em Retina/4K (Seção 16)
        const count = Math.max(10, Math.ceil(length / 1.9));
        const raw = sampleAnalyticUniform(compiled, count);
        const left = new Array(count + 1);
        const right = new Array(count + 1);
        const centers = new Array(count + 1);
        const angles = new Array(count + 1);

        for (let i = 0; i <= count; i++) {
            const u = i / count;
            const p = raw[i];
            const pPrev = raw[i > 0 ? i - 1 : 0];
            const pNext = raw[i < count ? i + 1 : count];
            const vxRaw = pNext.x - pPrev.x;
            const vyRaw = pNext.y - pPrev.y;
            const norm = Math.hypot(vxRaw, vyRaw) || 1;
            const vx = vxRaw / norm;
            const vy = vyRaw / norm;
            const angle = Math.atan2(vyRaw, vxRaw);
            angles[i] = angle;
            const angleDeg = (angle * 180) / Math.PI;
            const down = Math.max(0, Math.sin(angle - 0.25));
            const taper = Math.min(1, u * 10, (1 - u) * 12);
            const pressure = index === 7 ? 4 * u * (1 - u) :
                index === 6 ? 1 : index === 5 ? Math.sin(Math.PI * u) :
                (0.33 + 0.67 * down ** 1.5) * ((index < 2 || (index === 4 && u > 0.9)) ? taper : 1);
            const radius = weight * pressure * 0.5;
            const dx = Math.sin(angle) * radius;
            const dy = Math.cos(angle) * radius;
            left[i] = (p.x - dx).toFixed(1) + ',' + (p.y + dy).toFixed(1);
            right[count - i] = (p.x + dx).toFixed(1) + ',' + (p.y - dy).toFixed(1);
            centers[i] = { x: p.x, y: p.y, vx, vy, angleDeg, pressure };
        }

        // Perfil de velocidade dependente da curvatura (desacelera em curvas fechadas, acelera nos arcos longos)
        const curveWeight = index === 7 ? 1.2 : (index >= 5 ? 0.6 : 2.15);
        const edgeSoft = index === 7 ? 0.42 : (index === 0 || index === 1 ? 0.36 : 0.22);
        const profile = buildCurvatureLUTFromAngles(angles, curveWeight, edgeSoft);

        const leftPrefix = new Array(count + 1);
        const rightSuffix = new Array(count + 1);
        leftPrefix[0] = 'M' + left[0];
        for (let i = 1; i <= count; i++) leftPrefix[i] = leftPrefix[i - 1] + ' ' + left[i];
        rightSuffix[count] = right[count];
        for (let i = count - 1; i >= 0; i--) rightSuffix[i] = right[i] + ' ' + rightSuffix[i + 1];

        function contour(n) {
            return leftPrefix[n] + ' ' + rightSuffix[count - n] + 'Z';
        }
        return {
            start, duration, count, contour, centers,
            lut: profile.lut,
            speeds: profile.speeds,
            from: centers[0],
            to: centers[count],
            full: contour(count)
        };
    }

    let inkWarmStarted = false;
    function ensureInkStrokes() {
        if (!inkStrokes) inkStrokes = new Array(lettering.length);
        for (let i = 0; i < lettering.length; i++) {
            if (!inkStrokes[i]) inkStrokes[i] = prepareInk(lettering[i], i);
        }
        return inkStrokes;
    }

    function warmInkStrokesIncremental() {
        if (inkWarmStarted) return;
        inkWarmStarted = true;
        // Com o motor analítico puro (< 2 ms total), pré-aquece silenciosamente em 1 bloco após o P concluir
        setTimeout(() => {
            ensureInkStrokes();
            prepareLoginTitle();
        }, 430);
    }

    function placeInk(container, complete) {
        if (!container) return;
        const list = ensureInkStrokes();
        container.replaceChildren(...list.map(stroke => {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            if (complete) path.setAttribute('d', stroke.full);
            return path;
        }));
    }

    function prepareLoginTitle() {
        const title = byId('ps-login-brand-title');
        if (!title || title.querySelector('.ps-script')) return;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 500 164');
        svg.setAttribute('class', 'ps-script');
        svg.setAttribute('fill', 'currentColor');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'Prescript');
        placeInk(svg, true);
        title.replaceChildren(svg);
    }

    // =========================================================================
    // MOTOR DA ASSINATURA MANUSCRITA (CURVATURA + PRESSÃO + CANETA ÚNICA)
    // =========================================================================
    function createWordmarkSignature(mark, xEnd) {
        const T = CONFIG.timeline;
        const lockup = byId('ps-brand-lockup');
        const svg = byId('ps-sig-svg');
        const nib = byId('ps-sig-nib');
        const nibHalo = nib?.querySelector('circle');
        let list = null;
        let strokes = null;
        let rect = null;
        let nibBaseScale = 0.72;
        let finishedFlags = null;
        let smoothTilt = 0;
        let origin = null;

        function computeNibScale() {
            const markBox = mark.getBoundingClientRect();
            const livePx = (158 / 1024) * (markBox.width || 172);
            const sigPx = (54 / 500) * ((rect && rect.width) || 350);
            nibBaseScale = Math.max(0.55, Math.min(1.0, livePx / Math.max(1, sigPx)));
        }

        function ensureReady() {
            if (list) return;
            list = ensureInkStrokes();
            const container = svg.querySelector('.ps-script');
            if (container && !container.children.length) placeInk(container, false);
            strokes = svg.querySelectorAll('.ps-script path');
            finishedFlags = new Array(list.length).fill(false);
            rect = svg.getBoundingClientRect();
            computeNibScale();
        }

        function setNib(x, y, tiltDeg, scale, opacity, haloOpacity = 0.52) {
            nib.style.opacity = String(clamp(opacity));
            if (nibHalo) nibHalo.setAttribute('opacity', clamp(haloOpacity).toFixed(2));
            nib.setAttribute(
                'transform',
                `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tiltDeg.toFixed(1)}) scale(${(scale * nibBaseScale).toFixed(3)})`
            );
        }

        function evalStrokeSample(st, index, u) {
            const curved = lookupCurvatureTime(st.lut, st.speeds, u);
            const s = index === 7
                ? mix(curved.s, easeOutExpo(u), 0.34)
                : (index === 0 || index === 5 ? mix(curved.s, easeOutCubic(u), 0.25) : curved.s);
            return { s: clamp(s), speed: curved.speed };
        }

        function draw(elapsed) {
            if (elapsed < T.x2End) {
                nib.style.opacity = '0';
                return null;
            }
            ensureReady();

            // 1. Deslocamento em arco contínuo da caneta (590–740 ms) do fim do X até o início do P cursivo
            if (elapsed >= T.x2End && elapsed < T.sigStart) {
                if (!origin) {
                    const box = mark.getBoundingClientRect();
                    origin = {
                        x: (box.left + box.width * xEnd.x / 1024 - rect.left) * 500 / Math.max(1, rect.width),
                        y: (box.top + box.height * xEnd.y / 1024 - rect.top) * 164 / Math.max(1, rect.height)
                    };
                }
                const u = clamp((elapsed - T.x2End) / (T.sigStart - T.x2End));
                const g = easeInOutCubic(u);
                const target = list[0].from;
                const arcSin = Math.sin(Math.PI * g);
                const x = mix(origin.x, target.x, g) - 36 * arcSin;
                const y = mix(origin.y, target.y, g) + 16 * arcSin;
                const airLift = 1 + 0.11 * arcSin;
                const airGlow = 0.50 - 0.30 * arcSin;
                smoothTilt = -14 * arcSin;
                setNib(x, y, smoothTilt, airLift, 0.90 + 0.10 * (1 - arcSin), airGlow);
                return {
                    screen: true,
                    x: rect.left + (x / 500) * rect.width,
                    y: rect.top + (y / 164) * rect.height,
                    angleDeg: smoothTilt,
                    radius: 16,
                    alpha: 0.11,
                    airborne: true
                };
            }

            // 2. Após sigEnd (1650 ms), fixa todos os traços e entrega a ponta atomicamente para o retorno aéreo
            if (elapsed >= T.sigEnd) {
                for (let i = 0; i < list.length; i++) {
                    if (!finishedFlags[i]) {
                        strokes[i].setAttribute('d', list[i].full);
                        finishedFlags[i] = true;
                    }
                }
                nib.style.opacity = '0';
                lockup.classList.add('is-signed');
                return null;
            }

            const ms = (elapsed - T.sigStart) * CONFIG.inkUnits / (T.sigEnd - T.sigStart);
            lockup.classList.add('is-revealing');

            let nibPos = null;
            let nibSpeed = 1;
            let nibStrokeIdx = -1;
            for (let i = 0; i < list.length; i++) {
                const st = list[i];
                if (ms >= st.start + st.duration) {
                    if (!finishedFlags[i]) {
                        strokes[i].setAttribute('d', st.full);
                        finishedFlags[i] = true;
                    }
                } else if (ms >= st.start) {
                    const u = clamp((ms - st.start) / st.duration);
                    const { s, speed } = evalStrokeSample(st, i, u);
                    const n = Math.min(st.count, Math.max(0, Math.round(st.count * s)));
                    strokes[i].setAttribute('d', st.contour(n));
                    // Durante overlap t/i vs sublinhado, conclui t (5) e i (6) antes de guiar o sublinhado (7)
                    if (nibStrokeIdx === -1 || (i <= 6 && nibStrokeIdx === 7)) {
                        nibStrokeIdx = i;
                        nibPos = st.centers[n];
                        nibSpeed = speed;
                    }
                }
            }

            if (nibPos) {
                const targetTilt = clamp(nibPos.vx * 11 + nibPos.vy * 6.5, -15, 15);
                smoothTilt = mix(smoothTilt, targetTilt, 0.28);
                // Luminosidade localizada proporcional ao contato/pressão da pena (moderada, sem neon)
                const contactLum = clamp(0.36 + 0.24 * (nibPos.pressure || 0.7) + 0.12 * nibSpeed, 0.28, 0.66);
                setNib(nibPos.x, nibPos.y, smoothTilt, 1, 1, contactLum);
                return {
                    screen: true,
                    x: rect.left + (nibPos.x / 500) * rect.width,
                    y: rect.top + (nibPos.y / 164) * rect.height,
                    angleDeg: nibPos.angleDeg,
                    radius: Math.min(24, rect.width * 0.064),
                    alpha: 0.22 + 0.11 * contactLum,
                    intensity: 0.66,
                    airborne: false
                };
            }

            // Levantamento sutil entre traços desconectados (luminosidade reduzida, zero faíscas)
            let prevIdx = -1, nextIdx = -1;
            for (let i = 0; i < list.length; i++) {
                if (ms >= list[i].start + list[i].duration) prevIdx = i;
                else if (ms < list[i].start && nextIdx === -1) nextIdx = i;
            }
            if (prevIdx >= 0 && nextIdx >= 0) {
                const prev = list[prevIdx];
                const next = list[nextIdx];
                const gapStart = prev.start + prev.duration;
                const lift = smooth((ms - gapStart) / Math.max(1, next.start - gapStart));
                const a = prev.to, b = next.from;
                const hop = nextIdx === 7 ? 24 : 16;
                const liftSin = Math.sin(Math.PI * lift);
                const x = mix(a.x, b.x, lift);
                const y = mix(a.y, b.y, lift) - hop * liftSin;
                smoothTilt = mix(smoothTilt, -8, 0.25);
                setNib(x, y, smoothTilt, 1 + 0.11 * liftSin, 0.88 + 0.12 * (1 - liftSin), 0.24);
                return {
                    screen: true,
                    x: rect.left + (x / 500) * rect.width,
                    y: rect.top + (y / 164) * rect.height,
                    angleDeg: smoothTilt,
                    radius: 15,
                    alpha: 0.10,
                    airborne: true
                };
            } else if (ms > list[6].start + list[6].duration) {
                // Ponte breve do pingo do 'i' (6) até a ponta viva do sublinhado (7)
                const st7 = list[7];
                const u7 = clamp((ms - st7.start) / st7.duration);
                const n7 = Math.min(st7.count, Math.max(0, Math.round(st7.count * evalStrokeSample(st7, 7, u7).s)));
                const target = st7.centers[n7];
                const bridge = smooth((ms - (list[6].start + list[6].duration)) / 38);
                const bridgeSin = Math.sin(Math.PI * bridge);
                const a = list[6].to;
                const x = mix(a.x, target.x, bridge);
                const y = mix(a.y, target.y, bridge) - 18 * bridgeSin;
                smoothTilt = mix(smoothTilt, -10, 0.3);
                setNib(x, y, smoothTilt, 1 + 0.09 * bridgeSin, 0.94, 0.28);
            }
            return null;
        }

        function getEndTipScreenPoint() {
            ensureReady();
            const r = svg.getBoundingClientRect();
            const st7 = list[list.length - 1];
            const pt = st7.to;
            return {
                x: r.left + (pt.x / 500) * r.width,
                y: r.top + (pt.y / 164) * r.height
            };
        }

        return {
            draw,
            getEndTipScreenPoint,
            resize() {
                rect = svg.getBoundingClientRect();
                computeNibScale();
                origin = null;
            }
        };
    }

    // =========================================================================
    // MOTOR DE ILUMINAÇÃO AMBIENTAL REATIVA À CANETA (Seção 8 — ZERO REFLOW)
    // =========================================================================
    function createReactiveLightRig(mark) {
        const bootEl = byId('boot');
        const T = CONFIG.timeline;
        const objSpecs = [
            { key: 'rx',        baseX: 0.10, baseY: 0.38, maxOp: 0.19 },
            { key: 'cap-left',  baseX: 0.25, baseY: 0.42, maxOp: 0.22 },
            { key: 'pill',      baseX: 0.37, baseY: 0.16, maxOp: 0.16 },
            { key: 'ring',      baseX: 0.74, baseY: 0.24, maxOp: 0.23 },
            { key: 'bottle',    baseX: 0.91, baseY: 0.36, maxOp: 0.19 },
            { key: 'cross',     baseX: 0.29, baseY: 0.82, maxOp: 0.21 },
            { key: 'cap-right', baseX: 0.80, baseY: 0.76, maxOp: 0.18 }
        ];

        const targets = objSpecs.map((spec) => {
            const item = document.querySelector(`#prescript-parallax-stage .parallax-item[data-obj="${spec.key}"]`);
            return {
                ...spec,
                el: item ? item.querySelector('.item-react') : null,
                nx: spec.baseX,
                ny: spec.baseY,
                cur: 0
            };
        });

        let vw = Math.max(1, window.innerWidth);
        let vh = Math.max(1, window.innerHeight);
        let markRect = null;
        let smoothX = 0.5;
        let smoothY = 0.46;
        let smoothPower = 0;

        function measure() {
            vw = Math.max(1, window.innerWidth);
            vh = Math.max(1, window.innerHeight);
            markRect = mark ? mark.getBoundingClientRect() : null;
            for (const t of targets) {
                if (!t.el) continue;
                const parent = t.el.closest('.parallax-item');
                const r = parent ? parent.getBoundingClientRect() : null;
                if (r && r.width > 4) {
                    t.nx = clamp((r.left + r.width * 0.5) / vw);
                    t.ny = clamp((r.top + r.height * 0.5) / vh);
                } else {
                    t.nx = t.baseX;
                    t.ny = t.baseY;
                }
            }
        }
        measure();

        function update(ms, tip) {
            if (!bootEl) return;
            let targetX = 0.5;
            let targetY = 0.46;
            let targetPower = 0.22;

            if (tip) {
                if (tip.screen) {
                    targetX = clamp(tip.x / vw);
                    targetY = clamp(tip.y / vh);
                } else if (markRect && markRect.width > 4) {
                    targetX = clamp((markRect.left + (tip.x / 1024) * markRect.width) / vw);
                    targetY = clamp((markRect.top + (tip.y / 1024) * markRect.height) / vh);
                }
                // Reduz luminosidade durante deslocamento aéreo sem contato; intensifica com elegância no arco azul
                const phaseBoost = (ms >= T.arcDrawStart && ms <= T.arcEnd) ? 1.18 : 1.0;
                targetPower = (tip.airborne ? 0.36 : 0.88) * phaseBoost;
            } else if (ms >= T.arcEnd && ms < T.gleamEnd) {
                // Fase 05: passagem suave de estabilização ao concluir o arco azul (2100–2300ms)
                const u = clamp((ms - T.arcEnd) / (T.gleamEnd - T.arcEnd));
                targetX = mix(0.56, 0.50, easeOutCubic(u));
                targetY = mix(0.42, 0.48, easeOutCubic(u));
                targetPower = mix(0.95, 0.34, easeOutCubic(u));
            } else if (ms >= T.gleamEnd) {
                // Contemplação estável (2300–2500ms): luz serena e fixa
                targetX = 0.50;
                targetY = 0.48;
                targetPower = 0.32;
            }

            smoothX = mix(smoothX, targetX, 0.14);
            smoothY = mix(smoothY, targetY, 0.14);
            smoothPower = mix(smoothPower, targetPower, 0.14);

            bootEl.style.setProperty('--pen-lx', (smoothX * 100).toFixed(1) + '%');
            bootEl.style.setProperty('--pen-ly', (smoothY * 100).toFixed(1) + '%');
            bootEl.style.setProperty('--pen-power', smoothPower.toFixed(3));

            // Fases específicas da narrativa luminosa (3%–8% de variação natural nos objetos próximos)
            const diveLeftBoost = (ms >= T.diveStart && ms < T.sigStart + 220)
                ? Math.sin(Math.PI * clamp((ms - T.diveStart) / (T.sigStart + 220 - T.diveStart))) * 0.28
                : 0;
            const ringReturnBoost = (ms >= T.arcFlyStart && ms < T.arcEnd)
                ? Math.sin(Math.PI * clamp((ms - T.arcFlyStart) / (T.arcEnd - T.arcFlyStart))) * 0.32
                : 0;
            const climaxWave = (ms >= T.arcDrawStart && ms < T.gleamEnd)
                ? Math.sin(Math.PI * clamp((ms - T.arcDrawStart) / (T.gleamEnd - T.arcDrawStart))) * 0.24
                : 0;

            for (const t of targets) {
                if (!t.el) continue;
                const dx = smoothX - t.nx;
                const dy = smoothY - t.ny;
                const dist = Math.hypot(dx, dy);
                // Decaimento suave com a distância (máximo sutil ~3–8% de resposta especular)
                let falloff = Math.exp(-dist * dist * 4.2) * smoothPower;
                if (t.key === 'cap-left' || t.key === 'rx') falloff += diveLeftBoost;
                if (t.key === 'ring') falloff += ringReturnBoost;
                if (climaxWave > 0) falloff += climaxWave * (1 - clamp(dist));

                const targetOp = clamp(falloff, 0, 1) * t.maxOp;
                t.cur = mix(t.cur, targetOp, 0.18);
                t.el.style.setProperty('--pen-react', t.cur < 0.004 ? '0' : t.cur.toFixed(3));
                // Orienta o ponto de brilho no lado do objeto voltado para a ponta da caneta
                const rx = clamp(50 + dx * 80, 12, 88);
                const ry = clamp(50 + dy * 80, 12, 88);
                t.el.style.setProperty('--react-x', rx.toFixed(0) + '%');
                t.el.style.setProperty('--react-y', ry.toFixed(0) + '%');
            }
        }

        function reset() {
            for (const t of targets) {
                t.cur = 0;
                if (t.el) t.el.style.setProperty('--pen-react', '0');
            }
        }

        return { update, resize: measure, reset };
    }

    // =========================================================================
    // MOTOR PRINCIPAL DE DESENHO DO SÍMBOLO (P -> X -> ASSINATURA -> RETORNO 210ms -> ARCO AZUL -> CONTEMPLAÇÃO)
    // =========================================================================
    function createSignature(setState) {
        const T = CONFIG.timeline;
        const mark = byId('ps-draw-stage');
        const nib = byId('ps-live-nib');
        const nibHalo = nib?.querySelector('circle');
        const cross = byId('ps-x-group');
        const sigSvg = byId('ps-sig-svg');
        const waves = createWaves(byId('ps-fx-canvas'), mark);
        const lightRig = createReactiveLightRig(mark);

        const buildStroke = (key, start, end, curveWeight = 2.4, edgeSoftness = 0.36) => {
            const path = byId('ps-path-' + key);
            const compiled = compileAnalyticPath(path.getAttribute('d'), 24);
            const length = compiled.totalLength;
            const mask = byId('ps-mask-' + key + '-stroke');
            const maskCompiled = mask ? compileAnalyticPath(mask.getAttribute('d'), 24) : null;
            const maskLength = maskCompiled ? maskCompiled.totalLength : length;
            const ink = byId('ps-ink-' + key);
            const tail = Math.min(220, length * 0.44);
            if (mask) {
                mask.style.strokeDasharray = String(maskLength);
                mask.style.strokeDashoffset = String(maskLength);
                ink.style.strokeDasharray = tail + ' ' + (length + tail);
            }
            const profile = buildPathCurvatureProfile(compiled, curveWeight, 64, edgeSoftness);
            return {
                key, start, end, compiled, length, mask, maskLength, ink, tail,
                lut: profile.lut,
                speeds: profile.speeds,
                from: sampleAnalyticPath(compiled, 0),
                to: sampleAnalyticPath(compiled, 1)
            };
        };

        const part1 = [
            buildStroke('arrive', T.ambientStart, T.arriveEnd, 0.6, 0.12),
            // Entrada contínua sem pausa na base do "P" (mantém o embalo da chegada da caneta)
            buildStroke('p', T.pStart, T.pEnd, 2.35, 0.10),
            buildStroke('x1', T.x1Start, T.x1End, 1.0, 0.24),
            buildStroke('x2', T.x2Start, T.x2End, 1.0, 0.24)
        ];
        const arcStroke = buildStroke('arc', T.arcDrawStart, T.arcEnd, 1.85);

        const wordmark = createWordmarkSignature(mark, part1[part1.length - 1].to);
        let p1Index = 0;
        let arcDoneFlag = false;
        let ascendFrom = null;
        let settled = false;

        function setLiveNib(x, y, angleDeg, scale = 1, opacity = 1, haloOpacity = 0.62) {
            nib.style.opacity = String(clamp(opacity));
            if (nibHalo) nibHalo.setAttribute('opacity', clamp(haloOpacity).toFixed(2));
            nib.setAttribute(
                'transform',
                `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angleDeg.toFixed(1)}) scale(${scale.toFixed(3)})`
            );
        }

        function draw(ms) {
            // Atualiza fase explícita da FSM
            if (ms < T.sigStart) setState(STATES.DRAWING);
            else if (ms < T.arcEnd) setState(STATES.SIGNING);
            else setState(STATES.SETTLING);

            // Finaliza traços concluídos da Parte 1 (P e X)
            while (p1Index < part1.length && ms >= part1[p1Index].end) {
                const { mask, ink } = part1[p1Index++];
                if (mask) {
                    mask.style.strokeDashoffset = '0';
                    ink.style.opacity = '0';
                }
                if (p1Index === part1.length) cross.classList.add('is-popping');
            }

            let tip = null;

            if (ms < T.x2End) {
                // FASE A: Única caneta desenhando P e X com velocidade dependente da curvatura
                const current = part1[p1Index];
                if (current) {
                    const { start, end, compiled, length, mask, maskLength, ink, tail, lut, speeds } = current;
                    if (ms < start) {
                        // Levantamento curto entre P -> X1 e X1 -> X2 (luminosidade reduzida, sem faíscas)
                        const prev = part1[p1Index - 1];
                        const lift = smooth((ms - prev.end) / Math.max(1, start - prev.end));
                        const liftSin = Math.sin(Math.PI * lift);
                        const a = prev.to, b = current.from;
                        const turn = ((b.angleDeg - a.angleDeg + 540) % 360) - 180;
                        const px = mix(a.x, b.x, lift);
                        const py = mix(a.y, b.y, lift) - 44 * liftSin;
                        const ang = a.angleDeg + turn * lift;
                        setLiveNib(px, py, ang, 1 + 0.10 * liftSin, 0.92, 0.24);
                        tip = { x: px, y: py, angleDeg: ang, alpha: 0.10, airborne: true };
                    } else {
                        const u = clamp((ms - start) / Math.max(1, end - start));
                        // Chegada com aceleração contínua (sem parada morta na base do P!)
                        const sample = p1Index === 0
                            ? { s: mix(u, u * u, 0.22), speed: 0.95 }
                            : lookupCurvatureTime(lut, speeds, u);
                        const p = sampleAnalyticPath(compiled, sample.s);
                        const contactLum = clamp(0.45 + 0.24 * sample.speed, 0.38, 0.72);
                        if (mask) {
                            mask.style.strokeDashoffset = String(maskLength * (1 - sample.s));
                            ink.style.strokeDashoffset = String(tail - length * sample.s);
                            ink.style.opacity = String(Math.sin(Math.PI * u) * (0.76 + 0.16 * sample.speed));
                            tip = {
                                x: p.x, y: p.y, angleDeg: p.angleDeg,
                                alpha: 0.24 + 0.10 * sample.speed,
                                intensity: 0.74,
                                airborne: false
                            };
                        }
                        setLiveNib(p.x, p.y, p.angleDeg, 1, clamp(ms / 75), contactLum);
                    }
                }
            } else if (ms < T.arcFlyStart) {
                // FASE B: Caneta única desceu para escrever "Prescript" + sublinhado
                nib.style.opacity = '0';
            } else if (ms < T.arcDrawStart) {
                // FASE C (Seção 6): Retorno aéreo curvo em Bézier (210 ms, 1650–1860 ms)
                // Levantamento sutil da pena, redução de luminosidade sem contato e recuperação progressiva no pouso
                if (!ascendFrom) {
                    const pt = wordmark.getEndTipScreenPoint();
                    const box = mark.getBoundingClientRect();
                    ascendFrom = {
                        x: ((pt.x - box.left) / Math.max(1, box.width)) * 1024,
                        y: ((pt.y - box.top) / Math.max(1, box.height)) * 1024
                    };
                }
                const u = clamp((ms - T.arcFlyStart) / (T.arcDrawStart - T.arcFlyStart));
                const g = easeInOutCubic(u);
                const p0 = ascendFrom;
                const p3 = arcStroke.from; // (152, 842) — início exato do arco azul oficial
                const p1 = { x: p0.x + 115, y: p0.y + 125 };
                const p2 = { x: p3.x - 270, y: p3.y + 155 };
                const inv = 1 - g;
                const x = inv * inv * inv * p0.x + 3 * inv * inv * g * p1.x + 3 * inv * g * g * p2.x + g * g * g * p3.x;
                const y = inv * inv * inv * p0.y + 3 * inv * inv * g * p1.y + 3 * inv * g * g * p2.y + g * g * g * p3.y;
                const dx = 3 * inv * inv * (p1.x - p0.x) + 6 * inv * g * (p2.x - p1.x) + 3 * g * g * (p3.x - p2.x);
                const dy = 3 * inv * inv * (p1.y - p0.y) + 6 * inv * g * (p2.y - p1.y) + 3 * g * g * (p3.y - p2.y);
                const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

                const airArc = Math.sin(Math.PI * u);
                const liftScale = 1 + 0.13 * airArc;
                // Recupera iluminação nos últimos 26% do voo ao reaproximar-se do arco azul
                const landingRamp = smooth((u - 0.72) / 0.28);
                const nibOpacity = mix(0.84, 1.0, 1 - airArc * 0.55 + landingRamp * 0.35);
                const haloOpacity = mix(0.18, 0.64, landingRamp * 0.85 + (1 - airArc) * 0.15);

                setLiveNib(x, y, angleDeg, liftScale, nibOpacity, haloOpacity);
                tip = {
                    x, y, angleDeg,
                    alpha: mix(0.09, 0.30, landingRamp),
                    intensity: mix(0.24, 0.78, landingRamp),
                    airborne: u < 0.86
                };
            } else if (ms < T.arcEnd) {
                // FASE D: Clímax — Corte diagonal do arco azul atravessando o P (1860–2100 ms)
                const u = clamp((ms - T.arcDrawStart) / (T.arcEnd - T.arcDrawStart));
                const curved = lookupCurvatureTime(arcStroke.lut, arcStroke.speeds, u);
                const distance = mix(curved.s, easeOutExpo(u), 0.28);
                const { compiled, length, mask, ink, tail } = arcStroke;
                const p = sampleAnalyticPath(compiled, distance);

                mask.style.strokeDashoffset = String(length * (1 - distance));
                ink.style.strokeDashoffset = String(tail - length * distance);
                ink.style.opacity = String(Math.sin(Math.PI * u) * 0.94);

                // Fade preciso da ponta móvel nos últimos 14% para encaixar atomicamente na ponta oficial
                const nibFade = clamp((1 - u) / 0.14);
                const climaxGlow = 0.52 + 0.26 * Math.sin(Math.PI * u);
                setLiveNib(p.x, p.y, p.angleDeg, 1, nibFade, climaxGlow);
                tip = {
                    x: p.x, y: p.y, angleDeg: p.angleDeg,
                    alpha: 0.26 + 0.14 * Math.sin(Math.PI * u),
                    intensity: 0.84,
                    airborne: false
                };
            } else {
                // FASE E (Seção 7): Acabamento (2100–2300 ms) + Pausa de contemplação (2300–2500 ms)
                if (!arcDoneFlag) {
                    arcDoneFlag = true;
                    arcStroke.mask.style.strokeDashoffset = '0';
                    arcStroke.ink.style.opacity = '0';
                    nib.style.opacity = '0';
                    mark.classList.add('is-locked');
                    sigSvg?.classList.add('is-polished');
                }
            }

            const wordTip = wordmark.draw(ms);
            const activeTip = tip || wordTip;
            // Iluminação ambiental reativa sincronizada às coordenadas exatas da caneta (zero loop extra)
            lightRig.update(ms, activeTip);
            // Durante a pausa de contemplação (ou espera por carregamento lento), mantém apenas partículas ambientais serenas
            if (!settled || ms < T.holdEnd) {
                waves.draw(ms, activeTip);
            } else {
                waves.draw(ms, null);
            }
            if (ms >= T.holdEnd) settled = true;
        }

        return {
            draw,
            resize() {
                ascendFrom = null;
                waves.resize();
                wordmark.resize();
                lightRig.resize();
            },
            destroy() {
                lightRig.reset();
            }
        };
    }

    // =========================================================================
    // TRANSIÇÃO GEOMÉTRICA DE 4 FASES PARA O LOGIN (Seções 3 e 11)
    // Fase 1: Estrutura de vidro surge com textos/botões ocultos
    // Fase 2-3: Deslocamento proporcional em mola + encaixe 0px sem duplicação
    // Fase 4: Liberação geométrica real (eyebrow -> subtítulo -> botões -> secundários)
    // =========================================================================
    function rectsOverlap(a, b, margin = 0) {
        if (!a || !b || a.width < 1 || a.height < 1 || b.width < 1 || b.height < 1) return false;
        return !(
            a.right <= b.left - margin ||
            a.left >= b.right + margin ||
            a.bottom <= b.top - margin ||
            a.top >= b.bottom + margin
        );
    }

    function createGeometricFlight(stage, flightDurationMs, onLanded, onAllRevealed) {
        const logo = byId('ps-login-logo-mark');
        const title = byId('ps-login-brand-title');
        const sigSource = byId('ps-sig-svg');
        const drawStage = byId('ps-draw-stage');
        if (!logo || !title || !sigSource || !drawStage || !stage.animate) return null;

        // Garante decodificação síncrona do logo real de destino antes do pouso (evita 1 frame em branco)
        if (typeof logo.decode === 'function') {
            logo.decode().catch(() => {});
        }

        const targets = [
            { from: drawStage, to: logo, type: 'mark' },
            { from: sigSource, to: title, type: 'title' }
        ].map(item => ({
            ...item,
            start: item.from.getBoundingClientRect(),
            end: item.to.getBoundingClientRect()
        }));

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        if (targets.some(({ start, end }) =>
            start.width < 4 || end.width < 4 ||
            end.top < -4 || end.bottom > vh + 4 || end.left < -4 || end.right > vw + 4
        )) {
            return null;
        }

        const layer = document.createElement('div');
        layer.className = 'ps-magic-move-layer';
        layer.setAttribute('aria-hidden', 'true');

        const { stiffness, damping, mass, samples } = CONFIG.spring;
        const springCurve = sampleSpringValues(samples, flightDurationMs, stiffness, damping, mass);
        const flyers = {};
        const animations = [];

        for (const { start, end, to, type } of targets) {
            const el = document.createElement(type === 'mark' ? 'img' : 'div');
            el.className = 'ps-magic-flyer ps-magic-flyer--' + type;
            if (type === 'mark') {
                el.src = logo.currentSrc || logo.src;
            } else {
                const cloned = title.firstElementChild?.cloneNode(true);
                if (cloned) el.appendChild(cloned);
            }
            Object.assign(el.style, {
                left: end.x + 'px',
                top: end.y + 'px',
                width: end.width + 'px',
                height: end.height + 'px'
            });
            layer.appendChild(el);
            flyers[type] = { el, end };

            const dx = start.x - end.x + (start.width - end.width) / 2;
            const dy = start.y - end.y + (start.height - end.height) / 2;
            // Escala estritamente uniforme (preserva proporção oficial sem deformação horizontal/vertical)
            const scaleRatio = start.width / end.width;

            const keyframes = springCurve.map((p, idx) => {
                const rem = 1 - p;
                const u = idx / (springCurve.length - 1);
                const arcOffset = type === 'mark' ? -8 * Math.sin(Math.PI * u) : 0;
                const tx = (dx * rem).toFixed(2);
                const ty = (dy * rem + arcOffset).toFixed(2);
                const sc = (1 + (scaleRatio - 1) * rem).toFixed(4);
                const rot = type === 'mark' ? (-1.2 * Math.sin(Math.PI * u)).toFixed(2) : '0';
                return {
                    transform: type === 'mark'
                        ? `translate3d(${tx}px, ${ty}px, 0) scale(${sc}) rotate(${rot}deg)`
                        : `translate3d(${tx}px, ${ty}px, 0) scale(${sc})`
                };
            });

            const anim = el.animate(keyframes, {
                duration: flightDurationMs,
                easing: 'linear',
                fill: 'both'
            });
            animations.push(anim);
        }

        // Fase 1: Estrutura de vidro surge, mas TODOS os textos e botões iniciam rigorosamente ocultos
        delete root.dataset.revealEyebrow;
        delete root.dataset.revealSubtitle;
        delete root.dataset.revealControls;
        delete root.dataset.magicSwap;

        document.body.appendChild(layer);
        stage.classList.add('is-magic-flying');
        root.dataset.magicMove = 'flying';

        const eyebrowEl = document.querySelector('#prescript-login-card .portal-eyebrow-tag');
        const subtitleEl = byId('login-card-subtitle');
        const controlsEl = byId('google-login-section');

        let eyebrowOpen = false;
        let subtitleOpen = false;
        let controlsOpen = false;
        let landed = false;
        let stopped = false;
        let watchFrame = null;
        let tailTimer = null;
        const flightStart = performance.now();

        function openEyebrow() {
            if (eyebrowOpen) return;
            eyebrowOpen = true;
            root.dataset.revealEyebrow = 'on';
        }
        function openSubtitle() {
            if (subtitleOpen) return;
            subtitleOpen = true;
            root.dataset.revealSubtitle = 'on';
        }
        function openControls() {
            if (controlsOpen) return;
            controlsOpen = true;
            root.dataset.revealControls = 'on';
        }

        function watch(now) {
            if (stopped) return;
            const elapsed = now - flightStart;
            const progress = clamp(elapsed / flightDurationMs);

            const mr = flyers.mark.el.getBoundingClientRect();
            const tr = flyers.title.el.getBoundingClientRect();
            const er = eyebrowEl?.getBoundingClientRect();
            const sr = subtitleEl?.getBoundingClientRect();
            const cr = controlsEl?.getBoundingClientRect();
            const m = CONFIG.clearance.marginPx;

            // Fase 4A: Libera "PLATAFORMA CLÍNICA" SOMENTE após a marca e assinatura liberarem sua região
            if (!eyebrowOpen && progress >= CONFIG.clearance.minEyebrowProgress) {
                if (!rectsOverlap(mr, er, m) && !rectsOverlap(tr, er, 1)) {
                    openEyebrow();
                }
            }

            // Fase 4B: Libera o subtítulo SOMENTE quando nem o logo nem a assinatura podem cruzá-lo
            if (!subtitleOpen && eyebrowOpen && progress >= CONFIG.clearance.minSubtitleProgress) {
                if (!rectsOverlap(mr, sr, m) && !rectsOverlap(tr, sr, 1)) {
                    openSubtitle();
                }
            }

            // Fase 4C: Libera botões e controles progressivamente somente após a zona inferior estar livre
            if (!controlsOpen && subtitleOpen && progress >= CONFIG.clearance.minControlsProgress) {
                if (!rectsOverlap(mr, cr, m) && !rectsOverlap(tr, cr, m)) {
                    openControls();
                }
            }

            if (progress >= 1 && !landed) {
                landed = true;
                // Fase 3: Encaixe atômico — revela o logo real por baixo e só remove os clones após 2 frames pintados
                // (elimina o frame em branco de ~25ms observado quando layer.remove() rodava no mesmo tick)
                root.dataset.magicSwap = 'landed';
                openEyebrow();
                openSubtitle();
                openControls();
                onLanded?.();
                requestAnimationFrame(() => {
                    if (stopped) return;
                    requestAnimationFrame(() => {
                        if (!stopped && layer.isConnected) layer.remove();
                    });
                });
                // Aguarda conclusão visual da cascata dos botões antes de liberar cliques
                tailTimer = setTimeout(() => {
                    if (!stopped) onAllRevealed?.();
                }, CONFIG.timeline.revealTailMs);
                return;
            }

            watchFrame = requestAnimationFrame(watch);
        }

        watchFrame = requestAnimationFrame(watch);

        return {
            destroy() {
                stopped = true;
                cancelAnimationFrame(watchFrame);
                clearTimeout(tailTimer);
                for (const a of animations) {
                    try { a.cancel(); } catch {}
                }
                layer.remove();
            }
        };
    }

    // =========================================================================
    // PROTEÇÃO CONTRA TRANSFERÊNCIA ACIDENTAL DE CLIQUE AO PULAR (Seção 15)
    // =========================================================================
    function armPostSkipClickGuard(clickPoint) {
        if (skipGuardCleanup) skipGuardCleanup();
        if (!clickPoint) return;
        const handler = (ev) => {
            const dx = (ev.clientX || 0) - clickPoint.x;
            const dy = (ev.clientY || 0) - clickPoint.y;
            if (Math.hypot(dx, dy) < 64) {
                ev.preventDefault();
                ev.stopPropagation();
                ev.stopImmediatePropagation();
            }
        };
        document.addEventListener('click', handler, true);
        const timer = setTimeout(() => {
            document.removeEventListener('click', handler, true);
            skipGuardCleanup = null;
        }, CONFIG.skipClickGuardMs);
        skipGuardCleanup = () => {
            clearTimeout(timer);
            document.removeEventListener('click', handler, true);
            skipGuardCleanup = null;
        };
    }

    // =========================================================================
    // ORQUESTRADOR DA SPLASH SCREEN COM MÁQUINA DE ESTADOS FINITOS (Seção 16)
    // =========================================================================
    function runSplash(options = {}) {
        const stage = byId('boot');
        if (!stage) return;

        let login = byId('login-screen');
        if (login) {
            login.inert = true;
        } else {
            document.addEventListener('DOMContentLoaded', () => {
                if (currentState === STATES.COMPLETED || currentState === STATES.INTERRUPTED) return;
                login = byId('login-screen');
                if (login) login.inert = true;
            }, { once: true });
        }

        const setState = (next) => {
            if (currentState === STATES.COMPLETED || currentState === STATES.INTERRUPTED) return;
            if (currentState === next) return;
            currentState = next;
            root.dataset.introState = next;
        };

        currentState = STATES.INITIALIZING;
        root.dataset.introState = STATES.INITIALIZING;
        root.dataset.splashOpen = 'true';
        delete root.dataset.slowWait;
        delete root.dataset.magicSwap;

        const osReducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const isReducedNow = () => (window.PrescriptMotion ? window.PrescriptMotion.isReduced() : osReducedQuery.matches);
        const reduced = {
            get matches() { return isReducedNow(); },
            addEventListener(name, handler, opts) { osReducedQuery.addEventListener(name, handler, opts); }
        };
        const mode = resolvePresentationMode(options, reduced.matches);
        const compact = mode !== 'full';

        const T = CONFIG.timeline;
        const holdMap = {
            full: options.holdMs || T.holdEnd,
            return: options.holdMs || CONFIG.adaptive.returnHoldMs,
            refresh: options.holdMs || CONFIG.adaptive.refreshHoldMs,
            reduced: options.holdMs || CONFIG.adaptive.reducedHoldMs
        };
        const hold = holdMap[mode] ?? T.holdEnd;

        stage.dataset.presentation = mode;
        if (!options.replay) root.dataset.intro = mode;

        const events = new AbortController();
        const listen = (el, name, handler, opts = {}) =>
            el.addEventListener(name, handler, { ...opts, signal: events.signal });

        let drawing = null;
        let flight = null;
        let mainFrame = null;
        let deadlineTimer = null;
        let anticipateTimer = null;
        let finishTimer = null;
        let skipRequestedViaKeyboard = false;
        let lastSkipClickPoint = null;

        // Função centralizada e estritamente idempotente de finalização (elimina toda condição de corrida!)
        function finalize(interrupted = false) {
            if (currentState === STATES.COMPLETED || currentState === STATES.INTERRUPTED) return;
            currentState = interrupted ? STATES.INTERRUPTED : STATES.COMPLETED;
            root.dataset.introState = currentState;

            cancelAnimationFrame(mainFrame);
            clearTimeout(deadlineTimer);
            clearTimeout(anticipateTimer);
            clearTimeout(finishTimer);
            clearTimeout(parallaxTimer);
            events.abort();

            if (flight) {
                flight.destroy();
                flight = null;
            }
            if (drawing && typeof drawing.destroy === 'function') {
                drawing.destroy();
            }
            if (stage.isConnected) stage.remove();

            // Garante SEMPRE a revelação do destino real (corrige race condition em resize durante ANTICIPATING)
            window.__prescriptRevealAppFromIntro?.();
            root.dataset.boot = 'ready';

            delete root.dataset.splashOpen;
            delete root.dataset.slowWait;
            root.dataset.parallaxIntro = 'done';
            root.dataset.magicMove = 'done';
            delete root.dataset.magicSwap;
            root.dataset.revealEyebrow = 'on';
            root.dataset.revealSubtitle = 'on';
            root.dataset.revealControls = 'on';
            root.dataset.splashEnter = 'done';
            window._prescriptSplashHandoff = false;

            const loginEl = login || byId('login-screen');
            if (loginEl) {
                loginEl.inert = false;
                loginEl.removeAttribute('inert');
                loginEl.style.pointerEvents = '';
            }
            if (lastSkipClickPoint) {
                armPostSkipClickGuard(lastSkipClickPoint);
                lastSkipClickPoint = null;
            }
            // Gestão de foco acessível quando interrompido via teclado
            if (skipRequestedViaKeyboard && root.dataset.screen === 'login') {
                const primaryBtn = byId('btn-google-login');
                if (primaryBtn && !loginEl?.inert) {
                    try { primaryBtn.focus({ preventScroll: true }); } catch {}
                }
            }
            active = null;
            try { window.dispatchEvent(new CustomEvent('prescript:splash-complete')); } catch {}
        }

        function launchTransition(skip) {
            if (currentState === STATES.COMPLETED || currentState === STATES.INTERRUPTED) return;
            setState(STATES.TRANSITIONING);
            window._prescriptSplashHandoff = true;
            prepareLoginTitle();

            const destIsApp = isAuthenticatedDestination();
            // Mantém a ocultação dos textos do login armada ANTES de remover data-splash-open
            if (!skip && !reduced.matches && !destIsApp) {
                delete root.dataset.revealEyebrow;
                delete root.dataset.revealSubtitle;
                delete root.dataset.revealControls;
            }

            if (document.hidden || !stage.isConnected) {
                window.__prescriptRevealAppFromIntro?.();
                root.dataset.boot = 'ready';
                delete root.dataset.splashOpen;
                delete root.dataset.slowWait;
                return finalize(skip);
            }

            const expectedScreen = destIsApp ? 'app' : (root.dataset.screen || 'login');
            const cardInStateB = byId('prescript-login-card')?.getAttribute('data-state') === 'B';
            const canMagicFly = !skip && !reduced.matches && expectedScreen === 'login' && !cardInStateB &&
                (mode === 'return' || (mode === 'full' && byId('ps-brand-lockup')?.classList.contains('is-signed')));

            // Mede e arma data-magic-move="flying" ANTES de remover data-splash-open / data-boot="loading":
            // elimina o frame intermediário em que #prescript-login-card piscava em opacity: 1!
            if (canMagicFly) {
                try {
                    const fMs = mode === 'return' ? T.returnFlightMs : T.flightMs;
                    flight = createGeometricFlight(
                        stage,
                        fMs,
                        () => {
                            // Pouso atômico concluído: já removeu clones e ativou o logo real
                        },
                        () => {
                            finalize(false);
                        }
                    );
                } catch (error) {
                    console.warn('Prescript: transição simplificada', error);
                    flight = null;
                }
            }

            if (!flight) {
                // Transição suave sem voo (refresh, reduced, skip, app autenticado ou viewport fora da zona)
                root.dataset.revealEyebrow = 'on';
                root.dataset.revealSubtitle = 'on';
                root.dataset.revealControls = 'on';
                if (!skip && !reduced.matches && expectedScreen === 'login') {
                    root.dataset.magicMove = 'soft';
                }
            }

            // Revela destino real com magicMove já armado (zero flash de card/topbar)
            window.__prescriptRevealAppFromIntro?.();
            root.dataset.boot = 'ready';
            delete root.dataset.splashOpen;
            delete root.dataset.slowWait;

            const actualScreen = root.dataset.screen || expectedScreen;

            const fadeMs = skip
                ? T.skipFadeMs
                : reduced.matches
                    ? T.reducedFadeMs
                    : actualScreen === 'app'
                        ? T.appFadeMs
                        : flight
                            ? T.exitFadeMs
                            : T.refreshFadeMs;

            stage.style.setProperty('--exit-time', fadeMs + 'ms');
            stage.classList.add('is-exiting');

            if (!flight) {
                finishTimer = setTimeout(() => finalize(skip), fadeMs + 15);
            } else {
                // Guarda de segurança caso rAF da transição seja suspenso
                const fMs = mode === 'return' ? T.returnFlightMs : T.flightMs;
                finishTimer = setTimeout(() => finalize(false), fMs + T.revealTailMs + 320);
            }
        }

        function requestExit(skip = false, meta = {}) {
            if (
                currentState === STATES.ANTICIPATING ||
                currentState === STATES.TRANSITIONING ||
                currentState === STATES.COMPLETED ||
                currentState === STATES.INTERRUPTED
            ) {
                if (skip) finalize(true);
                return;
            }
            cancelAnimationFrame(mainFrame);
            clearTimeout(deadlineTimer);
            clearTimeout(anticipateTimer);

            if (meta.keyboard) skipRequestedViaKeyboard = true;
            if (meta.point) lastSkipClickPoint = meta.point;

            // Bloqueia eventos sobre a Splash imediatamente
            stage.style.pointerEvents = 'none';

            const destIsApp = isAuthenticatedDestination();
            if (skip || reduced.matches || document.hidden || !stage.isConnected || destIsApp || mode === 'refresh') {
                if (skip) settleParallaxOnSkip();
                launchTransition(skip);
                return;
            }

            // Micro-antecipação sutil (65 ms) antes da decolagem FLIP
            setState(STATES.ANTICIPATING);
            stage.classList.add('is-anticipating');
            anticipateTimer = setTimeout(() => launchTransition(false), T.anticipateMs);
        }

        active = {
            skip: (meta) => requestExit(true, meta),
            finish: () => finalize(true),
            getState: () => currentState
        };

        // Botão Pular e clique na Splash com isolamento absoluto contra click bleed-through
        const skipBtn = stage.querySelector('.ps-skip');
        if (skipBtn) {
            listen(skipBtn, 'click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation();
                const isKeyboardClick = event.detail === 0;
                requestExit(true, {
                    keyboard: isKeyboardClick,
                    point: isKeyboardClick ? null : { x: event.clientX, y: event.clientY }
                });
            });
        }
        listen(stage, 'click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            requestExit(true, {
                point: { x: event.clientX, y: event.clientY }
            });
        });

        // Redimensionamento / rotação seguro em TODAS as fases (corrige race condition em ANTICIPATING!)
        const handleViewportChange = () => {
            if (currentState === STATES.ANTICIPATING || currentState === STATES.TRANSITIONING) {
                finalize(true);
            } else if (currentState !== STATES.COMPLETED && currentState !== STATES.INTERRUPTED) {
                drawing?.resize();
            }
        };
        listen(window, 'resize', handleViewportChange, { passive: true });
        listen(window, 'orientationchange', handleViewportChange, { passive: true });

        // Alteração dinâmica de prefers-reduced-motion (somente quando modo 'auto' segue o SO)
        listen(reduced, 'change', () => {
            if (window.PrescriptMotion && window.PrescriptMotion.getMode() !== 'auto') return;
            if (currentState === STATES.ANTICIPATING || currentState === STATES.TRANSITIONING) {
                finalize(true);
            } else {
                requestExit(true);
            }
        });

        // Troca de aba / minimização / retorno à aba
        listen(document, 'visibilitychange', () => {
            if (document.hidden) {
                finalize(true);
            }
        });

        if (window._prescriptEarlyEscSkip || document.hidden) {
            window._prescriptEarlyEscSkip = false;
            return requestExit(true, { keyboard: true });
        }

        function start() {
            if (currentState !== STATES.INITIALIZING) return;

            stage.classList.toggle('ps-short', compact);
            stage.classList.add('is-playing');
            triggerParallaxEntrance(compact, false, !!options.replay);

            const script = stage.querySelector('.ps-script');
            let brokenImageFallback = false;
            const handleBrokenImage = () => {
                if (brokenImageFallback) return;
                brokenImageFallback = true;
                placeInk(script, true);
                stage.classList.add('ps-short');
                byId('ps-draw-stage')?.classList.add('is-locked');
            };

            let assetsDecoded = compact || !!options.replay;
            if (compact) {
                placeInk(script, true);
                byId('ps-brand-lockup')?.classList.add('is-signed');
                setState(STATES.SETTLING);
            } else {
                decodeSplashAssets(stage, handleBrokenImage).then(() => {
                    assetsDecoded = true;
                });
            }

            try {
                if (compact) {
                    const bg = createWaves(byId('ps-fx-canvas'), byId('ps-draw-stage'));
                    bg.draw(T.holdEnd, null);
                    drawing = {
                        draw(ms) { bg.draw(T.holdEnd + ms, null); },
                        resize() { bg.resize(); bg.draw(T.holdEnd, null); }
                    };
                } else {
                    drawing = createSignature(setState);
                }
            } catch (error) {
                console.warn('Prescript: abertura estática', error);
                handleBrokenImage();
            }

            const minimum = drawing ? hold : Math.min(hold, 520);
            let lastFrameTime = null;
            let elapsed = 0;
            let penReady = compact || !!options.replay;
            let quietFrames = 0;
            let gateStart = null;
            let domLoaded = document.readyState !== 'loading';
            if (!domLoaded) {
                listen(document, 'DOMContentLoaded', () => {
                    domLoaded = true;
                    quietFrames = 0;
                }, { once: true });
            }
            if (compact || options.replay) {
                drawing?.draw?.(0);
            }

            // Segurança de último recurso caso rAF não inicie (não participa do fluxo normal)
            deadlineTimer = setTimeout(
                () => requestExit(true),
                minimum + CONFIG.adaptive.maxSlowWaitMs + CONFIG.adaptive.failsafeMarginMs
            );

            function tick(now) {
                if (
                    currentState === STATES.ANTICIPATING ||
                    currentState === STATES.TRANSITIONING ||
                    currentState === STATES.COMPLETED ||
                    currentState === STATES.INTERRUPTED
                ) return;

                if (gateStart === null) {
                    gateStart = now;
                    if (!compact) scheduleParallaxDone();
                }

                // Aguarda decodificação das camadas PNG da logo + DOMContentLoaded + 2 frames estabilizados
                // antes de soltar a caneta, impedindo que o pico inicial de JS em PCs fracos "pule" a animação!
                if (!penReady) {
                    const waitElapsed = now - gateStart;
                    if (assetsDecoded && domLoaded) {
                        quietFrames++;
                    }
                    if ((assetsDecoded && domLoaded && quietFrames >= 2) || waitElapsed >= 950) {
                        penReady = true;
                        ensureInkStrokes();
                        prepareLoginTitle();
                        lastFrameTime = now;
                        elapsed = 0;
                    } else {
                        lastFrameTime = now;
                        mainFrame = requestAnimationFrame(tick);
                        return;
                    }
                } else {
                    const rawDt = Math.max(0, now - lastFrameTime);
                    lastFrameTime = now;
                    // Teto de 140ms protege contra troca de aba sem arrastar a abertura em câmera lenta em GPUs de 15–24fps
                    elapsed += Math.min(rawDt, 140);
                }

                drawing?.draw?.(elapsed);

                const readyToExit = !!(window._prescriptAssetsReady || window._prescriptBootTimeout);
                const maxHoldExceeded = elapsed >= minimum + (compact ? 420 : CONFIG.adaptive.maxSlowWaitMs);

                if (elapsed >= minimum) {
                    if (readyToExit || maxHoldExceeded) {
                        requestExit(false);
                        return;
                    }
                    // Carregamento demorado (Seção 14): mantém a marca formada com respiração discreta (sem reiniciar!)
                    if (root.dataset.slowWait !== 'true') {
                        setState(STATES.SETTLING);
                        root.dataset.slowWait = 'true';
                    }
                }

                mainFrame = requestAnimationFrame(tick);
            }

            mainFrame = requestAnimationFrame(tick);
        }

        start();
    }

    function skip(meta = { keyboard: true }) {
        if (active) active.skip(meta);
        else if (byId('boot')) window._prescriptEarlyEscSkip = true;
    }

    function finish() {
        if (active) active.finish();
    }

    function replay(opts = {}) {
        if (!template) return;
        active?.finish();
        delete root.dataset.magicMove;
        delete root.dataset.magicSwap;
        delete root.dataset.revealEyebrow;
        delete root.dataset.revealSubtitle;
        delete root.dataset.revealControls;
        delete root.dataset.splashEnter;
        delete root.dataset.slowWait;
        document.body.prepend(template.cloneNode(true));
        runSplash({
            replay: true,
            mode: opts.mode,
            holdMs: opts.holdMs || opts.duration
        });
    }

    function init() {
        const stage = byId('boot');
        if (!stage) return;
        stage.removeEventListener('click', skip);
        template = stage.cloneNode(true);

        // Retorno do gerador de receituário ao menu inicial: não repete a Splash Screen,
        // libera diretamente o menu com o carregamento padrão e assinatura caligráfica intacta
        if (root.dataset.skipSplash === 'true') {
            stage.remove();
            currentState = STATES.COMPLETED;
            root.dataset.introState = STATES.COMPLETED;
            root.dataset.parallaxIntro = 'done';
            root.dataset.magicMove = 'done';
            root.dataset.revealEyebrow = 'on';
            root.dataset.revealSubtitle = 'on';
            root.dataset.revealControls = 'on';
            root.dataset.splashEnter = 'done';
            delete root.dataset.splashOpen;
            window._prescriptSplashHandoff = false;

            const unlockMenu = () => {
                prepareLoginTitle();
                window.__prescriptRevealAppFromIntro?.();
                root.dataset.boot = 'ready';
                const loginEl = byId('login-screen');
                if (loginEl) {
                    loginEl.inert = false;
                    loginEl.removeAttribute('inert');
                    loginEl.style.pointerEvents = '';
                }
                delete root.dataset.skipSplash;
                try { window.dispatchEvent(new CustomEvent('prescript:splash-complete')); } catch {}
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', unlockMenu, { once: true });
            } else {
                unlockMenu();
            }
            return;
        }

        runSplash();
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', prepareLoginTitle, { once: true });
        } else {
            prepareLoginTitle();
        }
    }

    window.PrescriptIntro = {
        skip,
        skipToMenu: skip,
        finish,
        replay,
        getState: () => currentState,
        config: CONFIG
    };

    if (byId('boot')) {
        init();
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
