/**
 * ==========================================================================
 * PRESCRIPT — MENU DE CONFIGURAÇÕES (LIQUID GLASS UNIFIED DESIGN SYSTEM)
 * Mesmo produto visual da tela principal "Prescrição médica".
 * Lógica e persistência 100% preservadas; estrutura, componentes e estilo unificados.
 * ==========================================================================
 */

(function () {
    'use strict';

    window.App = window.App || {};

    // ======================================================================
    // 0. DADOS PADRÃO DE UNIDADES & FALLBACK DE PERSISTÊNCIA (INALTERADO)
    // ======================================================================
    const DEFAULT_UNITS_DATA = [
        {
            id: 'unit_caps3_joao_carlos',
            name: 'CAPS III Dr. João Carlos Lopes Cavalcante',
            sub: 'Secretaria Municipal de Saúde',
            addr: 'Avenida Getúlio Vargas, n 2751.\nTelefone (75) 3612-6600',
            city: 'Feira de Santana - BA',
            cnes: '',
            tel: '(75) 3612-6600',
            logoPref: 'assets/img/prefeitura.png',
            logoFarm: 'assets/img/farmacia.png',
            badge: 'CAPS III',
            isDefault: true
        },
        {
            id: 'unit_caps_ad_gutemberg',
            name: 'CAPS AD Dr. Gutemberg de Almeida',
            sub: 'Secretaria Municipal de Saúde',
            addr: 'Avenida Getúlio Vargas, n 2751.\nTelefone (75) 3612-6600',
            city: 'Feira de Santana - BA',
            cnes: '',
            tel: '(75) 3612-6600',
            logoPref: 'assets/img/prefeitura.png',
            logoFarm: 'assets/img/farmacia.png',
            badge: 'CAPS AD',
            isDefault: false
        },
        {
            id: 'unit_caps1_osvaldo',
            name: 'CAPS I Osvaldo Brasileiro Franco',
            sub: 'Secretaria Municipal de Saúde',
            addr: 'Avenida Getúlio Vargas, n 2751.\nTelefone (75) 3612-6600',
            city: 'Feira de Santana - BA',
            cnes: '',
            tel: '(75) 3612-6600',
            logoPref: 'assets/img/prefeitura.png',
            logoFarm: 'assets/img/farmacia.png',
            badge: 'CAPS I',
            isDefault: false
        },
        {
            id: 'unit_caps2_silvio_luiz',
            name: 'CAPS II Dr. Silvio Luiz Santos Marques',
            sub: 'Secretaria Municipal de Saúde',
            addr: 'Avenida Getúlio Vargas, n 2751.\nTelefone (75) 3612-6600',
            city: 'Feira de Santana - BA',
            cnes: '',
            tel: '(75) 3612-6600',
            logoPref: 'assets/img/prefeitura.png',
            logoFarm: 'assets/img/farmacia.png',
            badge: 'CAPS II',
            isDefault: false
        },
        {
            id: 'unit_caps2_oscar_marques',
            name: 'CAPS II Oscar Marques',
            sub: 'Secretaria Municipal de Saúde',
            addr: 'Avenida Getúlio Vargas, n 2751.\nTelefone (75) 3612-6600',
            city: 'Feira de Santana - BA',
            cnes: '',
            tel: '(75) 3612-6600',
            logoPref: 'assets/img/prefeitura.png',
            logoFarm: 'assets/img/farmacia.png',
            badge: 'CAPS II',
            isDefault: false
        },
        {
            id: 'unit_hosp_olindina',
            name: 'Hospital Municipal Maria Socorro Narciso Coelho',
            sub: 'Prefeitura Municipal de Olindina',
            addr: 'R. Princesa Isabel, s/n, Olindina.\nTelefone: (75) 99939-6441',
            city: 'Olindina',
            cnes: '',
            tel: '(75) 99939-6441',
            logoPref: 'assets/img/unibrasil_saude.jpeg',
            logoFarm: 'assets/img/prefeitura_olindina.jpeg',
            badge: 'Hospital / Olindina',
            isDefault: false
        }
    ];

    if (!window.App.UnitsDB) window.App.UnitsDB = {};
    const unitsDB = window.App.UnitsDB;
    if (!unitsDB.CURATED_DEFAULTS) unitsDB.CURATED_DEFAULTS = DEFAULT_UNITS_DATA;
    if (typeof unitsDB.get !== 'function') {
        unitsDB.get = function () {
            try {
                const s = localStorage.getItem('cerebrum_global_units_db');
                if (s) {
                    const parsed = JSON.parse(s);
                    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
                }
            } catch (e) {}
            return JSON.parse(JSON.stringify(DEFAULT_UNITS_DATA));
        };
    }
    if (typeof unitsDB.save !== 'function') {
        unitsDB.save = function (data) {
            localStorage.setItem('cerebrum_global_units_db', JSON.stringify(data));
            if (window.App && window.App.syncToCloud) window.App.syncToCloud();
        };
    }
    if (typeof unitsDB.getActive !== 'function') {
        unitsDB.getActive = function () {
            return localStorage.getItem('cerebrum_active_unit_id') || 'unit_caps3_joao_carlos';
        };
    }
    if (typeof unitsDB.getActiveId !== 'function') {
        unitsDB.getActiveId = function () { return this.getActive(); };
    }
    if (typeof unitsDB.getActiveUnit !== 'function') {
        unitsDB.getActiveUnit = function () {
            const list = this.get();
            const id = this.getActive();
            return (Array.isArray(list) ? list.find(u => u.id === id) : null) || (list[0] || null);
        };
    }
    if (typeof unitsDB.setActive !== 'function') {
        unitsDB.setActive = function (id) { localStorage.setItem('cerebrum_active_unit_id', id); };
    }
    if (typeof unitsDB.getUnit !== 'function') {
        unitsDB.getUnit = function (id) {
            const list = this.get();
            return (Array.isArray(list) ? list.find(u => u.id === id) : null) || null;
        };
    }
    if (typeof unitsDB.saveUnit !== 'function') {
        unitsDB.saveUnit = function (unit) {
            if (!unit || !unit.id) return unit;
            const list = this.get();
            const idx = list.findIndex(u => u.id === unit.id);
            if (idx >= 0) list[idx] = unit; else list.push(unit);
            this.save(list);
            return unit;
        };
    }
    if (typeof unitsDB.deleteUnit !== 'function') {
        unitsDB.deleteUnit = function (id) {
            const list = this.get().filter(u => u.id !== id);
            this.save(list);
        };
    }

    // ======================================================================
    // 1. ÁUDIO DE INTERFACE WEB AUDIO API (INALTERADO)
    // ======================================================================
    let audioCtx = null;
    function playProSound(type) {
        if (localStorage.getItem('cerebrum_sound_enabled') !== 'true') return;
        try {
            if (!audioCtx) {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (AudioContext) audioCtx = new AudioContext();
            }
            if (!audioCtx) return;
            if (audioCtx.state === 'suspended') audioCtx.resume();

            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);

            const now = audioCtx.currentTime;
            if (type === 'click') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(800, now);
                osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);
                gain.gain.setValueAtTime(0.04, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
                osc.start(now); osc.stop(now + 0.05);
            } else if (type === 'toggle') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(520, now);
                osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
                gain.gain.setValueAtTime(0.05, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
                osc.start(now); osc.stop(now + 0.07);
            } else if (type === 'success') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(523.25, now);
                osc.frequency.setValueAtTime(659.25, now + 0.08);
                osc.frequency.setValueAtTime(783.99, now + 0.16);
                gain.gain.setValueAtTime(0.08, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
                osc.start(now); osc.stop(now + 0.35);
            } else if (type === 'delete') {
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(320, now);
                osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
                gain.gain.setValueAtTime(0.05, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
                osc.start(now); osc.stop(now + 0.08);
            }
        } catch (e) {}
    }

    // ======================================================================
    // 2. SISTEMA DE ÍCONES SVG 1.5px (TRAÇO ÚNICO + DUOTONE — ZERO EMOJIS)
    // ======================================================================
    function svgIcon(path, size = 16, extra = '') {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${path}</svg>`;
    }

    const ICONS = {
        brand: svgIcon('<path d="M8 20V5a1 1 0 0 1 1-1h5a4.5 4.5 0 0 1 0 9H8"/>', 18),
        search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 15),
        close: svgIcon('<path d="M18 6 6 18M6 6l12 12"/>', 16),
        check: svgIcon('<polyline points="20 6 9 17 4 12"/>', 14),
        checkBold: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
        chevronDown: svgIcon('<polyline points="6 9 12 15 18 9"/>', 15),
        menu: svgIcon('<path d="M4 7h16M4 12h16M4 17h16"/>', 15),
        plus: svgIcon('<path d="M12 5v14M5 12h14"/>', 15),
        minus: svgIcon('<path d="M5 12h14"/>', 13),
        save: svgIcon('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>', 15),
        rotateCcw: svgIcon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', 14),
        upload: svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>', 15),
        image: svgIcon('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>', 15),
        clipboard: svgIcon('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>', 15),
        trash: svgIcon('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>', 14),
        copy: svgIcon('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', 14),
        edit: svgIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', 14),
        shield: svgIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>', 14),
        info: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>', 15),
        alert: svgIcon('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>', 18),
        download: svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>', 15),
        sortAZ: svgIcon('<path d="M11 5h10M11 9h7M11 13h4"/><path d="m3 17 3 3 3-3M6 18V4"/>', 14),
        mapPin: svgIcon('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>', 12),
        phone: svgIcon('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2.1Z"/>', 12),
        alignLeft: svgIcon('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="14" y2="12"/><line x1="4" y1="18" x2="17" y2="18"/>', 14),
        alignCenter: svgIcon('<line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="5" y1="18" x2="19" y2="18"/>', 14),
        alignRight: svgIcon('<line x1="4" y1="6" x2="20" y2="6"/><line x1="10" y1="12" x2="20" y2="12"/><line x1="7" y1="18" x2="20" y2="18"/>', 14),
        stampArt: svgIcon('<path d="M5 20h14"/><path d="M17 17H7a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2Z" fill="currentColor" fill-opacity="0.10"/><path d="M10 12V8.5a2 2 0 1 1 4 0V12"/>', 22),
        docArt: svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" fill="currentColor" fill-opacity="0.10"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>', 22),
        building: svgIcon('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-4h6v4M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01"/>', 14),

        // Navegação (Traço único 1.5px)
        navAparencia: svgIcon('<circle cx="13.5" cy="6.5" r=".75" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".75" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".75" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".75" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z"/>', 16),
        navLote: svgIcon('<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>', 16),
        navAtalhos: svgIcon('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 13h.01M11 13h.01M15 13h.01M8 16h8"/>', 16),
        navMedico: svgIcon('<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/>', 16),
        navUnidade: svgIcon('<path d="M3 21h18"/><path d="M5 21V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14"/><path d="M12 9v4M10 11h4"/><path d="M9 21v-4h6v4"/>', 16),
        navAssinatura: svgIcon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="M15 5l4 4"/>', 16),
        navReceita: svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>', 16),
        navPep: svgIcon('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>', 16),
        navLme: svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><path d="M12 12v5M9.5 14.5h5"/>', 16),
        navMeds: svgIcon('<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>', 16),
        navFavoritos: svgIcon('<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>', 16),
        navBackup: svgIcon('<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>', 16)
    };

    // Ícones Duotone (para esfera de vidro do cabeçalho da página)
    function duotoneIcon(path) {
        return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    }

    const DUOTONE_ICONS = {
        'tab-aparencia': duotoneIcon('<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z" fill="currentColor" fill-opacity="0.16"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="13.5" cy="7" r="1.1" fill="currentColor"/><circle cx="17" cy="11" r="1.1" fill="currentColor"/>'),
        'tab-lote': duotoneIcon('<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" fill="currentColor" fill-opacity="0.18"/>'),
        'tab-interacao': duotoneIcon('<rect x="2" y="5" width="20" height="14" rx="3" fill="currentColor" fill-opacity="0.14"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 13h.01M11 13h.01M15 13h.01M8 16h8"/>'),
        'tab-atalhos': duotoneIcon('<rect x="2" y="5" width="20" height="14" rx="3" fill="currentColor" fill-opacity="0.14"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 13h.01M11 13h.01M15 13h.01M8 16h8"/>'),
        'tab-medico': duotoneIcon('<circle cx="12" cy="8" r="4" fill="currentColor" fill-opacity="0.18"/><path d="M20 21a8 8 0 0 0-16 0" fill="currentColor" fill-opacity="0.10"/>'),
        'tab-unidade': duotoneIcon('<path d="M5 21V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14" fill="currentColor" fill-opacity="0.14"/><path d="M3 21h18M12 9v4M10 11h4M9 21v-4h6v4"/>'),
        'tab-assinatura': duotoneIcon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" fill="currentColor" fill-opacity="0.16"/><path d="M15 5l4 4M12 20h9"/>'),
        'tab-receita': duotoneIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" fill="currentColor" fill-opacity="0.14"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>'),
        'tab-pep': duotoneIcon('<rect x="8" y="2" width="8" height="4" rx="1" fill="currentColor" fill-opacity="0.22"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" fill="currentColor" fill-opacity="0.12"/><path d="M9 12h6M9 16h4"/>'),
        'tab-lme': duotoneIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" fill="currentColor" fill-opacity="0.14"/><polyline points="14 2 14 8 20 8"/><path d="M12 12v5M9.5 14.5h5"/>'),
        'tab-custom-meds': duotoneIcon('<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" fill="currentColor" fill-opacity="0.15"/><path d="m8.5 8.5 7 7"/>'),
        'tab-favoritos': duotoneIcon('<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2" fill="currentColor" fill-opacity="0.18"/>'),
        'tab-backup': duotoneIcon('<ellipse cx="12" cy="5" rx="9" ry="3" fill="currentColor" fill-opacity="0.20"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5" fill="currentColor" fill-opacity="0.09"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>')
    };

    // ======================================================================
    // 3. PALETAS DE DESTAQUE (PROPAGAÇÃO REAL EM TODO O APP) & METADADOS DAS ABAS
    // ======================================================================
    const ACCENT_PALETTES = [
        { id: 'blue',   label: 'Azul',       hex: '#6FB3FF', on: '#090e1a' },
        { id: 'green',  label: 'Verde',      hex: '#4CC38A', on: '#090e1a' },
        { id: 'purple', label: 'Roxo',       hex: '#A06BFF', on: '#ffffff' },
        { id: 'amber',  label: 'Âmbar',      hex: '#F2A71B', on: '#090e1a' },
        { id: 'red',    label: 'Vermelho',   hex: '#E5586A', on: '#ffffff' },
        { id: 'royal',  label: 'Azul Royal', hex: '#4F7CFF', on: '#ffffff' }
    ];

    const THEME_CARDS = [
        { id: 'modern-executive', name: 'Modern Executive', sub: 'Vidro luminoso' },
        { id: 'executive-blue',   name: 'Executive Blue',   sub: 'Formal e profundo' },
        { id: 'dark-charcoal',    name: 'Dark Charcoal',    sub: 'Vidro fumê neutro' },
        { id: 'classic-light',    name: 'Classic Light',    sub: 'Claro clínico' },
        { id: 'true-black',       name: 'True Black',       sub: 'Preto OLED puro' },
        { id: 'auto',             name: 'Automático',       sub: 'Segue o sistema' }
    ];

    const SETTINGS_TABS = [
        { id: 'tab-aparencia',   category: 'Sistema & Design',       dot: 'is-blue',   icon: ICONS.navAparencia,  label: 'Aparência & Tema',      title: 'Aparência & Tema',      desc: 'Personalize o tema, a cor de destaque em todo o app, a escala da receita e o desfoque.', resettable: true },
        { id: 'tab-lote',        category: 'Sistema & Design',       dot: 'is-blue',   icon: ICONS.navLote,       label: 'Modo Lote & IA',        title: 'Modo Lote & IA',        desc: 'Configure autocompletar, higienização automática ao colar e conversão de marcas para DCB.', resettable: true },
        { id: 'tab-interacao',  category: 'Sistema & Design', dot: 'is-blue', icon: ICONS.navAtalhos, label: 'Interação', title: 'Interação', desc: 'Escolha como remover medicamentos da receita neste dispositivo.', resettable: false },
        { id: 'tab-atalhos',     category: 'Sistema & Design',       dot: 'is-blue',   icon: ICONS.navAtalhos,    label: 'Teclas de Atalho',      title: 'Teclas de Atalho',      desc: 'Personalize as teclas de disparo rápido para acelerar a prescrição ambulatorial.', resettable: true },

        { id: 'tab-medico',      category: 'Corpo Clínico',          dot: 'is-mint',   icon: ICONS.navMedico,     label: 'Dados do Médico',       title: 'Dados do Médico',       desc: 'Identificação profissional impressa nos rodapés, carimbos e laudos oficiais.', resettable: false },
        { id: 'tab-unidade',     category: 'Corpo Clínico',          dot: 'is-mint',   icon: ICONS.navUnidade,    label: 'Unidade de Saúde',      title: 'Unidade de Saúde',      desc: 'Gerencie estabelecimentos, cabeçalhos timbrados e brasões sincronizados com a impressão.', resettable: false },
        { id: 'tab-assinatura',  category: 'Corpo Clínico',          dot: 'is-mint',   icon: ICONS.navAssinatura, label: 'Assinatura & Carimbo',  title: 'Assinatura & Carimbo',  desc: 'Adicione sua assinatura e ajuste proporção, intensidade de tinta e alinhamento na folha A4.', resettable: true },

        { id: 'tab-receita',     category: 'Prescrição & Integração',dot: 'is-violet', icon: ICONS.navReceita,    label: 'Receituário & Folhas',  title: 'Receituário & Folhas',  desc: 'Defina paginação automática, formato de data, Print Hub e comportamento do editor.', resettable: true },
        { id: 'tab-pep',         category: 'Prescrição & Integração',dot: 'is-violet', icon: ICONS.navPep,        label: 'Cópia Prontuário (PEP)',title: 'Cópia Prontuário (PEP)',desc: 'Formate o texto copiado para o prontuário eletrônico e a ação após imprimir.', resettable: true },
        { id: 'tab-lme',         category: 'Prescrição & Integração',dot: 'is-violet', icon: ICONS.navLme,        label: 'Formulário LME',        title: 'Formulário LME',        desc: 'Configure a folha oficial A4 usada no preenchimento de medicamentos de alto custo.', resettable: false },

        { id: 'tab-custom-meds', category: 'Banco & Segurança',      dot: 'is-amber',  icon: ICONS.navMeds,       label: 'Medicamentos Base',     title: 'Medicamentos Base',     desc: 'Cadastre fórmulas magistrais, apresentações extras e medicações específicas da unidade.', resettable: false },
        { id: 'tab-favoritos',   category: 'Banco & Segurança',      dot: 'is-amber',  icon: ICONS.navFavoritos,  label: 'Favoritos Clínicos',    title: 'Favoritos Clínicos',    desc: 'Defina as medicações mais prescritas para aparecerem com prioridade no topo da busca.', resettable: false },
        { id: 'tab-backup',      category: 'Banco & Segurança',      dot: 'is-amber',  icon: ICONS.navBackup,     label: 'Backup & Armazenamento',title: 'Backup & Armazenamento',desc: 'Acompanhe o uso local, exporte cópias de segurança em JSON ou restaure seus dados.', resettable: false }
    ];

    // Estado interno do modal
    let tempCustomMeds = [];
    let tempSignatureImg = null;
    let sigPasteHandler = null;
    let tempLmeBg = null;
    let tempUnitLogoPref = null;
    let tempUnitLogoFarm = null;
    let activeTabId = 'tab-aparencia';
    let pendingTargetUnitId = null;
    let lastFocusedTrigger = null;
    let initialSnapshot = null;
    let unitFilterQuery = '';

    // ======================================================================
    // 4. HELPERS DE COR, ESCAPE E APLICAÇÃO AO VIVO EM TODO O APP
    // ======================================================================
    function hexToRgbTuple(hex) {
        const clean = String(hex || '#38bdf8').replace('#', '').trim();
        const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
        const n = parseInt(full, 16);
        if (isNaN(n)) return '124, 200, 255';
        return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function applyAccentColor(accentOrHex) {
        if (!accentOrHex) return;
        if (window.PrescriptTheme) {
            window.PrescriptTheme.applyAccent(accentOrHex, { save: true, transition: true });
            return;
        }
        document.documentElement.setAttribute('data-accent', String(accentOrHex));
        localStorage.setItem('cerebrum_accent_color', String(accentOrHex));
    }

    function applySystemTheme(themeIdOrClass) {
        if (window.PrescriptTheme) {
            window.PrescriptTheme.applyTheme(themeIdOrClass, { preview: false, transition: true, save: true });
            return;
        }
        document.documentElement.setAttribute('data-theme', themeIdOrClass || 'modern-executive');
    }

    function applyPreviewScale(scaleVal) {
        localStorage.setItem('cerebrum_preview_font_scale', scaleVal);
        const numScale = parseFloat(scaleVal) || 100;
        document.documentElement.style.setProperty('--cerebrum-font-user-scale', (numScale / 100).toString());
        const container = document.getElementById('preview-container');
        if (container) container.style.fontSize = `${scaleVal}%`;
        if (window.App && typeof window.App.render === 'function') window.App.render();
    }

    function applyBlurEffect(enabled) {
        if (window.PrescriptTheme) {
            window.PrescriptTheme.applyBlur(enabled, { save: true });
            return;
        }
        document.body.classList.toggle('sp-disable-blur', !enabled);
        localStorage.setItem('cerebrum_blur_disabled', enabled ? 'false' : 'true');
    }

    function applySignatureSettings(size, opacity) {
        localStorage.setItem('cerebrum_sig_size', size);
        localStorage.setItem('cerebrum_sig_opacity', opacity);
    }

    function applyLockSettings(isUnlockDefault, isLockHidden) {
        localStorage.setItem('cerebrum_lock_hidden', isLockHidden ? 'true' : 'false');
        localStorage.setItem('cerebrum_lock_unlocked', isUnlockDefault ? 'true' : 'false');
        localStorage.setItem('pz_unlock_default', isUnlockDefault ? '1' : '0');
        document.body.classList.toggle('hide-lock-master', isLockHidden);
        if (window.App) {
            window.App.isEditorLocked = !isUnlockDefault;
            if (typeof window.App.refreshEditorState === 'function') window.App.refreshEditorState();
        }
    }

    // ======================================================================
    // 5. COMPONENT KIT HELPERS (REUTILIZADOS EM TODAS AS 12 PÁGINAS)
    // ======================================================================
    function renderSwitch(id, checked, ariaLabel) {
        return `
            <label class="sp-switch">
                <input type="checkbox" id="${id}" role="switch" aria-checked="${checked ? 'true' : 'false'}" aria-label="${escapeHtml(ariaLabel)}" ${checked ? 'checked' : ''}>
                <span class="sp-switch-track"><span class="sp-switch-thumb"></span></span>
            </label>
        `;
    }

    function renderSegmented(id, options, currentVal, { mono = false, ariaLabel = '' } = {}) {
        const items = options.map(opt => {
            const active = String(opt.value) === String(currentVal);
            return `
                <button type="button" class="sp-segment-btn ${active ? 'is-active' : ''}" data-val="${escapeHtml(opt.value)}" role="radio" aria-checked="${active ? 'true' : 'false'}">
                    ${opt.icon ? opt.icon : ''}
                    <span>${escapeHtml(opt.label)}</span>
                </button>
            `;
        }).join('');
        return `
            <div class="sp-segmented ${mono ? 'is-mono' : ''}" id="${id}" role="radiogroup" aria-label="${escapeHtml(ariaLabel)}">
                <span class="sp-seg-lens" aria-hidden="true"></span>
                ${items}
            </div>
        `;
    }

    function renderCustomSelect(id, options, currentVal, ariaLabel) {
        const active = options.find(o => String(o.value) === String(currentVal)) || options[0];
        const items = options.map(o => {
            const isSel = String(o.value) === String(active.value);
            return `
                <button type="button" class="sp-select-option ${isSel ? 'is-selected' : ''}" role="option" aria-selected="${isSel ? 'true' : 'false'}" data-value="${escapeHtml(o.value)}">
                    <span>${escapeHtml(o.label)}</span>
                    <span class="sp-opt-check">${ICONS.check}</span>
                </button>
            `;
        }).join('');
        return `
            <div class="sp-select-wrap" data-select-id="${id}">
                <input type="hidden" id="${id}" value="${escapeHtml(active.value)}">
                <button type="button" class="sp-select-trigger" aria-haspopup="listbox" aria-expanded="false" aria-label="${escapeHtml(ariaLabel)}">
                    <span class="sp-select-value">${escapeHtml(active.label)}</span>
                    <span class="sp-select-chevron">${ICONS.chevronDown}</span>
                </button>
                <div class="sp-select-menu" role="listbox" aria-label="${escapeHtml(ariaLabel)}">
                    <div class="sp-select-list">${items}</div>
                </div>
            </div>
        `;
    }

    function renderChip(text, variant = 'neutral', { icon = '', dot = false, id = '' } = {}) {
        return `
            <span class="sp-chip-badge is-${variant}" ${id ? `id="${id}"` : ''}>
                ${dot ? '<span class="sp-chip-dot" aria-hidden="true"></span>' : ''}
                ${icon ? icon : ''}
                <span>${escapeHtml(text)}</span>
            </span>
        `;
    }

    function renderKeyCap(keys) {
        const arr = Array.isArray(keys) ? keys : [keys];
        return `<span class="sp-kbd-combo" aria-hidden="true">${arr.map(k => `<kbd class="sp-kbd">${escapeHtml(k)}</kbd>`).join('')}</span>`;
    }

    function renderEmptyState(icon, title, desc) {
        return `
            <div class="sp-empty-state">
                <div class="sp-empty-orb">${icon}</div>
                <div class="sp-empty-title">${escapeHtml(title)}</div>
                <div class="sp-empty-desc">${escapeHtml(desc)}</div>
            </div>
        `;
    }

    // Notificação unificada no canto superior direito (com suporte a "Desfazer")
    function showProToast(msg, type = 'info', undoAction = null) {
        const notify = window.PrescriptNotify || window.App?.showNotification;
        if (typeof notify === 'function') {
            const safeType = type === 'danger' ? 'error' : (type || 'info');
            notify(
                msg,
                safeType,
                typeof undoAction === 'function'
                    ? { actionLabel: 'Desfazer', onAction: undoAction, duration: 5500 }
                    : { duration: 3600 }
            );
        }
    }

    // ConfirmDialog Inline Liquid Glass (Substitui window.confirm / alert / prompt)
    function openConfirmDialog(overlay, { title, message, confirmLabel = 'Confirmar', tone = 'danger', requireWord = null, onConfirm }) {
        const backdrop = overlay.querySelector('#sp-confirm-backdrop');
        if (!backdrop) return;
        const iconWrap = backdrop.querySelector('#sp-confirm-icon');
        const titleEl = backdrop.querySelector('#sp-confirm-title');
        const msgEl = backdrop.querySelector('#sp-confirm-msg');
        const wordWrap = backdrop.querySelector('#sp-confirm-word-wrap');
        const wordInput = backdrop.querySelector('#sp-confirm-word-input');
        const cancelBtn = backdrop.querySelector('#sp-confirm-cancel');
        const okBtn = backdrop.querySelector('#sp-confirm-ok');

        if (iconWrap) {
            iconWrap.className = `sp-confirm-icon ${tone === 'amber' ? 'is-amber' : ''}`;
            iconWrap.innerHTML = tone === 'amber' ? ICONS.rotateCcw : ICONS.alert;
        }
        if (titleEl) titleEl.textContent = title;
        if (msgEl) msgEl.textContent = message;
        if (okBtn) {
            okBtn.textContent = confirmLabel;
            okBtn.className = `sp-btn ${tone === 'amber' ? 'sp-btn-secondary' : 'sp-btn-danger'}`;
        }

        if (requireWord && wordWrap && wordInput) {
            wordWrap.style.display = 'flex';
            wordInput.value = '';
            wordInput.placeholder = `Digite ${requireWord} para confirmar`;
            okBtn.disabled = true;
            wordInput.oninput = () => {
                okBtn.disabled = wordInput.value.trim().toUpperCase() !== requireWord.toUpperCase();
            };
        } else if (wordWrap) {
            wordWrap.style.display = 'none';
            if (okBtn) okBtn.disabled = false;
        }

        const prevActive = document.activeElement;
        const closeDialog = () => {
            backdrop.classList.remove('is-open');
            if (prevActive && typeof prevActive.focus === 'function') prevActive.focus();
        };

        cancelBtn.onclick = closeDialog;
        backdrop.onclick = (e) => { if (e.target === backdrop) closeDialog(); };
        okBtn.onclick = () => {
            if (requireWord && wordInput && wordInput.value.trim().toUpperCase() !== requireWord.toUpperCase()) return;
            closeDialog();
            if (typeof onConfirm === 'function') onConfirm();
        };

        backdrop.classList.add('is-open');
        setTimeout(() => {
            if (requireWord && wordInput) wordInput.focus();
            else if (cancelBtn) cancelBtn.focus();
        }, 30);
    }

    // ======================================================================
    // 6. ABERTURA & FECHAMENTO DO MODAL (COM FOCO PRESO E RESTAURADO)
    // ======================================================================
    function openSettingsPro(targetTab, targetUnitId) {
        if (targetTab) activeTabId = targetTab;
        if (targetUnitId !== undefined) pendingTargetUnitId = targetUnitId;

        lastFocusedTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        document.body.classList.add('hide-floating-menu', 'sp-settings-open');
        document.body.classList.remove('show-action-icons');

        const oldOverlays = document.querySelectorAll('#ent-settings-overlay, #settings-modal, #wipe-db-modal');
        oldOverlays.forEach(o => {
            if (o.id === 'settings-modal') o.style.display = 'none';
            else o.remove();
        });

        let overlay = document.getElementById('settings-pro-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'settings-pro-overlay';
            document.body.appendChild(overlay);
        }

        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'sp-dialog-title');

        try {
            renderSettingsModalContent(overlay);
        } catch (err) {
            console.error('Erro ao renderizar modal de configurações:', err);
        }
        playProSound('click');

        overlay.classList.add('is-open');
        (window.requestAnimationFrame || setTimeout)(() => {
            overlay.classList.add('is-open');
            positionNavLens(overlay);
            positionAllSegmentedLenses(overlay);
            const activeNav = overlay.querySelector('.sp-nav-item.is-active');
            if (activeNav) activeNav.focus({ preventScroll: true });
        });
    }

    function closeSettingsPro() {
        if (window.PrescriptTheme) window.PrescriptTheme.clearPreview();
        document.body.classList.remove('hide-floating-menu', 'sp-settings-open');
        const overlay = document.getElementById('settings-pro-overlay');
        if (overlay) overlay.classList.remove('is-open');
        if (sigPasteHandler) {
            window.removeEventListener('paste', sigPasteHandler);
            sigPasteHandler = null;
        }
        tempSignatureImg = null;
        tempLmeBg = null;
        playProSound('click');

        if (lastFocusedTrigger && document.contains(lastFocusedTrigger) && typeof lastFocusedTrigger.focus === 'function') {
            setTimeout(() => {
                try { lastFocusedTrigger.focus(); } catch (e) {}
            }, 40);
        }
    }

    // Posicionamento fluido das lentes (Nav & Segmented)
    function positionNavLens(overlay) {
        const list = overlay.querySelector('.sp-nav-list');
        const lens = overlay.querySelector('#sp-nav-lens');
        const active = overlay.querySelector('.sp-nav-item.is-active');
        if (!list || !lens || !active) return;
        const top = active.offsetTop;
        const height = active.offsetHeight;
        lens.style.transform = `translateY(${top}px)`;
        lens.style.height = `${height}px`;
        lens.classList.add('is-ready');
    }

    function positionSegLens(seg) {
        if (!seg) return;
        const lens = seg.querySelector('.sp-seg-lens');
        const active = seg.querySelector('.sp-segment-btn.is-active');
        if (!lens || !active) return;
        if (active.offsetWidth === 0) return;
        lens.style.transform = `translateX(${active.offsetLeft}px)`;
        lens.style.width = `${active.offsetWidth}px`;
        lens.classList.add('is-ready');
    }

    function positionAllSegmentedLenses(overlay) {
        // Fase READ única seguida de fase WRITE única (elimina N reflows síncronos ao abrir Configurações)
        const measurements = [];
        overlay.querySelectorAll('.sp-segmented').forEach((seg) => {
            const lens = seg.querySelector('.sp-seg-lens');
            const active = seg.querySelector('.sp-segment-btn.is-active');
            if (!lens || !active) return;
            const w = active.offsetWidth;
            if (w === 0) return;
            measurements.push({ lens, left: active.offsetLeft, width: w });
        });
        for (let i = 0; i < measurements.length; i++) {
            const m = measurements[i];
            m.lens.style.transform = `translateX(${m.left}px)`;
            m.lens.style.width = `${m.width}px`;
            m.lens.classList.add('is-ready');
        }
    }

    // ======================================================================
    // 7. SNAPSHOT & DETECÇÃO DE ALTERAÇÕES PENDENTES POR ABA
    // ======================================================================
    function readFormSnapshot(overlay) {
        const val = (id) => {
            const el = overlay.querySelector('#' + id);
            if (!el) return '';
            if (el.type === 'checkbox') return !!el.checked;
            return el.value;
        };
        const segVal = (id) => overlay.querySelector(`#${id} .sp-segment-btn.is-active`)?.dataset.val || '';
        const accentVal = overlay.querySelector('#sp-palette-dots .sp-swatch.is-selected')?.dataset.accentOption || '';

        return {
            'tab-aparencia': {
                theme: val('sp-cfg-theme'),
                accent: accentVal,
                fontScale: segVal('sp-seg-font-scale'),
                uiScale: segVal('sp-seg-ui-scale'),
                motionMode: segVal('sp-seg-motion-mode'),
                gpuMode: segVal('sp-seg-gpu-mode'),
                blur: val('sp-cfg-blur'),
                sounds: val('sp-cfg-sounds')
            },
            'tab-lote': {
                intellisense: val('sp-cfg-lote-intellisense'),
                sanitize: val('sp-cfg-lote-sanitize'),
                tradenames: val('sp-cfg-lote-tradenames')
            },
            'tab-atalhos': {
                drawer: val('sp-cfg-sc-drawer').toUpperCase(),
                clear: val('sp-cfg-sc-clear').toUpperCase(),
                date: val('sp-cfg-sc-date').toUpperCase(),
                fraction: val('sp-cfg-sc-fraction').toUpperCase(),
                lote: val('sp-cfg-sc-lote').toUpperCase(),
                space: val('sp-cfg-spacetoggle'),
                radialWheel: val('sp-cfg-radialwheel')
            },
            'tab-medico': {
                name: val('sp-cfg-docname').trim(),
                crm: val('sp-cfg-doccrm').trim(),
                specialty: val('sp-cfg-docspecialty').trim(),
                cns: val('sp-cfg-doccns').trim(),
                tel: val('sp-cfg-doctel').trim(),
                footer: val('sp-cfg-docfooter').trim()
            },
            'tab-unidade': {
                id: val('sp-cfg-unitid'),
                title: val('sp-cfg-unittitle').trim(),
                sub: val('sp-cfg-unitsub').trim(),
                cnes: val('sp-cfg-unitcnes').trim(),
                city: val('sp-cfg-unitcity').trim(),
                tel: val('sp-cfg-unittel').trim(),
                addr: val('sp-cfg-unitaddr').trim(),
                logoPref: tempUnitLogoPref || '',
                logoFarm: tempUnitLogoFarm || ''
            },
            'tab-assinatura': {
                sigImg: tempSignatureImg === null ? '__unchanged__' : tempSignatureImg,
                sigSize: val('sp-sig-size'),
                sigOpacity: val('sp-sig-opacity'),
                sigAlign: segVal('sp-seg-sig-align'),
                sigBlend: val('sp-sig-blend-mode')
            },
            'tab-receita': {
                medsLimit: segVal('sp-seg-meds-limit'),
                dateFormat: segVal('sp-seg-date-format'),
                printHub: val('sp-cfg-printhub'),
                autoDate: val('sp-cfg-autodate'),
                firstDate: val('sp-cfg-firstdate'),
                dividerLines: val('sp-cfg-dividerlines'),
                pageNums: val('sp-cfg-pagenums'),
                hideHeader: val('sp-cfg-hideheader'),
                hideFooter: val('sp-cfg-hidefooter'),
                unlockDefault: val('sp-cfg-unlockdefault'),
                lockHidden: val('sp-cfg-lockhidden')
            },
            'tab-pep': {
                copyFormat: segVal('sp-seg-copyformat'),
                copyDateTime: val('sp-cfg-copydatetime'),
                copyHeaderEnable: val('sp-cfg-copyheader-enable'),
                copyHeaderText: val('sp-cfg-copyheader-text'),
                postPrint: val('sp-cfg-postprint'),
                printMotion: val('sp-cfg-print-motion')
            },
            'tab-lme': {
                lmeBg: tempLmeBg === null ? '__unchanged__' : tempLmeBg
            },
            'tab-custom-meds': {
                meds: JSON.stringify(tempCustomMeds)
            },
            'tab-favoritos': {
                favs: val('sp-cfg-favs')
            }
        };
    }

    function updateDirtyState(overlay) {
        if (!initialSnapshot || !overlay) return;
        const current = readFormSnapshot(overlay);
        let totalChanges = 0;

        Object.keys(initialSnapshot).forEach(tabId => {
            const base = initialSnapshot[tabId];
            const now = current[tabId];
            let tabDiffs = 0;
            Object.keys(base).forEach(k => {
                if (base[k] !== now[k]) tabDiffs++;
            });
            totalChanges += tabDiffs;
            const navBtn = overlay.querySelector(`.sp-nav-item[data-tab="${tabId}"]`);
            if (navBtn) navBtn.classList.toggle('has-pending', tabDiffs > 0);
        });

        const statusEl = overlay.querySelector('#sp-footer-status');
        const statusTxt = overlay.querySelector('#sp-footer-status-text');
        const saveBtn = overlay.querySelector('#sp-btn-save-all');

        if (statusEl && statusTxt) {
            if (totalChanges === 0) {
                statusEl.classList.remove('is-dirty');
                statusTxt.textContent = 'Todas as alterações salvas';
            } else {
                statusEl.classList.add('is-dirty');
                statusTxt.textContent = totalChanges === 1 ? '1 alteração pendente' : `${totalChanges} alterações pendentes`;
            }
        }
        if (saveBtn) saveBtn.disabled = totalChanges === 0;
    }

    // ======================================================================
    // 8. RENDERIZAÇÃO COMPLETA DO MODAL (ESTRUTURA + 12 PÁGINAS COM O KIT)
    // ======================================================================
    function renderSettingsModalContent(overlay) {
        const app = window.App || {};
        const cfg = app.config || {};
        const profile = app.currentProfile || {};

        const themeState = window.PrescriptTheme ? window.PrescriptTheme.getState() : null;
        const theme = themeState ? themeState.mode : 'modern-executive';
        const accentId = themeState ? themeState.accent : 'blue';
        const fontScale = localStorage.getItem('cerebrum_preview_font_scale') || '100';
        const uiScaleVal = window.PrescriptUIScale ? window.PrescriptUIScale.getMode() : (localStorage.getItem('prescript_ui_scale') || 'compact');
        const motionModeVal = window.PrescriptMotion ? window.PrescriptMotion.getMode() : (localStorage.getItem('prescript_motion_mode') || 'full');
        const gpuModeVal = window.PrescriptGraphics ? window.PrescriptGraphics.getMode() : (localStorage.getItem('prescript_gpu_mode') || 'auto');
        const blurActive = themeState ? themeState.blurEnabled : (localStorage.getItem('cerebrum_blur_disabled') !== 'true');
        const soundActive = localStorage.getItem('cerebrum_sound_enabled') === 'true';

        const docName = cfg.docname || profile.name || '';
        const docCrm = cfg.doccrm || profile.crm || '';
        const docSpecialty = cfg.docspecialty || profile.specialty || '';
        const docCns = cfg.doccns || profile.cns || '';
        const docTel = cfg.doctel || '';
        const docFooter = cfg.docfooter || '';

        const unitsList = (window.App && window.App.UnitsDB && typeof window.App.UnitsDB.get === 'function') ? window.App.UnitsDB.get() : [];
        const currentActiveUnit = (window.App && window.App.UnitsDB)
            ? (typeof window.App.UnitsDB.getActiveUnit === 'function'
                ? window.App.UnitsDB.getActiveUnit()
                : ((typeof window.App.UnitsDB.getActive === 'function')
                    ? unitsList.find(u => u.id === window.App.UnitsDB.getActive())
                    : null))
            : null;
        const activeUnitId = currentActiveUnit ? currentActiveUnit.id : (unitsList[0] ? unitsList[0].id : 'unit_caps3_joao_carlos');

        let targetedUnit = null;
        if (pendingTargetUnitId === 'new') {
            targetedUnit = { id: '', name: '', sub: '', addr: '', city: 'Feira de Santana - BA', cnes: '', tel: '', logoPref: '', logoFarm: '', badge: 'Nova Unidade' };
        } else if (pendingTargetUnitId) {
            targetedUnit = (Array.isArray(unitsList) ? unitsList.find(u => u.id === pendingTargetUnitId) : null) || null;
        }
        pendingTargetUnitId = null;

        const selectedUnit = targetedUnit || (Array.isArray(unitsList) ? unitsList.find(u => u.id === activeUnitId) : null) || currentActiveUnit || (unitsList && unitsList[0]) || DEFAULT_UNITS_DATA[0];
        tempUnitLogoPref = selectedUnit.logoPref || '';
        tempUnitLogoFarm = selectedUnit.logoFarm || '';

        const medsLimit = parseInt(localStorage.getItem('cerebrum_meds_limit')) || 5;
        const dateFormat = localStorage.getItem('cerebrum_date_format') || 'extenso';
        const autoDate = cfg.autoDateDefault !== false;
        const onlyFirstDate = cfg.onlyFirstDate !== false;
        const hideHeaderPrint = cfg.hideHeaderPrint === true;
        const hideFooterPrint = cfg.hideFooterPrint === true;
        const printHubEnabled = localStorage.getItem('cerebrum_print_hub_enabled') !== 'false' && cfg.printHubEnabled !== false;
        const dividerLines = localStorage.getItem('cerebrum_divider_lines') === 'true';
        const showPageNums = localStorage.getItem('cerebrum_page_nums') !== 'false';
        const unlockDefault = localStorage.getItem('pz_unlock_default') === '1' || cfg.defaultEditorUnlocked === true;
        const lockHidden = localStorage.getItem('cerebrum_lock_hidden') === 'true' || cfg.hideEditorBtn === true;

        const signatureSrc = cfg.signature || cfg.signatureImg || localStorage.getItem('cerebrum_signature_img') || '';
        const sigSize = parseInt(localStorage.getItem('cerebrum_sig_size')) || 80;
        const sigOpacity = parseInt(localStorage.getItem('cerebrum_sig_opacity')) || 95;
        const sigAlign = localStorage.getItem('cerebrum_sig_align') || 'center';
        const sigBlend = localStorage.getItem('cerebrum_sig_blend') !== 'false';

        const copyHeaderEnabled = localStorage.getItem('pz_copy_header_enabled') === 'true' || cfg.copyHeaderEnable === true;
        const copyHeaderText = localStorage.getItem('pz_copy_header_text') || cfg.copyHeaderText || 'Paciente solicita renovação de receituário.';
        const copyDateTime = localStorage.getItem('cerebrum_copy_datetime') === 'true';
        const copyFormat = localStorage.getItem('cerebrum_copy_format') || 'num';
        const postPrint = localStorage.getItem('cerebrum_post_print') || 'clear';
        const printMotion = localStorage.getItem('prescript_print_motion') || 'full';

        const loteIntellisense = localStorage.getItem('cerebrum_lote_intellisense') !== 'false';
        const loteSanitize = localStorage.getItem('cerebrum_lote_autoclean') !== 'false';
        const loteTrades = localStorage.getItem('cerebrum_lote_tradename_convert') !== 'false';

        const scDrawer = cfg.shortcutDrawer || 'I';
        const scClear = cfg.shortcutClear || 'X';
        const scDate = cfg.shortcutDate || 'D';
        const scFraction = cfg.shortcutFraction || 'F';
        const scLote = cfg.shortcutLote || 'L';
        const scSpace = cfg.spaceToggle !== false;
        const lsRadial = localStorage.getItem('prescript_radial_wheel_enabled');
        const radialWheelOn = lsRadial !== null ? lsRadial !== 'false' : (cfg.radialWheelEnabled !== false);

        tempCustomMeds = Array.isArray(cfg.customMeds) ? JSON.parse(JSON.stringify(cfg.customMeds)) : [];
        const favsText = Array.isArray(cfg.favorites) ? cfg.favorites.join('\n') : '';
        const lmeBgSrc = cfg.lmeBg || 'assets/img/lme-bg.jpg';
        unitFilterQuery = '';

        // Iniciais e nome do médico para o User Chip
        const displayName = docName ? (docName.startsWith('Dr') ? docName : `Dr(a). ${docName}`) : 'Médico ativo';
        const initials = (docName || 'MD').replace(/^Dr\(a\)\.?\s*|^Dra?\.?\s*/i, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'MD';
        const displayCrm = docCrm ? `CRM ${docCrm}` : 'CRM não informado';

        // Navegação agrupada (sem emojis, sem quadradinhos coloridos)
        let currentCat = '';
        let navHtml = '<div class="sp-nav-lens" id="sp-nav-lens" aria-hidden="true"></div>';
        SETTINGS_TABS.forEach(tab => {
            if (tab.category !== currentCat) {
                currentCat = tab.category;
                navHtml += `
                    <div class="sp-nav-group-label" role="presentation">
                        <span class="sp-group-dot ${tab.dot}" aria-hidden="true"></span>
                        <span>${escapeHtml(currentCat)}</span>
                    </div>
                `;
            }
            const isActive = tab.id === activeTabId;
            navHtml += `
                <button type="button"
                        class="sp-nav-item ${isActive ? 'is-active' : ''}"
                        role="tab"
                        id="nav-${tab.id}"
                        data-tab="${tab.id}"
                        aria-selected="${isActive ? 'true' : 'false'}"
                        aria-controls="pane-${tab.id}"
                        tabindex="${isActive ? '0' : '-1'}">
                    <span class="sp-nav-svg">${tab.icon}</span>
                    <span class="sp-nav-label">${escapeHtml(tab.label)}</span>
                    <span class="sp-nav-dirty-dot" title="Alterações pendentes" aria-hidden="true"></span>
                    <span class="sp-nav-match-pill" aria-hidden="true"></span>
                </button>
            `;
        });

        const activeTabMeta = SETTINGS_TABS.find(t => t.id === activeTabId) || SETTINGS_TABS[0];

        overlay.innerHTML = `
            <div class="sp-sheet">
                <div class="sp-shell">
                    <!-- ══ COLUNA ESQUERDA: DOCK DE NAVEGAÇÃO ══ -->
                    <aside class="sp-dock" id="sp-dock" aria-label="Navegação das configurações">
                        <div class="sp-dock-top">
                            <div class="sp-brand-row">
                                <div class="sp-brand-lockup">
                                    <div class="sp-brand-mark" aria-hidden="true">${ICONS.brand}</div>
                                    <div class="sp-brand-texts">
                                        <span class="sp-brand-eyebrow">Prescript</span>
                                        <h1 class="sp-brand-title" id="sp-dialog-title">Configurações</h1>
                                    </div>
                                </div>
                                <button type="button" class="sp-mobile-nav-toggle" id="sp-mobile-nav-toggle" aria-expanded="false">
                                    ${ICONS.menu}
                                    <span id="sp-mobile-nav-label">${escapeHtml(activeTabMeta.label)}</span>
                                    ${ICONS.chevronDown}
                                </button>
                            </div>

                            <div class="sp-search-well" id="sp-search-well">
                                <span class="sp-search-icon">${ICONS.search}</span>
                                <input type="text"
                                       class="sp-search-box"
                                       id="sp-search-box"
                                       placeholder="Buscar configurações…"
                                       aria-label="Buscar configurações"
                                       autocomplete="off">
                                <span class="sp-search-kbd-group">${renderKeyCap(['Ctrl', 'K'])}</span>
                                <button type="button" class="sp-search-clear" id="sp-search-clear" aria-label="Limpar busca">${ICONS.close}</button>
                            </div>
                        </div>

                        <nav class="sp-nav-scroll" aria-label="Seções de configuração">
                            <div class="sp-nav-list" role="tablist" aria-orientation="vertical">
                                ${navHtml}
                            </div>
                        </nav>

                        <div class="sp-dock-footer">
                            <div class="sp-user-chip">
                                <div class="sp-user-avatar" aria-hidden="true">
                                    <div class="sp-user-avatar-inner" id="sp-chip-initials">${escapeHtml(initials)}</div>
                                </div>
                                <div class="sp-user-meta">
                                    <div class="sp-user-name sp-user-pill-name" id="sp-chip-name" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</div>
                                    <div class="sp-user-crm" id="sp-chip-crm">${escapeHtml(displayCrm)}</div>
                                </div>
                            </div>
                        </div>
                    </aside>

                    <!-- ══ COLUNA DIREITA: PLACA DE CONTEÚDO PRINCIPAL ══ -->
                    <section class="sp-main" aria-label="Conteúdo das configurações">
                        <header class="sp-main-header">
                            <div class="sp-main-header-left">
                                <div class="sp-icon-orb" id="sp-header-orb">${DUOTONE_ICONS[activeTabMeta.id] || ''}</div>
                                <div class="sp-main-titles">
                                    <h2 class="sp-pane-title" id="sp-header-title">${escapeHtml(activeTabMeta.title)}</h2>
                                    <p class="sp-pane-desc" id="sp-header-desc">${escapeHtml(activeTabMeta.desc)}</p>
                                </div>
                            </div>
                            <div class="sp-main-header-right">
                                <button type="button" class="sp-btn sp-btn-tertiary is-sm" id="sp-btn-reset-page" style="display: ${activeTabMeta.resettable ? 'inline-flex' : 'none'};">
                                    ${ICONS.rotateCcw}
                                    <span>Restaurar padrões</span>
                                </button>
                                <button type="button" class="sp-close-btn" id="sp-close-btn" aria-label="Fechar configurações" title="Fechar (Esc)">
                                    ${ICONS.close}
                                </button>
                            </div>
                        </header>

                        <div class="sp-content-area" id="sp-content-area">
                            <div id="sp-search-empty" style="display: none;">
                                ${renderEmptyState(ICONS.search, 'Nenhuma configuração encontrada', 'Tente outro termo como "tema", "assinatura", "atalho", "unidade" ou "backup".')}
                            </div>

                            <!-- ══ 1. APARÊNCIA & TEMA ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-aparencia' ? 'is-active' : ''}" id="pane-tab-aparencia" role="tabpanel" aria-labelledby="nav-tab-aparencia">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Tema e cor de destaque</span>
                                        ${renderChip('Prévia ao vivo em todo o app', 'blue')}
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row is-stacked">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Tema do aplicativo</div>
                                                <div class="sp-row-desc">Escolha a atmosfera visual entre vidro escuro, tons clássicos, claro clínico ou preto OLED.</div>
                                            </div>
                                            <input type="hidden" id="sp-cfg-theme" value="${escapeHtml(theme)}">
                                            <div class="sp-theme-grid" id="sp-theme-picker" role="radiogroup" aria-label="Tema do aplicativo">
                                                ${THEME_CARDS.map((tc, i) => {
                                                    const sel = theme === tc.id;
                                                    const thumbHtml = tc.id === 'auto'
                                                        ? `
                                                            <div class="sp-theme-thumb is-auto" aria-hidden="true">
                                                                <div class="sp-auto-half is-light" data-theme="classic-light" data-accent="${escapeHtml(accentId)}">
                                                                    <span class="sp-theme-thumb-dock"><span class="sp-theme-thumb-dot"></span></span>
                                                                    <span class="sp-theme-thumb-panel" style="flex:1;">
                                                                        <span class="sp-theme-thumb-line"></span>
                                                                        <span class="sp-theme-thumb-line is-well"></span>
                                                                        <span class="sp-theme-thumb-line is-accent"></span>
                                                                    </span>
                                                                </div>
                                                                <div class="sp-auto-half is-dark" data-theme="modern-executive" data-accent="${escapeHtml(accentId)}">
                                                                    <span class="sp-theme-thumb-panel" style="flex:1;">
                                                                        <span class="sp-theme-thumb-line"></span>
                                                                        <span class="sp-theme-thumb-line is-well"></span>
                                                                        <span class="sp-theme-thumb-line is-accent"></span>
                                                                    </span>
                                                                    <span class="sp-theme-thumb-paper"><span class="sp-theme-thumb-a4" style="width:20px;height:36px;"></span></span>
                                                                </div>
                                                                <span class="sp-theme-check">${ICONS.checkBold}</span>
                                                            </div>
                                                        `
                                                        : `
                                                            <div class="sp-theme-thumb" data-theme="${tc.id}" data-accent="${escapeHtml(accentId)}" aria-hidden="true">
                                                                <span class="sp-theme-thumb-dock"><span class="sp-theme-thumb-dot"></span></span>
                                                                <span class="sp-theme-thumb-panel">
                                                                    <span class="sp-theme-thumb-line"></span>
                                                                    <span class="sp-theme-thumb-line is-well"></span>
                                                                    <span class="sp-theme-thumb-line is-accent"></span>
                                                                </span>
                                                                <span class="sp-theme-thumb-paper"><span class="sp-theme-thumb-a4"></span></span>
                                                                <span class="sp-theme-check">${ICONS.checkBold}</span>
                                                            </div>
                                                        `;
                                                    return `
                                                        <button type="button" class="sp-theme-card ${sel ? 'is-selected' : ''}" data-theme-option="${tc.id}" role="radio" aria-checked="${sel ? 'true' : 'false'}" tabindex="${sel || (!THEME_CARDS.some(x => x.id === theme) && i === 0) ? '0' : '-1'}">
                                                            ${thumbHtml}
                                                            <div class="sp-theme-meta">
                                                                <span class="sp-theme-name">${escapeHtml(tc.name)}</span>
                                                                <span class="sp-theme-sub">${escapeHtml(tc.sub)}</span>
                                                            </div>
                                                        </button>
                                                    `;
                                                }).join('')}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Cor de destaque</div>
                                                <div class="sp-row-desc">Escala calibrada em OKLCH por tema com contraste automático em todo o aplicativo.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <div class="sp-swatch-grid" id="sp-palette-dots" role="radiogroup" aria-label="Cor de destaque">
                                                    ${ACCENT_PALETTES.map((p, i) => {
                                                        const sel = accentId === p.id;
                                                        return `
                                                            <button type="button"
                                                                    class="sp-swatch ${sel ? 'is-selected' : ''}"
                                                                    style="--swatch-hex: ${p.hex}; --swatch-on: ${p.on};"
                                                                    data-accent-option="${p.id}"
                                                                    data-color="${p.hex}"
                                                                    data-label="${escapeHtml(p.label)}"
                                                                    role="radio"
                                                                    aria-checked="${sel ? 'true' : 'false'}"
                                                                    tabindex="${sel || (!ACCENT_PALETTES.some(x => x.id === accentId) && i === 0) ? '0' : '-1'}"
                                                                    aria-label="${escapeHtml(p.label)}">
                                                                ${ICONS.checkBold}
                                                            </button>
                                                        `;
                                                    }).join('')}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Tipografia e efeitos visuais</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Escala da fonte da receita</div>
                                                <div class="sp-row-desc">Ajusta o tamanho tipográfico na prévia e na impressão da folha A4.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-font-scale', [
                                                    { value: '90', label: '90%' },
                                                    { value: '95', label: '95%' },
                                                    { value: '100', label: '100%' },
                                                    { value: '105', label: '105%' },
                                                    { value: '110', label: '110%' },
                                                    { value: '120', label: '120%' }
                                                ], fontScale, { mono: true, ariaLabel: 'Escala da fonte da receita' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Escala da interface</div>
                                                <div class="sp-row-desc">Ajusta a densidade dos painéis e da barra lateral para liberar mais espaço útil na tela.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-ui-scale', [
                                                    { value: 'compact', label: 'Compacta (90%)' },
                                                    { value: 'standard', label: 'Padrão (100%)' }
                                                ], uiScaleVal, { ariaLabel: 'Escala da interface' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Animações e transições</div>
                                                <div class="sp-row-desc">Controla a Splash Screen, transições de abas e efeitos fluidos (útil em notebooks com economia de energia).</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-motion-mode', [
                                                    { value: 'full', label: 'Ativadas' },
                                                    { value: 'auto', label: 'Sistema' },
                                                    { value: 'reduced', label: 'Reduzidas' }
                                                ], motionModeVal, { ariaLabel: 'Animações e transições' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Desempenho gráfico (GPU)</div>
                                                <div class="sp-row-desc">Preserva o design Liquid Glass e todas as animações reduzindo passes pesados de GPU em PCs mais fracos.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-gpu-mode', [
                                                    { value: 'auto', label: 'Automático' },
                                                    { value: 'high', label: 'Máxima' },
                                                    { value: 'turbo', label: 'PC Fraco' }
                                                ], gpuModeVal, { ariaLabel: 'Desempenho gráfico' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Efeitos de desfoque (Glassmorphism)</div>
                                                <div class="sp-row-desc">Alterna entre vidro translúcido e superfícies sólidas escurecidas mantendo a mesma hierarquia.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-blur', blurActive, 'Efeitos de desfoque Glassmorphism')}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Sons de interface</div>
                                                <div class="sp-row-desc">Reproduz feedback sonoro discreto ao alternar controles e salvar alterações.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-sounds', soundActive, 'Sons de interface')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 2. MODO LOTE & IA ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-interacao' ? 'is-active' : ''}" id="pane-tab-interacao" role="tabpanel" aria-labelledby="nav-tab-interacao">
                                <div class="sp-section">
                                    <div class="sp-section-head"><span class="sp-section-label">Itens da receita</span></div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Confirmar exclusão segurando o botão</div>
                                                <div class="sp-row-desc">Segure a lixeira por 0,6 segundo para remover um item. Desative para remover com um clique. Para limpar a lista inteira, sempre segure por 0,9 segundo. Você pode desfazer por 6 segundos.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-hold-delete', window.RxSwipeItem?.getMode() !== 'clicar', 'Confirmar exclusão segurando o botão')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="sp-tab-pane ${activeTabId === 'tab-lote' ? 'is-active' : ''}" id="pane-tab-lote" role="tabpanel" aria-labelledby="nav-tab-lote">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Automação e digitação inteligente</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">IntelliSense flutuante</div>
                                                <div class="sp-row-desc">Sugere doses, posologias e medicações em tempo real enquanto você digita no modo lote.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-lote-intellisense', loteIntellisense, 'IntelliSense flutuante')}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Higienização instantânea ao colar</div>
                                                <div class="sp-row-desc">Remove automaticamente cabeçalhos de prontuário, numeração solta e ruídos de texto colados.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-lote-sanitize', loteSanitize, 'Higienização instantânea ao colar')}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">
                                                    <span>Conversão automática de marcas comerciais</span>
                                                    ${renderChip('Salvaguarda LASA', 'mint')}
                                                </div>
                                                <div class="sp-row-desc">Traduz marcas conhecidas (ex.: Rivotril, Haldol, Amplictil) para DCB com conferência clínica.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-lote-tradenames', loteTrades, 'Conversão automática de marcas comerciais')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 3. TECLAS DE ATALHO ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-atalhos' ? 'is-active' : ''}" id="pane-tab-atalhos" role="tabpanel" aria-labelledby="nav-tab-atalhos">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Mapeamento de atalhos rápidos</span>
                                        ${renderChip('Alt + tecla', 'neutral')}
                                    </div>
                                    <div class="sp-card">
                                        ${[
                                            { id: 'sp-cfg-sc-drawer',   val: scDrawer,   label: 'Abrir ou fechar Prontuário Clínico (PEP)', desc: 'Alterna a gaveta lateral com o histórico de prescrições do paciente.' },
                                            { id: 'sp-cfg-sc-clear',    val: scClear,    label: 'Limpar prescrição atual',                   desc: 'Esvazia os itens ativos para iniciar um novo atendimento.' },
                                            { id: 'sp-cfg-sc-date',     val: scDate,     label: 'Inserir data de hoje',                      desc: 'Aplica a data atual no receituário ativo.' },
                                            { id: 'sp-cfg-sc-fraction', val: scFraction, label: 'Alternar modo fracionado (1/2, 1/4)',       desc: 'Ativa ou desativa dosagens fracionadas nos seletores de horário.' },
                                            { id: 'sp-cfg-sc-lote',     val: scLote,     label: 'Alternar para o Modo Lote',                 desc: 'Alterna entre a prescrição item a item e o editor em lote.' }
                                        ].map(sc => `
                                            <div class="sp-row">
                                                <div class="sp-row-info">
                                                    <div class="sp-row-label">${escapeHtml(sc.label)}</div>
                                                    <div class="sp-row-desc">${escapeHtml(sc.desc)}</div>
                                                </div>
                                                <div class="sp-row-control">
                                                    <div class="sp-kbd-combo">
                                                        <kbd class="sp-kbd">Alt</kbd>
                                                        <span class="sp-kbd-plus">+</span>
                                                        <input type="text" class="sp-input sp-key-input" id="${sc.id}" value="${escapeHtml(sc.val)}" maxlength="1" aria-label="Tecla para ${escapeHtml(sc.label)}">
                                                    </div>
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Navegação e gestos</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Barra de espaço alterna horários</div>
                                                <div class="sp-row-desc">Avança entre Manhã, Tarde e Noite pressionando Espaço nos campos de dose.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-spacetoggle', scSpace, 'Barra de espaço alterna horários')}
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Roda de utilitários (botão direito)</div>
                                                <div class="sp-row-desc">Segure o botão direito do mouse para abrir a roda rápida de ações (apagar tudo, última receita, imprimir e mais).</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-radialwheel', radialWheelOn, 'Roda de utilitários com botão direito')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 4. DADOS DO MÉDICO ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-medico' ? 'is-active' : ''}" id="pane-tab-medico" role="tabpanel" aria-labelledby="nav-tab-medico">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Identificação profissional</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Nome completo</div>
                                                <div class="sp-row-desc">Nome impresso no rodapé da receita e nos laudos LME.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-wide" id="sp-cfg-docname" value="${escapeHtml(docName)}" placeholder="Ex.: Dr. Fulano de Tal">
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">CRM e Estado (UF)</div>
                                                <div class="sp-row-desc">Registro no Conselho Regional de Medicina.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-mono" id="sp-cfg-doccrm" value="${escapeHtml(docCrm)}" placeholder="Ex.: 12345/BA">
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Especialidade / RQE</div>
                                                <div class="sp-row-desc">Título de especialista ou área de atuação clínica.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-wide" id="sp-cfg-docspecialty" value="${escapeHtml(docSpecialty)}" placeholder="Ex.: Psiquiatria — RQE 9876">
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Cartão Nacional de Saúde (CNS)</div>
                                                <div class="sp-row-desc">Número do CNS utilizado no preenchimento automático de LME e APAC SUS.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-mono" id="sp-cfg-doccns" value="${escapeHtml(docCns)}" placeholder="Ex.: 700000000000000">
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Telefone profissional</div>
                                                <div class="sp-row-desc">Contato opcional para dúvidas da farmácia ou da equipe clínica.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-mono" id="sp-cfg-doctel" value="${escapeHtml(docTel)}" placeholder="Ex.: (75) 99999-9999">
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Frase personalizada no rodapé</div>
                                                <div class="sp-row-desc">Nota discreta exibida abaixo do carimbo (ex.: "Atendimento pelo SUS").</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-wide" id="sp-cfg-docfooter" value="${escapeHtml(docFooter)}" placeholder="Ex.: Não dobre ou rasure este receituário">
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 5. UNIDADE DE SAÚDE ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-unidade' ? 'is-active' : ''}" id="pane-tab-unidade" role="tabpanel" aria-labelledby="nav-tab-unidade">
                                <!-- 5.1 PreviewSheet A4 Flutuante (Sem Janelinha Falsa macOS) -->
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Prévia do cabeçalho A4</span>
                                        <div class="sp-section-tools">
                                            ${renderChip('Prévia ao vivo', 'blue')}
                                            ${renderChip('Sincronizado com a impressão', 'mint', { dot: true })}
                                        </div>
                                    </div>
                                    <div class="sp-card is-clipped">
                                        <div class="sp-preview-stage">
                                            <div class="sp-a4-sheet" id="sp-live-header-paper">
                                                <div class="sp-a4-header-row">
                                                    <div class="sp-a4-logo-slot" id="sp-paper-logo-left">
                                                        <img id="sp-paper-img-left" src="${escapeHtml(selectedUnit.logoPref || 'assets/img/prefeitura.png')}" alt="Brasão esquerdo" style="${selectedUnit.logoPref ? '' : 'display:none;'}">
                                                        <span class="sp-a4-logo-empty" id="sp-paper-no-logo-left" style="${selectedUnit.logoPref ? 'display:none;' : ''}">Sem brasão</span>
                                                    </div>
                                                    <div class="sp-a4-header-text" id="sp-paper-header-text">
                                                        <div class="sp-a4-header-title" id="sp-paper-txt-title">${escapeHtml(selectedUnit.name)}</div>
                                                        <div class="sp-a4-header-sub" id="sp-paper-txt-sub">${escapeHtml(selectedUnit.sub || '')}</div>
                                                        <div class="sp-a4-header-addr" id="sp-paper-txt-addr">${escapeHtml(selectedUnit.addr || '').replace(/\n/g, '<br>')}</div>
                                                    </div>
                                                    <div class="sp-a4-logo-slot" id="sp-paper-logo-right">
                                                        <img id="sp-paper-img-right" src="${escapeHtml(selectedUnit.logoFarm || 'assets/img/farmacia.png')}" alt="Selo direito" style="${selectedUnit.logoFarm ? '' : 'display:none;'}">
                                                        <span class="sp-a4-logo-empty" id="sp-paper-no-logo-right" style="${selectedUnit.logoFarm ? 'display:none;' : ''}">Sem selo</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div class="sp-preview-footer-bar">
                                                <div class="sp-preview-unit-meta">
                                                    <div class="sp-preview-unit-name" id="sp-hero-unit-name">${escapeHtml(selectedUnit.name)}</div>
                                                    <div class="sp-preview-unit-sub" id="sp-hero-unit-sub">${escapeHtml(selectedUnit.sub || 'Secretaria Municipal de Saúde')} · ${escapeHtml(selectedUnit.city || 'Feira de Santana - BA')}</div>
                                                </div>
                                                ${renderChip('Ativa na receita', 'mint', { dot: true, id: 'sp-hero-status-chip' })}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <!-- 5.2 Catálogo de Unidades em Grade 2 Colunas + Filtro + Botão Menta -->
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Catálogo de unidades</span>
                                        <div class="sp-section-tools">
                                            <input type="text" class="sp-input is-sm" id="sp-unit-filter" placeholder="Filtrar unidades…" aria-label="Filtrar unidades de saúde" style="width: 210px !important;">
                                            <button type="button" class="sp-btn sp-btn-mint is-sm" id="sp-btn-new-unit">
                                                ${ICONS.plus}
                                                <span>Nova unidade</span>
                                            </button>
                                        </div>
                                    </div>
                                    <div class="sp-units-grid" id="sp-units-cards-grid"></div>
                                </div>

                                <!-- 5.3 Editor de Dados Institucionais -->
                                <div class="sp-section" id="sp-unit-editor-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Dados institucionais da unidade</span>
                                        ${renderChip(selectedUnit.id || 'novo', 'neutral', { id: 'sp-editing-unit-id-badge' })}
                                    </div>
                                    <div class="sp-card">
                                        <input type="hidden" id="sp-cfg-unitid" value="${escapeHtml(selectedUnit.id)}">

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Nome oficial da instituição</div>
                                                <div class="sp-row-desc">Título principal impresso em destaque no topo do receituário.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-wide" id="sp-cfg-unittitle" value="${escapeHtml(selectedUnit.name)}" placeholder="Ex.: CAPS III Dr. João Carlos Lopes Cavalcante">
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Subtítulo / Secretaria de Saúde</div>
                                                <div class="sp-row-desc">Identificação do órgão mantenedor ou departamento.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-wide" id="sp-cfg-unitsub" value="${escapeHtml(selectedUnit.sub || '')}" placeholder="Ex.: Secretaria Municipal de Saúde">
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Código CNES</div>
                                                <div class="sp-row-desc">Cadastro Nacional de Estabelecimentos de Saúde.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-mono" id="sp-cfg-unitcnes" value="${escapeHtml(selectedUnit.cnes || '')}" placeholder="Ex.: 2798541">
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Cidade e Estado</div>
                                                <div class="sp-row-desc">Localidade impressa junto à data do receituário.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input" id="sp-cfg-unitcity" value="${escapeHtml(selectedUnit.city || 'Feira de Santana - BA')}" placeholder="Ex.: Feira de Santana - BA">
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Telefone de atendimento</div>
                                                <div class="sp-row-desc">Contato da recepção da unidade médica.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="text" class="sp-input is-mono" id="sp-cfg-unittel" value="${escapeHtml(selectedUnit.tel || '')}" placeholder="Ex.: (75) 3612-6600">
                                            </div>
                                        </div>

                                        <div class="sp-row is-top">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Endereço completo</div>
                                                <div class="sp-row-desc">Logradouro, número, bairro e observações impressas no cabeçalho.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <textarea class="sp-textarea" id="sp-cfg-unitaddr">${escapeHtml(selectedUnit.addr || '')}</textarea>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <!-- 5.4 Brasões e Logotipos -->
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Brasões e logotipos do cabeçalho</span>
                                        ${renderChip('PNG transparente recomendado', 'neutral')}
                                    </div>
                                    <div class="sp-logos-grid">
                                        <div class="sp-logo-asset-card">
                                            <div class="sp-section-head" style="padding: 0 !important;">
                                                <span class="sp-row-label" style="font-size: 13px !important;">Brasão municipal / Prefeitura</span>
                                                ${renderChip('Esquerda', 'neutral')}
                                            </div>
                                            <div class="sp-logo-stage" id="sp-box-logo-pref" title="Clique para enviar uma imagem">
                                                <img id="sp-thumb-logo-pref" src="${escapeHtml(selectedUnit.logoPref || 'assets/img/prefeitura.png')}" alt="Brasão esquerdo" style="${selectedUnit.logoPref ? '' : 'display:none;'}">
                                                <span class="sp-a4-logo-empty" id="sp-empty-logo-pref" style="${selectedUnit.logoPref ? 'display:none;' : ''}">Nenhum brasão anexado</span>
                                            </div>
                                            <input type="file" id="sp-file-logo-pref" accept="image/png, image/jpeg, image/jpg" style="display: none;">
                                            <div class="sp-logo-toolbar">
                                                <button type="button" class="sp-btn sp-btn-secondary is-sm" id="sp-btn-upload-logo-pref">${ICONS.upload}<span>Carregar</span></button>
                                                <button type="button" class="sp-btn sp-btn-tertiary is-sm" id="sp-btn-default-logo-pref">${ICONS.building}<span>Brasão Feira</span></button>
                                                <button type="button" class="sp-btn sp-btn-danger is-sm" id="sp-btn-clear-logo-pref">${ICONS.trash}<span>Remover</span></button>
                                            </div>
                                        </div>

                                        <div class="sp-logo-asset-card">
                                            <div class="sp-section-head" style="padding: 0 !important;">
                                                <span class="sp-row-label" style="font-size: 13px !important;">Selo oficial / SUS / Farmácia</span>
                                                ${renderChip('Direita', 'neutral')}
                                            </div>
                                            <div class="sp-logo-stage" id="sp-box-logo-farm" title="Clique para enviar uma imagem">
                                                <img id="sp-thumb-logo-farm" src="${escapeHtml(selectedUnit.logoFarm || 'assets/img/farmacia.png')}" alt="Selo direito" style="${selectedUnit.logoFarm ? '' : 'display:none;'}">
                                                <span class="sp-a4-logo-empty" id="sp-empty-logo-farm" style="${selectedUnit.logoFarm ? 'display:none;' : ''}">Nenhum selo anexado</span>
                                            </div>
                                            <input type="file" id="sp-file-logo-farm" accept="image/png, image/jpeg, image/jpg" style="display: none;">
                                            <div class="sp-logo-toolbar">
                                                <button type="button" class="sp-btn sp-btn-secondary is-sm" id="sp-btn-upload-logo-farm">${ICONS.upload}<span>Carregar</span></button>
                                                <button type="button" class="sp-btn sp-btn-tertiary is-sm" id="sp-btn-default-logo-farm">${ICONS.navMeds}<span>Farmácia padrão</span></button>
                                                <button type="button" class="sp-btn sp-btn-danger is-sm" id="sp-btn-clear-logo-farm">${ICONS.trash}<span>Remover</span></button>
                                            </div>
                                        </div>
                                    </div>

                                    <div class="sp-unit-dock-bar">
                                        <button type="button" class="sp-btn sp-btn-danger is-sm" id="sp-btn-del-unit">
                                            ${ICONS.trash}<span>Excluir unidade</span>
                                        </button>
                                        <div class="sp-unit-dock-right">
                                            <button type="button" class="sp-btn sp-btn-tertiary is-sm" id="sp-btn-dup-unit">
                                                ${ICONS.copy}<span>Duplicar</span>
                                            </button>
                                            <button type="button" class="sp-btn sp-btn-primary is-sm" id="sp-btn-save-unit-now">
                                                ${ICONS.check}<span>Salvar e ativar na receita</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 6. ASSINATURA & CARIMBO ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-assinatura' ? 'is-active' : ''}" id="pane-tab-assinatura" role="tabpanel" aria-labelledby="nav-tab-assinatura">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Rodapé oficial A4</span>
                                        <div class="sp-section-tools">
                                            ${renderChip('Prévia ao vivo', 'blue')}
                                            ${renderChip('Autenticação certificada', 'mint', { icon: ICONS.shield })}
                                        </div>
                                    </div>
                                    <div class="sp-card is-clipped">
                                        <div class="sp-preview-stage">
                                            <div class="sp-a4-sheet" id="sp-paper-dropzone">
                                                <div class="sp-sig-paper-body" id="sp-paper-footer-area" data-align="${escapeHtml(sigAlign)}">
                                                    <div class="sp-sig-slot" id="sp-paper-sig-slot">
                                                        <img id="sp-sig-preview-img"
                                                             src="${escapeHtml(signatureSrc)}"
                                                             alt="Assinatura e carimbo do médico"
                                                             style="display: ${signatureSrc ? 'inline-block' : 'none'}; max-height: ${sigSize}px; opacity: ${sigOpacity / 100}; mix-blend-mode: ${sigBlend ? 'multiply' : 'normal'};">

                                                        <div id="sp-sig-empty-placeholder" class="sp-upload-well on-paper" role="button" tabindex="0" aria-label="Carregar imagem de assinatura e carimbo" style="display: ${signatureSrc ? 'none' : 'flex'};">
                                                            <span class="sp-upload-art">${ICONS.stampArt}</span>
                                                            <span class="sp-upload-title">Arraste a foto do seu carimbo ou clique para enviar</span>
                                                            <span class="sp-upload-sub">Suporta PNG, JPG, WEBP ou colagem direta com Ctrl+V</span>
                                                            <span class="sp-upload-err" id="sp-sig-upload-err">Formato inválido. Envie uma imagem PNG, JPG ou WEBP.</span>
                                                        </div>
                                                    </div>

                                                    <div class="sp-sig-rule"></div>
                                                    <div class="sp-sig-caption">Assinatura e carimbo do médico</div>
                                                    <div class="sp-sig-doc-name" id="sp-sig-paper-name">${escapeHtml(docName || 'Dr(a). Médico(a)')}</div>
                                                    <div class="sp-sig-doc-crm" id="sp-sig-paper-crm">${escapeHtml(docCrm ? `CRM ${docCrm}` : 'CRM 00000/UF')}${docSpecialty ? ` · ${escapeHtml(docSpecialty)}` : ''}</div>
                                                </div>
                                            </div>

                                            <!-- 3 Ações com Hierarquia Correta (Secundário Azul / Terciário + KeyCap / Destrutivo Coral) -->
                                            <div class="sp-sig-actions">
                                                <input type="file" id="sp-sig-file-input" accept="image/png, image/jpeg, image/webp" style="display: none;">
                                                <button type="button" class="sp-btn sp-btn-secondary" id="sp-btn-upload-sig">
                                                    ${ICONS.image}
                                                    <span>Selecionar imagem</span>
                                                </button>
                                                <button type="button" class="sp-btn sp-btn-tertiary" id="sp-btn-paste-sig">
                                                    ${ICONS.clipboard}
                                                    <span>Colar captura</span>
                                                    ${renderKeyCap(['Ctrl', 'V'])}
                                                </button>
                                                <button type="button" class="sp-btn sp-btn-danger" id="sp-btn-del-sig" style="display: ${signatureSrc ? 'inline-flex' : 'none'};">
                                                    ${ICONS.trash}
                                                    <span>Remover assinatura</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Proporção, tinta e posicionamento</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Tamanho da imagem</div>
                                                <div class="sp-row-desc">Altura da assinatura e carimbo sobre a linha do receituário.</div>
                                                <div class="sp-preset-row" id="sp-chips-sig-size">
                                                    ${[
                                                        { v: 60, l: '60px' },
                                                        { v: 80, l: '80px padrão' },
                                                        { v: 100, l: '100px' },
                                                        { v: 120, l: '120px' }
                                                    ].map(p => `<button type="button" class="sp-preset-chip ${sigSize === p.v ? 'is-active' : ''}" data-val="${p.v}">${p.l}</button>`).join('')}
                                                </div>
                                            </div>
                                            <div class="sp-row-control">
                                                <div class="sp-slider-group">
                                                    <button type="button" class="sp-step-disc" id="sp-btn-size-minus" aria-label="Diminuir tamanho da assinatura">${ICONS.minus}</button>
                                                    <input type="range" class="sp-range" id="sp-sig-size" min="40" max="140" step="2" value="${sigSize}" aria-label="Tamanho da assinatura" aria-valuemin="40" aria-valuemax="140" aria-valuenow="${sigSize}" aria-valuetext="${sigSize} pixels">
                                                    <button type="button" class="sp-step-disc" id="sp-btn-size-plus" aria-label="Aumentar tamanho da assinatura">${ICONS.plus}</button>
                                                    <span class="sp-mono-val" id="sp-sig-size-val">${sigSize}px</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Intensidade da tinta</div>
                                                <div class="sp-row-desc">Ajusta a opacidade do traço para impressão natural em papel sulfite.</div>
                                                <div class="sp-preset-row" id="sp-chips-sig-opacity">
                                                    ${[
                                                        { v: 70, l: '70% suave' },
                                                        { v: 85, l: '85% realista' },
                                                        { v: 95, l: '95% padrão' },
                                                        { v: 100, l: '100% puro' }
                                                    ].map(p => `<button type="button" class="sp-preset-chip ${sigOpacity === p.v ? 'is-active' : ''}" data-val="${p.v}">${p.l}</button>`).join('')}
                                                </div>
                                            </div>
                                            <div class="sp-row-control">
                                                <div class="sp-slider-group">
                                                    <button type="button" class="sp-step-disc" id="sp-btn-opacity-minus" aria-label="Diminuir intensidade da tinta">${ICONS.minus}</button>
                                                    <input type="range" class="sp-range" id="sp-sig-opacity" min="30" max="100" step="5" value="${sigOpacity}" aria-label="Intensidade da tinta" aria-valuemin="30" aria-valuemax="100" aria-valuenow="${sigOpacity}" aria-valuetext="${sigOpacity} por cento">
                                                    <button type="button" class="sp-step-disc" id="sp-btn-opacity-plus" aria-label="Aumentar intensidade da tinta">${ICONS.plus}</button>
                                                    <span class="sp-mono-val" id="sp-sig-opacity-val">${sigOpacity}%</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Alinhamento sobre a linha</div>
                                                <div class="sp-row-desc">Posição horizontal da assinatura em relação ao centro do rodapé.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-sig-align', [
                                                    { value: 'left', label: 'Esquerda', icon: ICONS.alignLeft },
                                                    { value: 'center', label: 'Centralizado', icon: ICONS.alignCenter },
                                                    { value: 'right', label: 'Direita', icon: ICONS.alignRight }
                                                ], sigAlign, { ariaLabel: 'Alinhamento da assinatura' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Modo tinta pura (remoção de fundo)</div>
                                                <div class="sp-row-desc">Mescla os traços da caneta na folha branca, eliminando sombras cinza da digitalização.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-sig-blend-mode', sigBlend, 'Modo tinta pura')}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-callout">
                                        <div class="sp-callout-icon">${ICONS.info}</div>
                                        <div>
                                            <div class="sp-callout-title">Captura recomendada para melhor nitidez</div>
                                            <div class="sp-callout-text">Fotografe a assinatura e o carimbo com caneta azul ou preta sobre papel branco liso com boa luz difusa. Pressione Ctrl+V nesta aba a qualquer momento para colar uma captura diretamente.</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 7. RECEITUÁRIO & FOLHAS ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-receita' ? 'is-active' : ''}" id="pane-tab-receita" role="tabpanel" aria-labelledby="nav-tab-receita">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Paginação e formato</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Limite de medicamentos por folha</div>
                                                <div class="sp-row-desc">Ao atingir esse total na receita comum, uma nova página A4 é criada automaticamente.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-meds-limit', [
                                                    { value: '4', label: '4 itens' },
                                                    { value: '5', label: '5 itens' },
                                                    { value: '6', label: '6 itens' },
                                                    { value: '7', label: '7 itens' }
                                                ], String(medsLimit), { mono: true, ariaLabel: 'Limite de medicamentos por folha' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Formato da data</div>
                                                <div class="sp-row-desc">Escolha entre data formal por extenso ou formato numérico compacto.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-date-format', [
                                                    { value: 'extenso', label: 'Extenso (10 de outubro)' },
                                                    { value: 'numerico', label: 'Numérico (10/10/2026)' }
                                                ], dateFormat, { ariaLabel: 'Formato de data da receita' })}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Impressão e editor de texto</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row is-featured">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">
                                                    <span>Central de Impressão e Seleção de Páginas</span>
                                                    ${renderChip('Print Hub', 'blue')}
                                                </div>
                                                <div class="sp-row-desc">Ao imprimir (Ctrl+P), exibe a tela para escolher páginas e formato (Impressão, PDF, HTML, DOCX). Desativado, imprime diretamente.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-printhub', printHubEnabled, 'Central de Impressão Print Hub')}
                                            </div>
                                        </div>

                                        ${[
                                            { id: 'sp-cfg-autodate',      val: autoDate,        label: 'Data ativa por padrão',                   desc: 'Mantém a data habilitada automaticamente ao iniciar uma nova receita.' },
                                            { id: 'sp-cfg-firstdate',     val: onlyFirstDate,   label: 'Data em branco a partir da 2ª via',       desc: 'Exibe traços (___/___/____) na segunda e demais vias mensais.' },
                                            { id: 'sp-cfg-dividerlines',  val: dividerLines,    label: 'Linhas divisórias entre medicamentos',    desc: 'Insere um separador sutil entre cada item prescrito para leitura rápida.' },
                                            { id: 'sp-cfg-pagenums',      val: showPageNums,    label: 'Numeração de páginas no rodapé',          desc: 'Adiciona o indicador discreto de página em cada via emitida.' },
                                            { id: 'sp-cfg-hideheader',    val: hideHeaderPrint, label: 'Ocultar cabeçalho na impressão',          desc: 'Ideal para receituários físicos já pré-impressos com timbre.' },
                                            { id: 'sp-cfg-hidefooter',    val: hideFooterPrint, label: 'Ocultar rodapé na impressão',             desc: 'Remove a área de assinatura ao imprimir em papel pré-timbrado.' },
                                            { id: 'sp-cfg-unlockdefault', val: unlockDefault,   label: 'Iniciar editor livre destrancado',        desc: 'Permite editar textos diretamente no papel sem destravar o cadeado.' },
                                            { id: 'sp-cfg-lockhidden',    val: lockHidden,      label: 'Ocultar botão do cadeado na barra',       desc: 'Remove o controle do cadeado na barra inferior da prévia.' }
                                        ].map(sw => `
                                            <div class="sp-row">
                                                <div class="sp-row-info">
                                                    <div class="sp-row-label">${escapeHtml(sw.label)}</div>
                                                    <div class="sp-row-desc">${escapeHtml(sw.desc)}</div>
                                                </div>
                                                <div class="sp-row-control">
                                                    ${renderSwitch(sw.id, sw.val, sw.label)}
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 8. CÓPIA PRONTUÁRIO (PEP) ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-pep' ? 'is-active' : ''}" id="pane-tab-pep" role="tabpanel" aria-labelledby="nav-tab-pep">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Formatação do texto copiado</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Estilo de listagem dos itens</div>
                                                <div class="sp-row-desc">Prefixo aplicado a cada medicamento ao copiar a receita para o prontuário.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSegmented('sp-seg-copyformat', [
                                                    { value: 'num', label: '1. 2. 3.' },
                                                    { value: 'bullet', label: '• Marcador' },
                                                    { value: 'hyphen', label: '- Hífen' }
                                                ], copyFormat, { ariaLabel: 'Estilo de listagem dos itens' })}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Incluir data e hora</div>
                                                <div class="sp-row-desc">Adiciona [DD/MM/AAAA às HH:MM] automaticamente no início do texto copiado.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-copydatetime', copyDateTime, 'Incluir data e hora na cópia')}
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Cabeçalho personalizado</div>
                                                <div class="sp-row-desc">Insere uma frase de abertura antes da lista de medicamentos.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderSwitch('sp-cfg-copyheader-enable', copyHeaderEnabled, 'Ativar cabeçalho personalizado')}
                                            </div>
                                        </div>

                                        <div class="sp-row is-top">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Texto do cabeçalho</div>
                                                <div class="sp-row-desc">Exemplo: "Paciente comparece solicitando renovação de receita."</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <textarea class="sp-textarea" id="sp-cfg-copyheader-text">${escapeHtml(copyHeaderText)}</textarea>
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Ação pós-impressão</div>
                                                <div class="sp-row-desc">Comportamento da tela após concluir a impressão do receituário.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderCustomSelect('sp-cfg-postprint', [
                                                    { value: 'clear', label: 'Limpar tela para próximo paciente' },
                                                    { value: 'keep',  label: 'Manter receita aberta na tela' }
                                                ], postPrint, 'Ação pós-impressão')}
                                            </div>
                                        </div>
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Confirmação de impressão</div>
                                                <div class="sp-row-desc">Escolha como exibir o registro da receita. A redução de movimento do dispositivo tem prioridade.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                ${renderCustomSelect('sp-cfg-print-motion', [
                                                    { value: 'full', label: 'Assinatura completa · 2,4 s' },
                                                    { value: 'quick', label: 'Assinatura rápida · 1,45 s' },
                                                    { value: 'static', label: 'Sem movimento' }
                                                ], printMotion, 'Confirmação de impressão')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 9. FORMULÁRIO LME ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-lme' ? 'is-active' : ''}" id="pane-tab-lme" role="tabpanel" aria-labelledby="nav-tab-lme">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Folha de fundo A4 do LME</span>
                                        <span id="sp-lme-status-slot">
                                            ${lmeBgSrc && lmeBgSrc !== 'assets/img/lme-bg.jpg'
                                                ? renderChip('Fundo personalizado', 'blue')
                                                : renderChip('Fundo padrão integrado', 'mint', { dot: true })}
                                        </span>
                                    </div>
                                    <div class="sp-card is-padded">
                                        <div class="sp-lme-layout">
                                            <div class="sp-lme-sheet-wrap">
                                                <img id="sp-lme-preview-thumb" src="${escapeHtml(lmeBgSrc)}" alt="Prévia da folha LME" style="display: ${lmeBgSrc ? 'block' : 'none'};">
                                                <span id="sp-lme-thumb-placeholder" class="sp-a4-logo-empty" style="display: ${lmeBgSrc ? 'none' : 'block'};">Sem formulário carregado</span>
                                            </div>

                                            <div class="sp-lme-controls">
                                                <div class="sp-upload-well" id="sp-lme-dropzone" role="button" tabindex="0" aria-label="Substituir imagem de fundo do LME">
                                                    <span class="sp-upload-art">${ICONS.docArt}</span>
                                                    <span class="sp-upload-title">Arraste uma nova folha LME ou clique para selecionar</span>
                                                    <span class="sp-upload-sub">O formulário padrão já vem integrado automaticamente. Aceita PNG ou JPG.</span>
                                                    <span class="sp-upload-err" id="sp-lme-upload-err">Envie apenas imagens PNG ou JPG válidas.</span>
                                                </div>

                                                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                                                    <input type="file" id="sp-lme-file-input" accept="image/png, image/jpeg" style="display: none;">
                                                    <button type="button" class="sp-btn sp-btn-secondary" id="sp-btn-upload-lme">
                                                        ${ICONS.upload}<span>Substituir fundo LME</span>
                                                    </button>
                                                    <button type="button" class="sp-btn sp-btn-danger" id="sp-btn-del-lme" style="display: ${lmeBgSrc && lmeBgSrc !== 'assets/img/lme-bg.jpg' ? 'inline-flex' : 'none'};">
                                                        ${ICONS.rotateCcw}<span>Restaurar padrão</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 10. MEDICAMENTOS BASE ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-custom-meds' ? 'is-active' : ''}" id="pane-tab-custom-meds" role="tabpanel" aria-labelledby="nav-tab-custom-meds">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Novo medicamento personalizado</span>
                                    </div>
                                    <div class="sp-card is-padded">
                                        <div class="sp-meds-form">
                                            <input type="text" class="sp-input" id="sp-new-med-name" placeholder="Ex.: PREGABALINA 75MG" aria-label="Nome e concentração do medicamento" style="flex: 2 1 220px !important; text-transform: uppercase !important;">
                                            <div style="flex: 1 1 200px;">
                                                ${renderCustomSelect('sp-new-med-type', [
                                                    { value: 'COMP',   label: 'Comprimido / Cápsula' },
                                                    { value: 'LIQUID', label: 'Gotas / Solução' },
                                                    { value: 'INJECT', label: 'Injetável / Depot' }
                                                ], 'COMP', 'Forma farmacêutica')}
                                            </div>
                                            <button type="button" class="sp-btn sp-btn-mint" id="sp-btn-add-med">
                                                ${ICONS.plus}<span>Adicionar</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Medicamentos cadastrados</span>
                                        <input type="text" class="sp-input is-sm" id="sp-filter-custom-meds" placeholder="Filtrar medicamentos…" aria-label="Filtrar medicamentos cadastrados" style="width: 210px !important;">
                                    </div>
                                    <div class="sp-card is-clipped">
                                        <div class="sp-table-scroll" id="sp-custom-meds-table"></div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 11. FAVORITOS CLÍNICOS ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-favoritos' ? 'is-active' : ''}" id="pane-tab-favoritos" role="tabpanel" aria-labelledby="nav-tab-favoritos">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Lista prioritária (um medicamento por linha)</span>
                                        <div class="sp-section-tools">
                                            <span class="sp-chip-badge is-neutral" id="sp-favs-count">0 favoritos</span>
                                            <button type="button" class="sp-btn sp-btn-tertiary is-sm" id="sp-btn-sort-favs">
                                                ${ICONS.sortAZ}<span>Ordenar A–Z</span>
                                            </button>
                                        </div>
                                    </div>
                                    <div class="sp-card is-padded">
                                        <textarea class="sp-textarea is-mono is-fluid" id="sp-cfg-favs" style="min-height: 290px !important;" placeholder="CLONAZEPAM 2MG&#10;DIPIRONA 500MG&#10;SERTRALINA 50MG&#10;RISPERIDONA 2MG" aria-label="Lista de medicamentos favoritos">${escapeHtml(favsText)}</textarea>
                                        <div style="margin-top: 10px; font-size: 12px; color: var(--sp-ink-3); display: flex; justify-content: space-between; gap: 10px;">
                                            <span>Exibidos com prioridade na busca de medicamentos.</span>
                                            <span>Pressione Enter para adicionar uma nova linha</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ══ 12. BACKUP & ARMAZENAMENTO ══ -->
                            <div class="sp-tab-pane ${activeTabId === 'tab-backup' ? 'is-active' : ''}" id="pane-tab-backup" role="tabpanel" aria-labelledby="nav-tab-backup">
                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Métricas de armazenamento local</span>
                                    </div>
                                    <div class="sp-card is-padded">
                                        <div class="sp-metrics-grid">
                                            <div class="sp-metric-tile">
                                                <div class="sp-metric-value is-blue" id="sp-stat-kb">0 KB</div>
                                                <div class="sp-metric-label">Memória local utilizada</div>
                                            </div>
                                            <div class="sp-metric-tile">
                                                <div class="sp-metric-value is-mint" id="sp-stat-profiles">0</div>
                                                <div class="sp-metric-label">Perfis cadastrados</div>
                                            </div>
                                            <div class="sp-metric-tile">
                                                <div class="sp-metric-value is-violet" id="sp-stat-patients">0</div>
                                                <div class="sp-metric-label">Pacientes no histórico</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label">Exportação e restauração</span>
                                    </div>
                                    <div class="sp-card">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Exportar backup completo (JSON)</div>
                                                <div class="sp-row-desc">Salva perfis, histórico clínico, atalhos, favoritos e preferências em um arquivo seguro.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <button type="button" class="sp-btn sp-btn-secondary" id="sp-btn-export-backup">
                                                    ${ICONS.download}<span>Exportar backup</span>
                                                </button>
                                            </div>
                                        </div>

                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label">Restaurar de arquivo de backup</div>
                                                <div class="sp-row-desc">Importa um arquivo JSON gerado pelo Prescript para recuperar todos os seus dados.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <input type="file" id="sp-import-db-input" accept=".json" style="display: none;">
                                                <button type="button" class="sp-btn sp-btn-tertiary" id="sp-btn-import-backup">
                                                    ${ICONS.upload}<span>Importar JSON</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="sp-section">
                                    <div class="sp-section-head">
                                        <span class="sp-section-label is-danger">Zona de perigo</span>
                                    </div>
                                    <div class="sp-card is-danger">
                                        <div class="sp-row">
                                            <div class="sp-row-info">
                                                <div class="sp-row-label" style="color: #fca5a5 !important;">Apagar histórico de pacientes e prontuários</div>
                                                <div class="sp-row-desc">Remove todas as evoluções clínicas locais deste dispositivo. Perfis médicos e receitas ativas não são apagados.</div>
                                            </div>
                                            <div class="sp-row-control">
                                                <button type="button" class="sp-btn sp-btn-danger" id="sp-btn-wipe-db">
                                                    ${ICONS.trash}<span>Limpar banco de dados</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- ══ RODAPÉ FIXO ══ -->
                        <footer class="sp-footer">
                            <div class="sp-footer-status" id="sp-footer-status" aria-live="polite">
                                <span class="sp-status-dot" aria-hidden="true"></span>
                                <span id="sp-footer-status-text">Todas as alterações salvas</span>
                            </div>
                            <div class="sp-footer-actions">
                                <button type="button" class="sp-btn sp-btn-tertiary" id="sp-btn-cancel">Fechar</button>
                                <button type="button" class="sp-btn sp-btn-primary" id="sp-btn-save-all" disabled>
                                    <span class="sp-spinner" aria-hidden="true"></span>
                                    <span class="sp-btn-icon">${ICONS.save}</span>
                                    <span>Salvar configurações</span>
                                </button>
                            </div>
                        </footer>
                    </section>
                </div>

                <!-- ══ CONFIRM DIALOG INLINE (LIQUID GLASS) ══ -->
                <div class="sp-confirm-backdrop" id="sp-confirm-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="sp-confirm-title" aria-describedby="sp-confirm-msg">
                    <div class="sp-confirm-dialog">
                        <div class="sp-confirm-head">
                            <div class="sp-confirm-icon" id="sp-confirm-icon">${ICONS.alert}</div>
                            <div>
                                <h3 class="sp-confirm-title" id="sp-confirm-title">Confirmar ação</h3>
                                <p class="sp-confirm-msg" id="sp-confirm-msg"></p>
                            </div>
                        </div>
                        <div id="sp-confirm-word-wrap" style="display: none; flex-direction: column; gap: 6px;">
                            <input type="text" class="sp-input is-mono is-fluid" id="sp-confirm-word-input" autocomplete="off">
                        </div>
                        <div class="sp-confirm-actions">
                            <button type="button" class="sp-btn sp-btn-tertiary" id="sp-confirm-cancel">Cancelar</button>
                            <button type="button" class="sp-btn sp-btn-danger" id="sp-confirm-ok">Confirmar</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        try { setupSettingsEvents(overlay); } catch (e) { console.error('Erro em setupSettingsEvents:', e); }
        try { renderCustomMedsTable(); } catch (e) { console.error('Erro em renderCustomMedsTable:', e); }
        try { updateFavoritesCount(); } catch (e) { console.error('Erro em updateFavoritesCount:', e); }
        try { updateStorageMetrics(); } catch (e) { console.error('Erro em updateStorageMetrics:', e); }

        initialSnapshot = readFormSnapshot(overlay);
        updateDirtyState(overlay);
    }

    // ======================================================================
    // 9. EVENTOS, TECLADO, BUSCA COM DESTAQUE, CUSTOM SELECTS & STUDIO LOGIC
    // ======================================================================
    function setupSettingsEvents(overlay) {
        const markDirty = () => updateDirtyState(overlay);

        // Fechar modal
        const closeBtn = overlay.querySelector('#sp-close-btn');
        const cancelBtn = overlay.querySelector('#sp-btn-cancel');
        if (closeBtn) closeBtn.onclick = closeSettingsPro;
        if (cancelBtn) cancelBtn.onclick = closeSettingsPro;
        overlay.onclick = (e) => { if (e.target === overlay) closeSettingsPro(); };

        // Toggle mobile nav (< 900px)
        const dock = overlay.querySelector('#sp-dock');
        const mobileToggle = overlay.querySelector('#sp-mobile-nav-toggle');
        const mobileLabel = overlay.querySelector('#sp-mobile-nav-label');
        if (mobileToggle && dock) {
            mobileToggle.onclick = () => {
                const open = dock.classList.toggle('is-mobile-open');
                mobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            };
        }

        // Troca de abas (atualiza cabeçalho sticky, lente e scroll)
        const navItems = Array.from(overlay.querySelectorAll('.sp-nav-item'));
        const panes = Array.from(overlay.querySelectorAll('.sp-tab-pane'));
        const headerOrb = overlay.querySelector('#sp-header-orb');
        const headerTitle = overlay.querySelector('#sp-header-title');
        const headerDesc = overlay.querySelector('#sp-header-desc');
        const resetPageBtn = overlay.querySelector('#sp-btn-reset-page');
        const contentArea = overlay.querySelector('#sp-content-area');

        function activateTab(tabId, { focusNav = false, silent = false } = {}) {
            const meta = SETTINGS_TABS.find(t => t.id === tabId);
            if (!meta) return;
            activeTabId = tabId;

            navItems.forEach(n => {
                const isAct = n.dataset.tab === tabId;
                n.classList.toggle('is-active', isAct);
                n.setAttribute('aria-selected', isAct ? 'true' : 'false');
                n.setAttribute('tabindex', isAct ? '0' : '-1');
                if (isAct && focusNav) n.focus();
                else if (!isAct && !focusNav && document.activeElement === n) n.blur();
            });
            panes.forEach(p => p.classList.toggle('is-active', p.id === `pane-${tabId}`));

            if (headerOrb) headerOrb.innerHTML = DUOTONE_ICONS[tabId] || '';
            if (headerTitle) headerTitle.textContent = meta.title;
            if (headerDesc) headerDesc.textContent = meta.desc;
            if (resetPageBtn) resetPageBtn.style.display = meta.resettable ? 'inline-flex' : 'none';
            if (mobileLabel) mobileLabel.textContent = meta.label;
            if (dock) {
                dock.classList.remove('is-mobile-open');
                if (mobileToggle) mobileToggle.setAttribute('aria-expanded', 'false');
            }
            if (contentArea) contentArea.scrollTop = 0;

            positionNavLens(overlay);
            requestAnimationFrame(() => positionAllSegmentedLenses(overlay));
            if (!silent) playProSound('click');
        }

        navItems.forEach((item, idx) => {
            item.onclick = () => activateTab(item.dataset.tab);
            item.onkeydown = (e) => {
                let nextIdx = -1;
                if (e.key === 'ArrowDown') nextIdx = (idx + 1) % navItems.length;
                else if (e.key === 'ArrowUp') nextIdx = (idx - 1 + navItems.length) % navItems.length;
                else if (e.key === 'Home') nextIdx = 0;
                else if (e.key === 'End') nextIdx = navItems.length - 1;
                if (nextIdx >= 0) {
                    e.preventDefault();
                    activateTab(navItems[nextIdx].dataset.tab, { focusNav: true });
                }
            };
        });

        // Foco preso (Focus Trap) & Ctrl+K para buscar
        overlay.onkeydown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                const sb = overlay.querySelector('#sp-search-box');
                if (sb) { sb.focus(); sb.select(); }
                return;
            }
            if (e.key === 'Tab') {
                const confirmOpen = overlay.querySelector('#sp-confirm-backdrop.is-open');
                const scope = confirmOpen || overlay.querySelector('.sp-sheet');
                if (!scope) return;
                const focusables = Array.from(scope.querySelectorAll('button:not([disabled]), input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), [tabindex="0"]'))
                    .filter(el => el.offsetParent !== null);
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };

        // Busca em Tempo Real com Destaque de Trecho
        const searchWell = overlay.querySelector('#sp-search-well');
        const searchInput = overlay.querySelector('#sp-search-box');
        const searchClear = overlay.querySelector('#sp-search-clear');
        const searchEmpty = overlay.querySelector('#sp-search-empty');

        function clearHighlights() {
            overlay.querySelectorAll('mark.sp-search-hl').forEach(m => {
                const txt = document.createTextNode(m.textContent);
                m.parentNode.replaceChild(txt, m);
            });
            overlay.querySelectorAll('.sp-row-label, .sp-row-desc').forEach(el => el.normalize());
        }

        function highlightElementText(el, term) {
            if (!el || !term) return;
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
            const nodes = [];
            let node;
            while ((node = walker.nextNode())) {
                if (node.nodeValue && node.nodeValue.toLowerCase().includes(term)) nodes.push(node);
            }
            nodes.forEach(textNode => {
                const raw = textNode.nodeValue;
                const lower = raw.toLowerCase();
                const frag = document.createDocumentFragment();
                let pos = 0;
                let idx;
                while ((idx = lower.indexOf(term, pos)) !== -1) {
                    if (idx > pos) frag.appendChild(document.createTextNode(raw.slice(pos, idx)));
                    const mark = document.createElement('mark');
                    mark.className = 'sp-search-hl';
                    mark.textContent = raw.slice(idx, idx + term.length);
                    frag.appendChild(mark);
                    pos = idx + term.length;
                }
                if (pos < raw.length) frag.appendChild(document.createTextNode(raw.slice(pos)));
                textNode.parentNode.replaceChild(frag, textNode);
            });
        }

        if (searchInput) {
            searchInput.oninput = (e) => {
                const term = e.target.value.toLowerCase().trim();
                if (searchWell) searchWell.classList.toggle('has-value', !!term);
                clearHighlights();

                if (!term) {
                    overlay.querySelectorAll('.sp-row, .sp-section').forEach(el => el.style.display = '');
                    navItems.forEach(n => {
                        n.classList.remove('has-matches', 'is-dimmed');
                        const pill = n.querySelector('.sp-nav-match-pill');
                        if (pill) pill.textContent = '';
                    });
                    if (searchEmpty) searchEmpty.style.display = 'none';
                    const activePane = overlay.querySelector(`#pane-${activeTabId}`);
                    if (activePane) activePane.style.display = '';
                    return;
                }

                let firstMatchTab = null;
                let totalMatches = 0;

                panes.forEach(pane => {
                    const tabId = pane.id.replace('pane-', '');
                    const navBtn = overlay.querySelector(`.sp-nav-item[data-tab="${tabId}"]`);
                    const tabMeta = SETTINGS_TABS.find(t => t.id === tabId);
                    let matchesInPane = 0;

                    const rows = pane.querySelectorAll('.sp-row');
                    if (rows.length > 0) {
                        rows.forEach(r => {
                            const txt = r.innerText.toLowerCase();
                            if (txt.includes(term)) {
                                r.style.display = '';
                                matchesInPane++;
                                highlightElementText(r.querySelector('.sp-row-label'), term);
                                highlightElementText(r.querySelector('.sp-row-desc'), term);
                            } else {
                                r.style.display = 'none';
                            }
                        });
                    }

                    // Também checa título da aba ou conteúdo sem .sp-row (ex.: LME, Favoritos)
                    if (matchesInPane === 0 && (pane.innerText.toLowerCase().includes(term) || (tabMeta && tabMeta.label.toLowerCase().includes(term)))) {
                        matchesInPane = 1;
                        rows.forEach(r => r.style.display = '');
                    }

                    pane.querySelectorAll('.sp-section').forEach(sec => {
                        const secRows = sec.querySelectorAll('.sp-row');
                        if (secRows.length > 0) {
                            const anyVisible = Array.from(secRows).some(r => r.style.display !== 'none');
                            sec.style.display = anyVisible ? '' : 'none';
                        } else {
                            sec.style.display = matchesInPane > 0 ? '' : 'none';
                        }
                    });

                    totalMatches += matchesInPane;
                    if (navBtn) {
                        navBtn.classList.toggle('has-matches', matchesInPane > 0);
                        navBtn.classList.toggle('is-dimmed', matchesInPane === 0);
                        const pill = navBtn.querySelector('.sp-nav-match-pill');
                        if (pill) pill.textContent = matchesInPane > 0 ? String(matchesInPane) : '';
                    }
                    if (matchesInPane > 0 && !firstMatchTab) firstMatchTab = tabId;
                });

                if (totalMatches === 0) {
                    if (searchEmpty) searchEmpty.style.display = 'block';
                    panes.forEach(p => p.classList.remove('is-active'));
                } else {
                    if (searchEmpty) searchEmpty.style.display = 'none';
                    const currentHasMatch = overlay.querySelector(`.sp-nav-item[data-tab="${activeTabId}"]`)?.classList.contains('has-matches');
                    if (!currentHasMatch && firstMatchTab) {
                        activateTab(firstMatchTab, { silent: true });
                    }
                }
            };

            if (searchClear) {
                searchClear.onclick = () => {
                    searchInput.value = '';
                    searchInput.dispatchEvent(new Event('input'));
                    searchInput.focus();
                };
            }
        }

        // Custom Select Dropdowns (ZERO <select> nativo)
        function closeAllSelects(exceptWrap = null) {
            overlay.querySelectorAll('.sp-select-wrap.is-open').forEach(w => {
                if (w !== exceptWrap) {
                    w.classList.remove('is-open');
                    w.querySelector('.sp-select-trigger')?.setAttribute('aria-expanded', 'false');
                }
            });
        }

        overlay.querySelectorAll('.sp-select-wrap').forEach(wrap => {
            const hidden = wrap.querySelector('input[type="hidden"]');
            const trigger = wrap.querySelector('.sp-select-trigger');
            const valLabel = wrap.querySelector('.sp-select-value');
            const options = Array.from(wrap.querySelectorAll('.sp-select-option'));

            const selectOption = (optBtn) => {
                const v = optBtn.dataset.value;
                if (hidden) hidden.value = v;
                if (valLabel) valLabel.textContent = optBtn.querySelector('span')?.textContent || v;
                options.forEach(o => {
                    const sel = o === optBtn;
                    o.classList.toggle('is-selected', sel);
                    o.setAttribute('aria-selected', sel ? 'true' : 'false');
                });
                closeAllSelects();
                trigger?.focus();
                playProSound('click');
                markDirty();
            };

            trigger.onclick = (e) => {
                e.stopPropagation();
                const willOpen = !wrap.classList.contains('is-open');
                closeAllSelects(wrap);
                wrap.classList.toggle('is-open', willOpen);
                trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
                if (willOpen) {
                    const sel = wrap.querySelector('.sp-select-option.is-selected') || options[0];
                    if (sel) sel.focus();
                }
            };

            options.forEach((opt, idx) => {
                opt.onclick = (e) => { e.stopPropagation(); selectOption(opt); };
                opt.onkeydown = (e) => {
                    if (e.key === 'ArrowDown') { e.preventDefault(); options[(idx + 1) % options.length].focus(); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); options[(idx - 1 + options.length) % options.length].focus(); }
                    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectOption(opt); }
                    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAllSelects(); trigger.focus(); }
                };
            });
        });

        overlay.addEventListener('click', (e) => {
            if (!e.target.closest('.sp-select-wrap')) closeAllSelects();
        });

        // Switch ARIA sync
        overlay.querySelectorAll('.sp-switch input[type="checkbox"]').forEach(chk => {
            chk.addEventListener('change', () => {
                chk.setAttribute('aria-checked', chk.checked ? 'true' : 'false');
                markDirty();
            });
        });

        // ── 1. APARÊNCIA & TEMA (Hover preview + 240ms cross-fade + Teclado radiogroup) ──
        const themeInput = overlay.querySelector('#sp-cfg-theme');
        const themePicker = overlay.querySelector('#sp-theme-picker');
        const themeCards = Array.from(overlay.querySelectorAll('#sp-theme-picker .sp-theme-card'));
        const blurToggle = overlay.querySelector('#sp-cfg-blur');

        const commitThemeCard = (card, { focusCard = false } = {}) => {
            const t = card.dataset.themeOption;
            if (themeInput) themeInput.value = t;
            themeCards.forEach(c => {
                const sel = c === card;
                c.classList.toggle('is-selected', sel);
                c.setAttribute('aria-checked', sel ? 'true' : 'false');
                c.setAttribute('tabindex', sel ? '0' : '-1');
            });
            if (focusCard) card.focus();
            applySystemTheme(t);
            if (blurToggle && window.PrescriptTheme) {
                const st = window.PrescriptTheme.getState();
                blurToggle.checked = st.blurEnabled;
                blurToggle.setAttribute('aria-checked', st.blurEnabled ? 'true' : 'false');
            }
            playProSound('click');
            markDirty();
        };

        themeCards.forEach((card, idx) => {
            card.onclick = () => commitThemeCard(card);
            card.onmouseenter = () => {
                if (window.PrescriptTheme) window.PrescriptTheme.previewTheme(card.dataset.themeOption);
            };
            card.onkeydown = (e) => {
                let next = -1;
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % themeCards.length;
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + themeCards.length) % themeCards.length;
                else if (e.key === 'Home') next = 0;
                else if (e.key === 'End') next = themeCards.length - 1;
                else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); commitThemeCard(card); return; }
                if (next >= 0) {
                    e.preventDefault();
                    themeCards[next].focus();
                    if (window.PrescriptTheme) window.PrescriptTheme.previewTheme(themeCards[next].dataset.themeOption);
                }
            };
        });

        if (themePicker) {
            themePicker.onmouseleave = () => {
                if (window.PrescriptTheme) window.PrescriptTheme.clearPreview();
            };
        }

        const swatches = Array.from(overlay.querySelectorAll('#sp-palette-dots .sp-swatch'));
        const commitSwatch = (dot, { focusDot = false } = {}) => {
            const accId = dot.dataset.accentOption || dot.dataset.color;
            swatches.forEach(d => {
                const sel = d === dot;
                d.classList.toggle('is-selected', sel);
                d.setAttribute('aria-checked', sel ? 'true' : 'false');
                d.setAttribute('tabindex', sel ? '0' : '-1');
            });
            // Atualiza também as miniaturas ao vivo para refletirem a nova cor de destaque
            overlay.querySelectorAll('#sp-theme-picker [data-accent]').forEach(el => el.setAttribute('data-accent', accId));
            if (focusDot) dot.focus();
            applyAccentColor(accId);
            playProSound('click');
            markDirty();
        };
        swatches.forEach((dot, idx) => {
            dot.onclick = () => commitSwatch(dot);
            dot.onkeydown = (e) => {
                let next = -1;
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % swatches.length;
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + swatches.length) % swatches.length;
                if (next >= 0) { e.preventDefault(); commitSwatch(swatches[next], { focusDot: true }); }
            };
        });

        setupSegmentedControl(overlay, '#sp-seg-font-scale', (val) => {
            applyPreviewScale(val);
            playProSound('click');
            markDirty();
        });

        setupSegmentedControl(overlay, '#sp-seg-ui-scale', (val) => {
            if (window.PrescriptUIScale) window.PrescriptUIScale.setMode(val);
            else try { localStorage.setItem('prescript_ui_scale', val); } catch (e) {}
            playProSound('click');
            markDirty();
        });

        setupSegmentedControl(overlay, '#sp-seg-motion-mode', (val) => {
            if (window.PrescriptMotion) window.PrescriptMotion.setMode(val);
            else try { localStorage.setItem('prescript_motion_mode', val); } catch (e) {}
            playProSound('click');
            markDirty();
        });

        setupSegmentedControl(overlay, '#sp-seg-gpu-mode', (val) => {
            if (window.PrescriptGraphics) window.PrescriptGraphics.setMode(val);
            else try { localStorage.setItem('prescript_gpu_mode', val); } catch (e) {}
            playProSound('click');
            markDirty();
        });

        if (blurToggle) {
            blurToggle.addEventListener('change', (e) => {
                applyBlurEffect(e.target.checked);
                playProSound('toggle');
            });
        }

        overlay.querySelector('#sp-cfg-hold-delete')?.addEventListener('change', e => {
            window.RxSwipeItem.setMode(e.target.checked ? 'segurar' : 'clicar');
            e.target.setAttribute('aria-checked', String(e.target.checked));
        });

        const soundToggle = overlay.querySelector('#sp-cfg-sounds');
        if (soundToggle) {
            soundToggle.addEventListener('change', (e) => {
                localStorage.setItem('cerebrum_sound_enabled', e.target.checked ? 'true' : 'false');
                playProSound('toggle');
            });
        }

        const radialWheelToggle = overlay.querySelector('#sp-cfg-radialwheel');
        if (radialWheelToggle) {
            radialWheelToggle.addEventListener('change', (e) => {
                const enabled = !!e.target.checked;
                localStorage.setItem('prescript_radial_wheel_enabled', enabled ? 'true' : 'false');
                if (window.App && window.App.config) window.App.config.radialWheelEnabled = enabled;
                window.dispatchEvent(new CustomEvent('prescript:radial-wheel-config', { detail: { enabled } }));
                playProSound('toggle');
            });
        }

        // ── 2. MODO LOTE & IA ──
        const loteTradesToggle = overlay.querySelector('#sp-cfg-lote-tradenames');
        if (loteTradesToggle) loteTradesToggle.addEventListener('change', (e) => {
            localStorage.setItem('cerebrum_lote_tradename_convert', e.target.checked ? 'true' : 'false');
            playProSound('toggle');
        });
        const loteIntellisenseToggle = overlay.querySelector('#sp-cfg-lote-intellisense');
        if (loteIntellisenseToggle) loteIntellisenseToggle.addEventListener('change', (e) => {
            const isChecked = !!e.target.checked;
            localStorage.setItem('cerebrum_lote_intellisense', isChecked ? 'true' : 'false');
            window.dispatchEvent(new CustomEvent('cerebrum_lote_intellisense_change', { detail: { enabled: isChecked } }));
            playProSound('toggle');
        });
        const loteSanitizeToggle = overlay.querySelector('#sp-cfg-lote-sanitize');
        if (loteSanitizeToggle) loteSanitizeToggle.addEventListener('change', (e) => {
            localStorage.setItem('cerebrum_lote_autoclean', e.target.checked ? 'true' : 'false');
            playProSound('toggle');
        });

        // ── 3 & 4. ATALHOS + DADOS DO MÉDICO (Live sync com User Chip e Assinatura) ──
        overlay.querySelectorAll('#pane-tab-atalhos input, #pane-tab-medico input, #pane-tab-pep textarea').forEach(inp => {
            inp.addEventListener('input', markDirty);
        });

        const docNameInput = overlay.querySelector('#sp-cfg-docname');
        const docCrmInput = overlay.querySelector('#sp-cfg-doccrm');
        const docSpecInput = overlay.querySelector('#sp-cfg-docspecialty');
        const syncDoctorPreview = () => {
            const n = (docNameInput?.value || '').trim();
            const c = (docCrmInput?.value || '').trim();
            const s = (docSpecInput?.value || '').trim();
            const chipName = overlay.querySelector('#sp-chip-name');
            const chipCrm = overlay.querySelector('#sp-chip-crm');
            const chipIni = overlay.querySelector('#sp-chip-initials');
            const sigName = overlay.querySelector('#sp-sig-paper-name');
            const sigCrm = overlay.querySelector('#sp-sig-paper-crm');
            if (chipName) chipName.textContent = n ? (n.startsWith('Dr') ? n : `Dr(a). ${n}`) : 'Médico ativo';
            if (chipCrm) chipCrm.textContent = c ? `CRM ${c}` : 'CRM não informado';
            if (chipIni) chipIni.textContent = (n || 'MD').replace(/^Dr\(a\)\.?\s*|^Dra?\.?\s*/i, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'MD';
            if (sigName) sigName.textContent = n || 'Dr(a). Médico(a)';
            if (sigCrm) sigCrm.textContent = `${c ? `CRM ${c}` : 'CRM 00000/UF'}${s ? ` · ${s}` : ''}`;
        };
        [docNameInput, docCrmInput, docSpecInput].forEach(el => { if (el) el.addEventListener('input', syncDoctorPreview); });

        // ── 7 & 8. RECEITUÁRIO & PEP ──
        setupSegmentedControl(overlay, '#sp-seg-meds-limit', (val) => {
            localStorage.setItem('cerebrum_meds_limit', val);
            if (window.App && typeof window.App.render === 'function') window.App.render();
            playProSound('click');
            markDirty();
        });
        setupSegmentedControl(overlay, '#sp-seg-date-format', (val) => {
            localStorage.setItem('cerebrum_date_format', val);
            if (window.App && typeof window.App.render === 'function') window.App.render();
            playProSound('click');
            markDirty();
        });
        setupSegmentedControl(overlay, '#sp-seg-copyformat', () => {
            playProSound('click');
            markDirty();
        });

        const dividerToggle = overlay.querySelector('#sp-cfg-dividerlines');
        if (dividerToggle) dividerToggle.addEventListener('change', (e) => {
            localStorage.setItem('cerebrum_divider_lines', e.target.checked ? 'true' : 'false');
            playProSound('toggle');
        });
        const pageNumsToggle = overlay.querySelector('#sp-cfg-pagenums');
        if (pageNumsToggle) pageNumsToggle.addEventListener('change', (e) => {
            localStorage.setItem('cerebrum_page_nums', e.target.checked ? 'true' : 'false');
            playProSound('toggle');
        });
        const hideHeaderToggle = overlay.querySelector('#sp-cfg-hideheader');
        if (hideHeaderToggle) hideHeaderToggle.addEventListener('change', (e) => {
            document.body.classList.toggle('sp-hide-header-print', e.target.checked);
            playProSound('toggle');
        });
        const hideFooterToggle = overlay.querySelector('#sp-cfg-hidefooter');
        if (hideFooterToggle) hideFooterToggle.addEventListener('change', (e) => {
            document.body.classList.toggle('sp-hide-footer-print', e.target.checked);
            playProSound('toggle');
        });

        // ── 6. STUDIO DE ASSINATURA & CARIMBO ──
        const sigSizeSlider = overlay.querySelector('#sp-sig-size');
        const sigSizeVal = overlay.querySelector('#sp-sig-size-val');
        const sigPreview = overlay.querySelector('#sp-sig-preview-img');
        const sigPlaceholder = overlay.querySelector('#sp-sig-empty-placeholder');
        const sigOpacitySlider = overlay.querySelector('#sp-sig-opacity');
        const sigOpacityVal = overlay.querySelector('#sp-sig-opacity-val');
        const btnUploadSig = overlay.querySelector('#sp-btn-upload-sig');
        const sigFileInput = overlay.querySelector('#sp-sig-file-input');
        const btnPasteSig = overlay.querySelector('#sp-btn-paste-sig');
        const btnDelSig = overlay.querySelector('#sp-btn-del-sig');
        const sigPaperDropzone = overlay.querySelector('#sp-paper-dropzone');
        const paperFooterArea = overlay.querySelector('#sp-paper-footer-area');
        const sigBlendToggle = overlay.querySelector('#sp-sig-blend-mode');

        const updateSigDisplay = (src) => {
            if (sigPlaceholder) sigPlaceholder.classList.remove('is-error');
            if (src) {
                if (sigPreview) { sigPreview.src = src; sigPreview.style.display = 'inline-block'; }
                if (sigPlaceholder) sigPlaceholder.style.display = 'none';
                if (btnDelSig) btnDelSig.style.display = 'inline-flex';
            } else {
                if (sigPreview) { sigPreview.src = ''; sigPreview.style.display = 'none'; }
                if (sigPlaceholder) sigPlaceholder.style.display = 'flex';
                if (btnDelSig) btnDelSig.style.display = 'none';
            }
        };

        const updateSliderProgress = (slider) => {
            if (!slider) return;
            const min = parseFloat(slider.min) || 0;
            const max = parseFloat(slider.max) || 100;
            const val = parseFloat(slider.value) || 0;
            const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
            slider.style.backgroundSize = `${pct}% 100%`;
            slider.setAttribute('aria-valuenow', String(val));
        };

        if (sigSizeSlider && sigSizeVal) {
            updateSliderProgress(sigSizeSlider);
            sigSizeSlider.oninput = (e) => {
                const v = e.target.value;
                sigSizeVal.textContent = `${v}px`;
                sigSizeSlider.setAttribute('aria-valuetext', `${v} pixels`);
                updateSliderProgress(sigSizeSlider);
                if (sigPreview) sigPreview.style.maxHeight = `${v}px`;
                applySignatureSettings(v, sigOpacitySlider ? sigOpacitySlider.value : 95);
                overlay.querySelectorAll('#sp-chips-sig-size .sp-preset-chip').forEach(c => {
                    c.classList.toggle('is-active', parseInt(c.dataset.val) === parseInt(v));
                });
                markDirty();
            };
        }

        const stepSlider = (slider, delta) => {
            if (!slider) return;
            const min = parseInt(slider.min) || 0;
            const max = parseInt(slider.max) || 100;
            const cur = parseInt(slider.value) || min;
            slider.value = Math.max(min, Math.min(max, cur + delta));
            slider.dispatchEvent(new Event('input'));
            playProSound('click');
        };
        overlay.querySelector('#sp-btn-size-minus')?.addEventListener('click', () => stepSlider(sigSizeSlider, -2));
        overlay.querySelector('#sp-btn-size-plus')?.addEventListener('click', () => stepSlider(sigSizeSlider, 2));
        overlay.querySelectorAll('#sp-chips-sig-size .sp-preset-chip').forEach(chip => {
            chip.onclick = () => { sigSizeSlider.value = chip.dataset.val; sigSizeSlider.dispatchEvent(new Event('input')); playProSound('click'); };
        });

        if (sigOpacitySlider && sigOpacityVal) {
            updateSliderProgress(sigOpacitySlider);
            sigOpacitySlider.oninput = (e) => {
                const v = e.target.value;
                sigOpacityVal.textContent = `${v}%`;
                sigOpacitySlider.setAttribute('aria-valuetext', `${v} por cento`);
                updateSliderProgress(sigOpacitySlider);
                if (sigPreview) sigPreview.style.opacity = v / 100;
                applySignatureSettings(sigSizeSlider ? sigSizeSlider.value : 80, v);
                overlay.querySelectorAll('#sp-chips-sig-opacity .sp-preset-chip').forEach(c => {
                    c.classList.toggle('is-active', parseInt(c.dataset.val) === parseInt(v));
                });
                markDirty();
            };
        }
        overlay.querySelector('#sp-btn-opacity-minus')?.addEventListener('click', () => stepSlider(sigOpacitySlider, -5));
        overlay.querySelector('#sp-btn-opacity-plus')?.addEventListener('click', () => stepSlider(sigOpacitySlider, 5));
        overlay.querySelectorAll('#sp-chips-sig-opacity .sp-preset-chip').forEach(chip => {
            chip.onclick = () => { sigOpacitySlider.value = chip.dataset.val; sigOpacitySlider.dispatchEvent(new Event('input')); playProSound('click'); };
        });

        setupSegmentedControl(overlay, '#sp-seg-sig-align', (val) => {
            if (paperFooterArea) paperFooterArea.dataset.align = val;
            localStorage.setItem('cerebrum_sig_align', val);
            playProSound('click');
            markDirty();
        });

        if (sigBlendToggle) {
            sigBlendToggle.addEventListener('change', (e) => {
                const isMultiply = e.target.checked;
                if (sigPreview) sigPreview.style.mixBlendMode = isMultiply ? 'multiply' : 'normal';
                localStorage.setItem('cerebrum_sig_blend', isMultiply ? 'true' : 'false');
                playProSound('toggle');
            });
        }

        const processSigFile = (file) => {
            if (!file) return;
            if (!file.type || !file.type.startsWith('image/')) {
                if (sigPlaceholder) sigPlaceholder.classList.add('is-error');
                showProToast('Formato não suportado. Envie uma imagem PNG, JPG ou WEBP.', 'warning');
                return;
            }
            const reader = new FileReader();
            reader.onload = (ev) => {
                tempSignatureImg = ev.target.result;
                updateSigDisplay(tempSignatureImg);
                playProSound('success');
                showProToast('Assinatura carregada na prévia ao vivo.', 'success');
                markDirty();
            };
            reader.readAsDataURL(file);
        };

        if (btnUploadSig && sigFileInput) {
            btnUploadSig.onclick = () => sigFileInput.click();
            sigFileInput.onchange = (e) => { if (e.target.files[0]) processSigFile(e.target.files[0]); };
        }
        if (sigPlaceholder && sigFileInput) {
            sigPlaceholder.onclick = () => sigFileInput.click();
            sigPlaceholder.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sigFileInput.click(); } };
        }
        if (sigPaperDropzone) {
            sigPaperDropzone.ondragover = (e) => { e.preventDefault(); sigPlaceholder?.classList.add('is-dragover'); };
            sigPaperDropzone.ondragleave = (e) => { if (!sigPaperDropzone.contains(e.relatedTarget)) sigPlaceholder?.classList.remove('is-dragover'); };
            sigPaperDropzone.ondrop = (e) => {
                e.preventDefault();
                sigPlaceholder?.classList.remove('is-dragover');
                if (e.dataTransfer?.files?.[0]) processSigFile(e.dataTransfer.files[0]);
            };
        }

        if (btnPasteSig) {
            btnPasteSig.onclick = async () => {
                try {
                    if (navigator.clipboard && navigator.clipboard.read) {
                        const items = await navigator.clipboard.read();
                        for (const item of items) {
                            for (const type of item.types) {
                                if (type.startsWith('image/')) {
                                    processSigFile(await item.getType(type));
                                    return;
                                }
                            }
                        }
                    }
                    showProToast('Pressione Ctrl+V nesta aba para colar a imagem copiada.', 'info');
                } catch (err) {
                    showProToast('Pressione Ctrl+V nesta aba para colar a imagem copiada.', 'info');
                }
            };
        }

        if (sigPasteHandler) window.removeEventListener('paste', sigPasteHandler);
        sigPasteHandler = (e) => {
            const activePane = overlay.querySelector('.sp-tab-pane.is-active');
            if (!activePane || (activePane.id !== 'pane-tab-assinatura' && activePane.id !== 'pane-tab-lme')) return;
            const items = (e.clipboardData || e.originalEvent?.clipboardData)?.items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.indexOf('image') !== -1) {
                    const blob = items[i].getAsFile();
                    if (activePane.id === 'pane-tab-assinatura') processSigFile(blob);
                    else processLmeFile(blob);
                    e.preventDefault();
                    break;
                }
            }
        };
        window.addEventListener('paste', sigPasteHandler);

        // Remover Assinatura com ConfirmDialog + Desfazer
        if (btnDelSig) {
            btnDelSig.onclick = () => {
                const previousSrc = tempSignatureImg !== null ? tempSignatureImg : (sigPreview?.getAttribute('src') || '');
                openConfirmDialog(overlay, {
                    title: 'Remover assinatura do rodapé?',
                    message: 'A imagem escaneada deixará de ser exibida na assinatura das próximas receitas.',
                    confirmLabel: 'Remover assinatura',
                    tone: 'danger',
                    onConfirm: () => {
                        tempSignatureImg = '';
                        updateSigDisplay('');
                        playProSound('delete');
                        markDirty();
                        showProToast('Assinatura removida.', 'info', () => {
                            tempSignatureImg = previousSrc;
                            updateSigDisplay(previousSrc);
                            markDirty();
                        });
                    }
                });
            };
        }

        // ── 9. FORMULÁRIO LME (UploadWell + Drag/Drop/Paste + ConfirmDialog) ──
        const btnUploadLme = overlay.querySelector('#sp-btn-upload-lme');
        const lmeFileInput = overlay.querySelector('#sp-lme-file-input');
        const lmeThumb = overlay.querySelector('#sp-lme-preview-thumb');
        const lmePlaceholder = overlay.querySelector('#sp-lme-thumb-placeholder');
        const btnDelLme = overlay.querySelector('#sp-btn-del-lme');
        const lmeDropzone = overlay.querySelector('#sp-lme-dropzone');
        const lmeStatusSlot = overlay.querySelector('#sp-lme-status-slot');

        const setLmeDisplay = (src) => {
            if (lmeThumb) { lmeThumb.src = src; lmeThumb.style.display = 'block'; }
            if (lmePlaceholder) lmePlaceholder.style.display = 'none';
            const isCustom = !!(src && src !== 'assets/img/lme-bg.jpg');
            if (btnDelLme) btnDelLme.style.display = isCustom ? 'inline-flex' : 'none';
            if (lmeStatusSlot) {
                lmeStatusSlot.innerHTML = isCustom
                    ? renderChip('Fundo personalizado', 'blue')
                    : renderChip('Fundo padrão integrado', 'mint', { dot: true });
            }
        };

        const processLmeFile = (file) => {
            if (!file) return;
            if (!file.type || !file.type.startsWith('image/')) {
                lmeDropzone?.classList.add('is-error');
                showProToast('Formato inválido. Envie PNG ou JPG para o fundo LME.', 'warning');
                return;
            }
            lmeDropzone?.classList.remove('is-error');
            const reader = new FileReader();
            reader.onload = (ev) => {
                tempLmeBg = ev.target.result;
                setLmeDisplay(tempLmeBg);
                playProSound('success');
                showProToast('Novo fundo LME carregado na prévia.', 'success');
                markDirty();
            };
            reader.readAsDataURL(file);
        };

        if (btnUploadLme && lmeFileInput) {
            btnUploadLme.onclick = () => lmeFileInput.click();
            lmeFileInput.onchange = (e) => { if (e.target.files[0]) processLmeFile(e.target.files[0]); };
        }
        if (lmeDropzone && lmeFileInput) {
            lmeDropzone.onclick = () => lmeFileInput.click();
            lmeDropzone.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lmeFileInput.click(); } };
            lmeDropzone.ondragover = (e) => { e.preventDefault(); lmeDropzone.classList.add('is-dragover'); };
            lmeDropzone.ondragleave = () => lmeDropzone.classList.remove('is-dragover');
            lmeDropzone.ondrop = (e) => {
                e.preventDefault();
                lmeDropzone.classList.remove('is-dragover');
                if (e.dataTransfer?.files?.[0]) processLmeFile(e.dataTransfer.files[0]);
            };
        }
        if (btnDelLme) {
            btnDelLme.onclick = () => {
                const prevLme = tempLmeBg || lmeThumb?.getAttribute('src') || 'assets/img/lme-bg.jpg';
                openConfirmDialog(overlay, {
                    title: 'Restaurar fundo padrão do LME?',
                    message: 'A imagem personalizada será substituída pelo formulário oficial integrado ao aplicativo.',
                    confirmLabel: 'Restaurar padrão',
                    tone: 'amber',
                    onConfirm: () => {
                        tempLmeBg = 'assets/img/lme-bg.jpg';
                        setLmeDisplay('assets/img/lme-bg.jpg');
                        playProSound('delete');
                        markDirty();
                        showProToast('Fundo padrão LME restaurado.', 'info', () => {
                            tempLmeBg = prevLme;
                            setLmeDisplay(prevLme);
                            markDirty();
                        });
                    }
                });
            };
        }

        // ── 10. MEDICAMENTOS BASE ──
        const btnAddMed = overlay.querySelector('#sp-btn-add-med');
        const newMedName = overlay.querySelector('#sp-new-med-name');
        const newMedType = overlay.querySelector('#sp-new-med-type');
        const addMed = () => {
            const name = (newMedName?.value || '').trim().toUpperCase();
            const type = newMedType?.value || 'COMP';
            if (!name) {
                showProToast('Informe o nome da medicação e a concentração.', 'warning');
                newMedName?.focus();
                return;
            }
            if (tempCustomMeds.some(m => m.name === name)) {
                showProToast('Esta medicação já está cadastrada.', 'warning');
                return;
            }
            tempCustomMeds.unshift({ name, type });
            newMedName.value = '';
            renderCustomMedsTable();
            playProSound('success');
            showProToast(`Medicamento "${name}" adicionado.`, 'success');
            markDirty();
            if (window.App) {
                if (!window.App.config) window.App.config = {};
                window.App.config.customMeds = tempCustomMeds;
                if (typeof window.App.invalidateMedsCache === 'function') window.App.invalidateMedsCache();
                if (typeof window.App.renderCustomMedsList === 'function') window.App.renderCustomMedsList();
            }
        };
        if (btnAddMed) btnAddMed.onclick = addMed;
        if (newMedName) newMedName.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addMed(); } };

        const filterMedsInput = overlay.querySelector('#sp-filter-custom-meds');
        if (filterMedsInput) filterMedsInput.oninput = (e) => renderCustomMedsTable(e.target.value.toLowerCase().trim());

        // ── 11. FAVORITOS CLÍNICOS ──
        const btnSortFavs = overlay.querySelector('#sp-btn-sort-favs');
        const favsArea = overlay.querySelector('#sp-cfg-favs');
        if (btnSortFavs && favsArea) {
            btnSortFavs.onclick = () => {
                const lines = favsArea.value.split('\n').map(l => l.trim()).filter(Boolean);
                lines.sort((a, b) => a.localeCompare(b, 'pt-BR'));
                favsArea.value = lines.join('\n');
                updateFavoritesCount();
                playProSound('click');
                markDirty();
            };
            favsArea.oninput = () => { updateFavoritesCount(); markDirty(); };
        }

        // ── 5. ESTÚDIO DE UNIDADE DE SAÚDE ──
        function updateLivePaperSimulator() {
            const title = (overlay.querySelector('#sp-cfg-unittitle')?.value || '').trim() || 'Nome da unidade';
            const sub = (overlay.querySelector('#sp-cfg-unitsub')?.value || '').trim();
            const addr = (overlay.querySelector('#sp-cfg-unitaddr')?.value || '').trim();
            const city = (overlay.querySelector('#sp-cfg-unitcity')?.value || '').trim();

            const paperTitle = overlay.querySelector('#sp-paper-txt-title');
            const paperSub = overlay.querySelector('#sp-paper-txt-sub');
            const paperAddr = overlay.querySelector('#sp-paper-txt-addr');
            const heroName = overlay.querySelector('#sp-hero-unit-name');
            const heroSub = overlay.querySelector('#sp-hero-unit-sub');

            if (paperTitle) paperTitle.textContent = title;
            if (paperSub) paperSub.textContent = sub;
            if (paperAddr) paperAddr.innerHTML = escapeHtml(addr).replace(/\n/g, '<br>');
            if (heroName) heroName.textContent = title;
            if (heroSub) heroSub.textContent = `${sub ? sub + ' · ' : ''}${city || 'Feira de Santana - BA'}`;

            const syncLogo = (src, imgId, emptyPaperId, thumbId, emptyThumbId) => {
                const img = overlay.querySelector(imgId);
                const emptyP = overlay.querySelector(emptyPaperId);
                const thumb = overlay.querySelector(thumbId);
                const emptyT = overlay.querySelector(emptyThumbId);
                if (src) {
                    if (img) { img.src = src; img.style.display = 'inline-block'; }
                    if (emptyP) emptyP.style.display = 'none';
                    if (thumb) { thumb.src = src; thumb.style.display = 'inline-block'; }
                    if (emptyT) emptyT.style.display = 'none';
                } else {
                    if (img) img.style.display = 'none';
                    if (emptyP) emptyP.style.display = 'inline-block';
                    if (thumb) thumb.style.display = 'none';
                    if (emptyT) emptyT.style.display = 'inline-block';
                }
            };
            syncLogo(tempUnitLogoPref, '#sp-paper-img-left', '#sp-paper-no-logo-left', '#sp-thumb-logo-pref', '#sp-empty-logo-pref');
            syncLogo(tempUnitLogoFarm, '#sp-paper-img-right', '#sp-paper-no-logo-right', '#sp-thumb-logo-farm', '#sp-empty-logo-farm');
        }

        function populateUnitForm(unit) {
            if (!unit) return;
            const setVal = (sel, v) => { const el = overlay.querySelector(sel); if (el) el.value = v; };
            setVal('#sp-cfg-unitid', unit.id || '');
            setVal('#sp-cfg-unittitle', unit.name || '');
            setVal('#sp-cfg-unitsub', unit.sub || '');
            setVal('#sp-cfg-unitcnes', unit.cnes || '');
            setVal('#sp-cfg-unitcity', unit.city || 'Feira de Santana - BA');
            setVal('#sp-cfg-unittel', unit.tel || '');
            setVal('#sp-cfg-unitaddr', unit.addr || '');
            const badgeId = overlay.querySelector('#sp-editing-unit-id-badge span');
            if (badgeId) badgeId.textContent = unit.id || 'novo';

            tempUnitLogoPref = unit.logoPref || '';
            tempUnitLogoFarm = unit.logoFarm || '';
            updateLivePaperSimulator();
            markDirty();
        }

        function duplicateUnitById(uId) {
            if (!uId || !window.App || !window.App.UnitsDB) return;
            const src = window.App.UnitsDB.getUnit(uId);
            if (!src) return;
            const dup = JSON.parse(JSON.stringify(src));
            dup.id = 'unit_custom_' + Date.now();
            dup.name = (src.name || 'Unidade') + ' (Cópia)';
            dup.badge = 'Cópia';
            window.App.UnitsDB.saveUnit(dup);
            populateUnitForm(dup);
            renderSettingsProUnitCards();
            playProSound('success');
            showProToast(`Unidade duplicada: ${dup.name}`, 'success');
        }

        function deleteUnitById(uId) {
            if (!uId || !window.App || !window.App.UnitsDB) return;
            if (uId === 'unit_caps3_joao_carlos') {
                showProToast('A unidade padrão CAPS III não pode ser excluída.', 'warning');
                return;
            }
            const all = window.App.UnitsDB.get();
            if (all.length <= 1) {
                showProToast('Não é possível excluir a única unidade cadastrada.', 'warning');
                return;
            }
            const src = window.App.UnitsDB.getUnit(uId);
            const backupCopy = src ? JSON.parse(JSON.stringify(src)) : null;
            const runDelete = () => {
                openConfirmDialog(overlay, {
                    title: 'Excluir unidade de saúde?',
                    message: `A unidade "${src ? src.name : uId}" será removida do catálogo.`,
                    confirmLabel: 'Excluir unidade',
                    tone: 'danger',
                    onConfirm: () => {
                        window.App.UnitsDB.deleteUnit(uId);
                        const remaining = window.App.UnitsDB.getActiveUnit();
                        populateUnitForm(remaining);
                        renderSettingsProUnitCards();
                        if (window.App.applyActiveUnit) window.App.applyActiveUnit(remaining);
                        playProSound('delete');
                        showProToast('Unidade excluída.', 'info', backupCopy ? () => {
                            window.App.UnitsDB.saveUnit(backupCopy);
                            renderSettingsProUnitCards();
                            showProToast('Unidade restaurada.', 'success');
                        } : null);
                    }
                });
            };
            if (window.PrescriptAdminGuard) {
                window.PrescriptAdminGuard.requireAuth(`Excluir unidade de saúde "${src ? src.name : uId}"`, runDelete);
            } else {
                runDelete();
            }
        }

        function renderSettingsProUnitCards() {
            const container = overlay.querySelector('#sp-units-cards-grid');
            if (!container || !window.App || !window.App.UnitsDB) return;

            try {
                const udb = window.App.UnitsDB;
                const allUnits = (typeof udb.get === 'function') ? udb.get() : [];
                let activeId = 'unit_caps3_joao_carlos';
                if (typeof udb.getActive === 'function') activeId = udb.getActive();
                else if (typeof udb.getActiveId === 'function') activeId = udb.getActiveId();
                else if (typeof udb.getActiveUnit === 'function') activeId = udb.getActiveUnit()?.id || activeId;
                const currentEditingId = overlay.querySelector('#sp-cfg-unitid')?.value || activeId;

                const q = unitFilterQuery.toLowerCase().trim();
                const visibleUnits = q
                    ? allUnits.filter(u => `${u.name} ${u.sub || ''} ${u.city || ''} ${u.badge || ''}`.toLowerCase().includes(q))
                    : allUnits;

                if (visibleUnits.length === 0) {
                    container.innerHTML = `<div style="grid-column: 1 / -1;">${renderEmptyState(ICONS.navUnidade, 'Nenhuma unidade encontrada', 'Ajuste o filtro ou crie uma nova unidade de atendimento.')}</div>`;
                    return;
                }

                container.innerHTML = visibleUnits.map(u => {
                    const isActive = u.id === activeId;
                    const isEditing = u.id === currentEditingId;
                    const badgeLabel = u.badge || (u.isCustom ? 'Personalizada' : 'SUS Oficial');
                    const canDelete = u.id !== 'unit_caps3_joao_carlos' && allUnits.length > 1;
                    return `
                        <div class="sp-unit-card ${isActive ? 'is-active-unit' : ''} ${isEditing ? 'is-editing' : ''}" data-unit-id="${escapeHtml(u.id)}" tabindex="0">
                            <div class="sp-unit-head">
                                ${renderChip(badgeLabel, isActive ? 'mint' : 'neutral')}
                                <span class="sp-unit-check" aria-hidden="true">${isActive ? ICONS.checkBold : ''}</span>
                            </div>

                            <div>
                                <div class="sp-unit-name">${escapeHtml(u.name)}</div>
                                <div class="sp-unit-sub">${escapeHtml(u.sub || 'Secretaria Municipal de Saúde')}</div>
                                <div class="sp-unit-meta-row">
                                    <span class="sp-unit-meta-item">${ICONS.mapPin}<span>${escapeHtml(u.city || 'Feira de Santana - BA')}</span></span>
                                    ${u.tel ? `<span class="sp-unit-meta-item">${ICONS.phone}<span>${escapeHtml(u.tel)}</span></span>` : ''}
                                </div>
                            </div>

                            <div class="sp-unit-logo-well">
                                ${u.logoPref ? `<img src="${escapeHtml(u.logoPref)}" alt="Brasão">` : '<span class="sp-unit-logo-none">Sem brasão</span>'}
                                <span class="sp-unit-logo-sep" aria-hidden="true"></span>
                                ${u.logoFarm ? `<img src="${escapeHtml(u.logoFarm)}" alt="Selo">` : '<span class="sp-unit-logo-none">Sem selo</span>'}
                            </div>

                            <div class="sp-unit-footer">
                                ${isActive
                                    ? renderChip('Ativa na receita', 'mint', { dot: true })
                                    : `<button type="button" class="sp-btn sp-btn-secondary is-sm" data-action="apply" data-unit-id="${escapeHtml(u.id)}">Ativar na receita</button>`}

                                <div class="sp-unit-hover-actions">
                                    <button type="button" class="sp-icon-action" data-action="edit" data-unit-id="${escapeHtml(u.id)}" title="Editar unidade" aria-label="Editar ${escapeHtml(u.name)}">${ICONS.edit}</button>
                                    <button type="button" class="sp-icon-action" data-action="duplicate" data-unit-id="${escapeHtml(u.id)}" title="Duplicar unidade" aria-label="Duplicar ${escapeHtml(u.name)}">${ICONS.copy}</button>
                                    ${canDelete ? `<button type="button" class="sp-icon-action is-danger" data-action="delete" data-unit-id="${escapeHtml(u.id)}" title="Excluir unidade" aria-label="Excluir ${escapeHtml(u.name)}">${ICONS.trash}</button>` : ''}
                                </div>
                            </div>
                        </div>
                    `;
                }).join('');

                container.querySelectorAll('[data-action="apply"]').forEach(btn => {
                    btn.onclick = (e) => {
                        e.stopPropagation();
                        const uId = btn.dataset.unitId;
                        if (window.App && window.App.applyActiveUnit) {
                            const activated = window.App.applyActiveUnit(uId);
                            if (activated) {
                                populateUnitForm(activated);
                                renderSettingsProUnitCards();
                                playProSound('success');
                                showProToast(`Unidade ativa alterada para ${activated.name}.`, 'success');
                            }
                        }
                    };
                });

                container.querySelectorAll('[data-action="edit"]').forEach(btn => {
                    btn.onclick = (e) => {
                        e.stopPropagation();
                        const u = window.App.UnitsDB.getUnit(btn.dataset.unitId);
                        if (u) {
                            populateUnitForm(u);
                            renderSettingsProUnitCards();
                            overlay.querySelector('#sp-unit-editor-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            playProSound('click');
                        }
                    };
                });

                container.querySelectorAll('[data-action="duplicate"]').forEach(btn => {
                    btn.onclick = (e) => { e.stopPropagation(); duplicateUnitById(btn.dataset.unitId); };
                });

                container.querySelectorAll('[data-action="delete"]').forEach(btn => {
                    btn.onclick = (e) => { e.stopPropagation(); deleteUnitById(btn.dataset.unitId); };
                });

                container.querySelectorAll('.sp-unit-card').forEach(card => {
                    card.onclick = () => {
                        const u = window.App.UnitsDB.getUnit(card.dataset.unitId);
                        if (u) {
                            populateUnitForm(u);
                            renderSettingsProUnitCards();
                            playProSound('click');
                        }
                    };
                });
            } catch (err) {
                console.error('Erro ao renderizar cards de unidades:', err);
            }
        }

        const unitFilterInput = overlay.querySelector('#sp-unit-filter');
        if (unitFilterInput) {
            unitFilterInput.oninput = (e) => {
                unitFilterQuery = e.target.value || '';
                renderSettingsProUnitCards();
            };
        }

        ['#sp-cfg-unittitle', '#sp-cfg-unitsub', '#sp-cfg-unitaddr', '#sp-cfg-unitcity', '#sp-cfg-unitcnes', '#sp-cfg-unittel'].forEach(sel => {
            const inp = overlay.querySelector(sel);
            if (inp) inp.addEventListener('input', () => { updateLivePaperSimulator(); markDirty(); });
        });

        // Uploads de brasões
        const bindLogoControl = (btnUploadSel, stageSel, fileSel, btnDefSel, btnClrSel, defaultSrc, setter, label) => {
            const btnU = overlay.querySelector(btnUploadSel);
            const stage = overlay.querySelector(stageSel);
            const fileIn = overlay.querySelector(fileSel);
            const btnDef = overlay.querySelector(btnDefSel);
            const btnClr = overlay.querySelector(btnClrSel);
            if (btnU && fileIn) btnU.onclick = () => fileIn.click();
            if (stage && fileIn) stage.onclick = () => fileIn.click();
            if (fileIn) {
                fileIn.onchange = (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        setter(ev.target.result);
                        updateLivePaperSimulator();
                        playProSound('success');
                        showProToast(`${label} atualizado na prévia.`, 'success');
                        markDirty();
                    };
                    reader.readAsDataURL(file);
                };
            }
            if (btnDef) btnDef.onclick = () => { setter(defaultSrc); updateLivePaperSimulator(); playProSound('click'); markDirty(); };
            if (btnClr) btnClr.onclick = () => { setter(''); updateLivePaperSimulator(); playProSound('delete'); markDirty(); };
        };

        bindLogoControl('#sp-btn-upload-logo-pref', '#sp-box-logo-pref', '#sp-file-logo-pref', '#sp-btn-default-logo-pref', '#sp-btn-clear-logo-pref', 'assets/img/prefeitura.png', v => { tempUnitLogoPref = v; }, 'Brasão esquerdo');
        bindLogoControl('#sp-btn-upload-logo-farm', '#sp-box-logo-farm', '#sp-file-logo-farm', '#sp-btn-default-logo-farm', '#sp-btn-clear-logo-farm', 'assets/img/farmacia.png', v => { tempUnitLogoFarm = v; }, 'Selo direito');

        const btnSaveUnitNow = overlay.querySelector('#sp-btn-save-unit-now');
        if (btnSaveUnitNow) {
            btnSaveUnitNow.onclick = () => {
                const id = overlay.querySelector('#sp-cfg-unitid')?.value || ('unit_custom_' + Date.now());
                const name = (overlay.querySelector('#sp-cfg-unittitle')?.value || '').trim();
                const sub = (overlay.querySelector('#sp-cfg-unitsub')?.value || '').trim();
                const cnes = (overlay.querySelector('#sp-cfg-unitcnes')?.value || '').trim();
                const city = (overlay.querySelector('#sp-cfg-unitcity')?.value || '').trim();
                const tel = (overlay.querySelector('#sp-cfg-unittel')?.value || '').trim();
                const addr = (overlay.querySelector('#sp-cfg-unitaddr')?.value || '').trim();
                if (!name) {
                    showProToast('Informe o nome oficial da instituição.', 'warning');
                    overlay.querySelector('#sp-cfg-unittitle')?.focus();
                    return;
                }
                if (window.App && window.App.UnitsDB) {
                    const existing = window.App.UnitsDB.getUnit(id) || {};
                    const unitObj = {
                        id, name, sub, cnes, city, tel, addr,
                        logoPref: tempUnitLogoPref !== null ? tempUnitLogoPref : existing.logoPref,
                        logoFarm: tempUnitLogoFarm !== null ? tempUnitLogoFarm : existing.logoFarm,
                        badge: existing.badge || (id === 'unit_caps3_joao_carlos' ? 'Padrão / Saúde Mental' : 'Personalizada')
                    };
                    const doSaveUnit = () => {
                        const saved = window.App.UnitsDB.saveUnit(unitObj);
                        if (typeof window.App.applyActiveUnit === 'function') window.App.applyActiveUnit(saved);
                        renderSettingsProUnitCards();
                        updateLivePaperSimulator();
                        playProSound('success');
                        showProToast(`Unidade "${name}" salva e ativada na receita.`, 'success');
                    };
                    if (window.PrescriptAdminGuard) {
                        window.PrescriptAdminGuard.requireAuth(`Salvar/alterar unidade "${name}"`, doSaveUnit);
                    } else {
                        doSaveUnit();
                    }
                }
            };
        }

        overlay.querySelector('#sp-btn-new-unit')?.addEventListener('click', () => {
            const draftUnit = {
                id: 'unit_custom_' + Date.now(),
                name: 'Nova Unidade de Saúde',
                sub: 'Secretaria Municipal de Saúde',
                cnes: '',
                city: 'Feira de Santana - BA',
                tel: '',
                addr: 'Endereço da Unidade, nº 00 - Bairro\nTelefone: (75) 0000-0000',
                logoPref: 'assets/img/prefeitura.png',
                logoFarm: 'assets/img/farmacia.png',
                badge: 'Nova Unidade'
            };
            populateUnitForm(draftUnit);
            playProSound('toggle');
            showProToast('Formulário pronto para a nova unidade.', 'info');
            overlay.querySelector('#sp-unit-editor-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => {
                const inp = overlay.querySelector('#sp-cfg-unittitle');
                inp?.focus();
                inp?.select();
            }, 220);
        });

        overlay.querySelector('#sp-btn-dup-unit')?.addEventListener('click', () => {
            duplicateUnitById(overlay.querySelector('#sp-cfg-unitid')?.value);
        });
        overlay.querySelector('#sp-btn-del-unit')?.addEventListener('click', () => {
            deleteUnitById(overlay.querySelector('#sp-cfg-unitid')?.value);
        });

        renderSettingsProUnitCards();

        window.syncSettingsProUnitUI = function (unit) {
            if (unit) {
                populateUnitForm(unit);
                renderSettingsProUnitCards();
            }
        };

        // ── 12. BACKUP & ARMAZENAMENTO ──
        overlay.querySelector('#sp-btn-export-backup')?.addEventListener('click', () => {
            executeFullBackupExport();
            playProSound('success');
            showProToast('Backup JSON exportado com sucesso.', 'success');
        });

        const btnImport = overlay.querySelector('#sp-btn-import-backup');
        const fileImport = overlay.querySelector('#sp-import-db-input');
        if (btnImport && fileImport) {
            btnImport.onclick = () => {
                if (window.PrescriptAdminGuard) {
                    window.PrescriptAdminGuard.requireAuth('Importar backup e substituir dados locais', () => fileImport.click());
                } else {
                    fileImport.click();
                }
            };
            fileImport.onchange = (e) => executeFullBackupImport(e);
        }

        overlay.querySelector('#sp-btn-wipe-db')?.addEventListener('click', () => {
            const openWipe = () => {
                openConfirmDialog(overlay, {
                    title: 'Limpar histórico clínico local?',
                    message: 'Esta ação apaga permanentemente o histórico de pacientes salvo neste dispositivo. Digite RESETAR abaixo para confirmar.',
                    confirmLabel: 'Apagar histórico',
                    tone: 'danger',
                    requireWord: 'RESETAR',
                    onConfirm: () => {
                        localStorage.removeItem('caps_pro_master_db');
                        if (window.App && window.App.db) window.App.db = {};
                        playProSound('delete');
                        updateStorageMetrics();
                        showProToast('Banco de dados histórico reiniciado.', 'info');
                    }
                });
            };
            if (window.PrescriptAdminGuard) {
                window.PrescriptAdminGuard.requireAuth('Apagar permanentemente o banco de dados clínico', openWipe);
            } else {
                openWipe();
            }
        });

        // ── RESTAURAR PADRÕES DA PÁGINA ATUAL (COM CONFIRMDIALOG + DESFAZER) ──
        if (resetPageBtn) {
            resetPageBtn.onclick = () => {
                const tabId = activeTabId;
                const tabMeta = SETTINGS_TABS.find(t => t.id === tabId);
                const before = readFormSnapshot(overlay)[tabId];
                const runReset = () => {
                    openConfirmDialog(overlay, {
                        title: `Restaurar padrões de ${tabMeta?.title || 'esta página'}?`,
                        message: 'Os controles desta seção voltarão aos valores recomendados pelo Prescript.',
                        confirmLabel: 'Restaurar padrões',
                        tone: 'amber',
                        onConfirm: () => {
                            applyPageDefaults(overlay, tabId);
                            markDirty();
                            playProSound('toggle');
                            showProToast(`Padrões restaurados em ${tabMeta?.title || 'configurações'}.`, 'info', () => {
                                restorePageSnapshot(overlay, tabId, before);
                                markDirty();
                            });
                        }
                    });
                };
                if (window.PrescriptAdminGuard) {
                    window.PrescriptAdminGuard.requireAuth(`Restaurar padrões em ${tabMeta?.title || 'configurações'}`, runReset);
                } else {
                    runReset();
                }
            };
        }

        // ── BOTÃO SALVAR (COM AUTORIZAÇÃO CRIPTOGRAFADA + TOAST) ──
        const btnSave = overlay.querySelector('#sp-btn-save-all');
        if (btnSave) {
            btnSave.onclick = () => {
                if (btnSave.disabled) return;
                const runSave = () => {
                    btnSave.classList.add('is-loading');
                    btnSave.disabled = true;
                    setTimeout(() => {
                        btnSave.classList.remove('is-loading');
                        saveSettingsPro();
                    }, 180);
                };
                if (window.PrescriptAdminGuard) {
                    window.PrescriptAdminGuard.requireAuth('Salvar edições críticas nas configurações do sistema', runSave);
                } else {
                    runSave();
                }
            };
        }
    }

    function setSegmentedValue(overlay, selector, val) {
        const seg = overlay.querySelector(selector);
        if (!seg) return;
        const btns = seg.querySelectorAll('.sp-segment-btn');
        btns.forEach(b => {
            const act = String(b.dataset.val) === String(val);
            b.classList.toggle('is-active', act);
            b.setAttribute('aria-checked', act ? 'true' : 'false');
        });
        positionSegLens(seg);
    }

    function setSwitchValue(overlay, id, checked) {
        const el = overlay.querySelector('#' + id);
        if (!el) return;
        el.checked = !!checked;
        el.setAttribute('aria-checked', el.checked ? 'true' : 'false');
        el.dispatchEvent(new Event('change'));
    }

    function applyPageDefaults(overlay, tabId) {
        if (tabId === 'tab-aparencia') {
            overlay.querySelector('#sp-theme-picker .sp-theme-card[data-theme-option="modern-executive"]')?.click();
            overlay.querySelector('#sp-palette-dots .sp-swatch[data-accent-option="blue"]')?.click();
            setSegmentedValue(overlay, '#sp-seg-font-scale', '100');
            applyPreviewScale('100');
            setSegmentedValue(overlay, '#sp-seg-ui-scale', 'compact');
            if (window.PrescriptUIScale) window.PrescriptUIScale.setMode('compact');
            setSegmentedValue(overlay, '#sp-seg-motion-mode', 'full');
            if (window.PrescriptMotion) window.PrescriptMotion.setMode('full');
            setSegmentedValue(overlay, '#sp-seg-gpu-mode', 'auto');
            if (window.PrescriptGraphics) window.PrescriptGraphics.setMode('auto');
            setSwitchValue(overlay, 'sp-cfg-blur', true);
            setSwitchValue(overlay, 'sp-cfg-sounds', false);
        } else if (tabId === 'tab-lote') {
            setSwitchValue(overlay, 'sp-cfg-lote-intellisense', true);
            setSwitchValue(overlay, 'sp-cfg-lote-sanitize', true);
            setSwitchValue(overlay, 'sp-cfg-lote-tradenames', true);
        } else if (tabId === 'tab-atalhos') {
            const map = { 'sp-cfg-sc-drawer': 'I', 'sp-cfg-sc-clear': 'X', 'sp-cfg-sc-date': 'D', 'sp-cfg-sc-fraction': 'F', 'sp-cfg-sc-lote': 'L' };
            Object.entries(map).forEach(([id, v]) => { const el = overlay.querySelector('#' + id); if (el) el.value = v; });
            setSwitchValue(overlay, 'sp-cfg-spacetoggle', true);
            setSwitchValue(overlay, 'sp-cfg-radialwheel', true);
        } else if (tabId === 'tab-assinatura') {
            const sizeEl = overlay.querySelector('#sp-sig-size');
            const opEl = overlay.querySelector('#sp-sig-opacity');
            if (sizeEl) { sizeEl.value = 80; sizeEl.dispatchEvent(new Event('input')); }
            if (opEl) { opEl.value = 95; opEl.dispatchEvent(new Event('input')); }
            setSegmentedValue(overlay, '#sp-seg-sig-align', 'center');
            const area = overlay.querySelector('#sp-paper-footer-area');
            if (area) area.dataset.align = 'center';
            setSwitchValue(overlay, 'sp-sig-blend-mode', true);
        } else if (tabId === 'tab-receita') {
            setSegmentedValue(overlay, '#sp-seg-meds-limit', '5');
            setSegmentedValue(overlay, '#sp-seg-date-format', 'extenso');
            setSwitchValue(overlay, 'sp-cfg-printhub', true);
            setSwitchValue(overlay, 'sp-cfg-autodate', true);
            setSwitchValue(overlay, 'sp-cfg-firstdate', true);
            setSwitchValue(overlay, 'sp-cfg-dividerlines', false);
            setSwitchValue(overlay, 'sp-cfg-pagenums', true);
            setSwitchValue(overlay, 'sp-cfg-hideheader', false);
            setSwitchValue(overlay, 'sp-cfg-hidefooter', false);
            setSwitchValue(overlay, 'sp-cfg-unlockdefault', false);
            setSwitchValue(overlay, 'sp-cfg-lockhidden', false);
        } else if (tabId === 'tab-pep') {
            setSegmentedValue(overlay, '#sp-seg-copyformat', 'num');
            setSwitchValue(overlay, 'sp-cfg-copydatetime', false);
            setSwitchValue(overlay, 'sp-cfg-copyheader-enable', false);
            const ta = overlay.querySelector('#sp-cfg-copyheader-text');
            if (ta) ta.value = 'Paciente solicita renovação de receituário.';
            overlay.querySelector('.sp-select-wrap[data-select-id="sp-cfg-postprint"] .sp-select-option[data-value="clear"]')?.click();
            overlay.querySelector('.sp-select-wrap[data-select-id="sp-cfg-print-motion"] .sp-select-option[data-value="full"]')?.click();
        }
    }

    function restorePageSnapshot(overlay, tabId, snap) {
        if (!snap) return;
        if (tabId === 'tab-aparencia') {
            overlay.querySelector(`#sp-theme-picker .sp-theme-card[data-theme-option="${snap.theme}"]`)?.click();
            overlay.querySelector(`#sp-palette-dots .sp-swatch[data-accent-option="${snap.accent}"]`)?.click();
            setSegmentedValue(overlay, '#sp-seg-font-scale', snap.fontScale);
            applyPreviewScale(snap.fontScale);
            if (snap.uiScale) {
                setSegmentedValue(overlay, '#sp-seg-ui-scale', snap.uiScale);
                if (window.PrescriptUIScale) window.PrescriptUIScale.setMode(snap.uiScale);
            }
            if (snap.motionMode) {
                setSegmentedValue(overlay, '#sp-seg-motion-mode', snap.motionMode);
                if (window.PrescriptMotion) window.PrescriptMotion.setMode(snap.motionMode);
            }
            if (snap.gpuMode) {
                setSegmentedValue(overlay, '#sp-seg-gpu-mode', snap.gpuMode);
                if (window.PrescriptGraphics) window.PrescriptGraphics.setMode(snap.gpuMode);
            }
            setSwitchValue(overlay, 'sp-cfg-blur', snap.blur);
            setSwitchValue(overlay, 'sp-cfg-sounds', snap.sounds);
        } else if (tabId === 'tab-lote') {
            setSwitchValue(overlay, 'sp-cfg-lote-intellisense', snap.intellisense);
            setSwitchValue(overlay, 'sp-cfg-lote-sanitize', snap.sanitize);
            setSwitchValue(overlay, 'sp-cfg-lote-tradenames', snap.tradenames);
        } else if (tabId === 'tab-atalhos') {
            const map = { 'sp-cfg-sc-drawer': snap.drawer, 'sp-cfg-sc-clear': snap.clear, 'sp-cfg-sc-date': snap.date, 'sp-cfg-sc-fraction': snap.fraction, 'sp-cfg-sc-lote': snap.lote };
            Object.entries(map).forEach(([id, v]) => { const el = overlay.querySelector('#' + id); if (el) el.value = v; });
            setSwitchValue(overlay, 'sp-cfg-spacetoggle', snap.space);
            setSwitchValue(overlay, 'sp-cfg-radialwheel', snap.radialWheel !== false);
        } else if (tabId === 'tab-assinatura') {
            const sizeEl = overlay.querySelector('#sp-sig-size');
            const opEl = overlay.querySelector('#sp-sig-opacity');
            if (sizeEl) { sizeEl.value = snap.sigSize; sizeEl.dispatchEvent(new Event('input')); }
            if (opEl) { opEl.value = snap.sigOpacity; opEl.dispatchEvent(new Event('input')); }
            setSegmentedValue(overlay, '#sp-seg-sig-align', snap.sigAlign);
            setSwitchValue(overlay, 'sp-sig-blend-mode', snap.sigBlend);
        } else if (tabId === 'tab-receita') {
            setSegmentedValue(overlay, '#sp-seg-meds-limit', snap.medsLimit);
            setSegmentedValue(overlay, '#sp-seg-date-format', snap.dateFormat);
            setSwitchValue(overlay, 'sp-cfg-printhub', snap.printHub);
            setSwitchValue(overlay, 'sp-cfg-autodate', snap.autoDate);
            setSwitchValue(overlay, 'sp-cfg-firstdate', snap.firstDate);
            setSwitchValue(overlay, 'sp-cfg-dividerlines', snap.dividerLines);
            setSwitchValue(overlay, 'sp-cfg-pagenums', snap.pageNums);
            setSwitchValue(overlay, 'sp-cfg-hideheader', snap.hideHeader);
            setSwitchValue(overlay, 'sp-cfg-hidefooter', snap.hideFooter);
            setSwitchValue(overlay, 'sp-cfg-unlockdefault', snap.unlockDefault);
            setSwitchValue(overlay, 'sp-cfg-lockhidden', snap.lockHidden);
        } else if (tabId === 'tab-pep') {
            setSegmentedValue(overlay, '#sp-seg-copyformat', snap.copyFormat);
            setSwitchValue(overlay, 'sp-cfg-copydatetime', snap.copyDateTime);
            setSwitchValue(overlay, 'sp-cfg-copyheader-enable', snap.copyHeaderEnable);
            const ta = overlay.querySelector('#sp-cfg-copyheader-text');
            if (ta) ta.value = snap.copyHeaderText;
            overlay.querySelector(`.sp-select-wrap[data-select-id="sp-cfg-postprint"] .sp-select-option[data-value="${snap.postPrint}"]`)?.click();
            overlay.querySelector(`.sp-select-wrap[data-select-id="sp-cfg-print-motion"] .sp-select-option[data-value="${snap.printMotion}"]`)?.click();
        }
    }

    function setupSegmentedControl(overlay, selector, callback) {
        const seg = overlay.querySelector(selector);
        if (!seg) return;
        const btns = seg.querySelectorAll('.sp-segment-btn');
        btns.forEach(btn => {
            btn.onclick = () => {
                btns.forEach(b => {
                    const act = b === btn;
                    b.classList.toggle('is-active', act);
                    b.setAttribute('aria-checked', act ? 'true' : 'false');
                });
                positionSegLens(seg);
                if (callback) callback(btn.dataset.val);
            };
        });
        positionSegLens(seg);
    }

    // Tabela de Medicamentos Personalizados
    function renderCustomMedsTable(filterQuery = '') {
        const tableBody = document.getElementById('sp-custom-meds-table');
        if (!tableBody) return;

        const filtered = filterQuery
            ? tempCustomMeds.filter(m => m.name.toLowerCase().includes(filterQuery))
            : tempCustomMeds;

        if (filtered.length === 0) {
            tableBody.innerHTML = renderEmptyState(
                ICONS.navMeds,
                filterQuery ? 'Nenhum medicamento encontrado' : 'Nenhum medicamento personalizado',
                filterQuery ? 'Tente outro nome ou limpe o campo de filtro.' : 'Adicione fórmulas magistrais ou apresentações especiais no campo acima.'
            );
            return;
        }

        tableBody.innerHTML = filtered.map((med) => {
            const realIdx = tempCustomMeds.indexOf(med);
            const typeLabel = med.type === 'LIQUID' ? 'Gotas / Solução' : (med.type === 'INJECT' ? 'Injetável' : 'Comprimido');
            const variant = med.type === 'LIQUID' ? 'mint' : (med.type === 'INJECT' ? 'coral' : 'blue');
            return `
                <div class="sp-med-row">
                    <div class="sp-med-name">${escapeHtml(med.name)}</div>
                    ${renderChip(typeLabel, variant)}
                    <button type="button" class="sp-btn sp-btn-danger is-sm" data-del-med-idx="${realIdx}">
                        ${ICONS.trash}<span>Excluir</span>
                    </button>
                </div>
            `;
        }).join('');

        tableBody.querySelectorAll('[data-del-med-idx]').forEach(btn => {
            btn.onclick = () => deleteCustomMed(parseInt(btn.dataset.delMedIdx, 10));
        });
    }

    function deleteCustomMed(idx, _authorized) {
        if (isNaN(idx) || idx < 0 || idx >= tempCustomMeds.length) return;
        const removed = tempCustomMeds[idx];
        if (!_authorized && window.PrescriptAdminGuard) {
            window.PrescriptAdminGuard.requireAuth(`Remover medicamento personalizado "${removed?.name || ''}"`, () => {
                deleteCustomMed(idx, true);
            });
            return;
        }
        tempCustomMeds.splice(idx, 1);
        renderCustomMedsTable();
        playProSound('delete');
        const overlay = document.getElementById('settings-pro-overlay');
        if (overlay) updateDirtyState(overlay);
        if (window.App) {
            if (!window.App.config) window.App.config = {};
            window.App.config.customMeds = tempCustomMeds;
            if (typeof window.App.invalidateMedsCache === 'function') window.App.invalidateMedsCache();
        }
        if (window.PrescriptCustomMeds && typeof window.PrescriptCustomMeds.removeByName === 'function') {
            window.PrescriptCustomMeds.removeByName(removed.name);
        }
        showProToast(`Medicamento "${removed.name}" removido.`, 'info', () => {
            tempCustomMeds.splice(idx, 0, removed);
            renderCustomMedsTable();
            if (overlay) updateDirtyState(overlay);
        });
    }

    function updateFavoritesCount() {
        const area = document.getElementById('sp-cfg-favs');
        const countEl = document.getElementById('sp-favs-count');
        if (!area || !countEl) return;
        const text = area.value != null ? String(area.value) : '';
        const total = text.split('\n').map(l => l.trim()).filter(Boolean).length;
        countEl.textContent = total === 1 ? '1 favorito' : `${total} favoritos`;
    }

    function updateStorageMetrics() {
        const statKb = document.getElementById('sp-stat-kb');
        const statProfiles = document.getElementById('sp-stat-profiles');
        const statPatients = document.getElementById('sp-stat-patients');

        let totalBytes = 0;
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            const val = localStorage.getItem(key);
            totalBytes += (key.length + (val ? val.length : 0)) * 2;
        }
        if (statKb) statKb.textContent = `${(totalBytes / 1024).toFixed(1)} KB`;

        try {
            const profiles = JSON.parse(localStorage.getItem('caps_pro_profiles') || '[]');
            if (statProfiles) statProfiles.textContent = String(profiles.length);
        } catch (e) {}

        try {
            const masterDb = JSON.parse(localStorage.getItem('caps_pro_master_db') || '{}');
            if (statPatients) statPatients.textContent = String(Object.keys(masterDb).length);
        } catch (e) {}
    }

    // ======================================================================
    // 10. EXPORTAÇÃO, IMPORTAÇÃO & SALVAMENTO GLOBAL (PERSISTÊNCIA INALTERADA)
    // ======================================================================
    function executeFullBackupExport() {
        const backupData = {
            suite: 'Prescript',
            exportedAt: new Date().toISOString(),
            masterDb: JSON.parse(localStorage.getItem('caps_pro_master_db') || '{}'),
            profiles: JSON.parse(localStorage.getItem('caps_pro_profiles') || '[]'),
            customMeds: tempCustomMeds,
            favorites: (document.getElementById('sp-cfg-favs')?.value || '').split('\n').map(l => l.trim().toUpperCase()).filter(Boolean),
            accentColor: localStorage.getItem('cerebrum_accent_color') || '#38bdf8',
            medsLimit: localStorage.getItem('cerebrum_meds_limit') || '5',
            dateFormat: localStorage.getItem('cerebrum_date_format') || 'extenso',
            sigSize: localStorage.getItem('cerebrum_sig_size') || '80',
            sigOpacity: localStorage.getItem('cerebrum_sig_opacity') || '95',
            copyFormat: localStorage.getItem('cerebrum_copy_format') || 'num',
            copyDateTime: localStorage.getItem('cerebrum_copy_datetime') || 'false'
        };

        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `backup_prescript_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function executeFullBackupImport(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (data.masterDb) localStorage.setItem('caps_pro_master_db', JSON.stringify(data.masterDb));
                if (data.profiles) localStorage.setItem('caps_pro_profiles', JSON.stringify(data.profiles));
                if (data.accentColor) localStorage.setItem('cerebrum_accent_color', data.accentColor);
                if (data.medsLimit) localStorage.setItem('cerebrum_meds_limit', data.medsLimit);
                if (data.dateFormat) localStorage.setItem('cerebrum_date_format', data.dateFormat);
                showProToast('Backup importado. Recarregando o Prescript…', 'success');
                setTimeout(() => location.reload(), 900);
            } catch (err) {
                showProToast('Arquivo JSON inválido para restauração.', 'danger');
            }
        };
        reader.readAsText(file);
    }

    function saveSettingsPro() {
        const app = window.App || {};
        if (!app.config) app.config = {};
        const profile = app.currentProfile || {};

        // 1. Tema & Visual
        const themeInput = document.getElementById('sp-cfg-theme');
        if (themeInput) {
            app.config.theme = themeInput.value;
            applySystemTheme(themeInput.value);
        }

        const activeScaleBtn = document.querySelector('#sp-seg-font-scale .sp-segment-btn.is-active');
        if (activeScaleBtn) applyPreviewScale(activeScaleBtn.dataset.val);

        const activeUiScaleBtn = document.querySelector('#sp-seg-ui-scale .sp-seg-btn.is-active');
        if (activeUiScaleBtn && activeUiScaleBtn.dataset.val) {
            if (window.PrescriptUIScale) window.PrescriptUIScale.setMode(activeUiScaleBtn.dataset.val);
            else try { localStorage.setItem('prescript_ui_scale', activeUiScaleBtn.dataset.val); } catch (e) {}
        }

        const activeMotionBtn = document.querySelector('#sp-seg-motion-mode .sp-seg-btn.is-active');
        if (activeMotionBtn && activeMotionBtn.dataset.val) {
            if (window.PrescriptMotion) window.PrescriptMotion.setMode(activeMotionBtn.dataset.val);
            else try { localStorage.setItem('prescript_motion_mode', activeMotionBtn.dataset.val); } catch (e) {}
        }

        const activeGpuBtn = document.querySelector('#sp-seg-gpu-mode .sp-seg-btn.is-active');
        if (activeGpuBtn && activeGpuBtn.dataset.val) {
            if (window.PrescriptGraphics) window.PrescriptGraphics.setMode(activeGpuBtn.dataset.val);
            else try { localStorage.setItem('prescript_gpu_mode', activeGpuBtn.dataset.val); } catch (e) {}
        }

        const blurCheckbox = document.getElementById('sp-cfg-blur');
        if (blurCheckbox) applyBlurEffect(blurCheckbox.checked);

        const soundCheckbox = document.getElementById('sp-cfg-sounds');
        if (soundCheckbox) localStorage.setItem('cerebrum_sound_enabled', soundCheckbox.checked ? 'true' : 'false');

        // 2. Médico
        const docName = (document.getElementById('sp-cfg-docname')?.value || '').trim();
        const docCrm = (document.getElementById('sp-cfg-doccrm')?.value || '').trim();
        const docSpecialty = (document.getElementById('sp-cfg-docspecialty')?.value || '').trim();
        const docCns = (document.getElementById('sp-cfg-doccns')?.value || '').trim();
        const docTel = (document.getElementById('sp-cfg-doctel')?.value || '').trim();
        const docFooter = (document.getElementById('sp-cfg-docfooter')?.value || '').trim();

        if (docName) { app.config.docname = docName; profile.name = docName; }
        if (docCrm) { app.config.doccrm = docCrm; profile.crm = docCrm; }
        if (docSpecialty) { app.config.docspecialty = docSpecialty; profile.specialty = docSpecialty; }
        if (docCns) { app.config.doccns = docCns; profile.cns = docCns; }
        app.config.doctel = docTel;
        app.config.docfooter = docFooter;

        document.querySelectorAll('.sp-user-pill-name, #active-profile-name, .profile-name').forEach(el => {
            if (el && docName) el.innerText = docName.startsWith('Dr') ? docName : `Dr(a). ${docName}`;
        });

        // 3. Unidade de Atendimento
        const unitId = document.getElementById('sp-cfg-unitid')?.value || 'unit_caps3_joao_carlos';
        const unitTitle = (document.getElementById('sp-cfg-unittitle')?.value || '').trim();
        const unitSub = (document.getElementById('sp-cfg-unitsub')?.value || '').trim();
        const unitCnes = (document.getElementById('sp-cfg-unitcnes')?.value || '').trim();
        const unitCity = (document.getElementById('sp-cfg-unitcity')?.value || '').trim();
        const unitTel = (document.getElementById('sp-cfg-unittel')?.value || '').trim();
        const unitAddr = (document.getElementById('sp-cfg-unitaddr')?.value || '').trim();

        if (window.App && window.App.UnitsDB) {
            const existingUnit = window.App.UnitsDB.getUnit(unitId) || {};
            const savedUnit = window.App.UnitsDB.saveUnit({
                id: unitId,
                name: unitTitle || existingUnit.name || 'Unidade de Atendimento',
                sub: unitSub,
                cnes: unitCnes,
                city: unitCity,
                tel: unitTel,
                addr: unitAddr,
                logoPref: tempUnitLogoPref !== null ? tempUnitLogoPref : existingUnit.logoPref,
                logoFarm: tempUnitLogoFarm !== null ? tempUnitLogoFarm : existingUnit.logoFarm,
                badge: existingUnit.badge || (unitId === 'unit_caps3_joao_carlos' ? 'Padrão / Saúde Mental' : 'Personalizada')
            });
            if (typeof window.App.applyActiveUnit === 'function') window.App.applyActiveUnit(savedUnit, { silent: true });
        } else {
            app.config.title = unitTitle;
            app.config.sub = unitSub;
            app.config.cnes = unitCnes;
            app.config.city = unitCity;
            app.config.tel = unitTel;
            app.config.addr = unitAddr;
            profile.unit = unitTitle;
        }

        // 4. Receituário & Impressão
        const activeLimitBtn = document.querySelector('#sp-seg-meds-limit .sp-segment-btn.is-active');
        if (activeLimitBtn) {
            const limit = parseInt(activeLimitBtn.dataset.val);
            localStorage.setItem('cerebrum_meds_limit', limit);
            app.config.medsLimit = limit;
        }
        const activeDateBtn = document.querySelector('#sp-seg-date-format .sp-segment-btn.is-active');
        if (activeDateBtn) localStorage.setItem('cerebrum_date_format', activeDateBtn.dataset.val);

        app.config.autoDateDefault = document.getElementById('sp-cfg-autodate')?.checked !== false;
        app.config.onlyFirstDate = document.getElementById('sp-cfg-firstdate')?.checked !== false;
        app.config.hideHeaderPrint = document.getElementById('sp-cfg-hideheader')?.checked === true;
        app.config.hideFooterPrint = document.getElementById('sp-cfg-hidefooter')?.checked === true;

        const printHubChecked = document.getElementById('sp-cfg-printhub')?.checked !== false;
        localStorage.setItem('cerebrum_print_hub_enabled', printHubChecked ? 'true' : 'false');
        app.config.printHubEnabled = printHubChecked;

        document.body.classList.toggle('sp-hide-header-print', app.config.hideHeaderPrint);
        document.body.classList.toggle('sp-hide-footer-print', app.config.hideFooterPrint);

        localStorage.setItem('cerebrum_divider_lines', document.getElementById('sp-cfg-dividerlines')?.checked === true ? 'true' : 'false');
        localStorage.setItem('cerebrum_page_nums', document.getElementById('sp-cfg-pagenums')?.checked !== false ? 'true' : 'false');

        applyLockSettings(
            document.getElementById('sp-cfg-unlockdefault')?.checked === true,
            document.getElementById('sp-cfg-lockhidden')?.checked === true
        );

        // 5. Assinatura Digital
        if (tempSignatureImg !== null) {
            app.config.signature = tempSignatureImg;
            app.config.signatureImg = tempSignatureImg;
            localStorage.setItem('cerebrum_signature_img', tempSignatureImg);
            const previewImg = document.getElementById('preview-signature');
            if (previewImg) {
                previewImg.src = tempSignatureImg;
                previewImg.style.display = tempSignatureImg ? 'inline-block' : 'none';
            }
        }
        applySignatureSettings(
            document.getElementById('sp-sig-size')?.value || 80,
            document.getElementById('sp-sig-opacity')?.value || 95
        );
        const activeAlignBtn = document.querySelector('#sp-seg-sig-align .sp-segment-btn.is-active');
        if (activeAlignBtn) localStorage.setItem('cerebrum_sig_align', activeAlignBtn.dataset.val);
        const sigBlendCheck = document.getElementById('sp-sig-blend-mode');
        if (sigBlendCheck) localStorage.setItem('cerebrum_sig_blend', sigBlendCheck.checked ? 'true' : 'false');

        // 6. Cópia PEP
        const copyHeaderEnabled = document.getElementById('sp-cfg-copyheader-enable')?.checked === true;
        const copyHeaderText = document.getElementById('sp-cfg-copyheader-text')?.value || '';
        localStorage.setItem('pz_copy_header_enabled', copyHeaderEnabled ? 'true' : 'false');
        localStorage.setItem('pz_copy_header_text', copyHeaderText);
        app.config.copyHeaderEnable = copyHeaderEnabled;
        app.config.copyHeaderText = copyHeaderText;
        if (typeof app.setCopyHeader === 'function') app.setCopyHeader(copyHeaderEnabled, copyHeaderText);

        localStorage.setItem('cerebrum_copy_datetime', document.getElementById('sp-cfg-copydatetime')?.checked === true ? 'true' : 'false');
        const activeCopyFormat = document.querySelector('#sp-seg-copyformat .sp-segment-btn.is-active');
        if (activeCopyFormat) localStorage.setItem('cerebrum_copy_format', activeCopyFormat.dataset.val);

        const postPrint = document.getElementById('sp-cfg-postprint')?.value || 'clear';
        localStorage.setItem('cerebrum_post_print', postPrint);
        app.config.autoClearAfterPrint = postPrint === 'clear';
        const printMotion = document.getElementById('sp-cfg-print-motion');
        if (printMotion) localStorage.setItem('prescript_print_motion', printMotion.value);

        // 7. Modo Lote
        const loteIntellisense = document.getElementById('sp-cfg-lote-intellisense')?.checked !== false;
        const loteSanitize = document.getElementById('sp-cfg-lote-sanitize')?.checked !== false;
        const loteTrades = document.getElementById('sp-cfg-lote-tradenames')?.checked !== false;
        localStorage.setItem('cerebrum_lote_intellisense', loteIntellisense ? 'true' : 'false');
        window.dispatchEvent(new CustomEvent('cerebrum_lote_intellisense_change', { detail: { enabled: loteIntellisense } }));
        localStorage.setItem('cerebrum_lote_autoclean', loteSanitize ? 'true' : 'false');
        localStorage.setItem('cerebrum_lote_tradename_convert', loteTrades ? 'true' : 'false');

        // 8. Teclas de Atalho
        app.config.shortcutDrawer = (document.getElementById('sp-cfg-sc-drawer')?.value || 'I').toUpperCase();
        app.config.shortcutClear = (document.getElementById('sp-cfg-sc-clear')?.value || 'X').toUpperCase();
        app.config.shortcutDate = (document.getElementById('sp-cfg-sc-date')?.value || 'D').toUpperCase();
        app.config.shortcutFraction = (document.getElementById('sp-cfg-sc-fraction')?.value || 'F').toUpperCase();
        app.config.shortcutLote = (document.getElementById('sp-cfg-sc-lote')?.value || 'L').toUpperCase();
        app.config.spaceToggle = document.getElementById('sp-cfg-spacetoggle')?.checked !== false;
        const radialWheelEnabled = document.getElementById('sp-cfg-radialwheel')?.checked !== false;
        app.config.radialWheelEnabled = radialWheelEnabled;
        localStorage.setItem('prescript_radial_wheel_enabled', radialWheelEnabled ? 'true' : 'false');
        window.dispatchEvent(new CustomEvent('prescript:radial-wheel-config', { detail: { enabled: radialWheelEnabled } }));

        // 9. Medicamentos & Favoritos
        app.config.customMeds = tempCustomMeds;
        const favsArea = document.getElementById('sp-cfg-favs');
        if (favsArea) app.config.favorites = favsArea.value.split('\n').map(m => m.trim().toUpperCase()).filter(Boolean);

        // 10. LME
        if (tempLmeBg !== null) {
            app.config.lmeBg = tempLmeBg;
            app.tempLmeBg = tempLmeBg;
            if (typeof app.checkBgImage === 'function') app.checkBgImage();
        }

        // 11. Persistência de Perfis
        if (app.currentProfile) {
            app.currentProfile.config = app.config;
            if (app.profiles && typeof app.currentProfileIndex === 'number') {
                app.profiles[app.currentProfileIndex] = app.currentProfile;
                localStorage.setItem('caps_pro_profiles', JSON.stringify(app.profiles));
            }
        }

        if (typeof app.invalidateMedsCache === 'function') app.invalidateMedsCache();
        if (typeof app.refreshEditorState === 'function') app.refreshEditorState();
        if (typeof app.renderCustomMedsList === 'function') app.renderCustomMedsList();
        if (typeof app.renderFavoritesList === 'function') app.renderFavoritesList();
        if (typeof app.render === 'function') app.render();

        playProSound('success');
        closeSettingsPro();
        showProToast('Configurações salvas e aplicadas.', 'success');
    }

    // ======================================================================
    // 11. VINCULAÇÃO COM O APP, ATALHOS GLOBAIS & RESTAURAÇÃO INICIAL
    // ======================================================================
    function hookAppSettings() {
        const targets = [];
        if (window.App) targets.push(window.App);
        if (typeof App !== 'undefined' && App && !targets.includes(App)) targets.push(App);

        targets.forEach(t => {
            t.openSettings = function (tab, unitId) { openSettingsPro(tab, unitId); };
            t.closeSettings = function () { closeSettingsPro(); };
            t.saveEnterpriseSettings = function () { saveSettingsPro(); };
            t.saveSettings = function () { saveSettingsPro(); };
        });

        const floatBtn = document.getElementById('btn-float-settings');
        if (floatBtn && !floatBtn._proHooked) {
            floatBtn._proHooked = true;
            floatBtn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                openSettingsPro();
            };
        }
    }

    document.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest && e.target.closest('#btn-float-settings, [data-tooltip*="Configurações"], button[data-tooltip*="Config"], [onclick*="openSettings"]');
        if (btn) {
            if (btn.id === 'btn-float-settings' || (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes('openSettings')) || (btn.dataset && btn.dataset.tooltip && btn.dataset.tooltip.includes('Config'))) {
                e.preventDefault();
                e.stopPropagation();
                openSettingsPro();
            }
        }
    }, true);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const overlay = document.getElementById('settings-pro-overlay');
            if (overlay && overlay.classList.contains('is-open')) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                const confirmOpen = overlay.querySelector('#sp-confirm-backdrop.is-open');
                if (confirmOpen) {
                    confirmOpen.querySelector('#sp-confirm-cancel')?.click();
                    return;
                }
                const selectOpen = overlay.querySelector('.sp-select-wrap.is-open');
                if (selectOpen) {
                    selectOpen.classList.remove('is-open');
                    selectOpen.querySelector('.sp-select-trigger')?.setAttribute('aria-expanded', 'false');
                    selectOpen.querySelector('.sp-select-trigger')?.focus();
                    return;
                }
                closeSettingsPro();
            }
        }
        if (e.altKey && (e.key === 'c' || e.key === 'C' || e.code === 'KeyC')) {
            e.preventDefault();
            e.stopPropagation();
            openSettingsPro();
        }
    }, true);

    window.addEventListener('resize', () => {
        const overlay = document.getElementById('settings-pro-overlay');
        if (overlay && overlay.classList.contains('is-open')) {
            positionNavLens(overlay);
            positionAllSegmentedLenses(overlay);
        }
    });

    function hookSettingsTriggers() {
        let allHooked = true;
        const floatBtn = document.getElementById('btn-float-settings');
        if (floatBtn) {
            if (!floatBtn._proHooked) {
                floatBtn._proHooked = true;
                floatBtn.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openSettingsPro();
                };
            }
        } else {
            allHooked = false;
        }
        if (window.App) {
            if (window.App.openSettings !== openSettingsPro) {
                window.App.openSettings = function (tab, unitId) { openSettingsPro(tab, unitId); };
            }
        } else {
            allHooked = false;
        }
        return allHooked;
    }

    if (!hookSettingsTriggers() && typeof MutationObserver !== 'undefined' && document.body) {
        const proObserver = new MutationObserver(() => {
            if (hookSettingsTriggers()) {
                proObserver.disconnect();
            }
        });
        proObserver.observe(document.body, { childList: true });
        setTimeout(() => { hookSettingsTriggers(); proObserver.disconnect(); }, 5000);
    }

    function restoreInitialSettings() {
        try {
            const savedTheme = localStorage.getItem('cerebrum_theme') || (window.App && window.App.config && window.App.config.theme) || 'theme-modern';
            applySystemTheme(savedTheme);

            const savedScale = localStorage.getItem('cerebrum_preview_font_scale') || '100';
            const numScale = parseFloat(savedScale) || 100;
            document.documentElement.style.setProperty('--cerebrum-font-user-scale', (numScale / 100).toString());

            const savedAccent = localStorage.getItem('cerebrum_accent_color');
            if (savedAccent) applyAccentColor(savedAccent);

            const blurActive = localStorage.getItem('cerebrum_blur_disabled') !== 'true';
            applyBlurEffect(blurActive);
        } catch (e) {}
    }

    restoreInitialSettings();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            restoreInitialSettings();
            setTimeout(hookAppSettings, 100);
            setTimeout(hookAppSettings, 500);
            setTimeout(hookAppSettings, 1500);
            setTimeout(hookAppSettings, 3000);
        });
    } else {
        restoreInitialSettings();
        setTimeout(hookAppSettings, 100);
        setTimeout(hookAppSettings, 500);
        setTimeout(hookAppSettings, 1500);
        setTimeout(hookAppSettings, 3000);
    }

    window.openSettingsPro = openSettingsPro;
    window.closeSettingsPro = closeSettingsPro;
    window.saveSettingsPro = saveSettingsPro;
    window.SettingsPro = {
        open: openSettingsPro,
        close: closeSettingsPro,
        save: saveSettingsPro,
        deleteCustomMed: deleteCustomMed
    };
})();
