/**
 * ============================================================================
 * PRESCRIPT CLOUD — LIQUID GLASS CAUSTIC CURSOR TRAIL & MESH ILLUMINATION
 * ============================================================================
 * Efeito exclusivo para o Menu Inicial (#login-screen):
 * 1. Filete sedoso de luz líquida ciano/cristal (ribbon com interpolação suave)
 * 2. Micro-gotas / poeira óptica translúcida que se desprende no rastro
 * 3. Despertar luminoso dos cruzamentos da malha arquitetônica (48px) ao redor
 *    do cursor (micro-cruzes '+' cristalinas)
 * 4. Micro-halo óptico fino (1px) ao clicar
 * 5. Hibernação automática quando o cursor para ou quando o usuário entra no app
 * ============================================================================
 */
(function () {
    'use strict';

    const CANVAS_ID = 'prescript-cursor-fx-canvas';
    const GRID_STEP = 48;
    const NODE_RADIUS = 165;
    const TRAIL_MAX_POINTS = 26;
    const TRAIL_TTL_MS = 400;
    const MAX_MOTES = 40;

    function isReducedMotionActive() {
        if (window.PrescriptMotion && typeof window.PrescriptMotion.isReduced === 'function') {
            return window.PrescriptMotion.isReduced();
        }
        return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function isMenuActive() {
        if (window.PrescriptGraphics && window.PrescriptGraphics.isLowSpec()) return false;
        if (isReducedMotionActive()) return false;
        const root = document.documentElement;
        if (root.getAttribute('data-boot') === 'loading') return false;
        if (root.getAttribute('data-screen') === 'app') return false;
        if (document.body && document.body.classList.contains('logged-in')) return false;
        const login = document.getElementById('login-screen');
        if (!login || login.classList.contains('hidden')) return false;
        return true;
    }

    function initCursorFx() {
        const canvas = document.getElementById(CANVAS_ID);
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // T09.28: respeita dinamicamente window.PrescriptMotion (não trava em init único)
        window.PrescriptMotion?.onChange?.((reduced) => {
            if (reduced) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
        });

        let width = 0;
        let height = 0;
        let dpr = 1;
        let cachedOriginX = 0.5;
        let cachedOriginY = 0.5;
        const meshPlane = document.querySelector('#layer-chess-mesh .chess-mesh-plane');

        const syncMeshOrigin = () => {
            const plane = meshPlane && meshPlane.isConnected
                ? meshPlane
                : document.querySelector('#layer-chess-mesh .chess-mesh-plane');
            if (!plane) return;
            const canvasRect = canvas.getBoundingClientRect();
            const planeRect = plane.getBoundingClientRect();
            if (canvasRect.width > 0 && canvasRect.height > 0 && planeRect.width > 0) {
                const scaleX = canvasRect.width / (width || canvasRect.width);
                const scaleY = canvasRect.height / (height || canvasRect.height);
                const relLeft = (planeRect.left - canvasRect.left) / scaleX;
                const relTop = (planeRect.top - canvasRect.top) / scaleY;
                cachedOriginX = (((relLeft + 0.5) % GRID_STEP) + GRID_STEP) % GRID_STEP;
                cachedOriginY = (((relTop + 0.5) % GRID_STEP) + GRID_STEP) % GRID_STEP;
            }
        };

        const resize = () => {
            width = window.innerWidth || 1440;
            height = window.innerHeight || 900;
            const lowTier = !!(window.PrescriptGraphics && window.PrescriptGraphics.isLowTier());
            dpr = Math.min(window.devicePixelRatio || 1, lowTier ? 1 : 2);
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            syncMeshOrigin();
        };
        resize();
        window.addEventListener('resize', resize, { passive: true });

        const pointer = {
            x: width * 0.5,
            y: height * 0.5,
            sx: width * 0.5,
            sy: height * 0.5,
            active: false,
            energy: 0,
            lastMoveTime: 0
        };

        const trail = [];
        const motes = [];
        const pulses = [];
        let rafId = null;

        function wake() {
            if (!rafId) {
                rafId = requestAnimationFrame(render);
            }
        }

        function spawnMote(x, y, vx, vy) {
            if (motes.length >= MAX_MOTES) motes.shift();
            const angle = Math.random() * Math.PI * 2;
            const drift = 0.18 + Math.random() * 0.42;
            motes.push({
                x: x + (Math.random() - 0.5) * 8,
                y: y + (Math.random() - 0.5) * 8,
                vx: vx * 0.08 + Math.cos(angle) * drift,
                vy: vy * 0.08 + Math.sin(angle) * drift - 0.16,
                r: 1.1 + Math.random() * 1.6,
                born: performance.now(),
                life: 480 + Math.random() * 340,
                tint: Math.random() > 0.35 ? '186, 230, 253' : '124, 200, 255'
            });
        }

        let lastRawX = null;
        let lastRawY = null;

        window.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            if (!isMenuActive()) return;

            const now = performance.now();
            const x = e.clientX;
            const y = e.clientY;

            if (!pointer.active) {
                pointer.sx = x;
                pointer.sy = y;
            }

            const dx = lastRawX !== null ? x - lastRawX : 0;
            const dy = lastRawY !== null ? y - lastRawY : 0;
            const dist = Math.hypot(dx, dy);

            pointer.x = x;
            pointer.y = y;
            pointer.active = true;
            pointer.energy = Math.min(1, pointer.energy + 0.35);
            pointer.lastMoveTime = now;

            if (dist > 3) {
                trail.push({ x, y, time: now });
                if (trail.length > TRAIL_MAX_POINTS) trail.shift();

                if (dist > 7 && Math.random() < 0.65) {
                    spawnMote(x, y, dx, dy);
                }
            }

            lastRawX = x;
            lastRawY = y;
            wake();
        }, { passive: true });

        window.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch') return;
            if (!isMenuActive()) return;
            pulses.push({
                x: e.clientX,
                y: e.clientY,
                born: performance.now(),
                duration: 420,
                maxR: 54
            });
            for (let i = 0; i < 4; i++) {
                spawnMote(e.clientX, e.clientY, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
            }
            wake();
        }, { passive: true });

        window.addEventListener('pointerleave', () => {
            pointer.active = false;
            lastRawX = null;
            lastRawY = null;
        }, { passive: true });

        function drawAwakenedMeshNodes(cx, cy, intensity) {
            if (intensity <= 0.02) return;

            // Usa origem cacheada no resize (elimina 2 getBoundingClientRect() síncronos por frame a 60fps!)
            const originX = cachedOriginX;
            const originY = cachedOriginY;

            const startX = Math.floor((cx - NODE_RADIUS - originX) / GRID_STEP) * GRID_STEP + originX;
            const endX = cx + NODE_RADIUS;
            const startY = Math.floor((cy - NODE_RADIUS - originY) / GRID_STEP) * GRID_STEP + originY;
            const endY = cy + NODE_RADIUS;

            ctx.save();
            ctx.lineWidth = 1;

            for (let gx = startX; gx <= endX; gx += GRID_STEP) {
                for (let gy = startY; gy <= endY; gy += GRID_STEP) {
                    const d = Math.hypot(gx - cx, gy - cy);
                    if (d >= NODE_RADIUS) continue;
                    const falloff = Math.pow(1 - d / NODE_RADIUS, 2.2) * intensity;
                    if (falloff < 0.03) continue;

                    // Micro-cruz clínica '+' no nó da malha
                    const arm = 2.8 + falloff * 2.4;
                    ctx.strokeStyle = `rgba(186, 230, 253, ${(falloff * 0.58).toFixed(3)})`;
                    ctx.beginPath();
                    ctx.moveTo(gx - arm, gy);
                    ctx.lineTo(gx + arm, gy);
                    ctx.moveTo(gx, gy - arm);
                    ctx.lineTo(gx, gy + arm);
                    ctx.stroke();

                    // Ponto central cristalino
                    ctx.fillStyle = `rgba(255, 255, 255, ${(falloff * 0.72).toFixed(3)})`;
                    ctx.beginPath();
                    if (!Number.isFinite(1.15 + falloff * 0.7) || 1.15 + falloff * 0.7 <= 0) continue;
                    ctx.arc(gx, gy, 1.15 + falloff * 0.7, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();
        }

        function drawLiquidComet(now) {
            while (trail.length > 0 && now - trail[0].time > TRAIL_TTL_MS) {
                trail.shift();
            }
            if (trail.length < 3) return;

            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.globalCompositeOperation = 'lighter';

            for (let i = 1; i < trail.length - 1; i++) {
                const prev = trail[i - 1];
                const curr = trail[i];
                const next = trail[i + 1];
                const mx0 = (prev.x + curr.x) * 0.5;
                const my0 = (prev.y + curr.y) * 0.5;
                const mx1 = (curr.x + next.x) * 0.5;
                const my1 = (curr.y + next.y) * 0.5;

                const ageRatio = 1 - (now - curr.time) / TRAIL_TTL_MS;
                const posRatio = i / (trail.length - 1);
                const strength = Math.max(0, ageRatio * posRatio);
                if (strength <= 0.01) continue;

                // Aura externa ciano-safira suave (curva Bezier quadrática)
                ctx.strokeStyle = `rgba(56, 189, 248, ${(strength * 0.34).toFixed(3)})`;
                ctx.lineWidth = 2.0 + strength * 8.0;
                ctx.beginPath();
                ctx.moveTo(mx0, my0);
                ctx.quadraticCurveTo(curr.x, curr.y, mx1, my1);
                ctx.stroke();

                // Filamento central cristalino
                ctx.strokeStyle = `rgba(224, 242, 254, ${(strength * 0.72).toFixed(3)})`;
                ctx.lineWidth = 0.8 + strength * 2.4;
                ctx.beginPath();
                ctx.moveTo(mx0, my0);
                ctx.quadraticCurveTo(curr.x, curr.y, mx1, my1);
                ctx.stroke();
            }
            ctx.restore();
        }

        function drawMotes(now) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = motes.length - 1; i >= 0; i--) {
                const m = motes[i];
                const t = (now - m.born) / m.life;
                if (t >= 1) {
                    motes.splice(i, 1);
                    continue;
                }
                m.x += m.vx;
                m.y += m.vy;
                m.vx *= 0.975;
                m.vy *= 0.975;

                const alpha = Math.sin(t * Math.PI) * 0.65;
                const r = m.r * (1 - t * 0.35);

                if (!Number.isFinite(r * 2.8) || r <= 0) { motes.splice(i, 1); continue; }
                const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r * 2.8);
                g.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
                g.addColorStop(0.45, `rgba(${m.tint}, ${(alpha * 0.55).toFixed(3)})`);
                g.addColorStop(1, `rgba(${m.tint}, 0)`);

                ctx.fillStyle = g;
                ctx.beginPath();
                if (!Number.isFinite(r * 2.8) || r <= 0) { motes.splice(i, 1); continue; }
                ctx.arc(m.x, m.y, r * 2.8, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        function drawClickPulses(now) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = pulses.length - 1; i >= 0; i--) {
                const p = pulses[i];
                const t = Math.max(0, now - p.born) / p.duration;
                if (!Number.isFinite(t) || !Number.isFinite(p.duration) || p.duration <= 0 || t >= 1) {
                    pulses.splice(i, 1);
                    continue;
                }
                const ease = 1 - Math.pow(1 - t, 3);
                const radius = 8 + ease * p.maxR;
                const alpha = (1 - t) * 0.45;

                ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
                ctx.lineWidth = 1.2 * (1 - t * 0.5);
                ctx.beginPath();
                if (!Number.isFinite(radius) || radius <= 0) { pulses.splice(i, 1); continue; }
                ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        function render(now) {
            now = performance.now();
            if (!isMenuActive()) {
                ctx.clearRect(0, 0, width, height);
                trail.length = 0;
                motes.length = 0;
                pulses.length = 0;
                pointer.energy = 0;
                rafId = null;
                return;
            }

            ctx.clearRect(0, 0, width, height);

            // Suavização de mola do cursor
            pointer.sx += (pointer.x - pointer.sx) * 0.24;
            pointer.sy += (pointer.y - pointer.sy) * 0.24;

            const idleMs = now - pointer.lastMoveTime;
            if (!pointer.active || idleMs > 160) {
                pointer.energy *= 0.92;
            }

            // 1. Halo óptico difuso sob o ponteiro
            if (pointer.energy > 0.02) {
                const haloR = 115;
                const grad = ctx.createRadialGradient(pointer.sx, pointer.sy, 0, pointer.sx, pointer.sy, haloR);
                grad.addColorStop(0, `rgba(124, 200, 255, ${(pointer.energy * 0.14).toFixed(3)})`);
                grad.addColorStop(0.5, `rgba(56, 189, 248, ${(pointer.energy * 0.05).toFixed(3)})`);
                grad.addColorStop(1, 'rgba(47, 125, 255, 0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                if (Number.isFinite(haloR) && haloR > 0) ctx.arc(pointer.sx, pointer.sy, haloR, 0, Math.PI * 2);
                ctx.fill();
            }

            // 2. Despertar dos nós '+' da malha óptica 48px
            drawAwakenedMeshNodes(pointer.sx, pointer.sy, pointer.energy);

            // 3. Filete sedoso de luz líquida
            drawLiquidComet(now);

            // 4. Micro-partículas cristalinas
            drawMotes(now);

            // 5. Micro-halo óptico no clique
            drawClickPulses(now);

            // Hiberna automaticamente quando nada está em movimento (0% CPU ocioso)
            if (pointer.energy < 0.015 && trail.length === 0 && motes.length === 0 && pulses.length === 0) {
                ctx.clearRect(0, 0, width, height);
                rafId = null;
                return;
            }

            rafId = requestAnimationFrame(render);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initCursorFx, { once: true });
    } else {
        initCursorFx();
    }
})();
