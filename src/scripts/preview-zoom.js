/* ==========================================================================
   PREVIEW ZOOM & PAN
   --------------------------------------------------------------------------
   • Clique + segure + arraste  → move apenas o pré-visualizador da receita
   • Bolinha do mouse (scroll)  → zoom centrado no ponteiro
   • Botão do meio + arraste    → move mesmo sobre campos editáveis
   • Duplo clique no fundo      → volta para 100%
   • HUD com percentual, +/−, "ajustar à tela" e bloqueio (cadeado)
   Módulo independente: não altera a renderização das receitas.
   ========================================================================== */
(function () {
    'use strict';

    var MIN_ZOOM = 0.25;
    var MAX_ZOOM = 5;
    var BTN_STEP = 1.2;
    var KEEP_VISIBLE = 120;     // px mínimos da receita que ficam sempre visíveis
    var DRAG_THRESHOLD = 3;     // px antes de considerar arraste (preserva cliques)
    var LS_LOCK = 'pz_preview_locked';
    var LS_HINT = 'pz_preview_hint_seen';

    var ICONS = {
        unlocked: '<svg class="pz-ico pz-ico-unlocked" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 7.75-1.4"/></svg>',
        locked: '<svg class="pz-ico pz-ico-locked" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none"/></svg>',
        minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
        fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg>'
    };

    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

    function init() {
        var pane = document.querySelector('.preview-pane');
        var el = document.getElementById('preview-container');
        if (!pane || !el || pane.dataset.pzReady) return;
        pane.dataset.pzReady = '1';

        /* ---------------- Estado ---------------- */
        var lastSheetKind = 'a4-half';
        var baseScale = readBaseScale(el);           // escala nativa ideal para a folha visível = "100%"
        var committedTotal = baseScale;              // zoom CSS atualmente consolidado na folha
        var baseMeasured = pane.offsetWidth > 0;     // só é confiável com o painel visível
        var target = { s: 1, x: 0, y: 0 };
        var current = { s: 1, x: 0, y: 0 };
        var locked = true;
        try {
            // Garante padrão "Edição travada" (limpa estado legado destravado uma única vez)
            if (localStorage.getItem('pz_default_locked_v1') !== '1') {
                localStorage.setItem('pz_default_locked_v1', '1');
                localStorage.setItem('pz_unlock_default', '0');
                localStorage.setItem(LS_LOCK, '1');
                localStorage.setItem('cerebrum_lock_unlocked', 'false');
            }
            // Inicia SEMPRE travado por padrão, exceto se o usuário ativar explicitamente "Destravado por padrão" nas Configurações
            var unlockDefault = localStorage.getItem('pz_unlock_default') === '1';
            locked = !unlockDefault;
            localStorage.setItem(LS_LOCK, locked ? '1' : '0');
        } catch(e) {} 
        var rafId = null;
        var drag = null;
        var suppressClick = false;
        var activeTimer = null;

        /* ---------------- UI ---------------- */
        var frame = document.createElement('div');
        frame.className = 'pz-frame';

        var currentLimit = parseInt(localStorage.getItem('cerebrum_meds_limit'));
        if (isNaN(currentLimit) || currentLimit < 1 || currentLimit > 8) currentLimit = 5;

        var hud = document.createElement('div');
        hud.className = 'pz-hud pz-intro';
        hud.id = 'pz-hud';
        hud.setAttribute('role', 'toolbar');
        hud.setAttribute('aria-label', 'Controles de zoom do pré-visualizador');
        hud.innerHTML =
            '<div class="pz-group pz-limit-group" id="pz-limit-group">' +
                '<button type="button" class="pz-btn" id="pz-limit-toggle" title="Configurar itens por folha" aria-label="Configurar itens por folha" aria-haspopup="dialog" aria-expanded="false">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>' +
                '</button>' +
                '<div class="pz-limit-popover" id="pz-limit-popover" role="dialog" aria-label="Itens por folha">' +
                    '<div class="pz-lp-head">' +
                        '<div class="pz-lp-title-wrap">' +
                            '<span class="pz-lp-ico" aria-hidden="true">' +
                                '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>' +
                            '</span>' +
                            '<div>' +
                                '<div class="pz-lp-title">Itens por folha</div>' +
                                '<div class="pz-lp-sub">Ajuste automático da fonte</div>' +
                            '</div>' +
                        '</div>' +
                        '<span class="pz-lp-val-pill" id="pz-limit-val">' + currentLimit + '</span>' +
                    '</div>' +
                    '<div class="pz-lp-slider-wrap">' +
                        '<div class="pz-lp-track-box">' +
                            '<div class="pz-lp-track-bg" aria-hidden="true">' +
                                '<div class="pz-lp-track-fill" id="pz-limit-fill"></div>' +
                            '</div>' +
                            '<input type="range" class="pz-lp-range" id="pz-limit-slider" min="1" max="8" step="1" value="' + currentLimit + '" aria-label="Quantidade de medicamentos por folha">' +
                        '</div>' +
                        '<div class="pz-lp-scale" id="pz-limit-scale">' +
                            [1, 2, 3, 4, 5, 6, 7, 8].map(function(n) {
                                var active = n === currentLimit;
                                return '<button type="button" class="pz-lp-tick' + (active ? ' is-active' : '') + (n === 5 ? ' is-rec' : '') + '" data-limit-n="' + n + '" aria-label="' + n + ' itens por folha">' + n + '</button>';
                            }).join('') +
                        '</div>' +
                    '</div>' +
                    '<div class="pz-lp-foot">' +
                        '<span class="pz-lp-density" id="pz-limit-density"></span>' +
                        '<button type="button" class="pz-lp-reset" id="pz-limit-reset">Padrão (5)</button>' +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div class="pz-group hidden" id="preview-floating-actions">' +
                '<button type="button" class="pz-btn" id="btn-copy-preview" onclick="window.App && window.App.copyPrescription && window.App.copyPrescription()" title="Copiar prescrição formatada" aria-label="Copiar prescrição">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                        '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>' +
                    '</svg>' +
                '</button>' +
            '</div>' +
            '<span class="pz-sep"></span>' +
            '<div class="pz-group" id="nav-controls">' +
                '<button type="button" class="pz-btn" id="prev-page" title="Página anterior" onclick="window.App && window.App.changePage && window.App.changePage(-1)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg></button>' +
                '<span class="pz-pct" style="cursor:default; min-width: 85px; text-align:center;" aria-label="Página atual da receita"><span class="pz-pct-val" id="page-indicator">Página 1 de 1</span></span>' +
                '<button type="button" class="pz-btn" id="next-page" title="Próxima página" aria-label="Próxima página" onclick="window.App && window.App.changePage && window.App.changePage(1)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></button>' +
            '</div>' +
            '<span class="pz-sep"></span>' +
            '<div class="pz-group">' +
                '<button type="button" class="pz-btn" id="pz-zoom-out" title="Diminuir zoom" aria-label="Diminuir zoom">' + ICONS.minus + '</button>' +
                '<button type="button" class="pz-pct" id="pz-zoom-pct" title="Clique para voltar a 100%" aria-label="Nível de zoom">' +
                    '<span class="pz-pct-val" id="pz-zoom-val">100%</span>' +
                    '<span class="pz-pct-track"><span class="pz-pct-fill" id="pz-zoom-fill"></span></span>' +
                '</button>' +
                '<button type="button" class="pz-btn" id="pz-zoom-in" title="Aumentar zoom" aria-label="Aumentar zoom">' + ICONS.plus + '</button>' +
                '<span class="pz-sep"></span>' +
                '<button type="button" class="pz-btn" id="pz-zoom-fit" title="Ajustar folha A4 à tela" aria-label="Ajustar folha A4 à tela">' + ICONS.fit + '</button>' +
                '<span class="pz-sep"></span>' +
                '<button type="button" class="pz-btn pz-lock" id="pz-lock-btn" title="Edição travada — impede arrastar ou mover a folha A4. Clique para destravar." aria-label="Edição travada — clique para destravar a movimentação da folha A4" aria-pressed="true">' +
                    ICONS.unlocked + ICONS.locked +
                    '<span class="pz-lock-label">Edição travada</span>' +
                '</button>' +
            '</div>';

        var pageNavAnchor = document.createElement('div');
        pageNavAnchor.className = 'pz-page-nav-anchor';
        pageNavAnchor.id = 'pz-page-nav-anchor';

        var pageNavHud = document.createElement('nav');
        pageNavHud.id = 'pz-page-nav-hud';
        pageNavHud.className = 'pz-page-nav-hud';
        pageNavAnchor.appendChild(pageNavHud);

        function ensurePageNavInit() {
            if (window.PrescriptPageNavLG && typeof window.PrescriptPageNavLG.init === 'function') {
                window.PrescriptPageNavLG.init(pane, pageNavHud, pageNavAnchor);
            }
        }

        var navDomRaf = 0;
        function updatePageNavPillsNow() {
            navDomRaf = 0;
            // Evita trabalho de layout quando a prévia está oculta (Agenda/RT/Manual)
            var bcl = document.body && document.body.classList;
            if (bcl && (bcl.contains('agenda-mode-active') || bcl.contains('rt-mode-active') || bcl.contains('manual-mode-active'))) {
                return;
            }
            ensurePageNavInit();
            var pageInd = hud.querySelector('#page-indicator');
            // textContent evita reflow síncrono forçado de innerText sobre 9.600+ regras CSS
            var text = pageInd ? (pageInd.textContent || '').trim() : '';
            var match = text.match(/(\d+)\s*(?:de|\/)\s*(\d+)/i);
            var current = match ? parseInt(match[1], 10) : 1;
            var total = match ? parseInt(match[2], 10) : 0;

            if (window.PrescriptPageNavLG && typeof window.PrescriptPageNavLG.update === 'function') {
                window.PrescriptPageNavLG.update(current, total);
            }
        }
        function schedulePageNavPills() {
            if (navDomRaf) return;
            navDomRaf = requestAnimationFrame(updatePageNavPillsNow);
        }
        window.updatePageNavPills = schedulePageNavPills;

        var pageInd = hud.querySelector('#page-indicator');
        if (pageInd) {
            var pageObserver = new MutationObserver(schedulePageNavPills);
            pageObserver.observe(pageInd, { childList: true, characterData: true, subtree: true });
        }

        // Atualiza cápsula de páginas quando folhas (Guia, LME, 6 meses, Lote) entram ou saem
        var sheetListObserver = new MutationObserver(schedulePageNavPills);
        sheetListObserver.observe(el, { childList: true });

        pane.appendChild(frame);
        pane.appendChild(pageNavAnchor);
        pane.appendChild(hud);
        ensurePageNavInit();
        pane.classList.add('pz-enabled');
        pane.scrollTop = 0;


        var limitGroup = hud.querySelector('#pz-limit-group');
        var limitSlider = hud.querySelector('#pz-limit-slider');
        var limitFill = hud.querySelector('#pz-limit-fill');
        var limitScale = hud.querySelector('#pz-limit-scale');
        var limitVal = hud.querySelector('#pz-limit-val');
        var limitDensity = hud.querySelector('#pz-limit-density');
        var limitReset = hud.querySelector('#pz-limit-reset');
        var limitToggle = hud.querySelector('#pz-limit-toggle');

        var getDensityLabel = function(n) {
            if (n <= 3) return 'Fonte grande';
            if (n <= 5) return 'Padrão equilibrado';
            return 'Compacta a partir do 6º';
        };

        var applyLimitValue = function(num, triggerRender) {
            var n = Math.max(1, Math.min(8, parseInt(num, 10) || 5));
            var pct = ((n - 1) / 7) * 100;
            if (limitSlider) limitSlider.value = String(n);
            if (limitFill) limitFill.style.width = pct.toFixed(2) + '%';
            if (limitVal) limitVal.textContent = String(n);
            if (limitDensity) limitDensity.textContent = getDensityLabel(n);
            if (limitReset) limitReset.style.visibility = (n === 5) ? 'hidden' : 'visible';
            if (limitScale) {
                limitScale.querySelectorAll('[data-limit-n]').forEach(function(btn) {
                    var isAct = parseInt(btn.getAttribute('data-limit-n'), 10) === n;
                    btn.classList.toggle('is-active', isAct);
                });
            }
            if (triggerRender) {
                localStorage.setItem('cerebrum_meds_limit', String(n));
                if (window.App && window.App.render) window.App.render();
            }
        };

        applyLimitValue(currentLimit, false);

        if (limitSlider) {
            limitSlider.addEventListener('input', function(e) {
                e.stopPropagation();
                applyLimitValue(limitSlider.value, true);
            });
            limitSlider.addEventListener('pointerdown', function(e) {
                e.stopPropagation();
            });
        }

        if (limitScale) {
            limitScale.querySelectorAll('[data-limit-n]').forEach(function(btn) {
                btn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    applyLimitValue(btn.getAttribute('data-limit-n'), true);
                });
            });
        }

        if (limitReset) {
            limitReset.addEventListener('click', function(e) {
                e.stopPropagation();
                applyLimitValue(5, true);
            });
        }

        function syncHudPopoverState() {
            var anyOpen = !!(
                (limitGroup && limitGroup.classList.contains('is-open')) ||
                hud.querySelector('.is-open .pz-limit-popover, [role="dialog"].is-open, [aria-haspopup][aria-expanded="true"]')
            );
            if (anyOpen) {
                pane.setAttribute('data-popover-open', 'true');
            } else {
                pane.removeAttribute('data-popover-open');
            }
            if (window.PrescriptPageNavLG && typeof window.PrescriptPageNavLG.setSuppressed === 'function') {
                window.PrescriptPageNavLG.setSuppressed(anyOpen);
            }
        }

        limitToggle.addEventListener('click', function(e) {
            e.stopPropagation();
            var isOpen = limitGroup.classList.toggle('is-open');
            limitToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            syncHudPopoverState();
        });

        document.addEventListener('click', function(e) {
            if (!limitGroup.contains(e.target) && limitGroup.classList.contains('is-open')) {
                limitGroup.classList.remove('is-open');
                limitToggle.setAttribute('aria-expanded', 'false');
                syncHudPopoverState();
            }
        });
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && limitGroup.classList.contains('is-open')) {
                limitGroup.classList.remove('is-open');
                limitToggle.setAttribute('aria-expanded', 'false');
                syncHudPopoverState();
            }
        });
        var lockBtn = hud.querySelector('#pz-lock-btn');
        var btnOut = hud.querySelector('#pz-zoom-out');
        var btnIn = hud.querySelector('#pz-zoom-in');
        var btnFit = hud.querySelector('#pz-zoom-fit');
        var btnPct = hud.querySelector('#pz-zoom-pct');
        var valEl = hud.querySelector('#pz-zoom-val');
        var fillEl = hud.querySelector('#pz-zoom-fill');

        /* ---------------- Geometria ---------------- */
        function isPatientsOrHiddenView() {
            var sb = document.getElementById('prescription-pro-sidebar');
            return !!(
                document.body.classList.contains('agenda-mode-active') ||
                pane.classList.contains('is-history-empty') ||
                pane.classList.contains('is-history-preview') ||
                (sb && sb.classList.contains('is-prontuario-active'))
            );
        }

        function getSheetMetrics() {
            var page = visiblePage();
            if (page && page.classList) {
                if (page.classList.contains('ward-landscape-page')) {
                    return { kind: 'ward', w: 1122, h: 793 };
                }
                if (page.classList.contains('vsg-a4-page') && page.querySelector(':scope > .pq-sheet')) {
                    return { kind: 'guide-single', w: 794, h: 561 };
                }
                if (page.classList.contains('lme-bg-page') || page.classList.contains('vsg-a4-page')) {
                    return { kind: 'a4-full', w: 794, h: 1123 };
                }
            }
            return { kind: 'a4-half', w: 397, h: 561 };
        }

        function readBaseScale(node) {
            var p = pane.getBoundingClientRect();
            var ph = p && p.height ? p.height : window.innerHeight;
            var pw = p && p.width ? p.width : (window.innerWidth * 0.5);
            var m = getSheetMetrics();
            var multiExtra = pane.classList.contains('has-multi-pages') ? 46 : 0;
            lastSheetKind = m.kind;

            if (m.kind === 'ward') {
                // Folha de Internamento paisagem (1122x793): centralizada entre a dica superior e o HUD/navegador inferior
                var wAvailW = Math.max(260, pw - 44);
                var wAvailH = Math.max(240, ph - (176 + multiExtra));
                var wIdeal = Math.min(1.04, wAvailW / m.w, wAvailH / m.h);
                return clamp(wIdeal, 0.38, 1.04);
            }
            if (m.kind === 'a4-full' || m.kind === 'guide-single') {
                // Folha A4 inteira (LME / Guia Visual: 794x1123): escala única vetorial sem colisão com a cápsula inferior
                var fPadV = (document.body.classList.contains('lme-mode-active') ? 168 : 148) + multiExtra;
                var fAvailW = Math.max(260, pw - 84);
                var fAvailH = Math.max(240, ph - fPadV);
                var fIdeal = Math.min(0.95, fAvailW / m.w, fAvailH / m.h);
                return clamp(fIdeal, m.kind === 'guide-single' ? 0.32 : 0.42, 0.95);
            }
            // Receituário comum (397x561): padding e escala proporcionais à altura/largura da tela
            var isCompactUi = document.documentElement && document.documentElement.getAttribute('data-ui-scale') === 'compact';
            var padV = isCompactUi ? clamp(ph * 0.19, 96, 188) : clamp(ph * 0.15, 88, 136);
            var padH = isCompactUi ? clamp(pw * 0.14, 44, 120) : clamp(pw * 0.12, 40, 96);
            var maxScale = isCompactUi ? 1.14 : 1.28;
            var minScale = 0.62;
            var byHeight = (ph - (padV + multiExtra)) / m.h;
            var byWidth = (pw - padH) / m.w;
            var ideal = Math.min(maxScale, byHeight, byWidth);
            return clamp(ideal, minScale, maxScale);
        }

        // Posição na tela do ponto de origem (topo-centro) SEM translação aplicada
        function layoutOrigin() {
            var r = el.getBoundingClientRect();
            return { x: r.left + r.width / 2 - current.x, y: r.top - current.y };
        }

        // Calcula a translação para que o ponto da tela (cx, cy) fique fixo ao trocar de escala
        function zoomAt(newScale, cx, cy, immediate) {
            newScale = clamp(newScale, MIN_ZOOM, MAX_ZOOM);
            var o = layoutOrigin();
            var curTotal = baseScale * current.s;
            var lx = (cx - (o.x + current.x)) / curTotal;
            var ly = (cy - (o.y + current.y)) / curTotal;
            var newTotal = baseScale * newScale;
            target.s = newScale;
            target.x = cx - o.x - newTotal * lx;
            target.y = cy - o.y - newTotal * ly;
            constrain(o);
            commit(immediate);
        }

        // Impede que a receita seja arrastada para fora da área visível
        function constrain(o) {
            if (document.body.classList.contains('agenda-mode-active')) return;
            if (pane.classList.contains('is-history-empty')) return;
            if (!pane.offsetWidth || !pane.offsetHeight) return;
            var p = pane.getBoundingClientRect();
            if (!p.width || !p.height) return;
            var er = el.getBoundingClientRect();
            if (!er.width || !er.height) return;
            o = o || { x: er.left + er.width / 2 - current.x, y: er.top - current.y };
            var curTotal = baseScale * current.s;
            var targetTotal = baseScale * target.s;
            var w = curTotal > 0 ? (er.width / curTotal) * targetTotal : er.width;
            var h = curTotal > 0 ? (er.height / curTotal) * targetTotal : er.height;
            var keepX = Math.min(KEEP_VISIBLE, w / 2, p.width / 2);
            var keepY = Math.min(KEEP_VISIBLE, h / 2, p.height / 2);
            var minX = p.left + keepX - (o.x + w / 2);
            var maxX = p.right - keepX - (o.x - w / 2);
            var minY = p.top + keepY - (o.y + h);
            var maxY = p.bottom - keepY - o.y;
            if (minX <= maxX) target.x = clamp(target.x, minX, maxX);
            if (minY <= maxY) target.y = clamp(target.y, minY, maxY);
        }

        function visiblePage() {
            return el.querySelector(
                '.ward-print-wrapper:not(.hidden):not(.page-inactive-pro):not(.ward-extra-copy) .ward-landscape-page, ' +
                '.a4-page:not(.hidden):not(.page-inactive-pro), ' +
                '.lme-bg-page:not(.hidden):not(.page-inactive-pro), ' +
                '.a4-page-pro:not(.hidden):not(.page-inactive-pro)'
            ) || el;
        }

        /* ---------------- Render / animação híbrida (60fps GPU no gesto + CSS zoom vetorial em repouso) ---------------- */
        var isPrinting = false;
        function isPrintActive() {
            return isPrinting || (window.matchMedia && window.matchMedia('print').matches);
        }

        function setContainerTranslate(x, y, scaleDelta) {
            var hasScale = scaleDelta !== undefined && Math.abs(scaleDelta - 1) > 0.0005;
            if (hasScale) {
                el.style.setProperty(
                    'transform',
                    'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) scale(' + scaleDelta.toFixed(4) + ')',
                    'important'
                );
                return;
            }
            var rx = Math.round(x);
            var ry = Math.round(y);
            if (rx === 0 && ry === 0) {
                el.style.setProperty('transform', 'none', 'important');
            } else {
                el.style.setProperty('transform', 'translate(' + rx + 'px,' + ry + 'px)', 'important');
            }
        }

        function commitCrisp() {
            if (!baseMeasured || isPrintActive()) return;
            var targetTotal = baseScale * current.s;
            var needsZoomSwap = Math.abs(targetTotal - committedTotal) > 0.0005 ||
                                !el.style.getPropertyValue('--pz-sheet-zoom');

            if (needsZoomSwap) {
                var page = visiblePage();
                var keepAnchor = (Math.abs(current.x) > 0.5 || Math.abs(current.y) > 0.5) && page && page !== el;
                var before = keepAnchor ? page.getBoundingClientRect() : null;
                var beforeCx = before ? (before.left + before.width / 2) : 0;
                var beforeTop = before ? before.top : 0;

                committedTotal = targetTotal;
                el.style.setProperty('--pz-sheet-zoom', committedTotal.toFixed(4));
                setContainerTranslate(current.x, current.y, 1);

                if (before && before.width > 0) {
                    var after = page.getBoundingClientRect();
                    if (after.width > 0) {
                        var dx = beforeCx - (after.left + after.width / 2);
                        var dy = beforeTop - after.top;
                        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                            current.x += dx;
                            current.y += dy;
                            target.x = current.x;
                            target.y = current.y;
                            setContainerTranslate(current.x, current.y, 1);
                        }
                    }
                }
            } else {
                setContainerTranslate(current.x, current.y, 1);
            }
            if (window.PrescriptPageNavLG && typeof window.PrescriptPageNavLG.syncOverPaperState === 'function') {
                window.PrescriptPageNavLG.syncOverPaperState();
            }
        }

        function apply(isLiveGesture) {
            if (!baseMeasured || isPrintActive()) return;
            if (!isLiveGesture) {
                commitCrisp();
                return;
            }
            var curTotal = baseScale * current.s;
            var delta = committedTotal > 0 ? (curTotal / committedTotal) : 1;
            setContainerTranslate(current.x, current.y, delta);
        }

        function isReducedMotionZoom() {
            if (window.PrescriptMotion && typeof window.PrescriptMotion.isReduced === 'function') {
                return window.PrescriptMotion.isReduced();
            }
            return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        }

        function tick() {
            if (isReducedMotionZoom()) {
                current.s = target.s; current.x = target.x; current.y = target.y;
                rafId = null;
                commitCrisp();
                return;
            }
            var k = 0.24;
            current.s += (target.s - current.s) * k;
            current.x += (target.x - current.x) * k;
            current.y += (target.y - current.y) * k;
            var done =
                Math.abs(target.s - current.s) < 0.0005 &&
                Math.abs(target.x - current.x) < 0.25 &&
                Math.abs(target.y - current.y) < 0.25;
            if (done) {
                current.s = target.s; current.x = target.x; current.y = target.y;
                rafId = null;
                commitCrisp();
                return;
            }
            apply(true);
            rafId = requestAnimationFrame(tick);
        }

        function commit(immediate) {
            if (immediate) {
                if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
                current.s = target.s; current.x = target.x; current.y = target.y;
                commitCrisp();
            } else if (!rafId) {
                rafId = requestAnimationFrame(tick);
            }
            updateHud();
        }

        /* ---------------- HUD ---------------- */
        var lastPct = null;
        function updateHud() {
            var pct = Math.round(target.s * 100);
            if (pct !== lastPct) {
                valEl.textContent = pct + '%';
                lastPct = pct;
                var ratio = Math.log(target.s / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM);
                fillEl.style.width = (clamp(ratio, 0, 1) * 100).toFixed(1) + '%';
                btnPct.classList.toggle('is-custom', pct !== 100);
            }
            btnOut.disabled = locked || target.s <= MIN_ZOOM + 1e-6;
            btnIn.disabled = locked || target.s >= MAX_ZOOM - 1e-6;
            btnFit.disabled = locked;
            btnPct.disabled = locked;
        }

        function pulseActive() {
            // Desativado: removido brilho intermitente que causava desconforto visual
        }

        function setLocked(v, silent) {
            locked = !!v;
            try { localStorage.setItem(LS_LOCK, locked ? '1' : '0'); } catch(e) {}
            pane.classList.toggle('pz-locked', locked);
            hud.classList.toggle('is-locked', locked);
            if (lockBtn) {
                var lockTitle = locked
                    ? 'Edição travada — impede movimentar e dar zoom na folha A4. Clique para destravar.'
                    : 'Edição livre — arraste e ajuste o zoom da folha A4 livremente. Clique para travar.';
                var lockAria = locked
                    ? 'Edição travada — clique para destravar a movimentação e o zoom da folha A4'
                    : 'Edição livre — clique para travar a movimentação e o zoom da folha A4';
                lockBtn.title = lockTitle;
                lockBtn.setAttribute('aria-label', lockAria);
                var lbl = lockBtn.querySelector('.pz-lock-label');
                if (lbl) lbl.textContent = locked ? 'Edição travada' : 'Edição livre';
                lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
                if (!silent) {
                    var ico = lockBtn.querySelector(locked ? '.pz-ico-locked' : '.pz-ico-unlocked');
                    if (ico) {
                        ico.classList.remove('pz-anim');
                        void ico.offsetWidth;
                        ico.classList.add('pz-anim');
                    }
                }
            }
            updateHud();
        }

        function nudgeLocked() {
            if (hud.classList.contains('pz-shake')) return;
            hud.classList.add('pz-shake');
        }
        hud.addEventListener('animationend', function (e) {
            if (e.animationName === 'pzShake') hud.classList.remove('pz-shake');
            if (e.animationName === 'pzHudIn') hud.classList.remove('pz-intro');
        });

        /* ---------------- Ações ---------------- */
        function paneCenter() {
            var p = pane.getBoundingClientRect();
            return { x: p.left + p.width / 2, y: p.top + p.height / 2 };
        }

        function zoomBy(factor) {
            if (locked) { nudgeLocked(); return; }
            if (pane.classList.contains('is-history-empty') || document.body.classList.contains('agenda-mode-active')) return;
            var c = paneCenter();
            zoomAt(target.s * factor, c.x, c.y, false);
        }

        function reset() {
            if (locked) { nudgeLocked(); return; }
            target.s = 1; target.x = 0; target.y = 0;
            commit(false);
        }

        function fit() {
            if (locked) { nudgeLocked(); return; }
            if (pane.classList.contains('is-history-empty') || document.body.classList.contains('agenda-mode-active')) return;
            var page = visiblePage();
            var p = pane.getBoundingClientRect();
            var r = page.getBoundingClientRect();
            if (!r.width || !r.height || !p.width) return;
            var curTotal = baseScale * current.s;
            var w0 = r.width / curTotal, h0 = r.height / curTotal;
            var padX = 48, padTop = 40, padBottom = 96;   // deixa espaço para o HUD e a navegação
            var s = Math.min((p.width - padX * 2) / w0, (p.height - padTop - padBottom) / h0) / baseScale;
            s = clamp(s, MIN_ZOOM, MAX_ZOOM);
            var o = layoutOrigin();
            var lx = (r.left + r.width / 2 - (o.x + current.x)) / curTotal;
            var ly = (r.top - (o.y + current.y)) / curTotal;
            var newTotal = baseScale * s;
            target.s = s;
            target.x = (p.left + p.width / 2) - o.x - newTotal * lx;
            target.y = (p.top + padTop) - o.y - newTotal * ly;
            commit(false);
        }

        if (lockBtn) lockBtn.addEventListener('click', function () { setLocked(!locked); });
        btnIn.addEventListener('click', function () { zoomBy(BTN_STEP); });
        btnOut.addEventListener('click', function () { zoomBy(1 / BTN_STEP); });
        btnPct.addEventListener('click', function () { reset(); });
        btnFit.addEventListener('click', function () { fit(); });

        /* ---------------- Zoom pela bolinha ---------------- */
        pane.addEventListener('wheel', function (e) {
            if (isPatientsOrHiddenView()) return;
            if (hud.contains(e.target)) { e.preventDefault(); }
            // Mantém o comportamento das caixas numéricas customizadas
            if (e.target.closest && e.target.closest('.custom-spin-wrapper')) return;
            if (locked) {
                e.preventDefault();
                return;
            }
            e.preventDefault();

            var dy = e.deltaY;
            if (e.deltaMode === 1) dy *= 16;
            else if (e.deltaMode === 2) dy *= pane.clientHeight;
            var sensitivity = e.ctrlKey ? 0.01 : 0.0018;   // ctrl+wheel = pinça do touchpad
            dy = clamp(dy, -160, 160);
            var factor = Math.exp(-dy * sensitivity);
            zoomAt(target.s * factor, e.clientX, e.clientY, false);
        }, { passive: false });

        /* ---------------- Arrastar (Pan) ---------------- */
        var isSpacePressed = false;
        window.addEventListener('keydown', function(e) {
            if (e.code === 'Space' && !e.repeat) {
                if (isPatientsOrHiddenView()) return;
                var active = document.activeElement;
                if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
                isSpacePressed = true;
                pane.classList.add('pz-space-grab');
            }
        });
        window.addEventListener('keyup', function(e) {
            if (e.code === 'Space') {
                isSpacePressed = false;
                pane.classList.remove('pz-space-grab');
            }
        });

        function isInteractive(t) {
            return !!(t.closest && t.closest(
                'button, a, input, textarea, select, label, [contenteditable="true"], ' +
                '.header-mini, #rx-header-unit-popover, .unit-context-menu, ' +
                '.pz-hud, .pz-hint, .nav-controls, .preview-floating-bar, .lme-preview-switcher, #smart-lock-btn, #cerebrum-floating-toolbar'
            ));
        }

        pane.addEventListener('pointerdown', function (e) {
            // Na tela de Pacientes (Prontuário) ou quando oculto, bloqueia totalmente mover o pré-visualizador
            if (isPatientsOrHiddenView()) return;
            var middle = e.button === 1;
            var isHandDrag = middle || isSpacePressed || e.altKey;
            if (e.button !== 0 && !middle) return;
            if (hud.contains(e.target) || (pageNavHud && pageNavHud.contains(e.target))) return;
            if (!isHandDrag && isInteractive(e.target)) return;
            if (locked) {
                if (lockBtn) {
                    lockBtn.classList.remove('pz-lock-nudge');
                    void lockBtn.offsetWidth;
                    lockBtn.classList.add('pz-lock-nudge');
                }
                return;
            }
            if (middle || isSpacePressed) e.preventDefault(); // evita auto-scroll ou scroll de espaço

            drag = {
                id: e.pointerId,
                sx: e.clientX, sy: e.clientY,
                ox: target.x, oy: target.y,
                moved: false
            };
        });

        window.addEventListener('pointermove', function (e) {
            if (!drag || e.pointerId !== drag.id) return;
            var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
            if (!drag.moved) {
                if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
                drag.moved = true;
                pane.classList.add('pz-dragging');
                try { pane.setPointerCapture(drag.id); } catch (_) {}
                var sel = window.getSelection && window.getSelection();
                if (sel && sel.removeAllRanges) sel.removeAllRanges();
            }
            target.x = drag.ox + dx;
            target.y = drag.oy + dy;
            constrain();
            commit(true);
        });

        function endDrag(e) {
            if (!drag || (e && e.pointerId !== drag.id)) return;
            if (drag.moved) {
                suppressClick = true;
                setTimeout(function () { suppressClick = false; }, 0);
            }
            try { pane.releasePointerCapture(drag.id); } catch (_) {}
            pane.classList.remove('pz-dragging');
            drag = null;
        }
        window.addEventListener('pointerup', endDrag);
        window.addEventListener('pointercancel', endDrag);
        window.addEventListener('blur', function () { endDrag(); });

        // Não dispara cliques acidentais ao terminar um arraste
        pane.addEventListener('click', function (e) {
            if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; }
        }, true);

        // Bloqueia o "arrastar imagem" nativo (logo, carimbo, etc.)
        pane.addEventListener('dragstart', function (e) {
            if (el.contains(e.target)) e.preventDefault();
        });

        // Botão do meio não abre o auto-scroll
        pane.addEventListener('auxclick', function (e) { if (e.button === 1) e.preventDefault(); });

        // Duplo clique passa a página (se houver >1 folha real) ou volta para 100% (se fora da folha)
        pane.addEventListener('dblclick', function (e) {
            if (isPatientsOrHiddenView()) return;
            if (isInteractive(e.target)) return;
            
            var sheetPages = el ? el.querySelectorAll(':scope > .a4-page, :scope > .lme-bg-page, :scope > .ward-print-wrapper, :scope > .ward-landscape-page, :scope > .a4-page-pro') : [];
            var hasMultiplePages = sheetPages.length > 1;
            var clickedOutsideSheet = !e.target.closest('.a4-page, .lme-bg-page, .ward-print-wrapper, .ward-landscape-page, .a4-page-pro');

            if (clickedOutsideSheet && !locked && Math.abs(target.s - 1) > 0.01) {
                reset();
                return;
            }
            if (hasMultiplePages && window.App && window.App.changePage) {
                var rect = pane.getBoundingClientRect();
                var mid = rect.left + rect.width / 2;
                if (e.clientX < mid) {
                    window.App.changePage(-1);
                } else {
                    window.App.changePage(1);
                }
            } else if (clickedOutsideSheet) {
                reset();
            }
        });

        // Se o navegador rolar o painel (ex.: foco num campo editável), converte em translação apenas se destravado e na Prescrição
        pane.addEventListener('scroll', function () {
            var sx = pane.scrollLeft, sy = pane.scrollTop;
            if (!sx && !sy) return;
            pane.scrollLeft = 0; pane.scrollTop = 0;
            if (locked || isPatientsOrHiddenView()) return;
            target.x -= sx; target.y -= sy;
            constrain();
            commit(true);
        });

        function syncVisibleLayout(forceResetOnKindChange) {
            if (isPatientsOrHiddenView()) {
                endDrag();
                isSpacePressed = false;
                pane.classList.remove('pz-space-grab');
            }
            if (document.body.classList.contains('agenda-mode-active')) return;
            if (!pane.offsetWidth || !pane.offsetHeight) return;
            var prevKind = lastSheetKind;
            baseScale = readBaseScale(el);
            baseMeasured = true;
            if (pane.classList.contains('is-history-empty')) {
                return;
            }
            var kindChanged = prevKind !== lastSheetKind;
            if (kindChanged && forceResetOnKindChange) {
                target.s = 1;
                target.x = 0;
                target.y = 0;
            } else if (isPatientsOrHiddenView() || (locked && Math.abs(target.s - 1) < 0.001)) {
                // Na tela de Pacientes ou travado em 100%, mantém a folha centralizada (0, 0) sem deslocamentos
                target.x = 0;
                target.y = 0;
            } else {
                constrain();
            }
            commit(true);
        }

        // Mantém a receita visível e com escala confortável ao redimensionar a janela/painéis (coalescido em RAF)
        if (window.ResizeObserver) {
            var pzResizeRaf = 0;
            new ResizeObserver(function () {
                if (pzResizeRaf) return;
                pzResizeRaf = requestAnimationFrame(function () {
                    pzResizeRaf = 0;
                    syncVisibleLayout();
                });
            }).observe(pane);
        }

        // Revalida posição apenas quando muda modo real (Agenda/RT/Manual/Prontuário vazio)
        if (window.MutationObserver) {
            var viewSyncTimer = null;
            var lastBodySig = '';
            var lastPaneSig = '';
            var getBodySig = function () {
                var cl = document.body.classList;
                return (cl.contains('agenda-mode-active') ? '1' : '0') +
                       (cl.contains('ward-mode-active') ? '1' : '0') +
                       (cl.contains('lme-mode-active') ? '1' : '0') +
                       (cl.contains('rt-mode-active') ? '1' : '0') +
                       (cl.contains('manual-mode-active') ? '1' : '0');
            };
            var getPaneSig = function () {
                var cl = pane.classList;
                return (cl.contains('is-history-empty') ? '1' : '0') +
                       (cl.contains('pz-locked') ? '1' : '0');
            };
            lastBodySig = getBodySig();
            lastPaneSig = getPaneSig();
            var scheduleViewSync = function (resetOnKind) {
                if (viewSyncTimer) cancelAnimationFrame(viewSyncTimer);
                viewSyncTimer = requestAnimationFrame(function () {
                    viewSyncTimer = null;
                    syncVisibleLayout(!!resetOnKind);
                });
            };
            new MutationObserver(function () {
                var sig = getBodySig();
                if (sig !== lastBodySig) {
                    lastBodySig = sig;
                    scheduleViewSync(true);
                }
            }).observe(document.body, {
                attributes: true,
                attributeFilter: ['class']
            });
            new MutationObserver(function () {
                var sig = getPaneSig();
                if (sig !== lastPaneSig) {
                    lastPaneSig = sig;
                    scheduleViewSync(false);
                }
            }).observe(pane, {
                attributes: true,
                attributeFilter: ['class']
            });
            // Detecta troca de tipo de folha dentro de #preview-container coalescido em rAF (T09.5: evita reflow síncrono)
            var sheetKindRaf = 0;
            new MutationObserver(function () {
                if (sheetKindRaf) return;
                sheetKindRaf = requestAnimationFrame(function () {
                    sheetKindRaf = 0;
                    var m = getSheetMetrics();
                    if (m.kind !== lastSheetKind) {
                        syncVisibleLayout(true);
                    }
                });
            }).observe(el, {
                childList: true,
                attributes: true,
                subtree: true,
                attributeFilter: ['class']
            });
        }

        // Sem seleção de texto acidental ao arrastar (campos editáveis continuam selecionáveis)
        pane.addEventListener('selectstart', function (e) {
            var t = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
            if (t && t.closest && t.closest('[contenteditable="true"], input, textarea')) return;
            e.preventDefault();
        });

        /* ---------------- Start (Restaura estado do cadeado; travado por padrão) ---------------- */
        setLocked(locked, true);
        apply();
        updateHud();
        updatePageNavPills();

        if (window.App && typeof window.App.render === 'function') {
            setTimeout(function () {
                window.App.render();
                updatePageNavPills();
            }, 60);
        }

        // 🖨️ SUPRESSÃO ABSOLUTA DURANTE A IMPRESSÃO (Nenhum seletor ou HUD na folha)
        var savedTransform = null;
        var savedSheetZoom = null;
        function enterPrintMode() {
            isPrinting = true;
            if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
            if (pageNavAnchor) {
                pageNavAnchor.style.setProperty('display', 'none', 'important');
                pageNavAnchor.style.setProperty('opacity', '0', 'important');
                pageNavAnchor.style.setProperty('visibility', 'hidden', 'important');
            }
            if (pageNavHud) {
                pageNavHud.classList.remove('is-visible');
                pageNavHud.style.setProperty('display', 'none', 'important');
                pageNavHud.style.setProperty('opacity', '0', 'important');
                pageNavHud.style.setProperty('visibility', 'hidden', 'important');
            }
            if (hud) hud.style.setProperty('display', 'none', 'important');
            if (frame) frame.style.setProperty('display', 'none', 'important');
            if (el) {
                if (savedTransform === null) savedTransform = el.style.transform;
                if (savedSheetZoom === null) savedSheetZoom = el.style.getPropertyValue('--pz-sheet-zoom');
                el.style.setProperty('--pz-sheet-zoom', '1');
                el.style.removeProperty('transform');
                el.style.setProperty('transform', 'none', 'important');
            }
        }

        function exitPrintMode() {
            isPrinting = false;
            if (pageNavAnchor) {
                pageNavAnchor.style.removeProperty('display');
                pageNavAnchor.style.removeProperty('opacity');
                pageNavAnchor.style.removeProperty('visibility');
            }
            if (pageNavHud) {
                pageNavHud.style.removeProperty('display');
                pageNavHud.style.removeProperty('opacity');
                pageNavHud.style.removeProperty('visibility');
            }
            if (hud) hud.style.removeProperty('display');
            if (frame) frame.style.removeProperty('display');
            if (el) {
                if (savedSheetZoom !== null) {
                    el.style.setProperty('--pz-sheet-zoom', savedSheetZoom);
                    savedSheetZoom = null;
                }
                if (savedTransform !== null) {
                    el.style.setProperty('transform', savedTransform, 'important');
                    savedTransform = null;
                }
            }
            commitCrisp();
        }

        window.addEventListener('beforeprint', enterPrintMode);
        window.addEventListener('afterprint', exitPrintMode);
        if (window.matchMedia) {
            var printMql = window.matchMedia('print');
            var onPrintMediaChange = function (e) {
                if (e.matches) enterPrintMode();
                else exitPrintMode();
            };
            if (printMql.addEventListener) printMql.addEventListener('change', onPrintMediaChange);
            else if (printMql.addListener) printMql.addListener(onPrintMediaChange);
        }

        // API pública (útil para outros módulos)
        window.PreviewZoom = {
            reset: reset,
            fit: fit,
            syncVisibleLayout: syncVisibleLayout,
            zoomIn: function () { zoomBy(BTN_STEP); },
            zoomOut: function () { zoomBy(1 / BTN_STEP); },
            setLocked: function (v) { setLocked(v); },
            isLocked: function () { return locked; },
            getZoom: function () { return target.s; },
            updatePageNavPills: updatePageNavPills
        };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
