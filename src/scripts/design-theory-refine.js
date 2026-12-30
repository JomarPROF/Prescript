/**
 * ==========================================================================
 * PRESCRIPT — REFINAMENTO DE INTERAÇÃO & FEEDBACK (TEORIA DE DESIGN)
 * - Data contextual no cabeçalho do painel
 * - Hierarquia por estado: "Adicionar medicamento" e "Imprimir e registrar"
 * - Validação em linha ao imprimir sem paciente (sem alert do navegador)
 * - Controle Lote / Frações / Data ("Data •" só quando difere de hoje)
 * - Nome do profissional sem corte ("Nome Sobrenome" + completo no tooltip)
 * ==========================================================================
 */

(function () {
    'use strict';

    function formatTodayLong() {
        try {
            return new Intl.DateTimeFormat('pt-BR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            }).format(new Date());
        } catch (e) {
            return new Date().toLocaleDateString('pt-BR');
        }
    }

    const PT_LOWER_CONNECTORS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

    function toPortugueseTitleCase(raw) {
        if (!raw) return '';
        return String(raw)
            .trim()
            .replace(/\s+/g, ' ')
            .split(' ')
            .map((word, idx) => {
                if (!word) return '';
                const lower = word.toLocaleLowerCase('pt-BR');
                if (idx > 0 && PT_LOWER_CONNECTORS.has(lower)) return lower;
                return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
            })
            .join(' ');
    }

    function formatShortProfName(fullName) {
        if (!fullName) return '';
        const cleaned = String(fullName).trim().replace(/\s+/g, ' ');
        const noPrefix = cleaned.replace(/^(dr\.?|dra\.?)\s+/i, '');
        const parts = noPrefix.split(' ').filter(Boolean);
        if (parts.length <= 2) return toPortugueseTitleCase(noPrefix);
        const first = parts[0];
        let last = parts[parts.length - 1];
        for (let i = parts.length - 1; i >= 1; i--) {
            if (!PT_LOWER_CONNECTORS.has(parts[i].toLowerCase())) {
                last = parts[i];
                break;
            }
        }
        return toPortugueseTitleCase(`${first} ${last}`);
    }

    function renderHeaderDate() {
        let el = document.getElementById('panel-header-date');
        if (!el) {
            const topRow = document.querySelector('#prescription-pro-sidebar .panel-header-top-row')
                || document.querySelector('#prescription-pro-sidebar .pro-sidebar-header');
            if (topRow) {
                el = document.createElement('span');
                el.id = 'panel-header-date';
                el.className = 'panel-header-date';
                topRow.appendChild(el);
            }
        }
        if (el) el.textContent = formatTodayLong();
    }

    function syncPackDataField() {
        const nativeSelect = document.getElementById('pack-type');
        const appleTrigger = (nativeSelect && nativeSelect.closest('.apple-select-wrapper')
            ? nativeSelect.closest('.apple-select-wrapper').querySelector('.apple-select-trigger')
            : null) || document.querySelector('#prescription-pro-sidebar .apple-select-trigger');
        if (appleTrigger) {
            appleTrigger.setAttribute('data-field', 'pack');
            if (nativeSelect && nativeSelect.hasAttribute('data-field')) {
                nativeSelect.removeAttribute('data-field');
            }
        }
    }

    function syncAddButtonState() {
        const addBtn = document.getElementById('add-btn');
        if (!addBtn) return;
        const fastCb = document.getElementById('mode-fast');
        const isFast = !!(fastCb && fastCb.checked);
        const searchEl = document.getElementById('med-search');
        const fastEl = document.getElementById('fast-input');
        const hasMed = isFast
            ? !!(fastEl && fastEl.value.trim().length > 0)
            : !!(searchEl && searchEl.value.trim().length > 0);

        // Nunca trava o botão com disabled nativo (evita bloqueio quando o campo é preenchido via dropdown/voz/edição)
        addBtn.disabled = false;
        addBtn.classList.toggle('is-add-disabled', !hasMed);
        addBtn.setAttribute('aria-disabled', hasMed ? 'false' : 'true');
    }

    function watchProgrammaticValue(inputEl, onChange) {
        if (!inputEl || inputEl.__dtValueWatched) return;
        const proto = Object.getPrototypeOf(inputEl);
        const desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
        if (!desc || !desc.get || !desc.set) return;
        Object.defineProperty(inputEl, 'value', {
            configurable: true,
            get() {
                return desc.get.call(this);
            },
            set(v) {
                desc.set.call(this, v);
                try { onChange(); } catch (e) {}
            }
        });
        inputEl.__dtValueWatched = true;
    }

    function syncPrintButtonState() {
        const printBtn = document.getElementById('btn-print');
        const subEl = document.getElementById('btn-print-count');
        if (!printBtn) return;

        const appItemsCount = (window.App && Array.isArray(App.items)) ? App.items.length : 0;
        const domItemsCount = document.querySelectorAll('#ui-items-list .item-row').length;
        const itemsCount = Math.max(appItemsCount, domItemsCount);
        const examsCount = (window.App && App.selectedExams && typeof App.selectedExams.size === 'number')
            ? App.selectedExams.size
            : 0;
        const total = itemsCount + examsCount;
        const hasItems = total > 0;

        printBtn.classList.toggle('is-print-disabled', !hasItems);
        printBtn.setAttribute('aria-disabled', hasItems ? 'false' : 'true');
        if (subEl) {
            if (!hasItems) {
                subEl.textContent = 'Adicione um medicamento para imprimir';
            } else if (itemsCount === 1 && examsCount === 0) {
                subEl.textContent = '1 medicamento pronto';
            } else {
                subEl.textContent = `${total} medicamentos prontos`;
            }
        }
    }

    function showPatientInlineError(msg) {
        const input = document.getElementById('patient-name');
        const err = document.getElementById('patient-inline-error');
        if (input) {
            input.classList.add('is-error');
            input.setAttribute('aria-invalid', 'true');
            input.focus();
        }
        if (err) {
            const span = err.querySelector('span');
            if (span) span.textContent = msg || 'Informe o paciente para imprimir';
            err.classList.remove('hidden');
        }
    }

    function clearPatientInlineError() {
        const input = document.getElementById('patient-name');
        const err = document.getElementById('patient-inline-error');
        if (input) {
            input.classList.remove('is-error');
            input.removeAttribute('aria-invalid');
        }
        if (err) err.classList.add('hidden');
    }

    function syncDateDotTooltip() {
        const cb = document.getElementById('check-date');
        if (!cb) return;
        const item = cb.closest('.pro-segment-item');
        if (!item) return;

        const customDate = window.App && (App.customDate || (App.config && App.config.customDate));
        const todayIso = new Date().toISOString().slice(0, 10);
        const isDifferent = !!(customDate && String(customDate).trim() && String(customDate).slice(0, 10) !== todayIso);

        item.classList.toggle('has-custom-date', isDifferent);
        item.title = isDifferent
            ? 'Data diferente de hoje'
            : (cb.checked ? 'Imprimir data de hoje na receita' : 'Data oculta na receita — clique para exibir');
    }

    function setSidebarTooltipText(el, text) {
        if (!el || !text) return;
        const clean = String(text).trim();
        if (!clean) return;
        el.setAttribute('data-lg-tooltip', clean);
        el.setAttribute('aria-label', clean);
        if (el.hasAttribute('title')) el.removeAttribute('title');
    }

    function syncSidebarNames() {
        const nameEl = document.getElementById('sidebar-profile-name');
        const cardEl = document.getElementById('sidebar-profile-card');
        if (nameEl) {
            const rawFull = (window.App && App.currentProfile && App.currentProfile.name)
                ? String(App.currentProfile.name).trim()
                : (nameEl.getAttribute('data-full-name') || nameEl.textContent || '').trim();
            if (rawFull && rawFull !== 'Carregando perfil...' && rawFull !== 'Carregando perfil…') {
                const titleFull = toPortugueseTitleCase(rawFull.replace(/^(dr\.?|dra\.?)\s+/i, ''));
                const shortDisplay = formatShortProfName(rawFull);
                nameEl.setAttribute('data-full-name', titleFull);
                if (nameEl.textContent !== shortDisplay) nameEl.textContent = shortDisplay;
                if (nameEl.hasAttribute('title')) nameEl.removeAttribute('title');
                if (cardEl) setSidebarTooltipText(cardEl, titleFull);
            }
        }
        const unitEl = document.getElementById('sidebar-current-unit');
        const unitBtn = document.getElementById('sidebar-unit-btn');
        if (unitEl && unitEl.textContent.trim()) {
            const u = unitEl.textContent.trim();
            if (unitEl.hasAttribute('title')) unitEl.removeAttribute('title');
            if (unitBtn) setSidebarTooltipText(unitBtn, u);
        }
    }

    function initSidebarLiquidTooltips() {
        const sidebar = document.getElementById('prescript-nav-sidebar');
        if (!sidebar) return;

        // Converte todos os atributos title da barra lateral em data-lg-tooltip (elimina o tooltip cinza nativo)
        const upgradeTitles = () => {
            sidebar.querySelectorAll('[title]').forEach((el) => {
                const t = el.getAttribute('title');
                if (t && t.trim()) {
                    el.setAttribute('data-lg-tooltip', t.trim());
                    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', t.trim());
                }
                el.removeAttribute('title');
            });
        };
        upgradeTitles();

        let tip = document.getElementById('sidebar-lg-tooltip');
        if (!tip) {
            tip = document.createElement('div');
            tip.id = 'sidebar-lg-tooltip';
            tip.className = 'sidebar-lg-tooltip';
            tip.setAttribute('role', 'tooltip');
            tip.setAttribute('aria-hidden', 'true');
            document.body.appendChild(tip);
        }

        if (sidebar.__dtTooltipBound) return;
        sidebar.__dtTooltipBound = true;

        let showTimer = null;
        let activeTarget = null;

        const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        const renderTipContent = (rawText) => {
            const m = String(rawText).match(/^(.*?)\s*\(((?:Ctrl|Alt|Shift)[ +]\w+)\)\s*$/i);
            if (m && m[1].trim() && m[2].trim()) {
                return `<span class="lg-tt-label">${escapeHtml(m[1].trim())}</span><kbd class="lg-tt-kbd">${escapeHtml(m[2].trim())}</kbd>`;
            }
            return `<span class="lg-tt-label">${escapeHtml(rawText)}</span>`;
        };

        const positionTip = (target) => {
            const rect = target.getBoundingClientRect();
            const left = Math.round(sidebar.getBoundingClientRect().right + 10);
            const rawTop = Math.round(rect.top + rect.height / 2);
            const clampedTop = Math.max(24, Math.min(window.innerHeight - 24, rawTop));
            tip.style.left = `${left}px`;
            tip.style.top = `${clampedTop}px`;
        };

        const showFor = (target, immediate = false) => {
            clearTimeout(showTimer);
            const compact = sidebar.matches('.collapsed,.is-collapsed');
            if (target?.matches('.sidebar-nav-item') && !compact) {
                // Em modo expandido, exibe tooltip apenas quando há descrição estendida (ex.: Alto custo LME)
                const labelTxt = (target.querySelector('.sidebar-nav-text')?.textContent || '').trim();
                const rawTip = (target.getAttribute('data-lg-tooltip') || '').trim();
                const hasExtendedMeaning = target.id === 'nav-item-lme' && rawTip && rawTip.toLowerCase() !== labelTxt.toLowerCase();
                if (!hasExtendedMeaning) {
                    hideTip();
                    return;
                }
            }
            let text = target?.getAttribute('data-lg-tooltip');
            if (compact) {
                if (target.matches('.sidebar-search-box')) text = 'Buscar (Ctrl K)';
                else if (target.matches('.sidebar-unit-btn')) text = document.getElementById('sidebar-current-unit')?.textContent?.trim() || 'Alterar unidade';
                else if (target.matches('.sidebar-nav-item')) {
                    const labelText = (target.querySelector('.sidebar-nav-text')?.textContent || '').trim();
                    const kbdText = (target.querySelector('.sidebar-nav-kbd')?.textContent || '').trim();
                    const badgeEl = target.querySelector('[data-badge]:not(.hidden)');
                    const ariaText = (target.getAttribute('aria-label') || '').trim();
                    if (badgeEl && ariaText && ariaText.includes(',')) {
                        text = ariaText;
                    } else if (target.id === 'nav-item-lme') {
                        text = 'Alto custo (LME) · Laudo de alto custo';
                    } else {
                        text = labelText || text || '';
                    }
                    if (kbdText && text && !text.includes(`(${kbdText})`)) {
                        text = `${text} (${kbdText})`;
                    }
                }
            }
            if (!text) return;
            activeTarget = target;
            const doShow = () => {
                if (activeTarget !== target) return;
                tip.innerHTML = renderTipContent(text);
                positionTip(target);
                tip.setAttribute('aria-hidden', 'false');
                tip.classList.add('is-visible');
            };
            if (immediate || tip.classList.contains('is-visible')) {
                doShow();
            } else {
                showTimer = setTimeout(doShow, 120);
            }
        };

        const hideTip = () => {
            clearTimeout(showTimer);
            activeTarget = null;
            tip.classList.remove('is-visible');
            tip.setAttribute('aria-hidden', 'true');
        };

        sidebar.addEventListener('mouseover', (e) => {
            const target = e.target && e.target.closest('[data-lg-tooltip]');
            if (!target || !sidebar.contains(target)) {
                hideTip();
                return;
            }
            if (target !== activeTarget) showFor(target, false);
        });

        sidebar.addEventListener('prescript:rail-change', hideTip);
        sidebar.addEventListener('mouseleave', hideTip);
        sidebar.addEventListener('mousedown', hideTip);
        sidebar.addEventListener('click', hideTip);

        sidebar.addEventListener('focusin', (e) => {
            const target = e.target && e.target.closest('[data-lg-tooltip]');
            if (target && target.matches(':focus-visible')) showFor(target, true);
        });
        sidebar.addEventListener('focusout', hideTip);

        window.addEventListener('scroll', hideTip, true);
        window.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

        if (typeof MutationObserver !== 'undefined') {
            new MutationObserver(upgradeTitles).observe(sidebar, {
                subtree: true,
                attributes: true,
                attributeFilter: ['title']
            });
        }
    }

    function hookAppMethods() {
        if (!window.App) return;

        if (typeof App.printAndSave === 'function' && !App.printAndSave.__dtRefinedPrintFn) {
            const origPrint = App.printAndSave.bind(App);
            const dtPrintWrapper = function () {
                const patientInput = document.getElementById('patient-name');
                if (!patientInput || !patientInput.value.trim()) {
                    showPatientInlineError('Informe o paciente para imprimir');
                    return;
                }
                clearPatientInlineError();
                const inWard = Boolean(
                    App.includeWardSheet ||
                    document.body.classList.contains('ward-mode-active') ||
                    window.PrescriptInternamento?.isActive?.()
                );
                const inLme = Boolean(
                    App.lmeData?.active ||
                    window.LmeStudio?.isOpen ||
                    document.body.classList.contains('lme-mode-active')
                );
                const hasItems = (Array.isArray(App.items) && App.items.length > 0) ||
                    (App.selectedExams && App.selectedExams.size > 0) ||
                    inLme ||
                    inWard;
                if (!hasItems) {
                    const search = document.getElementById('med-search');
                    if (search) search.focus();
                    return;
                }
                if (!inLme && !inWard && typeof App.findIncompletePrescriptionItem === 'function') {
                    const incomplete = App.findIncompletePrescriptionItem();
                    if (incomplete) {
                        if (typeof App.showNotification === 'function') {
                            App.showNotification(`⚠️ O item ${incomplete.index + 1} (${incomplete.item.med || 'medicação'}) está sem posologia. Complete antes de imprimir.`, 'error');
                        }
                        return;
                    }
                }
                return origPrint();
            };
            dtPrintWrapper.__dtRefinedPrintFn = true;
            App.printAndSave = dtPrintWrapper;
            App.__dtRefinedPrint = true;
            if (!window.__dtPrintRehookScheduled) {
                window.__dtPrintRehookScheduled = true;
                setTimeout(() => { try { hookAppMethods(); } catch (_) {} }, 10200);
            }
        }

        if (!App.__dtRefinedSave && typeof App.handleSave === 'function') {
            const rawSave = App.handleSave;
            const origSave = rawSave.bind(App);
            const wrappedSave = async function () {
                const prevCount = Array.isArray(App.items) ? App.items.length : 0;
                const res = await origSave();
                setTimeout(() => {
                    const nextCount = Array.isArray(App.items) ? App.items.length : 0;
                    const search = document.getElementById('med-search');
                    // Só limpa e retorna o foco para busca se o item realmente foi salvo
                    if (nextCount > prevCount && search && (App.editingIndex === -1 || App.editingIndex == null)) {
                        search.value = '';
                        search.focus();
                    }
                    syncAddButtonState();
                    syncPrintButtonState();
                }, 40);
                return res;
            };
            if (rawSave._isCanonicalSave) wrappedSave._isCanonicalSave = true;
            App.handleSave = wrappedSave;
            App.__dtRefinedSave = true;
        }

        if (!App.__dtRefinedCheckCat && typeof App.checkCategory === 'function') {
            const origCheck = App.checkCategory.bind(App);
            App.checkCategory = function () {
                const r = origCheck.apply(this, arguments);
                syncAddButtonState();
                return r;
            };
            App.__dtRefinedCheckCat = true;
        }

        if (!App.__dtRefinedRender && typeof App.render === 'function') {
            const origRender = App.render.bind(App);
            const dtWrappedRender = function () {
                const r = origRender.apply(this, arguments);
                syncPackDataField();
                syncPrintButtonState();
                syncAddButtonState();
                syncDateDotTooltip();
                syncSidebarNames();
                return r;
            };
            dtWrappedRender.__isRenderWrapper = true;
            App.render = dtWrappedRender;
            App.__dtRefinedRender = true;
        }
    }

    function bindEvents() {
        const patient = document.getElementById('patient-name');
        if (patient) {
            patient.addEventListener('input', () => {
                if (patient.value.trim()) clearPatientInlineError();
            });
        }

        const search = document.getElementById('med-search');
        if (search) {
            watchProgrammaticValue(search, syncAddButtonState);
            search.addEventListener('input', syncAddButtonState);
            search.addEventListener('change', syncAddButtonState);
            search.addEventListener('keyup', syncAddButtonState);
            search.addEventListener('paste', () => setTimeout(syncAddButtonState, 0));
        }

        const fastInput = document.getElementById('fast-input');
        if (fastInput) {
            watchProgrammaticValue(fastInput, syncAddButtonState);
            fastInput.addEventListener('input', syncAddButtonState);
            fastInput.addEventListener('change', syncAddButtonState);
        }

        // Garante sincronização imediata ao clicar em qualquer item do dropdown de busca (#med-dropdown)
        document.addEventListener('click', (e) => {
            if (e.target && (e.target.closest('#med-dropdown') || e.target.closest('#region-medication-box'))) {
                setTimeout(syncAddButtonState, 0);
            }
        }, true);

        const fastCb = document.getElementById('mode-fast');
        if (fastCb) fastCb.addEventListener('change', syncAddButtonState);

        const dateCb = document.getElementById('check-date');
        if (dateCb) dateCb.addEventListener('change', syncDateDotTooltip);

        // Sincroniza estado zero/ativo dos steppers de dose
        document.querySelectorAll('#panel-standard input.dose-input-liquid').forEach(inp => {
            const syncVal = () => {
                const active = parseFloat(inp.value) > 0;
                inp.classList.toggle('is-dose-active', active);
                const w = inp.closest('.dose-control-wrapper');
                if (w) w.classList.toggle('is-dose-active', active);
            };
            inp.addEventListener('input', syncVal);
            inp.addEventListener('change', syncVal);
            syncVal();
        });

        // Observa a criação tardia do seletor customizado (.apple-select-trigger) apenas no container de embalagem
        const packParent = document.getElementById('pack-type')?.parentElement;
        if (packParent && typeof MutationObserver !== 'undefined') {
            const packObs = new MutationObserver(() => {
                syncPackDataField();
                if (packParent.querySelector('.apple-select-trigger[data-field]')) {
                    packObs.disconnect();
                }
            });
            packObs.observe(packParent, { childList: true, subtree: true });
        }

        const list = document.getElementById('ui-items-list');
        if (list && typeof MutationObserver !== 'undefined') {
            new MutationObserver(() => syncPrintButtonState()).observe(list, { childList: true });
        }
        const profName = document.getElementById('sidebar-profile-name');
        if (profName && typeof MutationObserver !== 'undefined') {
            new MutationObserver(() => {
                const txt = profName.textContent.trim();
                if (!txt || txt === 'Carregando perfil...' || txt === 'Carregando perfil…') return;
                const needsNormalize = txt.split(' ').length > 2 || txt === txt.toUpperCase() || /^(dr\.?|dra\.?)\s+/i.test(txt);
                if (needsNormalize) syncSidebarNames();
            }).observe(profName, { childList: true, characterData: true, subtree: true });
        }
    }

    function init() {
        renderHeaderDate();
        syncPackDataField();
        bindEvents();
        hookAppMethods();
        syncAddButtonState();
        syncPrintButtonState();
        syncDateDotTooltip();
        syncSidebarNames();
        initSidebarLiquidTooltips();

        setTimeout(() => {
            renderHeaderDate();
            syncPackDataField();
            hookAppMethods();
            syncSidebarNames();
            initSidebarLiquidTooltips();
            syncPrintButtonState();
            syncAddButtonState();
        }, 650);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }

    window.PrescriptDesignRefine = {
        syncPackDataField,
        syncAddButtonState,
        syncPrintButtonState,
        syncSidebarNames,
        syncDateDotTooltip,
        showPatientInlineError,
        clearPatientInlineError
    };
})();
