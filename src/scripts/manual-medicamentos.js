/**
 * ============================================================================
 * PRESCRIPT — MANUAL DE MEDICAMENTOS (CONTROLADOR SPA, INDEXEDDB & WEB WORKER)
 * - Rota própria #/medicamentos (com Voltar/Avançar do navegador sem flash)
 * - Barra lateral sempre visível; integra com Prescrição, Prontuário e Agenda
 * - Armazenamento offline em IndexedDB + Web Worker de busca tolerante a erros
 * - 12 seções clínicas com scroll-spy, Cartão de Segurança, Verificador de Dose,
 *   Comparador, Reportar Erro (sem dados de paciente) e Importador JSON oficial
 * ============================================================================
 */

(function (global) {
  'use strict';

  const DB_NAME = 'PrescriptManualDB';
  const DB_VERSION = 1;
  const RECENTS_KEY = 'prescript_manual_recents_v1';
  const UNIT_LIST_KEY = 'prescript_manual_unit_lists_v1';
  const REPORTS_KEY = 'prescript_manual_error_reports_v1';

  const ICO = {
    pill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    octagon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  const SECTIONS = [
    { id: 'sec-1', num: 1, short: 'Visão geral', title: 'Visão geral e mecanismo' },
    { id: 'sec-2', num: 2, short: 'Apresentações', title: 'Apresentações e nomes comerciais' },
    { id: 'sec-3', num: 3, short: 'Indicações', title: 'Indicações' },
    { id: 'sec-4', num: 4, short: 'Posologia', title: 'Posologia' },
    { id: 'sec-5', num: 5, short: 'Dose máx. e janela', title: 'Dose máxima diária e janela terapêutica' },
    { id: 'sec-6', num: 6, short: 'Segurança', title: 'Segurança (contraindicações, precauções e reações)' },
    { id: 'sec-7', num: 7, short: 'Interações', title: 'Interações medicamentosas' },
    { id: 'sec-8', num: 8, short: 'Populações', title: 'Populações especiais' },
    { id: 'sec-9', num: 9, short: 'Administração', title: 'Administração e cuidados (enfermagem)' },
    { id: 'sec-10', num: 10, short: 'Superdosagem', title: 'Superdosagem' },
    { id: 'sec-11', num: 11, short: 'Armazenamento', title: 'Armazenamento' },
    { id: 'sec-12', num: 12, short: 'Fontes', title: 'Fontes e histórico de versões' }
  ];

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function norm(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function safeHttpUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
      const u = new URL(s);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch (_) {
      return '';
    }
  }

  function stripSaltPrefix(name) {
    return norm(name)
      .replace(/^(?:cloridrato|maleato|mesilato|tartarato|sulfato|fumarato|besilato|succinato|bromidrato|fosfato|acetato|benzoato|citrato|dicloridrato|hemitartarato|oxolato|oxalato|palmitato|decanoato|dipropionato|valerato)\s+de\s+/i, '')
      .replace(/\s+(?:sodico|potassico|calcico|hidratado|monoidratado|diidratado)$/i, '')
      .trim();
  }

  function highlightTerm(text, query) {
    const raw = String(text ?? '');
    const q = String(query || '').trim();
    if (q.length < 2) return esc(raw);
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      const re = new RegExp(escapedQ, 'ig');
      let out = '';
      let last = 0;
      let m;
      while ((m = re.exec(raw)) !== null) {
        if (m.index > last) out += esc(raw.slice(last, m.index));
        out += `<mark>${esc(m[0])}</mark>`;
        last = m.index + m[0].length;
        if (m[0].length === 0) re.lastIndex++;
      }
      if (last < raw.length) out += esc(raw.slice(last));
      return out;
    } catch (e) {
      return esc(raw);
    }
  }

  /* ---------------- IndexedDB Offline Store ---------------- */
  const ManualIDB = {
    open() {
      return new Promise((resolve) => {
        if (!('indexedDB' in global)) return resolve(null);
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    },
    async get(key) {
      const db = await this.open();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction('kv', 'readonly');
          const req = tx.objectStore('kv').get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    },
    async set(key, value) {
      const db = await this.open();
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(value, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) { resolve(false); }
      });
    }
  };

  /* ---------------- Motor Principal do Manual ---------------- */
  const PrescriptManual = {
    active: false,
    mounted: false,
    dataset: null,
    worker: null,
    workerReady: false,
    reqSeq: 0,
    query: '',
    filtersOpen: false,
    filters: { classe: '', via: '', forma: '', categoria: '', rename: false, controlado: false, mpp: false, populacao: '' },
    classes: [],
    lastResults: { substancias: [], comerciais: [], elapsedMs: 0 },
    selectedSubId: null,
    kbIndex: -1,
    debounceTimer: null,
    scrollSpyObserver: null,
    apFilter: { forma: '', via: '', conc: '' },
    interSearch: '',
    interSev: '',
    doseCalcEnabled: true,

    async ensureLoaded() {
      if (this.dataset) return this.dataset;
      const saved = await ManualIDB.get('dataset_v1');
      if (saved && Array.isArray(saved.substancias) && saved.substancias.length > 0) {
        this.dataset = saved;
      } else if (global.PrescriptManualData && global.PrescriptManualData.DEV_EXAMPLE_DATASET) {
        this.dataset = global.PrescriptManualData.DEV_EXAMPLE_DATASET;
        ManualIDB.set('dataset_v1', this.dataset);
      } else {
        this.dataset = { meta: { versao: 'vazio', rotuloVersao: 'Sem base', isDevExampleDataset: true, publicationBlocked: true }, substancias: [], medicamentos: [], monografias: {} };
      }
      this.initWorker();
      return this.dataset;
    },

    initWorker() {
      if (this.worker) {
        this.worker.postMessage({ type: 'INDEX', dataset: this.dataset });
        return;
      }
      try {
        this.worker = new Worker('src/scripts/manual-search-worker.js');
        this.worker.onmessage = (ev) => {
          const msg = ev.data || {};
          if (msg.type === 'INDEX_READY') {
            this.workerReady = true;
            this.classes = msg.summary?.classes || [];
            this.populateClassFilter();
            if (this.active) this.triggerSearch(true);
          } else if (msg.type === 'SEARCH_RESULT' && msg.reqId === this.reqSeq) {
            this.lastResults = msg.result;
            this.renderLeftColumn();
          }
        };
        this.worker.onerror = () => {
          this.worker = null;
          this.workerReady = false;
          this.buildFallbackClasses();
          if (this.active) this.triggerSearch(true);
        };
        this.worker.postMessage({ type: 'INDEX', dataset: this.dataset });
      } catch (e) {
        this.worker = null;
        this.workerReady = false;
        this.buildFallbackClasses();
      }
    },

    buildFallbackClasses() {
      const m = new Map();
      for (const s of this.dataset?.substancias || []) {
        if (s.classeTerapeutica) m.set(s.classeTerapeutica, (m.get(s.classeTerapeutica) || 0) + 1);
      }
      this.classes = Array.from(m.entries()).map(([nome, count]) => ({ nome, count })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      this.populateClassFilter();
    },

    fallbackSearch(query, filters) {
      const t0 = performance.now();
      const q = norm(query);
      const flt = filters || {};
      const allMeds = this.dataset?.medicamentos || [];
      const monos = this.dataset?.monografias || {};

      const subPasses = (s) => {
        const f = s.flags || {};
        if (flt.classe && s.classeTerapeutica !== flt.classe) return false;
        if (flt.rename && !f.rename) return false;
        if (flt.controlado && !f.controladoLista) return false;
        if (flt.mpp && !f.mpp) return false;
        const linked = allMeds.filter((m) => (Array.isArray(m.substanciaId) ? m.substanciaId : [m.substanciaId]).includes(s.id));
        if (flt.via) {
          const viaQ = norm(flt.via);
          const okVia = linked.some((m) => (m.apresentacoes || []).some((ap) => norm(ap.via).includes(viaQ)));
          if (!okVia) return false;
        }
        if (flt.forma) {
          const formaQ = norm(flt.forma);
          const okForma = linked.some((m) => (m.apresentacoes || []).some((ap) => norm(ap.forma).includes(formaQ)));
          if (!okForma) return false;
        }
        if (flt.categoria) {
          if (!linked.some((m) => m.categoria === flt.categoria)) return false;
        }
        if (flt.populacao) {
          const mono = monos[s.id] || {};
          const pops = new Set();
          for (const row of mono.posologia?.estrutura || []) {
            const pn = norm(row.populacao);
            if (pn.includes('pediatr') || pn.includes('crianc')) pops.add('pediatrico');
            if (pn.includes('idos')) pops.add('idoso');
            if (pn.includes('gest')) pops.add('gestante');
            if (pn.includes('adult')) pops.add('adulto');
          }
          if (mono.pediatria?.texto) pops.add('pediatrico');
          if (pops.size === 0) pops.add('adulto');
          if (!pops.has(flt.populacao)) return false;
        }
        return true;
      };

      const subs = (this.dataset?.substancias || []).filter((s) => {
        if (!subPasses(s)) return false;
        if (!q) return true;
        return norm(s.nomeDCB).includes(q) || (s.sinonimos || []).some((x) => norm(x).includes(q)) || norm(s.atc).includes(q) || norm(s.classeTerapeutica).includes(q);
      }).map((s) => ({
        id: s.id,
        nomeDCB: s.nomeDCB,
        classeTerapeutica: s.classeTerapeutica,
        atc: s.atc,
        flags: s.flags,
        apresentacoesCount: allMeds.filter((m) => (m.substanciaId || []).includes(s.id)).reduce((acc, m) => acc + (m.apresentacoes || []).length, 0),
        isExemploFicticio: !!s.isExemploFicticio,
        matchReason: q ? 'DCB' : ''
      }));

      const coms = q ? allMeds.filter((m) => {
        if (!norm(m.nome).includes(q) && !norm(m.empresa).includes(q)) return false;
        const subId = Array.isArray(m.substanciaId) ? m.substanciaId[0] : m.substanciaId;
        const sub = (this.dataset.substancias || []).find((s) => s.id === subId);
        if (!sub || !subPasses(sub)) return false;
        if (flt.categoria && m.categoria !== flt.categoria) return false;
        if (flt.via && !(m.apresentacoes || []).some((ap) => norm(ap.via).includes(norm(flt.via)))) return false;
        if (flt.forma && !(m.apresentacoes || []).some((ap) => norm(ap.forma).includes(norm(flt.forma)))) return false;
        return true;
      }).map((m) => {
        const subId = Array.isArray(m.substanciaId) ? m.substanciaId[0] : m.substanciaId;
        const sub = (this.dataset.substancias || []).find((s) => s.id === subId);
        return {
          registroAnvisa: m.registroAnvisa,
          nome: m.nome,
          empresa: m.empresa,
          categoria: m.categoria,
          substanciaId: subId,
          substanciaNome: sub ? sub.nomeDCB : subId,
          flags: sub?.flags || {}
        };
      }) : [];
      return { substancias: subs, comerciais: coms, elapsedMs: Math.round((performance.now() - t0) * 10) / 10 };
    },

    getUnitCustomLists() {
      try { return JSON.parse(localStorage.getItem(UNIT_LIST_KEY) || '{"mpp":[],"lasa":[]}'); } catch (e) { return { mpp: [], lasa: [] }; }
    },
    saveUnitCustomLists(data) {
      try { localStorage.setItem(UNIT_LIST_KEY, JSON.stringify(data)); } catch (e) {}
    },

    getRecents() {
      try { return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch (e) { return []; }
    },
    pushRecent(subId) {
      const list = this.getRecents().filter((id) => id !== subId);
      list.unshift(subId);
      try { localStorage.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, 10))); } catch (e) {}
    },

    getAppFavorites() {
      if (global.App && App.config && Array.isArray(App.config.favorites)) return App.config.favorites;
      return [];
    },
    isFavoriteSub(sub) {
      const favs = this.getAppFavorites().map((f) => norm(f));
      return favs.some((f) => f === norm(sub.nomeDCB) || f.startsWith(norm(sub.nomeDCB)));
    },
    toggleFavoriteSub(sub) {
      if (!sub) return;
      if (global.App && App.config) {
        if (!Array.isArray(App.config.favorites)) App.config.favorites = [];
        const target = sub.nomeDCB.toUpperCase();
        const idx = App.config.favorites.findIndex((f) => norm(f) === norm(sub.nomeDCB));
        if (idx >= 0) App.config.favorites.splice(idx, 1);
        else App.config.favorites.unshift(target);
        if (typeof App.saveConfigToProfile === 'function') {
          try { App.saveConfigToProfile(); } catch (e) {}
        }
        if (typeof App.syncToCloud === 'function' && App.userUID) {
          try { App.syncToCloud(); } catch (e) {}
        }
        if (typeof App.renderFavoritesList === 'function') {
          try { App.renderFavoritesList(); } catch (e) {}
        }
      }
      this.renderMonograph();
      this.renderLeftColumn();
    },

    /* ---------------- Montagem do DOM (lazy na primeira abertura) ---------------- */
    mountDOM() {
      if (this.mounted && document.getElementById('manual-workspace')) return;
      const appInterface = document.getElementById('app-interface') || document.body;
      const ws = document.createElement('section');
      ws.id = 'manual-workspace';
      ws.className = 'manual-workspace';
      ws.setAttribute('role', 'region');
      ws.setAttribute('aria-label', 'Manual de medicamentos');
      ws.setAttribute('data-mobile-tab', 'monograph');

      ws.innerHTML = `
        <header class="mn-header">
          <div class="mn-title-group">
            <span class="mn-title-icon" aria-hidden="true">${ICO.pill}</span>
            <h1 class="mn-title">Medicamentos</h1>
          </div>

          <div class="mn-search-wrap" id="mn-header-search-wrap">
            ${ICO.search}
            <input type="text" id="manual-search-input" autocomplete="off"
              placeholder="Buscar substância, nome comercial, ATC, classe ou indicação…"
              aria-label="Buscar medicamento no guia">
            <button type="button" class="mn-search-clear hidden" id="manual-search-clear" title="Limpar busca" aria-label="Limpar busca">${ICO.x}</button>
            <kbd class="mn-kbd" title="Pressione / para buscar">/</kbd>
          </div>

          <div class="mn-header-actions" id="mn-header-actions-wrap">
            <button type="button" class="mn-btn" id="mn-btn-filters" aria-expanded="false">
              ${ICO.filter}<span>Filtros</span>
            </button>
            <span class="mn-version-pill" id="mn-version-pill">Dados de nov/2026</span>
            <div class="mn-menu-wrap">
              <button type="button" class="mn-btn" id="mn-btn-menu" aria-haspopup="true" aria-expanded="false" aria-label="Mais opções">
                ${ICO.more}<span>Opções</span>
              </button>
              <div class="mn-menu-popover" id="mn-menu-popover" role="menu">
                <button type="button" class="mn-menu-item" id="mn-act-compare" role="menuitem">${ICO.compare}<span>Comparar substâncias</span></button>
                <button type="button" class="mn-menu-item" id="mn-act-print" role="menuitem">${ICO.print}<span>Imprimir ficha</span></button>
                <button type="button" class="mn-menu-item" id="mn-act-import" role="menuitem">${ICO.upload}<span>Importar base oficial (JSON)</span></button>
                <button type="button" class="mn-menu-item" id="mn-act-unit-lists" role="menuitem">${ICO.shield}<span>Lista da unidade (MPP/LASA)</span></button>
                <button type="button" class="mn-menu-item" id="mn-act-report" role="menuitem">${ICO.flag}<span>Reportar erro ou desatualização</span></button>
              </div>
            </div>
          </div>
        </header>

        <!-- Abas internas unificadas de Medicamentos (Guia · Minhas medicações · Guia de horários) -->
        <nav class="meds-hub-tabs" id="meds-hub-tabs" role="tablist" aria-label="Seções de Medicamentos">
          <button type="button" class="meds-hub-tab is-active" id="meds-tab-btn-guia" role="tab" aria-selected="true" aria-controls="meds-panel-guia" data-meds-tab="guia">Guia</button>
          <button type="button" class="meds-hub-tab" id="meds-tab-btn-minhas" role="tab" aria-selected="false" aria-controls="meds-panel-minhas" data-meds-tab="minhas">Minhas medicações</button>
          <button type="button" class="meds-hub-tab" id="meds-tab-btn-horarios" role="tab" aria-selected="false" aria-controls="meds-panel-horarios" data-meds-tab="horarios">Guia de horários</button>
        </nav>

        <div class="mn-example-banner hidden" id="mn-example-banner" role="status">
          <span class="mn-example-banner-left">${ICO.alert}<span>EXEMPLO FICTÍCIO — NÃO USAR CLINICAMENTE · Publicação bloqueada até importação das fontes oficiais (Anvisa / RENAME / Portaria 344 / ISMP) e revisão farmacêutica.</span></span>
          <button type="button" class="mn-btn" id="mn-banner-import-btn" style="height:24px;padding:0 8px;font-size:11px;">Importar base oficial</button>
        </div>

        <div class="mn-mobile-tabs" id="mn-mobile-tabs-bar" role="tablist" aria-label="Áreas do guia">
          <button type="button" class="mn-mobile-tab" data-tab="results" role="tab">Resultados</button>
          <button type="button" class="mn-mobile-tab is-active" data-tab="monograph" role="tab">Monografia</button>
          <button type="button" class="mn-mobile-tab" data-tab="safety" role="tab">Segurança</button>
        </div>

        <div class="mn-body" id="meds-panel-guia" role="tabpanel" aria-labelledby="meds-tab-btn-guia">
          <aside class="mn-col-left" aria-label="Resultados e filtros">
            <div class="mn-filters-panel hidden" id="mn-filters-panel">
              <div class="mn-filter-row">
                <button type="button" class="mn-chip" data-flag="rename">RENAME</button>
                <button type="button" class="mn-chip" data-flag="controlado">Controlado</button>
                <button type="button" class="mn-chip" data-flag="mpp">Alta vigilância (MPP)</button>
              </div>
              <div class="mn-filter-row">
                <button type="button" class="mn-chip" data-cat="referencia">Referência</button>
                <button type="button" class="mn-chip" data-cat="generico">Genérico</button>
                <button type="button" class="mn-chip" data-cat="similar">Similar</button>
              </div>
              <div class="mn-filter-row">
                <button type="button" class="mn-chip" data-pop="adulto">Adulto</button>
                <button type="button" class="mn-chip" data-pop="pediatrico">Pediátrico</button>
                <button type="button" class="mn-chip" data-via="oral">Via Oral</button>
                <button type="button" class="mn-chip" data-via="intravenosa">Via IV</button>
              </div>
              <select class="mn-filter-select" id="mn-filter-class" aria-label="Filtrar por classe terapêutica">
                <option value="">Todas as classes terapêuticas</option>
              </select>
            </div>
            <div class="mn-results-scroll" id="mn-results-scroll"></div>
          </aside>

          <main class="mn-col-center" aria-label="Monografia da substância">
            <div class="mn-mono-header" id="mn-mono-header"></div>
            <div class="mn-mono-scroll" id="mn-mono-scroll"></div>
          </main>

          <aside class="mn-col-right" aria-label="Cartão de segurança">
            <div class="mn-safety-head">${ICO.shield}<span>Cartão de segurança</span></div>
            <div class="mn-safety-scroll" id="mn-safety-scroll"></div>
          </aside>
        </div>

        <!-- Painel da aba Minhas medicações (embute PrescriptCustomMeds) -->
        <div class="meds-hub-panel hidden" id="meds-panel-minhas" role="tabpanel" aria-labelledby="meds-tab-btn-minhas"></div>

        <!-- Painel da aba Guia de horários (embute PrescriptVisualGuide) -->
        <div class="meds-hub-panel hidden" id="meds-panel-horarios" role="tabpanel" aria-labelledby="meds-tab-btn-horarios"></div>

        <footer class="mn-footer" id="mn-footer-bar">
          <span>Informação de apoio. Não substitui a bula, o julgamento clínico nem os protocolos da unidade.</span>
          <span id="mn-footer-provenance"></span>
        </footer>

        <div class="mn-modal-backdrop" id="mn-modal-backdrop" role="dialog" aria-modal="true">
          <div class="mn-modal-card">
            <div class="mn-modal-head">
              <span id="mn-modal-title"></span>
              <button type="button" class="mn-btn" id="mn-modal-close" style="height:28px;padding:0 8px;">${ICO.x}</button>
            </div>
            <div class="mn-modal-body" id="mn-modal-body"></div>
          </div>
        </div>
        <input type="file" id="mn-import-file-input" accept="application/json" style="display:none;">
      `;

      appInterface.appendChild(ws);
      this.mounted = true;
      this.bindWorkspaceEvents(ws);
    },

    bindWorkspaceEvents(ws) {
      const searchIn = ws.querySelector('#manual-search-input');
      const clearBtn = ws.querySelector('#manual-search-clear');
      const filtersBtn = ws.querySelector('#mn-btn-filters');
      const filtersPanel = ws.querySelector('#mn-filters-panel');
      const menuBtn = ws.querySelector('#mn-btn-menu');
      const menuPop = ws.querySelector('#mn-menu-popover');
      const classSelect = ws.querySelector('#mn-filter-class');
      const modalBackdrop = ws.querySelector('#mn-modal-backdrop');
      const fileInput = ws.querySelector('#mn-import-file-input');

      searchIn.addEventListener('input', () => {
        this.query = searchIn.value;
        clearBtn.classList.toggle('hidden', !this.query.trim());
        this.kbIndex = -1;
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.triggerSearch(false), 120);
      });

      searchIn.addEventListener('keydown', (e) => {
        const cards = [...ws.querySelectorAll('#mn-results-scroll .mn-result-card')];
        if (!cards.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.kbIndex = Math.min(cards.length - 1, this.kbIndex + 1);
          this.highlightKbCard(cards);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.kbIndex = Math.max(0, this.kbIndex - 1);
          this.highlightKbCard(cards);
        } else if (e.key === 'Enter' && this.kbIndex >= 0 && cards[this.kbIndex]) {
          e.preventDefault();
          cards[this.kbIndex].click();
        }
      });

      clearBtn.addEventListener('click', () => {
        searchIn.value = '';
        this.query = '';
        clearBtn.classList.add('hidden');
        this.triggerSearch(true);
        searchIn.focus();
      });

      filtersBtn.addEventListener('click', () => {
        this.filtersOpen = !this.filtersOpen;
        filtersPanel.classList.toggle('hidden', !this.filtersOpen);
        filtersBtn.classList.toggle('is-active', this.filtersOpen);
        filtersBtn.setAttribute('aria-expanded', String(this.filtersOpen));
      });

      filtersPanel.addEventListener('click', (e) => {
        const chip = e.target.closest('.mn-chip');
        if (!chip) return;
        if (chip.dataset.flag) {
          const k = chip.dataset.flag;
          this.filters[k] = !this.filters[k];
          chip.classList.toggle('is-active', this.filters[k]);
        } else if (chip.dataset.cat) {
          const v = chip.dataset.cat;
          this.filters.categoria = this.filters.categoria === v ? '' : v;
          filtersPanel.querySelectorAll('[data-cat]').forEach((c) => c.classList.toggle('is-active', c.dataset.cat === this.filters.categoria));
        } else if (chip.dataset.pop) {
          const v = chip.dataset.pop;
          this.filters.populacao = this.filters.populacao === v ? '' : v;
          filtersPanel.querySelectorAll('[data-pop]').forEach((c) => c.classList.toggle('is-active', c.dataset.pop === this.filters.populacao));
        } else if (chip.dataset.via) {
          const v = chip.dataset.via;
          this.filters.via = this.filters.via === v ? '' : v;
          filtersPanel.querySelectorAll('[data-via]').forEach((c) => c.classList.toggle('is-active', c.dataset.via === this.filters.via));
        }
        this.triggerSearch(true);
      });

      classSelect.addEventListener('change', () => {
        this.filters.classe = classSelect.value;
        this.triggerSearch(true);
      });

      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = menuPop.classList.toggle('is-open');
        menuBtn.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', () => {
        menuPop.classList.remove('is-open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });

      ws.querySelector('#mn-act-compare').addEventListener('click', () => this.openCompareModal());
      ws.querySelector('#mn-act-print').addEventListener('click', () => this.printMonograph());
      ws.querySelector('#mn-act-import').addEventListener('click', () => fileInput.click());
      ws.querySelector('#mn-banner-import-btn').addEventListener('click', () => fileInput.click());
      ws.querySelector('#mn-act-unit-lists').addEventListener('click', () => this.openUnitListsModal());
      ws.querySelector('#mn-act-report').addEventListener('click', () => this.openReportModal('Geral'));

      fileInput.addEventListener('change', (e) => this.handleImportJsonFile(e));

      ws.querySelector('#mn-modal-close').addEventListener('click', () => this.closeModal());
      modalBackdrop.addEventListener('mousedown', (e) => { if (e.target === modalBackdrop) this.closeModal(); });

      ws.querySelectorAll('#meds-hub-tabs [data-meds-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setActiveTab(btn.dataset.medsTab, { pushHistory: true });
        });
      });

      ws.querySelectorAll('.mn-mobile-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          ws.setAttribute('data-mobile-tab', tab.dataset.tab);
          ws.querySelectorAll('.mn-mobile-tab').forEach((t) => t.classList.toggle('is-active', t === tab));
        });
      });
    },

    highlightKbCard(cards) {
      cards.forEach((c, idx) => c.classList.toggle('is-kb-focus', idx === this.kbIndex));
      if (cards[this.kbIndex]) cards[this.kbIndex].scrollIntoView({ block: 'nearest' });
    },

    populateClassFilter() {
      const sel = document.getElementById('mn-filter-class');
      if (!sel) return;
      const cur = this.filters.classe;
      sel.innerHTML = `<option value="">Todas as classes terapêuticas</option>` +
        this.classes.map((c) => `<option value="${esc(c.nome)}" ${cur === c.nome ? 'selected' : ''}>${esc(c.nome)} (${c.count})</option>`).join('');
    },

    hasActiveFilters() {
      const f = this.filters;
      return !!(f.classe || f.via || f.forma || f.categoria || f.rename || f.controlado || f.mpp || f.populacao);
    },

    triggerSearch(immediate) {
      if (!this.dataset) return;
      this.reqSeq++;
      if (this.worker && this.workerReady) {
        this.worker.postMessage({ type: 'SEARCH', reqId: this.reqSeq, query: this.query, filters: this.filters });
      } else {
        this.lastResults = this.fallbackSearch(this.query, this.filters);
        this.renderLeftColumn();
      }
      if (immediate) this.renderHeaderMeta();
    },

    renderHeaderMeta() {
      const pill = document.getElementById('mn-version-pill');
      const banner = document.getElementById('mn-example-banner');
      const foot = document.getElementById('mn-footer-provenance');
      const meta = this.dataset?.meta || {};
      const val = global.PrescriptManualData?.ManualDatasetValidator?.validate(this.dataset);
      const isExample = !!(meta.isDevExampleDataset || meta.publicationBlocked || (val && val.exemplosFicticios > 0));

      if (pill) {
        pill.textContent = meta.rotuloVersao || 'Dados de nov/2026';
        pill.classList.toggle('is-example', isExample);
      }
      if (banner) banner.classList.toggle('hidden', !isExample);
      if (foot && val) {
        foot.textContent = `Versão ${meta.versao || '—'} · Campos sem fonte: ${val.camposSemFonte} · ${val.publishable ? 'Base oficial verificada' : 'Publicação bloqueada (exemplo)'}`;
      }
    },

    /* ---------------- Render Coluna Esquerda ---------------- */
    renderLeftColumn() {
      const box = document.getElementById('mn-results-scroll');
      if (!box) return;
      const hasQuery = this.query.trim().length > 0;
      const hasFilt = this.hasActiveFilters();

      if (!hasQuery && !hasFilt) {
        this.renderInitialBrowse(box);
        if (this._showingEmptySearchDetail) {
          this._showingEmptySearchDetail = false;
          this.renderMonograph();
          this.renderSafetyCard();
        }
        return;
      }

      const { substancias, comerciais, elapsedMs } = this.lastResults;
      if (!substancias.length && !comerciais.length) {
        box.innerHTML = `
          <div class="mn-missing-box" style="flex-direction:column;align-items:flex-start;">
            <strong>Nenhum medicamento encontrado para "${esc(this.query)}".</strong>
            <span>Tente outro nome, princípio ativo (DCB) ou consulte diretamente o Bulário Eletrônico da Anvisa.</span>
            <a class="mn-link" href="${esc(global.PrescriptManualData.OFFICIAL_LINKS.bulario)}" target="_blank" rel="noopener">Abrir Bulário da Anvisa →</a>
          </div>
        `;
        // Bug #19 / T08.3: limpa ficha anterior e cartão de segurança (#mn-safety-scroll) na ausência de resultados
        this._showingEmptySearchDetail = true;
        const headEl = document.getElementById('mn-mono-header');
        const scrollEl = document.getElementById('mn-mono-scroll');
        const safetyEl = document.getElementById('mn-safety-scroll');
        if (headEl) headEl.innerHTML = `<h2 class="mn-mono-dcb">Nenhum medicamento encontrado</h2>`;
        if (scrollEl) {
          scrollEl.innerHTML = `
            <div class="mn-missing-box" style="flex-direction:column;align-items:flex-start;gap:6px;">
              <span>Nenhum resultado corresponde à pesquisa <strong>"${esc(this.query)}"</strong>.</span>
              <span>Limpe o campo de busca ou ajuste os filtros para selecionar uma substância.</span>
            </div>
          `;
        }
        if (safetyEl) safetyEl.innerHTML = '';
        return;
      }
      if (this._showingEmptySearchDetail) {
        this._showingEmptySearchDetail = false;
        this.renderMonograph();
        this.renderSafetyCard();
      }

      let html = '';
      if (substancias.length) {
        html += `<div>
          <div class="mn-group-label"><span>Substâncias (${substancias.length})</span><span>${elapsedMs} ms</span></div>
          <div class="mn-result-list">
            ${substancias.map((s) => this.renderSubCardHtml(s)).join('')}
          </div>
        </div>`;
      }
      if (comerciais.length) {
        html += `<div>
          <div class="mn-group-label"><span>Nomes comerciais (${comerciais.length})</span></div>
          <div class="mn-result-list">
            ${comerciais.map((c) => `
              <button type="button" class="mn-result-card ${this.selectedSubId === c.substanciaId ? 'is-selected' : ''}" data-open-sub="${esc(c.substanciaId)}">
                <div class="mn-result-top">
                  <span class="mn-result-name">${highlightTerm(c.nome, this.query)}</span>
                  <span class="mn-badge is-neutral">${esc(c.categoria === 'generico' ? 'Genérico' : c.categoria === 'referencia' ? 'Referência' : 'Similar')}</span>
                </div>
                <span class="mn-result-sub"><strong>${esc(c.nome)}:</strong> nome comercial de ${esc(c.substanciaNome)}</span>
                <span class="mn-result-sub">${esc(c.empresa || 'Empresa não informada')} · Reg. ${esc(c.registroAnvisa || '—')}</span>
              </button>
            `).join('')}
          </div>
        </div>`;
      }

      box.innerHTML = html;
      box.querySelectorAll('[data-open-sub]').forEach((btn) => {
        btn.addEventListener('click', () => this.selectSubstance(btn.dataset.openSub, true));
      });
    },

    renderSubCardHtml(s) {
      const f = s.flags || {};
      const badges = [];
      if (f.rename) badges.push('<span class="mn-badge">RENAME</span>');
      if (f.controladoLista) badges.push(`<span class="mn-badge">Controlado ${esc(f.controladoLista)}</span>`);
      if (f.mpp) badges.push('<span class="mn-badge is-danger">Alta vigilância</span>');
      return `
        <button type="button" class="mn-result-card ${this.selectedSubId === s.id ? 'is-selected' : ''}" data-open-sub="${esc(s.id)}">
          <div class="mn-result-top">
            <span class="mn-result-name">${highlightTerm(s.nomeDCB, this.query)}</span>
            <span class="mn-result-sub">${s.apresentacoesCount || 0} apres.</span>
          </div>
          <span class="mn-result-sub">${esc(s.classeTerapeutica || '')}${s.atc ? ` · ${esc(s.atc)}` : ''}${s.matchReason && s.matchReason !== 'DCB' ? ` · ${esc(s.matchReason)}` : ''}</span>
          ${badges.length ? `<div class="mn-result-badges">${badges.join('')}</div>` : ''}
        </button>
      `;
    },

    renderInitialBrowse(box) {
      const subs = this.dataset?.substancias || [];
      const favSubs = subs.filter((s) => this.isFavoriteSub(s));
      const recentIds = this.getRecents();
      const recentSubs = recentIds.map((id) => subs.find((s) => s.id === id)).filter(Boolean);

      const toCard = (s) => this.renderSubCardHtml({
        id: s.id,
        nomeDCB: s.nomeDCB,
        classeTerapeutica: s.classeTerapeutica,
        atc: s.atc,
        flags: s.flags,
        apresentacoesCount: (this.dataset.medicamentos || []).filter((m) => (m.substanciaId || []).includes(s.id)).reduce((acc, m) => acc + (m.apresentacoes || []).length, 0)
      });

      let html = '';
      html += `<div>
        <div class="mn-group-label"><span>Favoritos (${favSubs.length})</span></div>
        ${favSubs.length
          ? `<div class="mn-result-list">${favSubs.map(toCard).join('')}</div>`
          : `<div class="mn-result-sub" style="padding:4px;">Clique na estrela de uma monografia para fixar aqui.</div>`}
      </div>`;

      if (recentSubs.length) {
        html += `<div>
          <div class="mn-group-label"><span>Vistos recentemente</span></div>
          <div class="mn-result-list">${recentSubs.slice(0, 5).map(toCard).join('')}</div>
        </div>`;
      }

      html += `<div>
        <div class="mn-group-label"><span>Classes terapêuticas (${this.classes.length})</span></div>
        <div class="mn-result-list">
          ${this.classes.map((c) => `
            <button type="button" class="mn-result-card" data-pick-class="${esc(c.nome)}">
              <div class="mn-result-top">
                <span class="mn-result-name" style="font-size:13px;">${esc(c.nome)}</span>
                <span class="mn-badge is-neutral">${c.count}</span>
              </div>
            </button>
          `).join('')}
        </div>
      </div>`;

      html += `<div>
        <div class="mn-group-label"><span>Todas as substâncias (${subs.length})</span></div>
        <div class="mn-result-list">${subs.map(toCard).join('')}</div>
      </div>`;

      box.innerHTML = html;
      box.querySelectorAll('[data-open-sub]').forEach((btn) => {
        btn.addEventListener('click', () => this.selectSubstance(btn.dataset.openSub, true));
      });
      box.querySelectorAll('[data-pick-class]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.filters.classe = btn.dataset.pickClass;
          const sel = document.getElementById('mn-filter-class');
          if (sel) sel.value = this.filters.classe;
          this.filtersOpen = true;
          document.getElementById('mn-filters-panel')?.classList.remove('hidden');
          document.getElementById('mn-btn-filters')?.classList.add('is-active');
          this.triggerSearch(true);
        });
      });
    },

    /* ---------------- Seleção e Render da Monografia (12 Seções) ---------------- */
    selectSubstance(subId, pushHash = false) {
      const sub = (this.dataset?.substancias || []).find((s) => s.id === subId);
      if (!sub) return;
      this.selectedSubId = sub.id;
      this.apFilter = { forma: '', via: '', conc: '' };
      this.interSearch = '';
      this.interSev = '';
      this.pushRecent(sub.id);

      if (pushHash && this.active) {
        const targetHash = `#/medicamentos/${encodeURIComponent(sub.id)}`;
        if (window.location.hash !== targetHash) {
          window.history.pushState({ view: 'manual', subId: sub.id }, `${sub.nomeDCB} · Manual`, targetHash);
        }
      }

      const ws = document.getElementById('manual-workspace');
      if (ws && window.innerWidth <= 1180) {
        ws.setAttribute('data-mobile-tab', 'monograph');
        ws.querySelectorAll('.mn-mobile-tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === 'monograph'));
      }

      this.renderLeftColumn();
      this.renderMonograph();
      this.renderSafetyCard();
    },

    missingSourceHtml(sub) {
      const bularioUrl = `https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(sub.nomeDCB)}`;
      return `
        <div class="mn-missing-box">
          <span>Não informado na fonte consultada. Consulte a bula profissional.</span>
          <a class="mn-link" href="${esc(bularioUrl)}" target="_blank" rel="noopener">Abrir Bulário Anvisa →</a>
        </div>
      `;
    },

    sourceFooterHtml(fieldObj, sectionLabel, sub) {
      const safeSrcUrl = fieldObj && fieldObj.fonte ? safeHttpUrl(fieldObj.fonte.url) : '';
      const srcLinkHtml = fieldObj && fieldObj.fonte
        ? (safeSrcUrl
            ? `<a class="mn-link" href="${esc(safeSrcUrl)}" target="_blank" rel="noopener noreferrer">${esc(fieldObj.fonte.nome)}</a>`
            : `<span>${esc(fieldObj.fonte.nome)}</span>`)
        : '';
      const srcText = fieldObj && fieldObj.fonte
        ? `Fonte: ${srcLinkHtml}, versão ${esc(fieldObj.versao || '—')} de ${esc(fieldObj.data || '—')}`
        : `Sem fonte registrada · <a class="mn-link" href="https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(sub.nomeDCB)}" target="_blank" rel="noopener noreferrer">Bulário Anvisa</a>`;
      return `
        <div class="mn-sec-foot">
          <span>${srcText}</span>
          <button type="button" class="mn-report-link" data-report-sec="${esc(sectionLabel)}">Reportar erro ou desatualização</button>
        </div>
      `;
    },

    renderMonograph() {
      const headEl = document.getElementById('mn-mono-header');
      const scrollEl = document.getElementById('mn-mono-scroll');
      if (!headEl || !scrollEl) return;

      const sub = (this.dataset?.substancias || []).find((s) => s.id === this.selectedSubId);
      if (!sub) {
        headEl.innerHTML = `<h2 class="mn-mono-dcb">Selecione uma substância</h2>`;
        scrollEl.innerHTML = `<div class="mn-missing-box"><span>Pesquise pelo nome da substância (DCB) ou nome comercial na barra superior.</span></div>`;
        return;
      }

      const mono = (this.dataset?.monografias || {})[sub.id] || {};
      const meds = (this.dataset?.medicamentos || []).filter((m) => (m.substanciaId || []).includes(sub.id));
      const unitLists = this.getUnitCustomLists();
      const isUnitMpp = (unitLists.mpp || []).some((x) => norm(x) === norm(sub.nomeDCB));
      const isFav = this.isFavoriteSub(sub);
      const isExample = !!(sub.isExemploFicticio || mono.isExemploFicticio || this.dataset?.meta?.isDevExampleDataset);

      const badges = [];
      if (sub.flags?.rename) badges.push(`<span class="mn-badge">Consta na RENAME${sub.flags.renameComponente ? ` · ${esc(sub.flags.renameComponente)}` : ''}</span>`);
      if (sub.flags?.controladoLista) badges.push(`<span class="mn-badge">Lista ${esc(sub.flags.controladoLista)}</span>`);
      if (sub.flags?.mpp || isUnitMpp) badges.push('<span class="mn-badge is-danger">Alta vigilância (MPP)</span>');
      if (sub.flags?.indiceTerapeuticoEstreito) badges.push('<span class="mn-badge is-danger">Índice terapêutico estreito</span>');

      headEl.innerHTML = `
        <div class="mn-mono-title-row">
          <div>
            <h2 class="mn-mono-dcb">${esc(sub.nomeDCB)}</h2>
            <div class="mn-mono-meta">
              ${esc(sub.classeTerapeutica || 'Classe não informada')}${sub.subclasse ? ` · ${esc(sub.subclasse)}` : ''}
              ${sub.atc ? ` · <strong>ATC ${esc(sub.atc)}</strong> (classificação OMS; DDD não é dose recomendada)` : ''}
            </div>
            ${badges.length ? `<div class="mn-result-badges" style="margin-top:6px;">${badges.join('')}</div>` : ''}
          </div>
          <button type="button" class="mn-star-btn ${isFav ? 'is-fav' : ''}" id="mn-fav-star-btn" title="${isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}" aria-label="Favoritar substância">
            ${isFav ? ICO.starFill : ICO.star}
          </button>
        </div>
        <nav class="mn-toc-bar" id="mn-toc-bar" aria-label="Índice da monografia">
          ${SECTIONS.map((s, idx) => `<button type="button" class="mn-toc-link ${idx === 0 ? 'is-active' : ''}" data-toc-target="${s.id}">${s.num}. ${esc(s.short)}</button>`).join('')}
        </nav>
      `;

      const secTag = isExample ? '<span class="mn-sec-example-tag">EXEMPLO FICTÍCIO — NÃO USAR CLINICAMENTE</span>' : '';
      const wrapSec = (secMeta, innerHtml, fieldObj) => `
        <section class="mn-section" id="${secMeta.id}">
          <div class="mn-sec-head">
            <h3 class="mn-sec-title"><span class="mn-sec-num">${secMeta.num}</span><span>${esc(secMeta.title)}</span></h3>
            ${secTag}
          </div>
          ${innerHtml}
          ${this.sourceFooterHtml(fieldObj, `${secMeta.num}. ${secMeta.title}`, sub)}
        </section>
      `;

      // Seção 1: Visão geral e mecanismo
      const s1Body = `
        ${sub.sinonimos?.length ? `<div class="mn-sec-text" style="font-size:12px;color:var(--ink-65);"><strong>Sinônimos:</strong> ${esc(sub.sinonimos.join(', '))}</div>` : ''}
        ${sub.mecanismoAcao?.texto ? `<p class="mn-sec-text">${esc(sub.mecanismoAcao.texto)}</p>` : this.missingSourceHtml(sub)}
      `;

      // Seção 2: Apresentações e nomes comerciais (tabela filtrável)
      const allPres = [];
      meds.forEach((m) => {
        (m.apresentacoes || []).forEach((ap) => {
          allPres.push({
            nome: m.nome, empresa: m.empresa, categoria: m.categoria, registro: m.registroAnvisa, linkBula: m.linkBula,
            forma: ap.forma, concentracao: ap.concentracao, via: ap.via, embalagem: ap.embalagem, tarja: ap.tarja
          });
        });
      });
      const formasUniq = [...new Set(allPres.map((p) => p.forma).filter(Boolean))];
      const viasUniq = [...new Set(allPres.map((p) => p.via).filter(Boolean))];
      const filteredPres = allPres.filter((p) =>
        (!this.apFilter.forma || p.forma === this.apFilter.forma) &&
        (!this.apFilter.via || p.via === this.apFilter.via) &&
        (!this.apFilter.conc || norm(p.concentracao).includes(norm(this.apFilter.conc)))
      );
      const s2Body = allPres.length ? `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
          <select class="mn-filter-select" id="mn-ap-forma"><option value="">Todas as formas</option>${formasUniq.map((f) => `<option value="${esc(f)}" ${this.apFilter.forma === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
          <select class="mn-filter-select" id="mn-ap-via"><option value="">Todas as vias</option>${viasUniq.map((v) => `<option value="${esc(v)}" ${this.apFilter.via === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          <input type="text" class="mn-input" id="mn-ap-conc" style="height:30px;" placeholder="Filtrar concentração…" value="${esc(this.apFilter.conc)}">
        </div>
        <div class="mn-table-wrap">
          <table class="mn-table">
            <thead><tr><th>Nome comercial</th><th>Categoria</th><th>Forma / Via</th><th>Concentração</th><th>Tarja</th><th>Bula</th></tr></thead>
            <tbody>
              ${filteredPres.map((p) => {
                const safeBula = safeHttpUrl(p.linkBula);
                return `
                <tr>
                  <td><strong>${esc(p.nome)}</strong><div style="font-size:11px;color:var(--ink-55);">${esc(p.empresa)} · Reg. ${esc(p.registro)}</div></td>
                  <td>${esc(p.categoria)}</td>
                  <td>${esc(p.forma)} · ${esc(p.via)}</td>
                  <td>${esc(p.concentracao)}</td>
                  <td>${esc(p.tarja || '—')}</td>
                  <td>${safeBula ? `<a class="mn-link" href="${esc(safeBula)}" target="_blank" rel="noopener noreferrer">Bula →</a>` : '—'}</td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : this.missingSourceHtml(sub);
      const s2Src = meds[0] ? { fonte: meds[0].fonte, versao: this.dataset.meta?.versao || '—', data: meds[0].atualizadoEm || '—' } : null;

      // Seção 3: Indicações
      const s3Body = mono.indicacoes?.texto ? `<p class="mn-sec-text">${esc(mono.indicacoes.texto)}</p>` : this.missingSourceHtml(sub);

      // Seção 4: Posologia
      const posoRows = mono.posologia?.estrutura || [];
      const s4Body = posoRows.length ? `
        <div class="mn-table-wrap">
          <table class="mn-table">
            <thead><tr><th>População</th><th>Via</th><th>Indicação</th><th>Dose (fonte)</th><th>Frequência</th><th>Duração / Obs.</th></tr></thead>
            <tbody>
              ${posoRows.map((r) => `
                <tr>
                  <td>${esc(r.populacao)}</td><td>${esc(r.via)}</td><td>${esc(r.indicacao)}</td>
                  <td><strong>${esc(r.dose)}</strong></td><td>${esc(r.frequencia)}</td>
                  <td>${esc(r.duracao || '—')}${r.observacao ? `<div style="font-size:11px;color:var(--ink-55);">${esc(r.observacao)}</div>` : ''}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : this.missingSourceHtml(sub);

      // Seção 5: Dose máxima diária e janela terapêutica + Verificador de Dose Diária
      const maxRows = mono.doseMaximaDiaria?.estrutura || [];
      const jt = mono.janelaTerapeutica?.estrutura || null;
      const s5Body = `
        ${maxRows.length ? `
          <div class="mn-table-wrap">
            <table class="mn-table">
              <thead><tr><th>População</th><th>Via</th><th>Dose máxima diária (fonte)</th><th>Observação</th></tr></thead>
              <tbody>
                ${maxRows.map((m) => `<tr><td>${esc(m.populacao)}</td><td>${esc(m.via)}</td><td><strong>${esc(m.valor)} ${esc(m.unidade)}</strong></td><td>${esc(m.observacao || '—')}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : this.missingSourceHtml(sub)}
        ${jt ? `
          <div class="mn-safety-item">
            <div class="mn-safety-item-title">Janela terapêutica e monitorização</div>
            <div class="mn-safety-item-text"><strong>Faixa de dose:</strong> ${esc(jt.faixaDose || '—')} · <strong>Nível sérico:</strong> ${esc(jt.faixaNivelSerico || '—')}</div>
            <div class="mn-safety-item-text"><strong>Monitorizar:</strong> ${esc((jt.monitorizacao || []).join(', ') || '—')} · <strong>Alvo:</strong> ${esc(jt.alvo || '—')}</div>
          </div>
        ` : ''}
        ${this.doseCalcEnabled ? `
          <div class="mn-dose-calc">
            <div style="font:600 12px/16px var(--font-ui);color:var(--acc-cyan);">Verificador de dose diária (comparação factual com o limite da fonte)</div>
            ${maxRows.length ? `
              <div class="mn-dose-calc-grid">
                <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">Dose unitária (${esc((maxRows[0].unidade || 'mg/dia').split('/')[0])})</label><input type="number" min="0" step="any" class="mn-input" id="mn-calc-unit" placeholder="Ex: 500"></div>
                <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">Tomadas por dia</label><input type="number" min="0" step="any" class="mn-input" id="mn-calc-freq" placeholder="Ex: 4"></div>
                <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">Referência da fonte</label><select class="mn-filter-select" id="mn-calc-ref" style="height:36px;">${maxRows.map((m, idx) => `<option value="${idx}">${esc(m.populacao)} (${esc(m.via)}) — ${esc(m.valor)} ${esc(m.unidade)}</option>`).join('')}</select></div>
              </div>
              <div class="mn-dose-result" id="mn-calc-output">Informe dose unitária e tomadas/dia para comparar com a dose máxima diária informada na fonte.</div>
            ` : `<div class="mn-result-sub">A fonte consultada não informa dose máxima diária numérica para esta substância; o verificador permanece indisponível.</div>`}
          </div>
        ` : ''}
      `;

      // Seção 6: Segurança
      const adv = mono.efeitosAdversos?.estrutura || [];
      const s6Body = `
        <div><strong style="font-size:12px;color:var(--ink-65);">Contraindicações</strong>${mono.contraindicacoes?.texto ? `<p class="mn-sec-text" style="margin-top:4px;">${esc(mono.contraindicacoes.texto)}</p>` : this.missingSourceHtml(sub)}</div>
        <div><strong style="font-size:12px;color:var(--ink-65);">Precauções e advertências</strong>${mono.precaucoes?.texto ? `<p class="mn-sec-text" style="margin-top:4px;">${esc(mono.precaucoes.texto)}</p>` : this.missingSourceHtml(sub)}</div>
        <div><strong style="font-size:12px;color:var(--ink-65);">Efeitos adversos por frequência</strong>
          ${adv.length ? `<div class="mn-table-wrap" style="margin-top:6px;"><table class="mn-table"><thead><tr><th>Frequência (fonte)</th><th>Descrição</th></tr></thead><tbody>${adv.map((a) => `<tr><td><strong>${esc(a.frequencia)}</strong></td><td>${esc(a.descricao)}</td></tr>`).join('')}</tbody></table></div>` : this.missingSourceHtml(sub)}
        </div>
      `;

      // Seção 7: Interações medicamentosas
      const inters = mono.interacoes?.estrutura || [];
      const sevChip = (g) => {
        const n = norm(g);
        if (n.includes('contra')) return `<span class="mn-sev is-contraindicada">${ICO.octagon}<span>Contraindicada</span></span>`;
        if (n.includes('grave')) return `<span class="mn-sev is-grave">${ICO.alert}<span>Grave</span></span>`;
        if (n.includes('moder')) return `<span class="mn-sev is-moderada">${ICO.info}<span>Moderada</span></span>`;
        return `<span class="mn-sev is-leve">${ICO.check}<span>Leve</span></span>`;
      };
      const filteredInters = inters.filter((it) =>
        (!this.interSev || norm(it.gravidade).includes(this.interSev)) &&
        (!this.interSearch || norm(`${it.com} ${it.mecanismo} ${it.conduta}`).includes(norm(this.interSearch)))
      );
      const s7Body = inters.length ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <input type="text" class="mn-input" id="mn-inter-search" style="flex:1;min-width:180px;height:32px;" placeholder="Buscar interação por fármaco…" value="${esc(this.interSearch)}">
          <div class="mn-filter-row">
            ${['', 'contra', 'grave', 'moder', 'leve'].map((k, i) => `<button type="button" class="mn-chip ${this.interSev === k ? 'is-active' : ''}" data-inter-sev="${k}">${['Todas', 'Contraindicada', 'Grave', 'Moderada', 'Leve'][i]}</button>`).join('')}
          </div>
        </div>
        <div class="mn-table-wrap">
          <table class="mn-table">
            <thead><tr><th>Gravidade</th><th>Interage com</th><th>Mecanismo</th><th>Conduta (fonte)</th></tr></thead>
            <tbody>
              ${filteredInters.length ? filteredInters.map((it) => `<tr><td>${sevChip(it.gravidade)}</td><td><strong>${esc(it.com)}</strong></td><td>${esc(it.mecanismo)}</td><td>${esc(it.conduta)}</td></tr>`).join('') : `<tr><td colspan="4" style="color:var(--ink-55);">Nenhuma interação corresponde ao filtro.</td></tr>`}
            </tbody>
          </table>
        </div>
      ` : `<div class="mn-missing-box"><span>Sem dados de interação na fonte consultada. Consulte a bula profissional.</span><a class="mn-link" href="https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(sub.nomeDCB)}" target="_blank" rel="noopener">Abrir Bulário →</a></div>`;

      // Seção 8: Populações especiais
      const popPairs = [
        ['Gestação', mono.gestacao], ['Lactação', mono.lactacao],
        ['Idosos', mono.idosos], ['Pediatria', mono.pediatria],
        ['Ajuste renal', mono.ajusteRenal], ['Ajuste hepático', mono.ajusteHepatico]
      ];
      const s8Body = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
        ${popPairs.map(([lbl, obj]) => `
          <div class="mn-safety-item">
            <div class="mn-safety-item-title">${esc(lbl)}</div>
            <div class="mn-safety-item-text">${obj?.texto ? esc(obj.texto) : 'Não informado na fonte consultada. Consulte a bula profissional.'}</div>
            ${obj?.fonte ? `<div class="mn-safety-item-src">${esc(obj.fonte.nome)} (${esc(obj.data)})</div>` : ''}
          </div>
        `).join('')}
      </div>`;

      // Seção 9: Administração e cuidados
      const adm = mono.administracao?.estrutura || null;
      const s9Body = adm ? `
        <div class="mn-table-wrap"><table class="mn-table"><tbody>
          <tr><td><strong>Diluição</strong></td><td>${esc(adm.diluicao || 'Não informado na fonte')}</td></tr>
          <tr><td><strong>Velocidade de infusão</strong></td><td>${esc(adm.velocidade || 'Não informado na fonte')}</td></tr>
          <tr><td><strong>Compatibilidade</strong></td><td>${esc(adm.compatibilidade || 'Não informado na fonte')}</td></tr>
        </tbody></table></div>
      ` : this.missingSourceHtml(sub);

      // Seção 10 & 11
      const s10Body = mono.superdosagem?.texto ? `<p class="mn-sec-text">${esc(mono.superdosagem.texto)}</p>` : this.missingSourceHtml(sub);
      const s11Body = mono.armazenamento?.texto ? `<p class="mn-sec-text">${esc(mono.armazenamento.texto)}</p>` : this.missingSourceHtml(sub);

      // Seção 12: Fontes e histórico
      const fontesList = this.dataset?.meta?.fontesOficiais || [];
      const s12Body = `
        <div class="mn-sec-text" style="font-size:12px;">
          <strong>Versão do conjunto de dados:</strong> ${esc(this.dataset?.meta?.versao || '—')} · Atualizado em ${esc(this.dataset?.meta?.atualizadoEm || '—')}
        </div>
        <div class="mn-table-wrap">
          <table class="mn-table">
            <thead><tr><th>Fonte oficial</th><th>Data de consulta/publicação</th><th>Acesso</th></tr></thead>
            <tbody>
              ${fontesList.map((f) => {
                const safeFonte = safeHttpUrl(f.url);
                return `<tr><td>${esc(f.nome)}</td><td>${esc(f.data)}</td><td>${safeFonte ? `<a class="mn-link" href="${esc(safeFonte)}" target="_blank" rel="noopener noreferrer">Abrir fonte →</a>` : '—'}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      scrollEl.innerHTML = [
        wrapSec(SECTIONS[0], s1Body, sub.mecanismoAcao),
        wrapSec(SECTIONS[1], s2Body, s2Src),
        wrapSec(SECTIONS[2], s3Body, mono.indicacoes),
        wrapSec(SECTIONS[3], s4Body, mono.posologia),
        wrapSec(SECTIONS[4], s5Body, mono.doseMaximaDiaria || mono.janelaTerapeutica),
        wrapSec(SECTIONS[5], s6Body, mono.contraindicacoes || mono.precaucoes || mono.efeitosAdversos),
        wrapSec(SECTIONS[6], s7Body, mono.interacoes),
        wrapSec(SECTIONS[7], s8Body, mono.ajusteRenal || mono.gestacao),
        wrapSec(SECTIONS[8], s9Body, mono.administracao),
        wrapSec(SECTIONS[9], s10Body, mono.superdosagem),
        wrapSec(SECTIONS[10], s11Body, mono.armazenamento),
        wrapSec(SECTIONS[11], s12Body, { fonte: { nome: 'Registro de proveniência do conjunto de dados', url: global.PrescriptManualData.OFFICIAL_LINKS.bulario }, versao: this.dataset.meta?.versao, data: this.dataset.meta?.atualizadoEm })
      ].join('');

      // Eventos internos da monografia
      headEl.querySelector('#mn-fav-star-btn')?.addEventListener('click', () => this.toggleFavoriteSub(sub));
      headEl.querySelectorAll('[data-toc-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = scrollEl.querySelector(`#${btn.dataset.tocTarget}`);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      scrollEl.querySelector('#mn-ap-forma')?.addEventListener('change', (e) => { this.apFilter.forma = e.target.value; this.renderMonograph(); });
      scrollEl.querySelector('#mn-ap-via')?.addEventListener('change', (e) => { this.apFilter.via = e.target.value; this.renderMonograph(); });
      scrollEl.querySelector('#mn-ap-conc')?.addEventListener('input', (e) => { this.apFilter.conc = e.target.value; this.renderMonograph(); });

      scrollEl.querySelector('#mn-inter-search')?.addEventListener('input', (e) => { this.interSearch = e.target.value; this.renderMonograph(); });
      scrollEl.querySelectorAll('[data-inter-sev]').forEach((b) => {
        b.addEventListener('click', () => { this.interSev = b.dataset.interSev; this.renderMonograph(); });
      });

      scrollEl.querySelectorAll('[data-report-sec]').forEach((b) => {
        b.addEventListener('click', () => this.openReportModal(`${sub.nomeDCB} — ${b.dataset.reportSec}`));
      });

      // Verificador factual de dose diária
      const uIn = scrollEl.querySelector('#mn-calc-unit');
      const fIn = scrollEl.querySelector('#mn-calc-freq');
      const rSel = scrollEl.querySelector('#mn-calc-ref');
      const out = scrollEl.querySelector('#mn-calc-output');
      if (uIn && fIn && rSel && out && maxRows.length) {
        const recalc = () => {
          const unitVal = parseFloat(uIn.value);
          const freqVal = parseFloat(fIn.value);
          const ref = maxRows[parseInt(rSel.value, 10) || 0];
          if (!unitVal || !freqVal || unitVal <= 0 || freqVal <= 0) {
            out.className = 'mn-dose-result';
            out.textContent = 'Informe dose unitária e tomadas/dia para comparar com a dose máxima diária informada na fonte.';
            return;
          }
          const total = Math.round(unitVal * freqVal * 100) / 100;
          const exceeded = total > ref.valor;
          out.className = `mn-dose-result ${exceeded ? 'is-exceeded' : ''}`;
          out.textContent = `Total informado: ${total} ${ref.unidade} · Limite da fonte (${ref.populacao}, ${ref.via}): ${ref.valor} ${ref.unidade} (${exceeded ? 'ACIMA do limite informado na fonte' : 'dentro do limite informado na fonte'}). Fonte: ${mono.doseMaximaDiaria?.fonte?.nome || 'Bula profissional'}.`;
        };
        uIn.addEventListener('input', recalc);
        fIn.addEventListener('input', recalc);
        rSel.addEventListener('change', recalc);
      }

      this.setupScrollSpy(scrollEl, headEl);
    },

    setupScrollSpy(scrollEl, headEl) {
      if (this.scrollSpyObserver) this.scrollSpyObserver.disconnect();
      if (typeof IntersectionObserver === 'undefined') return;
      const tocBtns = [...headEl.querySelectorAll('[data-toc-target]')];
      this.scrollSpyObserver = new IntersectionObserver((entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (!vis.length) return;
        const activeId = vis[0].target.id;
        tocBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.tocTarget === activeId));
      }, { root: scrollEl, rootMargin: '-10% 0px -70% 0px', threshold: 0.05 });
      scrollEl.querySelectorAll('.mn-section').forEach((sec) => this.scrollSpyObserver.observe(sec));
    },

    /* ---------------- Render Coluna Direita: Cartão de Segurança ---------------- */
    renderSafetyCard() {
      const box = document.getElementById('mn-safety-scroll');
      if (!box) return;
      const sub = (this.dataset?.substancias || []).find((s) => s.id === this.selectedSubId);
      if (!sub) { box.innerHTML = ''; return; }
      const mono = (this.dataset?.monografias || {})[sub.id] || {};
      const f = sub.flags || {};
      const unitLists = this.getUnitCustomLists();
      const subBaseNorm = stripSaltPrefix(sub.nomeDCB);
      const isUnitMpp = (unitLists.mpp || []).some((x) => {
        const xn = stripSaltPrefix(x);
        return xn === norm(sub.nomeDCB) || (subBaseNorm && xn === subBaseNorm);
      });
      const unitLasa = (unitLists.lasa || []).filter((x) => {
        const xn = norm(x);
        return xn.includes(norm(sub.nomeDCB)) || (subBaseNorm.length >= 4 && xn.includes(subBaseNorm));
      });
      const allLasa = [...(f.lasa || []), ...unitLasa.map((t) => ({ termo: t, alerta: 'Lista personalizada da unidade', fonte: { nome: 'Lista interna da unidade', data: 'local' } }))];
      const maxRows = mono.doseMaximaDiaria?.estrutura || [];
      const jt = mono.janelaTerapeutica?.estrutura || null;

      const cards = [
        {
          alert: !!(f.mpp || isUnitMpp),
          icon: ICO.alert,
          title: 'Medicamento potencialmente perigoso',
          text: (f.mpp || isUnitMpp) ? `Sim — Alta vigilância${isUnitMpp ? ' (incluído pela unidade)' : ''}. Dupla checagem recomendada conforme protocolo.` : 'Não listado como MPP na fonte consultada.',
          src: f.mppFonte ? `${f.mppFonte.nome} (${f.mppFonte.data})` : 'ISMP Brasil / Lista da unidade'
        },
        {
          alert: !!f.indiceTerapeuticoEstreito,
          icon: ICO.shield,
          title: 'Índice terapêutico estreito',
          text: f.indiceTerapeuticoEstreito ? `Sim${jt?.monitorizacao?.length ? ` — Monitorizar: ${jt.monitorizacao.join(', ')}` : ' — Consultar parâmetros de monitorização na bula.'}` : 'Não sinalizado na fonte consultada.',
          src: mono.janelaTerapeutica?.fonte?.nome || 'Bula profissional (Anvisa)'
        },
        {
          alert: !!f.controladoLista,
          icon: ICO.info,
          title: 'Controle especial e tipo de receita',
          text: f.controladoLista ? `Lista ${f.controladoLista} · ${f.tipoReceita || 'Consultar receita exigida na Portaria 344/98.'}` : (f.tipoReceita || 'Sem enquadramento na Portaria 344/98 na fonte consultada.'),
          src: f.controladoFonte ? `${f.controladoFonte.nome} (${f.controladoFonte.data})` : 'Portaria SVS/MS 344/98 (Anvisa)'
        },
        {
          alert: allLasa.length > 0,
          icon: ICO.alert,
          title: 'Nomes semelhantes (LASA)',
          text: allLasa.length ? allLasa.map((l) => `${l.termo} — ${l.alerta}`).join(' · ') : 'Sem pares LASA registrados na fonte consultada.',
          src: allLasa[0]?.fonte?.nome || 'ISMP Brasil — LASA'
        },
        {
          alert: false,
          icon: ICO.check,
          title: 'Dose máxima diária',
          text: maxRows.length ? maxRows.map((m) => `${m.populacao} (${m.via}): ${m.valor} ${m.unidade}`).join(' · ') : 'Não informado na fonte consultada. Consulte a bula profissional.',
          src: mono.doseMaximaDiaria?.fonte?.nome || 'Bulário Eletrônico da Anvisa'
        },
        {
          alert: false,
          icon: ICO.info,
          title: 'Gestação e lactação',
          text: [mono.gestacao?.texto ? `Gestação: ${mono.gestacao.texto}` : 'Gestação: não informado na fonte.', mono.lactacao?.texto ? `Lactação: ${mono.lactacao.texto}` : 'Lactação: não informado na fonte.'].join(' '),
          src: mono.gestacao?.fonte?.nome || mono.lactacao?.fonte?.nome || 'Bula profissional (Anvisa)'
        },
        {
          alert: false,
          icon: ICO.info,
          title: 'Ajuste renal',
          text: mono.ajusteRenal?.texto || 'Não informado na fonte consultada. Consulte a bula profissional.',
          src: mono.ajusteRenal?.fonte?.nome || 'Bula profissional (Anvisa)'
        }
      ];

      box.innerHTML = cards.map((c) => `
        <div class="mn-safety-item ${c.alert ? 'is-alert' : ''}">
          <div class="mn-safety-item-title">${c.icon}<span>${esc(c.title)}</span></div>
          <div class="mn-safety-item-text">${esc(c.text)}</div>
          <div class="mn-safety-item-src">Fonte: ${esc(c.src)}</div>
        </div>
      `).join('');
    },

    /* ---------------- Modais (Comparar, Reportar Erro, Lista Unidade, Importar JSON) ---------------- */
    openModal(title, bodyHtml) {
      document.getElementById('mn-modal-title').textContent = title;
      document.getElementById('mn-modal-body').innerHTML = bodyHtml;
      document.getElementById('mn-modal-backdrop').classList.add('is-open');
    },
    closeModal() {
      document.getElementById('mn-modal-backdrop')?.classList.remove('is-open');
    },

    openCompareModal() {
      const subs = this.dataset?.substancias || [];
      const opts = subs.map((s) => `<option value="${esc(s.id)}">${esc(s.nomeDCB)}</option>`).join('');
      const aId = this.selectedSubId || subs[0]?.id || '';
      const bId = subs.find((s) => s.id !== aId)?.id || aId;

      this.openModal('Comparar substâncias', `
        <div class="mn-compare-grid">
          <select class="mn-filter-select" id="mn-cmp-a">${opts}</select>
          <select class="mn-filter-select" id="mn-cmp-b">${opts}</select>
        </div>
        <div id="mn-cmp-out"></div>
      `);
      const selA = document.getElementById('mn-cmp-a');
      const selB = document.getElementById('mn-cmp-b');
      selA.value = aId;
      selB.value = bId;

      const renderCmp = () => {
        const sA = subs.find((s) => s.id === selA.value);
        const sB = subs.find((s) => s.id === selB.value);
        const mA = (this.dataset.monografias || {})[sA?.id] || {};
        const mB = (this.dataset.monografias || {})[sB?.id] || {};
        const rows = [
          ['Classe / ATC', `${sA?.classeTerapeutica || '—'} (${sA?.atc || '—'})`, `${sB?.classeTerapeutica || '—'} (${sB?.atc || '—'})`],
          ['RENAME', sA?.flags?.rename ? 'Sim' : 'Não', sB?.flags?.rename ? 'Sim' : 'Não'],
          ['Controle especial', sA?.flags?.controladoLista || 'Não listado', sB?.flags?.controladoLista || 'Não listado'],
          ['Alta vigilância (MPP)', sA?.flags?.mpp ? 'Sim' : 'Não', sB?.flags?.mpp ? 'Sim' : 'Não'],
          ['Dose máxima diária', mA.doseMaximaDiaria?.estrutura?.map((x) => `${x.valor} ${x.unidade}`).join(', ') || 'Não informado na fonte', mB.doseMaximaDiaria?.estrutura?.map((x) => `${x.valor} ${x.unidade}`).join(', ') || 'Não informado na fonte'],
          ['Ajuste renal', mA.ajusteRenal?.texto || 'Não informado na fonte', mB.ajusteRenal?.texto || 'Não informado na fonte']
        ];
        document.getElementById('mn-cmp-out').innerHTML = `
          <div class="mn-table-wrap"><table class="mn-table">
            <thead><tr><th>Critério</th><th>${esc(sA?.nomeDCB || '')}</th><th>${esc(sB?.nomeDCB || '')}</th></tr></thead>
            <tbody>${rows.map((r) => `<tr><td><strong>${esc(r[0])}</strong></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody>
          </table></div>
        `;
      };
      selA.addEventListener('change', renderCmp);
      selB.addEventListener('change', renderCmp);
      renderCmp();
    },

    openReportModal(sectionCtx) {
      this.openModal('Reportar erro ou desatualização', `
        <p class="mn-sec-text" style="font-size:12px;color:var(--ink-65);">
          Envie um relato técnico sobre o conteúdo do manual. <strong>Nunca informe nomes, CPF, CNS ou qualquer dado de pacientes.</strong>
        </p>
        <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">Seção</label><input type="text" class="mn-input" id="mn-rep-sec" value="${esc(sectionCtx)}"></div>
        <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">Descrição técnica do ajuste ou link da bula atualizada</label><textarea class="mn-input" id="mn-rep-desc" style="height:96px;padding:10px;resize:vertical;" placeholder="Descreva o trecho desatualizado ou incorreto…"></textarea></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="mn-btn" id="mn-rep-cancel">Cancelar</button>
          <button type="button" class="mn-btn is-active" id="mn-rep-send">Registrar relato local</button>
        </div>
      `);
      document.getElementById('mn-rep-cancel').addEventListener('click', () => this.closeModal());
      document.getElementById('mn-rep-send').addEventListener('click', () => {
        const desc = (document.getElementById('mn-rep-desc')?.value || '').trim();
        if (!desc) return;
        let list = [];
        try { list = JSON.parse(localStorage.getItem(REPORTS_KEY) || '[]'); } catch (e) {}
        list.unshift({ secao: document.getElementById('mn-rep-sec')?.value || sectionCtx, descricao: desc, data: new Date().toISOString() });
        try { localStorage.setItem(REPORTS_KEY, JSON.stringify(list.slice(0, 50))); } catch (e) {}
        this.closeModal();
        if (global.App && typeof App.showNotification === 'function') {
          App.showNotification('Relato registrado localmente para revisão farmacêutica (sem dados de paciente).', 'success');
        }
      });
    },

    openUnitListsModal() {
      const lists = this.getUnitCustomLists();
      this.openModal('Lista da unidade (MPP e LASA — Administrador)', `
        <p class="mn-sec-text" style="font-size:12px;color:var(--ink-65);">
          Permite que a unidade acrescente substâncias à lista local de Medicamentos Potencialmente Perigosos (MPP) e pares LASA (uma entrada por linha).
        </p>
        <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">MPP adicionais da unidade (um nome DCB por linha)</label><textarea class="mn-input" id="mn-unit-mpp" style="height:80px;padding:8px;">${esc((lists.mpp || []).join('\n'))}</textarea></div>
        <div><label style="font-size:11px;color:var(--ink-55);display:block;margin-bottom:4px;">Pares LASA adicionais (ex.: DOPAmina × DOBUtamina)</label><textarea class="mn-input" id="mn-unit-lasa" style="height:80px;padding:8px;">${esc((lists.lasa || []).join('\n'))}</textarea></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="mn-btn" id="mn-unit-cancel">Cancelar</button>
          <button type="button" class="mn-btn is-active" id="mn-unit-save">Salvar lista da unidade</button>
        </div>
      `);
      document.getElementById('mn-unit-cancel').addEventListener('click', () => this.closeModal());
      document.getElementById('mn-unit-save').addEventListener('click', () => {
        const mpp = (document.getElementById('mn-unit-mpp')?.value || '').split('\n').map((s) => s.trim()).filter(Boolean);
        const lasa = (document.getElementById('mn-unit-lasa')?.value || '').split('\n').map((s) => s.trim()).filter(Boolean);
        this.saveUnitCustomLists({ mpp, lasa });
        this.closeModal();
        this.renderMonograph();
        this.renderSafetyCard();
      });
    },

    async handleImportJsonFile(ev) {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const validation = global.PrescriptManualData.ManualDatasetValidator.validate(parsed);
        if (!validation.valid || !validation.publishable || !Array.isArray(parsed.substancias) || parsed.substancias.length === 0) {
          this.openModal('Importação rejeitada — Proveniência ou estrutura inválida', `
            <p class="mn-sec-text">A base foi rejeitada pelo gate de segurança clínica (campos sem fonte: <strong>${validation.camposSemFonte}</strong> · exemplos fictícios: <strong>${validation.exemplosFicticios || 0}</strong>).</p>
            <div class="mn-missing-box" style="flex-direction:column;align-items:flex-start;">${(validation.issues || ['Base vazia ou marcada como exemplo fictício.']).slice(0, 8).map((i) => `<div>• ${esc(i)}</div>`).join('')}</div>
          `);
          return;
        }
        this.dataset = parsed;
        await ManualIDB.set('dataset_v1', parsed);
        this.initWorker();
        this.selectedSubId = parsed.substancias[0]?.id || null;
        this.renderHeaderMeta();
        this.triggerSearch(true);
        this.renderMonograph();
        this.renderSafetyCard();
        if (global.App && typeof App.showNotification === 'function') {
          App.showNotification(`Base importada (${parsed.substancias.length} substâncias · campos sem fonte: 0).`, 'success');
        }
      } catch (err) {
        if (global.App && typeof App.showNotification === 'function') {
          App.showNotification('Arquivo JSON inválido para o Manual de Medicamentos.', 'error');
        }
      }
    },

    printMonograph() {
      document.body.classList.add('manual-printing-monograph');
      const cleanup = () => {
        document.body.classList.remove('manual-printing-monograph');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
      setTimeout(cleanup, 1200);
    },

    /* ---------------- Abas Unificadas de Medicamentos (Guia · Minhas medicações · Guia de horários) ---------------- */
    activeMedsTab: 'guia',

    renderVisualGuidePanel() {
      const host = document.getElementById('meds-panel-horarios');
      if (!host) return;
      const vg = global.PrescriptVisualGuide;
      const st = vg && typeof vg.getMenuState === 'function'
        ? vg.getMenuState()
        : {
            outside: false,
            ready: false,
            attached: false,
            quick: false,
            needsTime: false,
            patient: '',
            itemCount: 0,
            unit: 'CAPS III',
            info: 'Preencha o nome do paciente e inclua os medicamentos na prescrição para gerar o guia em duas vias.'
          };

      const subtitle = st.ready
        ? `${esc(st.patient)} · ${st.itemCount} ${st.itemCount === 1 ? 'medicamento' : 'medicamentos'}`
        : esc(st.unit || 'Receita atual');

      host.innerHTML = `
        <div class="meds-vsg-shell">
          <div class="meds-vsg-card">
            <div class="meds-vsg-head">
              <div class="meds-vsg-icon">${ICO.pill}</div>
              <div>
                <h2 class="meds-vsg-title">Guia visual de horários (2 vias)</h2>
                <div class="meds-vsg-sub">${subtitle}</div>
              </div>
              <span class="meds-vsg-status ${st.attached ? 'is-on' : ''}">${st.attached ? 'Anexado à receita' : (st.ready ? 'Pronto para gerar' : 'Aguardando receita')}</span>
            </div>
            <p class="meds-vsg-desc">${esc(st.info)}</p>
            <div class="meds-vsg-actions">
              ${!st.ready
                ? `<button type="button" class="meds-vsg-btn is-primary" data-vsg-action="prescribe">Ir para prescrição</button>`
                : (st.attached
                    ? `<button type="button" class="meds-vsg-btn is-primary" data-vsg-action="view">Ver guia anexado</button>`
                    : `<button type="button" class="meds-vsg-btn is-primary" data-vsg-action="add">Adicionar guia em duas vias</button>`)}
              ${st.attached && st.needsTime ? `<button type="button" class="meds-vsg-btn" data-vsg-action="times">Definir horários</button>` : ''}
              ${!st.outside ? `<button type="button" class="meds-vsg-btn" data-vsg-action="edit">Configurar guia personalizado</button>` : ''}
              ${st.attached ? `<button type="button" class="meds-vsg-btn" data-vsg-action="whatsapp">Copiar resumo</button>` : ''}
              ${st.attached ? `<button type="button" class="meds-vsg-btn" data-vsg-action="print">Imprimir somente guia</button>` : ''}
              ${st.attached && !st.outside ? `<button type="button" class="meds-vsg-btn is-danger" data-vsg-action="remove">Remover guia da receita</button>` : ''}
            </div>
          </div>
        </div>
      `;

      host.querySelectorAll('[data-vsg-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.vsgAction;
          if (!vg || typeof vg.runMenuAction !== 'function') return;
          if (action === 'prescribe' || action === 'add' || action === 'view') {
            this.close();
          }
          vg.runMenuAction(action);
          if (action === 'remove') {
            this.renderVisualGuidePanel();
          }
        });
      });
    },

    setActiveTab(tabKey, opts = {}) {
      const normalized = (tabKey === 'minhas' || tabKey === 'horarios' || tabKey === 'guia') ? tabKey : 'guia';
      this.activeMedsTab = normalized;
      const ws = document.getElementById('manual-workspace');
      if (!ws) return;
      ws.setAttribute('data-meds-tab', normalized);

      ws.querySelectorAll('#meds-hub-tabs [data-meds-tab]').forEach((btn) => {
        const isAct = btn.dataset.medsTab === normalized;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-selected', String(isAct));
      });

      const isGuia = normalized === 'guia';
      const panelGuia = document.getElementById('meds-panel-guia');
      const panelMinhas = document.getElementById('meds-panel-minhas');
      const panelHorarios = document.getElementById('meds-panel-horarios');
      const searchWrap = document.getElementById('mn-header-search-wrap');
      const actionsWrap = document.getElementById('mn-header-actions-wrap');
      const mobileTabs = document.getElementById('mn-mobile-tabs-bar');
      const footerBar = document.getElementById('mn-footer-bar');
      const exampleBanner = document.getElementById('mn-example-banner');

      if (panelGuia) panelGuia.classList.toggle('hidden', !isGuia);
      if (panelMinhas) panelMinhas.classList.toggle('hidden', normalized !== 'minhas');
      if (panelHorarios) panelHorarios.classList.toggle('hidden', normalized !== 'horarios');
      if (searchWrap) searchWrap.classList.toggle('hidden', !isGuia);
      if (actionsWrap) actionsWrap.classList.toggle('hidden', !isGuia);
      if (mobileTabs) mobileTabs.classList.toggle('hidden', !isGuia);
      if (footerBar) footerBar.classList.toggle('hidden', !isGuia);
      if (exampleBanner) {
        if (!isGuia) exampleBanner.classList.add('hidden');
        else this.renderHeaderMeta();
      }

      if (normalized === 'minhas') {
        if (panelMinhas && global.PrescriptCustomMeds && typeof global.PrescriptCustomMeds.embedInHost === 'function') {
          global.PrescriptCustomMeds.embedInHost(panelMinhas, opts.customMedsOptions || {});
        }
      } else {
        if (global.PrescriptCustomMeds && global.PrescriptCustomMeds._embeddedHost) {
          global.PrescriptCustomMeds.unembedFromHost();
        }
      }

      if (normalized === 'horarios') {
        this.renderVisualGuidePanel();
      }

      if (opts.pushHistory && this.active) {
        let nextHash = '#/medicamentos';
        if (normalized === 'minhas') nextHash = '#/medicamentos/minhas';
        else if (normalized === 'horarios') nextHash = '#/medicamentos/horarios';
        else if (this.selectedSubId) nextHash = `#/medicamentos/${encodeURIComponent(this.selectedSubId)}`;
        if (window.location.hash !== nextHash) {
          window.history.pushState({ view: 'manual', tab: normalized, subId: this.selectedSubId }, 'Medicamentos · Prescript', nextHash);
        }
      }
    },

    /* ---------------- Abertura, Fechamento e Roteamento SPA ---------------- */
    async open(options = {}) {
      const t0 = performance.now();
      await this.ensureLoaded();
      this.mountDOM();

      // Fecha módulos concorrentes sincronamente
      if (global.LmeStudio?.isActive?.()) global.LmeStudio.exitMode({ silent: true });
      if (global.PrescriptInternamento?.isActive?.()) global.PrescriptInternamento.exitMode(true);
      if (global.PrescriptAgenda && PrescriptAgenda.ui && typeof PrescriptAgenda.ui.close === 'function') {
        PrescriptAgenda.ui.close();
      }
      if (global.PrescriptRT && typeof PrescriptRT.close === 'function') {
        PrescriptRT.close();
      }
      if (global.ProntuarioPanel?.close) {
        global.ProntuarioPanel.close();
      }

      this.active = true;
      document.body.classList.add('manual-mode-active');

      if (global.PrescriptSidebar?.setActiveItem) {
        global.PrescriptSidebar.setActiveItem('nav-item-meds');
      } else {
        document.querySelectorAll('#prescript-nav-sidebar .sidebar-nav-item').forEach((el) => el.classList.remove('active'));
        document.getElementById('nav-item-meds')?.classList.add('active');
      }

      const desiredTab = options.tab || (options.subId ? 'guia' : 'guia');
      this.renderHeaderMeta();
      const targetSubId = options.subId || this.selectedSubId || this.dataset?.substancias?.[0]?.id;
      if (targetSubId) this.selectSubstance(targetSubId, false);
      this.triggerSearch(true);

      this.setActiveTab(desiredTab, {
        pushHistory: !options.skipHistory,
        customMedsOptions: options.customMedsOptions || {}
      });

      this.lastOpenMs = Math.round((performance.now() - t0) * 10) / 10;
    },

    close() {
      if (!this.active) return;
      this.active = false;
      this.closeModal();
      if (global.PrescriptCustomMeds && global.PrescriptCustomMeds._embeddedHost) {
        global.PrescriptCustomMeds.unembedFromHost();
      }
      document.body.classList.remove('manual-mode-active');
      document.getElementById('nav-item-meds')?.classList.remove('active');
    },

    bindNavigationAndShortcuts() {
      // Substitui handler inativo de #nav-item-meds ("Medicamentos")
      const navMeds = document.getElementById('nav-item-meds');
      if (navMeds && !navMeds.__medsBound) {
        navMeds.__medsBound = true;
        navMeds.removeAttribute('onclick');
        navMeds.addEventListener('click', (e) => {
          e.preventDefault();
          this.open({ tab: 'guia' });
        });
      }

      // Garante fechamento limpo ao clicar nas demais abas da barra lateral
      ['nav-item-prescription', 'nav-item-patients', 'nav-item-agenda', 'nav-item-rt', 'nav-item-renewals', 'nav-item-lme', 'nav-item-internamento'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('click', () => {
            if (this.active) {
              this.close();
              if (id === 'nav-item-prescription' && /^#\/(medicamentos|minhas-medicacoes|guia)/i.test(window.location.hash)) {
                window.history.pushState(null, '', '#/');
              }
            }
          }, true);
        }
      });

      // Voltar / Avançar e redirecionamento de rotas antigas para as abas unificadas de Medicamentos
      const syncFromHash = () => {
        const h = window.location.hash || '';
        if (h === '#/minhas-medicacoes' || h === '#/medicamentos/minhas') {
          this.open({ tab: 'minhas', skipHistory: true });
          return;
        }
        if (h === '#/guia-medicamentos' || h === '#/guia' || h === '#/medicamentos/horarios') {
          this.open({ tab: 'horarios', skipHistory: true });
          return;
        }
        if (h.startsWith('#/medicamentos')) {
          const parts = h.split('/');
          const seg = parts[2] ? decodeURIComponent(parts[2]) : null;
          if (seg === 'base' || seg === 'guia') {
            this.open({ tab: 'guia', skipHistory: true });
          } else {
            this.open({ tab: 'guia', subId: seg, skipHistory: true });
          }
        } else if (this.active) {
          this.close();
          if (h === '#/agenda' && global.PrescriptAgenda?.ui) PrescriptAgenda.ui.open();
          else if (h === '#/renovacoes' && global.PrescriptRT) PrescriptRT.open({ onlyRenewal: true, skipHistory: true });
          else if (h.startsWith('#/residencia') && global.PrescriptRT) PrescriptRT.open({ onlyRenewal: false, skipHistory: true });
          else if (h.includes('prontuario') && global.ProntuarioPanel) ProntuarioPanel.open();
          else if (global.App && typeof App.focusPrescription === 'function') App.focusPrescription();
        }
      };
      window.addEventListener('popstate', syncFromHash);
      window.addEventListener('hashchange', syncFromHash);

      // Atalhos dentro do Manual: "/" e "Ctrl+K" (sem interferir fora do Manual ou na aba Minhas medicações)
      document.addEventListener('keydown', (e) => {
        if (!this.active || this.activeMedsTab !== 'guia') return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          e.stopImmediatePropagation();
          document.getElementById('manual-search-input')?.focus();
          return;
        }
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const tag = (document.activeElement?.tagName || '').toUpperCase();
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
            e.preventDefault();
            document.getElementById('manual-search-input')?.focus();
          }
          return;
        }
        if (e.key === 'Escape') {
          this.closeModal();
        }
      }, true);

      if (/^#\/(medicamentos|minhas-medicacoes|guia)/i.test(window.location.hash || '')) {
        setTimeout(() => syncFromHash(), 350);
      }
    }
  };

  function boot() {
    PrescriptManual.bindNavigationAndShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  global.PrescriptManual = PrescriptManual;
})(window);
