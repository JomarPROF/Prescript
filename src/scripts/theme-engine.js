/**
 * ==========================================================================
 * PRESCRIPT — ENGINE UNIFICADO DE TEMAS E COR DE DESTAQUE
 * Controla html[data-theme], html[data-accent], modo Automático, prévia no hover,
 * transição cross-fade de 240ms e sincronização com preferências legadas.
 * ==========================================================================
 */

(function () {
    'use strict';

    const THEMES = [
        { id: 'modern-executive', legacyClass: 'theme-modern', name: 'Modern Executive', sub: 'Vidro luminoso' },
        { id: 'executive-blue',   legacyClass: 'theme-blue',   name: 'Executive Blue',   sub: 'Formal e profundo' },
        { id: 'dark-charcoal',    legacyClass: 'theme-dark',   name: 'Dark Charcoal',    sub: 'Vidro fumê neutro' },
        { id: 'classic-light',    legacyClass: 'theme-light',  name: 'Classic Light',    sub: 'Claro clínico' },
        { id: 'true-black',       legacyClass: 'theme-oled',   name: 'True Black',       sub: 'Preto OLED puro' },
        { id: 'auto',             legacyClass: null,           name: 'Automático',       sub: 'Segue o sistema' }
    ];

    const ACCENTS = [
        { id: 'blue',   label: 'Azul',       hex: '#6FB3FF' },
        { id: 'green',  label: 'Verde',      hex: '#4CC38A' },
        { id: 'purple', label: 'Roxo',       hex: '#A06BFF' },
        { id: 'amber',  label: 'Âmbar',      hex: '#F2A71B' },
        { id: 'red',    label: 'Vermelho',   hex: '#E5586A' },
        { id: 'royal',  label: 'Azul Royal', hex: '#4F7CFF' }
    ];

    const LEGACY_TO_THEME = {
        'theme-modern': 'modern-executive',
        'theme-blue':   'executive-blue',
        'theme-dark':   'dark-charcoal',
        'theme-light':  'classic-light',
        'theme-oled':   'true-black',
        'modern-executive': 'modern-executive',
        'executive-blue':   'executive-blue',
        'dark-charcoal':    'dark-charcoal',
        'classic-light':    'classic-light',
        'true-black':       'true-black',
        'auto':             'auto'
    };

    const THEME_TO_LEGACY = {
        'modern-executive': 'theme-modern',
        'executive-blue':   'theme-blue',
        'dark-charcoal':    'theme-dark',
        'classic-light':    'theme-light',
        'true-black':       'theme-oled'
    };

    const HEX_TO_ACCENT = {
        '#6fb3ff': 'blue', '#38bdf8': 'blue',
        '#4cc38a': 'green', '#10b981': 'green',
        '#a06bff': 'purple', '#a855f7': 'purple',
        '#f2a71b': 'amber', '#f59e0b': 'amber',
        '#e5586a': 'red', '#f43f5e': 'red',
        '#4f7cff': 'royal', '#3b82f6': 'royal'
    };

    const VALID_THEMES = ['modern-executive', 'executive-blue', 'dark-charcoal', 'classic-light', 'true-black'];
    const VALID_ACCENTS = ACCENTS.map(a => a.id);

    const STORAGE_MODE = 'prescript_theme_mode';
    const STORAGE_DARK = 'prescript_dark_theme';
    const STORAGE_ACCENT = 'prescript_accent';
    const STORAGE_BLUR_PREF = 'cerebrum_blur_disabled';

    let previewingTheme = null;
    let transitionTimer = null;

    function normalizeThemeMode(raw) {
        if (!raw) return 'modern-executive';
        return LEGACY_TO_THEME[String(raw).trim().toLowerCase()] || 'modern-executive';
    }

    function normalizeAccent(raw) {
        if (!raw) return 'blue';
        const low = String(raw).trim().toLowerCase();
        if (VALID_ACCENTS.includes(low)) return low;
        if (HEX_TO_ACCENT[low]) return HEX_TO_ACCENT[low];
        return 'blue';
    }

    function getSavedDarkTheme() {
        const saved = normalizeThemeMode(localStorage.getItem(STORAGE_DARK) || 'modern-executive');
        return (saved === 'classic-light' || saved === 'auto') ? 'modern-executive' : saved;
    }

    function getSavedMode() {
        const mode = localStorage.getItem(STORAGE_MODE);
        if (mode) return normalizeThemeMode(mode);
        const legacy = localStorage.getItem('cerebrum_theme');
        return normalizeThemeMode(legacy || 'modern-executive');
    }

    function getSavedAccent() {
        const acc = localStorage.getItem(STORAGE_ACCENT);
        if (acc) return normalizeAccent(acc);
        const legacyHex = localStorage.getItem('cerebrum_accent_color');
        return normalizeAccent(legacyHex || 'blue');
    }

    function resolveTheme(mode) {
        const m = normalizeThemeMode(mode);
        if (m === 'auto') {
            const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
            return prefersLight ? 'classic-light' : getSavedDarkTheme();
        }
        return VALID_THEMES.includes(m) ? m : 'modern-executive';
    }

    function triggerCrossFade() {
        const root = document.documentElement;
        if (root.dataset.boot === 'loading' || root.dataset.splashOpen === 'true') return;
        const isReduced = (window.PrescriptMotion && typeof window.PrescriptMotion.isReduced === 'function')
            ? window.PrescriptMotion.isReduced()
            : Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (isReduced) return;
        root.classList.add('theme-transitioning');
        clearTimeout(transitionTimer);
        transitionTimer = setTimeout(() => {
            root.classList.remove('theme-transitioning');
        }, 260);
    }

    function syncBodyClasses(resolvedTheme) {
        if (!document.body) return;
        Object.values(THEME_TO_LEGACY).forEach(cls => document.body.classList.remove(cls));
        const legacyCls = THEME_TO_LEGACY[resolvedTheme] || 'theme-modern';
        document.body.classList.add(legacyCls);

        // Remove override manual antigo da Agenda para que ela siga 100% html[data-theme]
        const ag = document.getElementById('agenda-workspace');
        if (ag) ag.classList.toggle('ag-theme-light', resolvedTheme === 'classic-light');
    }

    function applyBlurForTheme(resolvedTheme, explicitUserChoice) {
        if (!document.body) return;
        if (typeof explicitUserChoice === 'boolean') {
            document.body.classList.toggle('sp-disable-blur', !explicitUserChoice);
            localStorage.setItem(STORAGE_BLUR_PREF, explicitUserChoice ? 'false' : 'true');
            return explicitUserChoice;
        }
        // Em True Black, painéis grandes ficam em "vidro negro" sem blur via CSS,
        // mantendo Liquid Glass (6-8px) nos controles pequenos flutuantes salvo se o usuário desligou desfoque.
        const userDisabled = localStorage.getItem(STORAGE_BLUR_PREF) === 'true';
        document.body.classList.toggle('sp-disable-blur', userDisabled);
        return !userDisabled;
    }

    function applyTheme(modeOrTheme, opts = {}) {
        const { preview = false, transition = true, save = true } = opts;
        const mode = normalizeThemeMode(modeOrTheme);
        const resolved = resolveTheme(mode);

        if (transition) triggerCrossFade();

        const root = document.documentElement;
        root.setAttribute('data-theme', resolved);
        root.setAttribute('data-theme-mode', mode);
        root.style.colorScheme = resolved === 'classic-light' ? 'light' : 'dark';

        syncBodyClasses(resolved);
        const effectiveBlur = applyBlurForTheme(resolved);

        if (!preview && save) {
            previewingTheme = null;
            localStorage.setItem(STORAGE_MODE, mode);
            localStorage.setItem('cerebrum_theme', THEME_TO_LEGACY[resolved] || 'theme-modern');
            if (mode !== 'auto' && mode !== 'classic-light') {
                localStorage.setItem(STORAGE_DARK, mode);
            }
            if (window.App) {
                if (!window.App.config) window.App.config = {};
                window.App.config.theme = THEME_TO_LEGACY[resolved] || 'theme-modern';
                window.App.config.themeMode = mode;
            }
        } else if (preview) {
            previewingTheme = mode;
        }

        window.dispatchEvent(new CustomEvent('prescript:themechange', {
            detail: { mode, resolved, blurEnabled: effectiveBlur, preview }
        }));

        return { mode, resolved, blurEnabled: effectiveBlur };
    }

    function previewTheme(modeOrTheme) {
        return applyTheme(modeOrTheme, { preview: true, transition: true, save: false });
    }

    function clearPreview() {
        if (!previewingTheme) return;
        previewingTheme = null;
        return applyTheme(getSavedMode(), { preview: false, transition: true, save: false });
    }

    function applyAccent(accentOrHex, opts = {}) {
        const { save = true, transition = false } = opts;
        const id = normalizeAccent(accentOrHex);
        const found = ACCENTS.find(a => a.id === id) || ACCENTS[0];

        if (transition) triggerCrossFade();

        const root = document.documentElement;
        root.setAttribute('data-accent', found.id);
        root.removeAttribute('data-custom-accent');

        // Remove inline overrides legados para que a Camada 2B do CSS assuma 100%
        [
            '--sp-accent', '--app-accent', '--accent', '--accent-mid', '--accent-deep',
            '--accent-rgb', '--accent-mid-rgb', '--accent-deep-rgb',
            '--accent-btn-start', '--accent-btn-end', '--acc', '--acc2',
            '--lme-accent', '--lme-accent-strong'
        ].forEach(prop => root.style.removeProperty(prop));

        if (save) {
            localStorage.setItem(STORAGE_ACCENT, found.id);
            localStorage.setItem('cerebrum_accent_color', found.hex);
        }

        window.dispatchEvent(new CustomEvent('prescript:accentchange', {
            detail: { id: found.id, hex: found.hex, label: found.label }
        }));

        return found;
    }

    function applyBlur(enabled, opts = {}) {
        const { save = true } = opts;
        const on = !!enabled;
        if (document.body) document.body.classList.toggle('sp-disable-blur', !on);
        if (save) localStorage.setItem(STORAGE_BLUR_PREF, on ? 'false' : 'true');
        window.dispatchEvent(new CustomEvent('prescript:blurchange', { detail: { enabled: on } }));
        return on;
    }

    function getState() {
        const mode = getSavedMode();
        const resolved = resolveTheme(mode);
        const accent = getSavedAccent();
        const blurEnabled = resolved === 'true-black'
            ? (document.body ? !document.body.classList.contains('sp-disable-blur') : false)
            : localStorage.getItem(STORAGE_BLUR_PREF) !== 'true';
        return { mode, resolved, darkTheme: getSavedDarkTheme(), accent, blurEnabled };
    }

    // Escuta alteração do tema do sistema operacional quando em modo Automático
    if (window.matchMedia) {
        const mq = window.matchMedia('(prefers-color-scheme: light)');
        const onSystemSchemeChange = () => {
            if (!previewingTheme && getSavedMode() === 'auto') {
                applyTheme('auto', { preview: false, transition: true, save: false });
            }
        };
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onSystemSchemeChange);
        else if (typeof mq.addListener === 'function') mq.addListener(onSystemSchemeChange);
    }

    function bootSync() {
        const mode = getSavedMode();
        const accent = getSavedAccent();
        applyAccent(accent, { save: false, transition: false });
        applyTheme(mode, { preview: false, transition: false, save: false });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootSync, { once: true });
    } else {
        bootSync();
    }

    window.PrescriptTheme = {
        THEMES,
        ACCENTS,
        THEME_TO_LEGACY,
        LEGACY_TO_THEME,
        normalizeThemeMode,
        normalizeAccent,
        resolveTheme,
        applyTheme,
        previewTheme,
        clearPreview,
        applyAccent,
        applyBlur,
        getState
    };
})();
