/* Prescript — A pena assina o check. */
(() => {
    'use strict';

    const { gsap, DrawSVGPlugin, MotionPathPlugin } = window;
    const canSign = gsap && DrawSVGPlugin && MotionPathPlugin;
    if (canSign) gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin);

    // Cache das medidas estáticas do template SVG para evitar reflow síncrono a cada impressão.
    let cachedGeom = null;
    function getSvgGeometry(flight, guide) {
        if (cachedGeom) return cachedGeom;
        const air = flight.getAttribute('d');
        const mark = guide.getAttribute('d');
        const airLen = flight.getTotalLength();
        const markLen = guide.getTotalLength();
        const descent = document.createElementNS(guide.namespaceURI, 'path');
        descent.setAttribute('d', mark.split(/(?=C)/).slice(0, 3).join(''));
        const turnLen = descent.getTotalLength();
        cachedGeom = { air, mark, airLen, markLen, turnLen };
        return cachedGeom;
    }

    function sign(dialog, timeline) {
        const find = selector => dialog.querySelector(selector);
        const logo = part => find('[data-logo="' + part + '"]');
        const paper = logo('p'), ink = logo('ink'), nib = logo('nib'), x = logo('x');
        const tilt = find('.ps-tilt'), glint = find('.ps-glint'), spin = find('.ps-spin');
        const flight = find('.ps-flight'), guide = find('.ps-guide'), wake = find('.ps-cursor');
        const veil = find('.print-veil'), seal = find('.print-seal'), halo = find('.ps-halo');
        const label = find('#print-confirmed-label'), ripple = find('.ps-ripple');
        const stream = find('.ps-stream'), lift = find('.ps-lift');
        const drops = dialog.querySelectorAll('.ps-drops circle');

        const optics = find('.ps-optics'), bloom = find('.ps-bloom');
        const light = find('.ps-flare'), hit = find('.ps-impact');
        const medallion = find('.ps-medallion'), ringProgress = find('.ps-ring-progress');
        // O vértice divide a guia em dois trechos com tangente horizontal comum.
        const { air, mark, airLen, markLen, turnLen } = getSvgGeometry(flight, guide);
        const unit = 6000;
        const contact = airLen / unit, corner = (airLen + turnLen) / unit;
        const release = .340, touchdown = .765, impact = .930, end = 1.240;
        const core = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

        gsap.set(seal, { transformOrigin: '50% 50%', opacity: 0, rotation: 176, scale: .52, force3D: true });
        gsap.set(optics, { force3D: true });
        gsap.set([nib, wake], { x: 1880, y: 318 });
        gsap.set([tilt, bloom], { svgOrigin: '0 0' });
        gsap.set(paper, { svgOrigin: '1024 1024' });
        gsap.set(x, { svgOrigin: '1289 1558' });
        gsap.set([ripple, hit], { svgOrigin: '753 1543', scale: .08 });
        const pressure = find('.ps-pressure');
        gsap.set(pressure, { svgOrigin: '780 1420', scale: .001, opacity: 1 });
        gsap.set(light, { svgOrigin: '1682 499', scale: .18 });
        gsap.set([guide, flight], { drawSVG: '0% 0%' });
        if (medallion) gsap.set(medallion, { svgOrigin: '1024 1024', scale: .84, opacity: 0 });
        if (ringProgress) gsap.set(ringProgress, { drawSVG: '0% 0%', opacity: 0 });
        gsap.set([veil, halo, label, ripple, glint, bloom, hit, light, ...drops], { opacity: 0 });
        gsap.set(veil, { force3D: true });
        gsap.set(label, { y: 12, scale: .97, force3D: true });

        // A tangente inicial do voo é perpendicular ao raio do giro.
        // O ponto de contato em (188,961) compartilha a tangente (23,15) com o check.
        // O relógio interno percorre distâncias reais no SVG, com velocidade constante.
        const travel = (path, length) => ({ motionPath: { path, resolution: 48 }, duration: length / unit });
        core.to([nib, wake], travel(air, airLen), 0)
            .to(flight, { drawSVG: '0% 100%', duration: contact }, 0)
            .to([nib, wake], travel(mark, markLen), contact)
            .to(guide, { drawSVG: '0% 100%', duration: markLen / unit }, contact)
            // Conserva a tinta depositada na curva interna enquanto a guia muda de direção.
            .to(pressure, { scale: 1, duration: .043, ease: 'power1.out' }, corner - .014)
            .to(find('.ps-turn'), { x: 435, duration: .045, ease: 'power1.in' }, corner)
            .to(paper, { scale: .81, x: -221, y: -76, rotation: -11,
                duration: contact * .97, ease: 'power1.inOut' }, 0)
            .to(dialog.querySelectorAll('.ps-front'), { x: -2050, duration: contact * 1.08 }, 0)
            .to(stream, { opacity: 1, duration: .025, ease: 'power2.out' }, 0)
            .to(stream, { opacity: 0, duration: .11, ease: 'power1.inOut' }, contact - .028);

        // Remapeamento por velocidade. Cada nó especifica tempo e velocidade da ponta.
        // Integramos smoothstep para que posição, velocidade e aceleração coincidam nas junções.
        // Um pico livre por trecho absorve as diferenças de comprimento medidas pelo navegador.
        const down = 3650, press = 1310, leave = 920;
        const keys = [
            [release, 0], [.445, 5230], [.553, null], [.684, 4330], [touchdown, down],
            [.854, null], [impact, press], [1.040, null], [1.159, 2100], [end, leave]
        ];
        function fitPeak(start, peak, stop, length) {
            for (let i = start; i < stop; i++) {
                const [a, u] = keys[i], [b, v] = keys[i+1];
                length -= (b - a) * ((u ?? 0) + (v ?? 0)) / 2;
            }
            keys[peak][1] = 2 * length / (keys[peak+1][0] - keys[peak-1][0]);
        }
        fitPeak(0, 2, 4, airLen);
        fitPeak(4, 5, 6, turnLen);
        fitPeak(6, 7, 9, markLen - turnLen);
        let distance = 0;
        for (let i = 0; i < keys.length - 1; i++) {
            const [start, u] = keys[i], [stop, v] = keys[i+1];
            const duration = stop - start, avg = (u + v) * .5;
            const ease = t => (u*t + (v-u)*t*t*t*(1 - t*.5)) / avg;
            distance += avg * duration;
            timeline.to(core, { time: distance / unit, duration, ease }, start);
        }

        // A marca se abre em um arco. A rotação ainda carrega a ponta durante 195 ms.
        timeline.to(halo, { opacity: 1, duration: .32, ease: 'power2.out' }, .025)
            .to(seal, { rotation: 0, duration: .51, ease: 'power2.out' }, .025)
            .to(seal, { scale: 1, duration: release - .025, ease: 'power3.out' }, .025)
            .to(spin, { opacity: .92, duration: .138, ease: 'power2.out' }, .048)
            .to(spin, { opacity: 0, duration: .178, ease: 'power1.inOut' }, release - .016)
            .to(find('.ps-reflection'), { x: 2260, duration: .25, ease: 'power2.inOut' }, .138)
            .to(glint, { opacity: .89, duration: .16, ease: 'power2.out' }, .04)
            .to(bloom, { opacity: .49, duration: .17, ease: 'power2.out' }, .065);

        // A câmera acompanha a tinta. Só a arte se aproxima, o texto mantém sua referência.
        const smooth = t => t*t*t*(10 + t*(6*t - 15));
        timeline.to(optics, { scale: 1.105, duration: .315, ease: 'power2.out' }, .025)
            .to(optics, { scale: .956, yPercent: 2, rotation: -2,
                duration: .53, ease: smooth }, release)
            .to(optics, { scale: 1.119, yPercent: -.6, rotation: .6,
                duration: .265, ease: smooth }, impact - .027)
            .to(optics, { scale: 1.026, yPercent: 0, rotation: 0,
                duration: .362, ease: smooth }, 1.168);

        // A tinta se recolhe até o instante em que seu último segmento toca a pena.
        const pickUp = 74, retract = pickUp / unit;
        core.to(ink, { motionPath: { path: air, end: pickUp / airLen, resolution: 48,
                offsetX: -1880, offsetY: -318 }, duration: retract }, 0)
            .to(ink, { opacity: 0, duration: .004 }, retract - .004);
        timeline.to(find('.ps-retract-line'), { drawSVG: '100% 100%', duration: .093,
                ease: 'power1.inOut' }, release - .024)
            .to(x, { opacity: 0, scale: .1, x: -305, y: -477,
                duration: .205, ease: 'power2.in' }, release - .015)
            // Uma única rotação no voo. A mão conserva a inclinação na mudança de direção.
            .to(tilt, { rotation: -205, duration: .429, ease: smooth }, release)
            .to(tilt, { scale: 1.33, duration: .245, ease: smooth }, release)
            .to(tilt, { scale: 1.136, duration: .257, ease: smooth }, .585)
            .to(tilt, { scaleY: 1.069, scaleX: 1.159, duration: .088, ease: smooth }, .842)
            .to(tilt, { scaleX: 1.136, scaleY: 1.136, duration: .112, ease: smooth }, impact)
            .to(tilt, { rotation: -191, duration: .64, ease: smooth }, .769);

        // Acúmulo na curva, expansão da tinta e reflexo na subida.
        timeline.to(bloom, { opacity: .95, scale: 1.45, duration: .186, ease: 'power1.inOut' }, release)
            .to(bloom, { opacity: .33, scale: .78, duration: .169, ease: 'power1.inOut' }, .57)
            .to(glint, { opacity: .38, duration: .11, ease: 'power1.inOut' }, touchdown - .03)
            .to(glint, { opacity: .98, duration: .08, ease: 'power2.in' }, impact - .08)
            .to(hit, { scale: 1.47, duration: .4, ease: 'expo.out' }, impact - .021)
            .to(hit, { opacity: .55, duration: .045, ease: 'power2.out' }, impact - .021)
            .to(hit, { opacity: 0, duration: .289, ease: 'power2.out' }, impact + .024)
            .to(ripple, { scale: 1.29, duration: .53, ease: 'expo.out' }, impact)
            .to(ripple, { opacity: .5, duration: .061, ease: 'power2.out' }, impact)
            .to(ripple, { opacity: 0, duration: .431, ease: 'power2.out' }, impact + .061)
            .to(halo, { scale: 1.35, duration: .238, ease: 'power2.out' }, impact)
            .to(halo, { scale: 1, duration: .46, ease: 'power1.inOut' }, impact + .238)
            .to(bloom, { scale: 1.18, opacity: .91, duration: .158, ease: 'power1.inOut' }, impact)
            .to(light, { scale: 1.22, duration: .229, ease: 'expo.out' }, end - .054)
            .to(light, { opacity: .64, duration: .058, ease: 'power2.inOut' }, end - .054)
            .to(light, { opacity: 0, duration: .266, ease: 'power2.out' }, end + .004)
            .to(find('.ps-shine'), { x: 2750, duration: .454, ease: 'power2.inOut' }, end - .102);

        // Cristalização do medalhão Dark Liquid Glass + anel circular sincronizado ao check.
        if (medallion) {
            timeline.to(medallion, { opacity: 1, duration: .26, ease: 'power2.out' }, touchdown + .03)
                .to(medallion, { scale: 1, duration: .44, ease: 'expo.out' }, touchdown + .03);
        }
        if (ringProgress) {
            timeline.to(ringProgress, { opacity: .94, duration: .08, ease: 'power2.out' }, impact - .04)
                .to(ringProgress, { drawSVG: '0% 100%', duration: .44, ease: 'power3.out' }, impact - .04)
                .to(ringProgress, { opacity: .56, duration: .26, ease: 'power2.out' }, end + .04);
        }

        // A tangente final é (329, -291). A elevação começa na mesma velocidade.
        const reach = Math.min(215, 18 * 2048 / seal.clientWidth);
        const dx = reach * .749, dy = reach * -.663, liftTime = .236;
        const slope = leave * liftTime / reach;
        const glide = t => t * (slope + t * (3 - 2*slope + t * (slope - 2)));
        timeline.to(lift, { x: dx, y: dy, duration: liftTime, ease: glide }, end)
            .to(lift, { opacity: 0, duration: .189, ease: 'power2.inOut' }, end + .019);

        const flecks = [[-104, -117], [36, -158], [127, -27]];
        drops.forEach((dot, i) => {
            const start = end - .023 + i * .012;
            const [dx, dy] = flecks[i];
            gsap.set(dot, { transformOrigin: '50% 50%' });
            timeline.to(dot, { opacity: .57, duration: .042, ease: 'power2.out' }, start)
                .to(dot, { x: dx, y: dy, duration: .277, ease: 'power3.out' }, start)
                .to(dot, { opacity: 0, scale: .16, duration: .22, ease: 'power2.in' }, start + .042);
        });
        return core;
    }

    function motionMode() {
        const isRed = window.PrescriptMotion
            ? window.PrescriptMotion.isReduced()
            : matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!canSign || isRed) return 'static';
        try { return localStorage.getItem('prescript_print_motion') || 'full'; }
        catch { return 'full'; }
    }

    let dismissCurrent;
    function showPrintSuccess(onFinish, { slow = false, message } = {}) {
        dismissCurrent?.();
        const dialog = document.getElementById('print-confirmation')?.content.firstElementChild?.cloneNode(true);
        if (!dialog?.showModal || document.hidden) {
            onFinish?.();
            return;
        }
        const seal = dialog.querySelector('.print-seal');
        const veil = dialog.querySelector('.print-veil');
        const label = dialog.querySelector('#print-confirmed-label');
        if (message) label.textContent = message;
        let timeline, motion, core, timer, rafId = 0, finished = false;
        const events = new AbortController();
        const finish = () => {
            if (finished) return;
            finished = true;
            dismissCurrent = null;
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            clearTimeout(timer);
            events.abort();
            timeline?.kill();
            motion?.kill();
            core?.kill();
            dialog.close();
            dialog.remove();
            onFinish?.();
        };
        dismissCurrent = finish;
        const { signal } = events;
        dialog.addEventListener('click', finish, { signal });
        dialog.addEventListener('cancel', finish, { signal });
        dialog.addEventListener('close', finish, { signal });
        document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); }, { signal });
        window.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) finish();
        }, { capture: true, signal });

        try {
            const mode = motionMode();
            const quick = mode === 'quick';
            dialog.classList.toggle('is-quick', quick);
            document.body.appendChild(dialog);
            dialog.showModal();
            if (mode === 'static') {
                dialog.classList.add('is-static');
                const fade = { opacity: [0, 1, 1, 0], offset: [0, .14, .82, 1] };
                veil.animate(fade, { duration: 680, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
                seal.animate(fade, { duration: 680, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).onfinish = finish;
                timer = setTimeout(finish, 860);
                return;
            }

            // Compartilha a curva de velocidade. Ágil, fluida e contínua, sem pausa morta no final.
            motion = gsap.timeline({ paused: true });
            core = sign(dialog, motion);
            const start = quick ? .765 : 0;
            const speed = quick ? 2.10 : 2.05;
            const exit = quick ? .72 : 1.12;
            const fade = quick ? .13 : .17;
            const captionAt = quick ? .08 : .46;
            timeline = gsap.timeline({ paused: true, onComplete: finish });
            if (start === 0) {
                motion.paused(false).timeScale(speed);
                timeline.add(motion, 0);
            } else {
                motion.time(start);
                timeline.to(motion, { time: motion.duration(), duration: (motion.duration() - start) / speed, ease: 'none' }, 0);
            }
            timeline
                .to(veil, { opacity: 1, duration: quick ? .08 : .11, ease: 'power3.out' }, 0)
                .to(seal, { opacity: 1, duration: .07, ease: 'power2.out' }, quick ? 0 : .01)
                .to(label, { y: 0, scale: 1, opacity: 1, duration: quick ? .16 : .21, ease: 'expo.out' }, captionAt)
                .to(seal, { y: -10, scale: .965, opacity: 0, duration: fade, ease: 'power2.in', force3D: true }, exit - fade - .015)
                .to(veil, { opacity: 0, duration: fade, ease: 'power2.inOut' }, exit - fade);

            const scale = slow ? .35 : 1;
            timeline.timeScale(scale);
            // Aguarda 2 rAFs para o Chrome finalizar a promoção da camada do <dialog> antes do frame 1 (zero salto inicial).
            rafId = requestAnimationFrame(() => {
                if (finished) return;
                rafId = requestAnimationFrame(() => {
                    rafId = 0;
                    if (finished) return;
                    timeline.play(0);
                });
            });
            timer = setTimeout(finish, exit * 1000 / scale + 850);
        } catch (error) {
            console.warn('Prescript: animação de impressão indisponível.', error);
            finish();
        }
    }

    // Pré-aquece o parser de curvas SVG do MotionPathPlugin em tempo ocioso (zero impacto visual).
    if (canSign && typeof MotionPathPlugin?.stringToRawPath === 'function') {
        const warm = () => {
            try {
                const tpl = document.getElementById('print-confirmation')?.content;
                const f = tpl?.querySelector('.ps-flight')?.getAttribute('d');
                const g = tpl?.querySelector('.ps-guide')?.getAttribute('d');
                if (f) MotionPathPlugin.stringToRawPath(f);
                if (g) MotionPathPlugin.stringToRawPath(g);
            } catch (_) {}
        };
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(warm, { timeout: 2500 });
        } else {
            setTimeout(warm, 1800);
        }
    }

    window.showPrintSuccess = showPrintSuccess;

    // Prévia isolada do fluxo de impressão. Não grava dados nem limpa o formulário.
    if (new URLSearchParams(location.search).get('testPrint') === '1') {
        const controls = document.createElement('aside');
        controls.id = 'test-print-success';
        controls.innerHTML = '<button type="button">Testar animação</button>' +
            '<label><input type="checkbox"> Câmera lenta</label>';
        controls.querySelector('button').onclick = () => {
            showPrintSuccess(undefined, { message: 'Prévia da confirmação', slow: controls.querySelector('input').checked });
        };
        document.body.appendChild(controls);
    }
})();
