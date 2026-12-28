/**
 * ============================================================================
 * PRESCRIPT — AUTOCOMPLETE DE MEDICAMENTOS (LIQUID GLASS PORTAL COMBOBOX)
 * - Ancorado 0px esq/dir ao campo #med-search-field, 8px abaixo (flip se <200px)
 * - Scrim sutil sem blur, borda de luz 1px, 52px por linha, SVG por forma
 * - Sentence case + concentração tabular + destaque <mark> + badges reais
 * - Teclado completo (↑ ↓, Home/End, PageUp/Down, Enter, Esc, Tab, *) + ARIA
 * - Chip selecionado no campo + foco automático em "Manhã" + "Adicionar" ativo
 * ============================================================================
 */

(function (global) {
  'use strict';

  /* ---------------- AJUSTES (CONSTANTES NO TOPO) ---------------- */
  const MAX_RESULTADOS = 50;
  const ALTURA_LINHA = 52;
  const ALTURA_MAX_POPOVER = 420;
  const DEBOUNCE_BUSCA_MS = 100;
  const MODO_CHIPS = false;
  const SLIDE_ATIVO = true;
  const MOSTRAR_BADGES = true;
  const MOSTRAR_DICAS_TECLADO = true;

  const RECENTS_STORAGE_KEY = 'prescript_ac_recents_v1';

  const FORM_ICONS = {
    pill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>',
    syringe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/></svg>',
    drop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
    tube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4l6 6-9 9-6-6 9-9z"/><path d="M3 21l3-3"/><path d="M16 2l6 6"/></svg>',
    eyeDrop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>',
    inhaler: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4v12a4 4 0 0 1-4 4H8v-4h6V4z"/><path d="M6 12h2"/><path d="M4 9h3"/></svg>',
    patch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="10" cy="10" r="1"/><circle cx="14" cy="10" r="1"/><circle cx="10" cy="14" r="1"/><circle cx="14" cy="14" r="1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  function esc(str) {
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function norm(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function sentenceCasePt(str) {
    const clean = String(str || '').replace(/[💊💧💉🧪🧴]/g, '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }

  function formatGroupLabel(rawCat) {
    const clean = String(rawCat || '').replace(/[💊💧💉🧪🧴]/g, '').trim();
    const n = norm(clean);
    if (n.includes('comprimid') && n.includes('capsul')) return 'Comprimidos e cápsulas';
    if (n.includes('soluc') && n.includes('gotas')) return 'Soluções e gotas';
    if (n.includes('injetav')) return 'Injetáveis e depot';
    return sentenceCasePt(clean) || 'Medicamentos';
  }

  function detectFormMeta(medRaw, catRaw) {
    const full = norm(`${medRaw} ${catRaw}`);
    if (full.includes('colirio') || full.includes('oftalm')) return { icon: FORM_ICONS.eyeDrop, form: 'Colírio', via: 'Via oftálmica' };
    if (full.includes('creme') || full.includes('pomada') || full.includes('gel')) return { icon: FORM_ICONS.tube, form: 'Creme / Pomada', via: 'Via tópica' };
    if (full.includes('spray') || full.includes('inalat') || full.includes('aerossol')) return { icon: FORM_ICONS.inhaler, form: 'Inalatório', via: 'Via inalatória' };
    if (full.includes('adesivo') || full.includes('transderm')) return { icon: FORM_ICONS.patch, form: 'Adesivo', via: 'Via transdérmica' };
    if (full.includes('supositorio')) return { icon: FORM_ICONS.pill, form: 'Supositório', via: 'Via retal' };
    if (full.includes('injet') || full.includes('depot') || full.includes('ampola') || full.includes('decanoato')) return { icon: FORM_ICONS.syringe, form: 'Injetável', via: '' };
    if (full.includes('soluc') || full.includes('gotas') || full.includes('suspens') || full.includes('xarope') || full.includes('liquid')) return { icon: FORM_ICONS.drop, form: 'Solução oral', via: 'Via oral' };
    if (full.includes('comprimid') || full.includes('capsul')) return { icon: FORM_ICONS.pill, form: 'Comprimido', via: 'Via oral' };
    return { icon: FORM_ICONS.pill, form: '', via: '' };
  }

  /** Separa substância em sentence case + concentração normalizada (unidades mg, mL, mcg, UI) */
  function parseMedDisplay(rawMed) {
    const clean = String(rawMed || '').trim().replace(/\s+/g, ' ');
    const m = clean.match(/^(.*?)(\s+\d[\d.,/\s]*(?:MG|MCG|G|ML|UI|U|%|MG\/ML|MG\/\d+ML|MCG\/ML|UI\/ML|G\/ML).*)$/i);
    let rawName = m ? m[1].trim() : clean;
    let rawConc = m ? m[2].trim() : '';

    // Sentence case puro (apenas primeira letra maiúscula; LASA sobrescreve abaixo se existir)
    const lowerRaw = rawName.toLowerCase();
    let displayName = lowerRaw.charAt(0).toUpperCase() + lowerRaw.slice(1);

    // Aplica Tall Man Lettering APENAS se constar LASA nos dados carregados do Manual
    const manualSub = findManualSubstance(rawName);
    if (manualSub && manualSub.flags && Array.isArray(manualSub.flags.lasa) && manualSub.flags.lasa.length) {
      for (const lasaEntry of manualSub.flags.lasa) {
        const parts = String(lasaEntry.termo || '').split(/[×x\/]/i).map((s) => s.trim());
        for (const p of parts) {
          if (norm(p) && norm(displayName).includes(norm(p))) {
            displayName = displayName.replace(new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), p);
          }
        }
      }
    }

    // Normaliza unidades (mg, mL, mcg, UI)
    const displayConc = rawConc
      .replace(/\bMG\/ML\b/gi, 'mg/mL')
      .replace(/\bMCG\/ML\b/gi, 'mcg/mL')
      .replace(/\bUI\/ML\b/gi, 'UI/mL')
      .replace(/\bMG\b/gi, 'mg')
      .replace(/\bMCG\b/gi, 'mcg')
      .replace(/\bML\b/gi, 'mL')
      .replace(/\bUI\b/gi, 'UI')
      .replace(/\bG\b/gi, 'g');

    // Valor numérico inicial da concentração para ordenação crescente
    const numMatch = displayConc.match(/(\d+(?:[.,]\d+)?)/);
    const numericConc = numMatch ? parseFloat(numMatch[1].replace(',', '.')) : Number.POSITIVE_INFINITY;

    return {
      raw: clean,
      name: displayName,
      conc: displayConc,
      nameNorm: norm(displayName),
      numericConc,
      manualSub
    };
  }

  function findManualSubstance(nameStr) {
    const ds = global.PrescriptManual?.dataset || global.PrescriptManualData?.DEV_EXAMPLE_DATASET;
    if (!ds || !Array.isArray(ds.substancias)) return null;
    const target = norm(nameStr);
    if (!target) return null;
    return ds.substancias.find((s) => {
      const d = norm(s.nomeDCB);
      return d === target || d.includes(target) || target.includes(d) || (s.sinonimos || []).some((sy) => norm(sy) === target);
    }) || null;
  }

  /** Destaca <mark> sem acento e sem diferenciar caixa */
  function highlightAccentInsensitive(text, query) {
    const qNorm = norm(query);
    if (!qNorm) return esc(text);
    const chars = [...String(text)];
    let normStr = '';
    const mapIdx = [];
    for (let i = 0; i < chars.length; i++) {
      const n = chars[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (let k = 0; k < n.length; k++) {
        normStr += n[k];
        mapIdx.push(i);
      }
    }
    const pos = normStr.indexOf(qNorm);
    if (pos === -1) return esc(text);
    const startOrig = mapIdx[pos];
    const endOrig = mapIdx[pos + qNorm.length - 1] + 1;
    return esc(chars.slice(0, startOrig).join('')) +
      '<mark>' + esc(chars.slice(startOrig, endOrig).join('')) + '</mark>' +
      esc(chars.slice(endOrig).join(''));
  }

  const PrescriptMedAutocomplete = {
    isOpen: false,
    activeIndex: -1,
    flatOptions: [],
    totalMatches: 0,
    query: '',
    debounceTimer: null,
    scrollHideTimer: null,
    hasOpenedOnce: false,
    stateMode: 'normal', // normal | loading | error
    selectedMeta: null,
    _selectSeq: 0,

    focusActivePosologyField() {
      const customPanel = document.getElementById('panel-custom-poso');
      const injectPanel = document.getElementById('panel-inject');
      let target = null;
      if (customPanel && !customPanel.classList.contains('hidden')) {
        target = document.getElementById('custom-poso-text');
      } else if (injectPanel && !injectPanel.classList.contains('hidden')) {
        target = document.getElementById('inj-qty') || document.getElementById('inj-days');
      } else {
        target = document.getElementById('dose-m');
      }
      if (target) {
        target.focus();
        if (typeof target.select === 'function' && target.tagName === 'INPUT') target.select();
      }
    },

    getRecents() {
      try {
        const arr = JSON.parse(localStorage.getItem(RECENTS_STORAGE_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    },
    pushRecent(rawMed) {
      if (!rawMed) return;
      const list = this.getRecents().filter((m) => m !== rawMed);
      list.unshift(rawMed);
      try { localStorage.setItem(RECENTS_STORAGE_KEY, JSON.stringify(list.slice(0, 8))); } catch (e) {}
    },
    getFavorites() {
      return (global.App && App.config && Array.isArray(App.config.favorites)) ? App.config.favorites : [];
    },
    isFavorite(rawMed) {
      return this.getFavorites().includes(rawMed);
    },
    isAltoCusto(rawMed) {
      return typeof ALTO_CUSTO_MEDS !== 'undefined' && Array.isArray(ALTO_CUSTO_MEDS) && ALTO_CUSTO_MEDS.includes(rawMed);
    },

    ensurePortalDOM() {
      if (!document.getElementById('med-ac-scrim')) {
        const scrim = document.createElement('div');
        scrim.id = 'med-ac-scrim';
        scrim.className = 'med-ac-scrim';
        scrim.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this.close();
        });
        document.body.insertBefore(scrim, document.body.firstChild);
      }

      if (!document.getElementById('med-ac-popover')) {
        const pop = document.createElement('div');
        pop.id = 'med-ac-popover';
        pop.className = `med-ac-popover${SLIDE_ATIVO ? '' : ' no-slider'}`;
        pop.setAttribute('data-popover', 'med-autocomplete');
        pop.innerHTML = `
          <div class="mac-sheet-handle" aria-hidden="true"></div>
          <div class="mac-sheet-search">
            ${FORM_ICONS.search}
            <input type="text" id="mac-sheet-input" placeholder="Buscar medicação…" autocomplete="off">
          </div>
          <div class="mac-list-wrap">
            <div class="mac-listbox" id="med-ac-listbox" role="listbox" aria-label="Lista de medicamentos"></div>
          </div>
          <div class="mac-footer" id="med-ac-footer">
            <div class="mac-footer-left">
              <span id="med-ac-count">0 medicamentos</span>
              <span class="mac-offline-chip hidden" id="med-ac-offline">Offline</span>
              <button type="button" class="mac-custom-cta-btn" id="mac-open-custom-studio" title="Personalizar suas medicações e formas de uso">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 7h4m6 0h8M3 17h9m6 0h3"/><circle cx="10" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg>Personalizar</button>
            </div>
            ${MOSTRAR_DICAS_TECLADO ? `
              <div class="mac-kbd-hints" aria-hidden="true">
                <span><kbd>↑↓</kbd>Navegar</span>
                <span><kbd>Enter</kbd>Selecionar</span>
                <span><kbd>Esc</kbd>Fechar</span>
              </div>
            ` : ''}
          </div>
          <div id="med-ac-live" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;"></div>
        `;
        document.body.insertBefore(pop, document.body.firstChild);

        const listbox = pop.querySelector('#med-ac-listbox');
        listbox.addEventListener('scroll', () => {
          listbox.classList.add('is-scrolling');
          clearTimeout(this.scrollHideTimer);
          this.scrollHideTimer = setTimeout(() => listbox.classList.remove('is-scrolling'), 800);
        }, { passive: true });

        const sheetIn = pop.querySelector('#mac-sheet-input');
        sheetIn.addEventListener('input', () => {
          const mainIn = document.getElementById('med-search');
          if (mainIn) mainIn.value = sheetIn.value;
          this.scheduleSearch(sheetIn.value);
        });
        sheetIn.addEventListener('keydown', (e) => {
          const len = this.flatOptions.length;
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.close();
          } else if (e.key === 'ArrowDown' && len) {
            e.preventDefault();
            this.setActiveIndex((this.activeIndex + 1) % len, true);
          } else if (e.key === 'ArrowUp' && len) {
            e.preventDefault();
            this.setActiveIndex((this.activeIndex - 1 + len) % len, true);
          } else if (e.key === 'Enter' && this.activeIndex >= 0) {
            e.preventDefault();
            this.selectByIndex(this.activeIndex);
          }
        });

        const customStudioBtn = pop.querySelector('#mac-open-custom-studio');
        if (customStudioBtn) {
          customStudioBtn.addEventListener('mousedown', (e) => e.preventDefault());
          customStudioBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const q = this.query ? this.query.trim() : '';
            this.close();
            if (global.PrescriptCustomMeds) global.PrescriptCustomMeds.open({ prefillName: q });
          });
        }
      }

      this.ensureSelectedChipDOM();
      this.syncComboboxAria();
    },

    ensureSelectedChipDOM() {
      const field = document.getElementById('med-search-field');
      if (!field || field.querySelector('#mac-selected-chip')) return;
      const chip = document.createElement('div');
      chip.id = 'mac-selected-chip';
      chip.className = 'mac-selected-chip hidden';
      chip.innerHTML = `
        <span class="mac-chip-ico" aria-hidden="true">${FORM_ICONS.pill}</span>
        <span class="mac-chip-label" id="mac-chip-label"></span>
        <button type="button" class="mac-chip-clear" id="mac-chip-clear" title="Trocar medicamento" aria-label="Trocar medicamento">${FORM_ICONS.x}</button>
      `;
      const targetWrap = document.getElementById('apple-search-master-wrap') || field;
      targetWrap.insertBefore(chip, targetWrap.firstChild);

      chip.querySelector('#mac-chip-clear').addEventListener('click', (e) => {
        e.stopPropagation();
        this.clearSelectedChip(true);
      });
    },

    syncComboboxAria() {
      const field = document.getElementById('med-search-field');
      const input = document.getElementById('med-search');
      if (field) {
        field.setAttribute('role', 'combobox');
        field.setAttribute('aria-haspopup', 'listbox');
        field.setAttribute('aria-controls', 'med-ac-listbox');
        field.setAttribute('aria-expanded', this.isOpen ? 'true' : 'false');
      }
      if (input) {
        input.setAttribute('aria-controls', 'med-ac-listbox');
        input.setAttribute('aria-expanded', this.isOpen ? 'true' : 'false');
        input.setAttribute('aria-autocomplete', 'list');
      }
    },

    showSelectedChip(itemObj) {
      this.ensureSelectedChipDOM();
      const field = document.getElementById('med-search-field');
      const chip = document.getElementById('mac-selected-chip');
      const label = document.getElementById('mac-chip-label');
      const ico = chip?.querySelector('.mac-chip-ico');
      if (!field || !chip || !label) return;

      this.selectedMeta = itemObj;
      if (ico) ico.innerHTML = itemObj.formMeta.icon;
      const metaParts = [itemObj.formMeta.form, itemObj.formMeta.via].filter(Boolean).join(' · ');
      label.innerHTML = `${esc(itemObj.parsed.name)}${itemObj.parsed.conc ? ` ${esc(itemObj.parsed.conc)}` : ''}${metaParts ? ` <span class="mac-chip-meta">· ${esc(metaParts)}</span>` : ''}`;
      chip.classList.remove('hidden');
      field.classList.add('has-selected-chip');
    },

    clearSelectedChip(refocusSearch = false) {
      this._selectSeq = (this._selectSeq || 0) + 1;
      const field = document.getElementById('med-search-field');
      const chip = document.getElementById('mac-selected-chip');
      const input = document.getElementById('med-search');
      this.selectedMeta = null;
      if (chip) chip.classList.add('hidden');
      if (field) field.classList.remove('has-selected-chip');
      if (refocusSearch && input) {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
        this.open('');
      }
    },

    positionPopover() {
      const field = document.getElementById('med-search-field');
      const pop = document.getElementById('med-ac-popover');
      if (!field || !pop) return;
      if (window.innerWidth < 600) {
        return;
      }

      const fRect = field.getBoundingClientRect();
      const footer = document.getElementById('pro-dock-container');
      const footerTop = footer ? footer.getBoundingClientRect().top : window.innerHeight;
      const gap = 8;

      const spaceBelow = Math.floor(footerTop - (fRect.bottom + gap) - 16);
      const spaceAbove = Math.floor(fRect.top - gap - 16);
      const shouldFlip = spaceBelow < 200 && spaceAbove > spaceBelow;

      const avail = shouldFlip ? spaceAbove : spaceBelow;
      const maxH = Math.max(160, Math.min(ALTURA_MAX_POPOVER, avail));

      pop.style.left = `${fRect.left}px`;
      pop.style.width = `${fRect.width}px`;
      pop.style.maxHeight = `${maxH}px`;

      if (shouldFlip) {
        pop.classList.add('is-flipped');
        pop.style.top = 'auto';
        pop.style.bottom = `${window.innerHeight - fRect.top + gap}px`;
      } else {
        pop.classList.remove('is-flipped');
        pop.style.bottom = 'auto';
        pop.style.top = `${fRect.bottom + gap}px`;
      }

      // O flex reserva a altura real do rodapé e limita a rolagem à lista.
    },

    buildGroups(query) {
      const allDict = (global.App && typeof App.getAllMeds === 'function') ? App.getAllMeds() : {};
      const favOnly = !!(global.App && App.isFavFilterActive);
      const favSet = new Set(this.getFavorites());
      const recentList = this.getRecents();
      const qNorm = norm(query);
      const hasQuery = qNorm.length > 0;

      // Coleta todos os itens com metadados reais
      const allItems = [];
      const catOrder = [];
      for (const [rawCat, meds] of Object.entries(allDict)) {
        const catLabel = formatGroupLabel(rawCat);
        if (!catOrder.includes(catLabel)) catOrder.push(catLabel);
        for (const rawMed of meds || []) {
          if (favOnly && !favSet.has(rawMed)) continue;
          const parsed = parseMedDisplay(rawMed);
          const formMeta = detectFormMeta(rawMed, rawCat);
          let score = 0;
          if (!hasQuery) {
            score = 1;
          } else {
            const fullN = norm(`${parsed.name} ${parsed.conc}`);
            const rawN = norm(rawMed);
            if (fullN.startsWith(qNorm) || rawN.startsWith(qNorm)) score = 100;
            else if (fullN.split(' ').some((w) => w.startsWith(qNorm))) score = 80;
            else if (fullN.includes(qNorm) || rawN.includes(qNorm)) score = 55;
          }
          if (score > 0) {
            allItems.push({ raw: rawMed, rawCat, catLabel, parsed, formMeta, score, isFav: favSet.has(rawMed) });
          }
        }
      }

      // Ordena variações da mesma substância juntas, por concentração crescente (e por relevância quando há busca)
      const sortItems = (arr) => arr.sort((a, b) => {
        if (hasQuery && b.score !== a.score) return b.score - a.score;
        const nCmp = a.parsed.nameNorm.localeCompare(b.parsed.nameNorm, 'pt-BR');
        if (nCmp !== 0) return nCmp;
        return a.parsed.numericConc - b.parsed.numericConc;
      });

      const groups = [];
      const usedInSpecial = new Set();

      // Medicações personalizadas aparecem no topo da lista de seleção da Prescrição (deduplicadas)
      const seenCustom = new Set();
      const customItems = [];
      for (const it of allItems) {
        if (!global.PrescriptCustomMeds?.findByName?.(it.raw)) continue;
        const k = norm(it.raw);
        if (seenCustom.has(k)) continue;
        seenCustom.add(k);
        customItems.push(it);
      }
      if (customItems.length) {
        sortItems(customItems);
        groups.push({ id: 'grp-custom', label: 'Personalizadas', items: customItems });
        customItems.forEach((it) => usedInSpecial.add(it.raw));
      }

      if (!hasQuery && !favOnly) {
        const favItems = allItems.filter((it) => it.isFav && !usedInSpecial.has(it.raw));
        if (favItems.length) {
          sortItems(favItems);
          groups.push({ id: 'grp-fav', label: 'Favoritos', items: favItems });
          favItems.forEach((it) => usedInSpecial.add(it.raw));
        }
        const recItems = recentList
          .map((r) => allItems.find((it) => it.raw === r))
          .filter((it) => it && !usedInSpecial.has(it.raw));
        if (recItems.length) {
          groups.push({ id: 'grp-rec', label: 'Recentes', items: recItems });
          recItems.forEach((it) => usedInSpecial.add(it.raw));
        }
      }

      for (const catLabel of catOrder) {
        const inCat = allItems.filter((it) => it.catLabel === catLabel && !usedInSpecial.has(it.raw));
        if (inCat.length) {
          sortItems(inCat);
          groups.push({ id: `grp-${norm(catLabel).replace(/[^a-z0-9]+/g, '-')}`, label: catLabel, items: inCat });
        }
      }

      // Aplica limite MAX_RESULTADOS preservando contagem total
      let totalCount = 0;
      groups.forEach((g) => { totalCount += g.items.length; });

      const limitedGroups = [];
      let remaining = MAX_RESULTADOS;
      for (const g of groups) {
        if (remaining <= 0) break;
        const slice = g.items.slice(0, remaining);
        remaining -= slice.length;
        limitedGroups.push({ ...g, totalInGroup: g.items.length, items: slice });
      }

      return { groups: limitedGroups, totalCount, shownCount: MAX_RESULTADOS - remaining };
    },

    buildBadgesHtml(item) {
      if (!MOSTRAR_BADGES) return '';
      const badges = [];
      const customRec = global.PrescriptCustomMeds?.findByName?.(item.raw);
      if (customRec) {
        badges.push(`<span class="mac-badge is-custom-med" title="Medicação personalizada com forma de uso pronta">Personalizada</span>`);
      }
      const sub = item.parsed.manualSub;
      if (sub?.flags?.mpp) {
        badges.push(`<span class="mac-badge is-mpp" title="Medicamento potencialmente perigoso (alta vigilância)">${FORM_ICONS.alert}<span>Alta vigilância</span></span>`);
      }
      if (sub?.flags?.controladoLista) {
        badges.push(`<span class="mac-badge" title="${esc(sub.flags.tipoReceita || 'Medicamento controlado')}">Controlado</span>`);
      }
      if (sub?.flags?.rename) {
        badges.push(`<span class="mac-badge" title="Consta na RENAME">RENAME</span>`);
      } else if (this.isAltoCusto(item.raw)) {
        badges.push(`<span class="mac-badge" title="Componente Especializado (Alto Custo / LME)">Alto custo</span>`);
      }
      if (!badges.length) return '';
      const visible = badges.slice(0, 2);
      const extra = badges.length - visible.length;
      return `<div class="mac-badges">${visible.join('')}${extra > 0 ? `<span class="mac-badge">+${extra}</span>` : ''}</div>`;
    },

    renderList() {
      const pop = document.getElementById('med-ac-popover');
      const listbox = document.getElementById('med-ac-listbox');
      const countEl = document.getElementById('med-ac-count');
      const offlineEl = document.getElementById('med-ac-offline');
      const liveEl = document.getElementById('med-ac-live');
      if (!pop || !listbox) return;

      if (offlineEl) offlineEl.classList.toggle('hidden', navigator.onLine !== false);

      if (this.stateMode === 'loading') {
        this.flatOptions = [];
        listbox.innerHTML = Array.from({ length: 5 }).map(() => `
          <div class="mac-skel-row" aria-hidden="true">
            <div class="mac-skel-box" style="width:32px;height:32px;border-radius:10px;"></div>
            <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
              <div class="mac-skel-box" style="width:62%;height:12px;"></div>
              <div class="mac-skel-box" style="width:38%;height:10px;"></div>
            </div>
          </div>
        `).join('');
        if (countEl) countEl.textContent = 'Carregando…';
        return;
      }

      if (this.stateMode === 'error') {
        this.flatOptions = [];
        listbox.innerHTML = `
          <div class="mac-state-box is-error">
            <div class="mac-state-ico">${FORM_ICONS.alert}</div>
            <div class="mac-state-title">Não foi possível carregar a lista</div>
            <div class="mac-state-sub">Verifique os dados locais e tente novamente.</div>
            <button type="button" class="mac-state-btn" id="mac-retry-btn">Tentar novamente</button>
          </div>
        `;
        listbox.querySelector('#mac-retry-btn')?.addEventListener('click', () => {
          this.stateMode = 'normal';
          this.renderList();
        });
        return;
      }

      const { groups, totalCount, shownCount } = this.buildGroups(this.query);
      this.totalMatches = totalCount;
      this.flatOptions = [];

      if (totalCount === 0) {
        const qClean = this.query.trim();
        listbox.innerHTML = `
          <div class="mac-state-box">
            <div class="mac-state-ico">${FORM_ICONS.search}</div>
            <div class="mac-state-title">Nenhum medicamento encontrado${qClean ? ` para '${esc(qClean)}'` : ''}</div>
            <div class="mac-state-sub">Verifique a grafia ou salve como medicação personalizada</div>
            ${qClean ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
                <button type="button" class="mac-state-btn" id="mac-save-custom-btn">+ Salvar nas minhas medicações</button>
                <button type="button" class="mac-state-btn" id="mac-add-free-btn">Usar só nesta receita</button>
              </div>
            ` : ''}
          </div>
        `;
        listbox.querySelector('#mac-save-custom-btn')?.addEventListener('click', () => {
          this.close();
          if (global.PrescriptCustomMeds) global.PrescriptCustomMeds.open({ prefillName: qClean });
        });
        listbox.querySelector('#mac-add-free-btn')?.addEventListener('click', () => {
          const input = document.getElementById('med-search');
          if (input) input.value = qClean;
          if (global.App && typeof App.checkCategory === 'function') App.checkCategory(qClean);
          this.close();
          this.focusActivePosologyField();
          if (global.PrescriptDesignRefine) PrescriptDesignRefine.syncAddButtonState();
        });
        if (countEl) countEl.textContent = '0 resultados';
        if (liveEl) liveEl.textContent = '0 resultados';
        return;
      }

      const animateCascade = !this.hasOpenedOnce;
      let globalIdx = 0;
      let html = SLIDE_ATIVO ? '<div class="mac-active-slider" id="mac-active-slider" aria-hidden="true"></div>' : '';

      for (const grp of groups) {
        html += `<div class="mac-group" role="group" aria-labelledby="${esc(grp.id)}">`;
        html += `<div class="mac-group-header" id="${esc(grp.id)}"><span>${esc(grp.label)}</span><span class="mac-group-count">${grp.totalInGroup}</span></div>`;

        for (const item of grp.items) {
          const optId = `mac-opt-${globalIdx}`;
          this.flatOptions.push({ ...item, optId, idx: globalIdx });
          const customRec = global.PrescriptCustomMeds?.findByName?.(item.raw);
          const metaText = customRec && customRec.generatedPoso
            ? customRec.generatedPoso.replace(/^Uso:\s*/i, '')
            : [item.formMeta.form, item.formMeta.via].filter(Boolean).join(' · ');
          const nameHtml = highlightAccentInsensitive(item.parsed.name, this.query);
          const concHtml = item.parsed.conc ? highlightAccentInsensitive(item.parsed.conc, this.query) : '';
          const delayStyle = animateCascade && globalIdx < 8 ? ` style="animation-delay:${globalIdx * 16}ms"` : '';
          const enterClass = animateCascade && globalIdx < 8 ? ' is-entering' : '';
          const hasManual = !!(global.PrescriptManual && item.parsed.manualSub);

          html += `
            <div class="mac-option${enterClass}" id="${optId}" role="option" aria-selected="false" data-idx="${globalIdx}"${delayStyle}>
              <div class="mac-icon-tile" aria-hidden="true">${item.formMeta.icon}</div>
              <div class="mac-main">
                <div class="mac-name-line" title="${esc(item.raw)}">
                  <span class="mac-name">${nameHtml}</span>
                  ${concHtml ? `<span class="mac-conc">${concHtml}</span>` : ''}
                </div>
                ${metaText ? `<div class="mac-meta">${esc(metaText)}</div>` : ''}
              </div>
              ${this.buildBadgesHtml(item)}
              <div class="mac-actions">
                <button type="button" class="mac-act-btn ${item.isFav ? 'is-fav' : ''}" data-fav-idx="${globalIdx}" title="${item.isFav ? 'Remover dos favoritos' : 'Favoritar (*)'}" aria-label="Favoritar ${esc(item.parsed.name)}">
                  ${item.isFav ? FORM_ICONS.starFill : FORM_ICONS.star}
                </button>
                ${hasManual ? `<button type="button" class="mac-act-btn" data-manual-sub="${esc(item.parsed.manualSub.id)}" title="Ver no manual de medicamentos" aria-label="Ver ${esc(item.parsed.name)} no manual">${FORM_ICONS.info}</button>` : ''}
              </div>
            </div>
          `;
          globalIdx++;
        }
        html += '</div>';
      }

      if (totalCount > shownCount) {
        html += `<div class="mac-more-note">Mostrando ${shownCount} de ${totalCount}. Refine a busca.</div>`;
      }

      listbox.innerHTML = html;
      this.hasOpenedOnce = true;

      const labelCount = this.query.trim()
        ? `${totalCount} ${totalCount === 1 ? 'resultado' : 'resultados'}`
        : `${totalCount} ${totalCount === 1 ? 'medicamento' : 'medicamentos'}`;
      if (countEl) countEl.textContent = labelCount;
      if (liveEl) liveEl.textContent = labelCount;

      // Eventos das linhas
      listbox.querySelectorAll('.mac-option').forEach((row) => {
        const idx = parseInt(row.dataset.idx, 10);
        row.addEventListener('mouseenter', () => this.setActiveIndex(idx, false));
        row.addEventListener('mousedown', (e) => {
          if (e.target.closest('.mac-act-btn')) return;
          e.preventDefault();
          this.selectByIndex(idx);
        });
      });

      listbox.querySelectorAll('[data-fav-idx]').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = parseInt(btn.dataset.favIdx, 10);
          this.toggleFavByIndex(idx);
        });
      });

      listbox.querySelectorAll('[data-manual-sub]').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const subId = btn.dataset.manualSub;
          this.close();
          if (global.PrescriptManual && typeof PrescriptManual.open === 'function') {
            PrescriptManual.open({ subId });
          }
        });
      });

      this.setActiveIndex(this.flatOptions.length ? 0 : -1, false);
    },

    setActiveIndex(idx, scrollIntoView = true) {
      const listbox = document.getElementById('med-ac-listbox');
      if (!listbox) return;
      if (idx < 0 || idx >= this.flatOptions.length) {
        this.activeIndex = -1;
        return;
      }
      this.activeIndex = idx;
      const opts = listbox.querySelectorAll('.mac-option');
      let activeEl = null;
      opts.forEach((el) => {
        const isAct = parseInt(el.dataset.idx, 10) === idx;
        el.classList.toggle('is-active', isAct);
        el.setAttribute('aria-selected', isAct ? 'true' : 'false');
        if (isAct) activeEl = el;
      });

      const field = document.getElementById('med-search-field');
      const input = document.getElementById('med-search');
      if (activeEl) {
        if (field) field.setAttribute('aria-activedescendant', activeEl.id);
        if (input) input.setAttribute('aria-activedescendant', activeEl.id);
        if (scrollIntoView) activeEl.scrollIntoView({ block: 'nearest' });

        if (SLIDE_ATIVO) {
          const slider = document.getElementById('mac-active-slider');
          if (slider) {
            const top = activeEl.offsetTop;
            slider.style.transform = `translateY(${top}px)`;
            slider.classList.add('is-visible');
          }
        }
      }
    },

    toggleFavByIndex(idx) {
      const item = this.flatOptions[idx];
      if (!item || !global.App || typeof App.toggleFavorite !== 'function') return;
      App.toggleFavorite(item.raw);
      const savedIdx = this.activeIndex;
      this.renderList();
      if (savedIdx >= 0 && savedIdx < this.flatOptions.length) this.setActiveIndex(savedIdx, false);
    },

    selectByIndex(idx) {
      const item = this.flatOptions[idx];
      if (!item) return;

      const rowEl = document.getElementById(item.optId);
      if (rowEl) {
        rowEl.classList.add('is-confirmed');
        const tile = rowEl.querySelector('.mac-icon-tile');
        if (tile) tile.innerHTML = FORM_ICONS.check;
      }

      const input = document.getElementById('med-search');
      if (input) {
        this._suppressInput = true;
        input.value = item.raw;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        this._suppressInput = false;
      }
      if (document.getElementById('lme-dose-m')) document.getElementById('lme-dose-m').value = '0';
      if (document.getElementById('lme-dose-t')) document.getElementById('lme-dose-t').value = '0';
      if (document.getElementById('lme-dose-n')) document.getElementById('lme-dose-n').value = '0';
      if (global.App && typeof App.checkCategory === 'function') App.checkCategory(item.raw);
      const customRec = global.PrescriptCustomMeds?.findByName?.(item.raw);
      if (customRec && global.PrescriptCustomMeds?.applyToComposer) {
        global.PrescriptCustomMeds.applyToComposer(customRec);
      }
      if (global.PrescriptDesignRefine) PrescriptDesignRefine.syncAddButtonState();

      this.pushRecent(item.raw);

      const seq = ++this._selectSeq;
      setTimeout(() => {
        if (seq !== this._selectSeq) return;
        const curVal = document.getElementById('med-search')?.value?.trim() || '';
        if (!curVal) return;
        this.close();
        this.showSelectedChip(item);
        this.focusActivePosologyField();
      }, 160);
    },

    scheduleSearch(q) {
      this.query = q || '';
      clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        if (this.isOpen) this.renderList();
      }, DEBOUNCE_BUSCA_MS);
    },

    open(queryOverride) {
      this.ensurePortalDOM();
      const input = document.getElementById('med-search');
      this.query = queryOverride !== undefined ? String(queryOverride) : (input ? input.value : '');
      const sheetIn = document.getElementById('mac-sheet-input');
      if (sheetIn) sheetIn.value = this.query;

      const pop = document.getElementById('med-ac-popover');
      const scrim = document.getElementById('med-ac-scrim');
      const listbox = document.getElementById('med-ac-listbox');

      this.isOpen = true;
      this.stateMode = 'normal';
      this.positionPopover();
      this.renderList();
      if (listbox) listbox.scrollTop = 0;

      pop.classList.remove('is-closing');
      pop.classList.add('is-open');
      scrim.classList.add('is-open');
      document.getElementById('med-search-field')?.classList.add('is-mac-open');
      document.getElementById('apple-search-master-wrap')?.classList.add('is-mac-open');
      this.syncComboboxAria();
      if (window.innerWidth < 600 && sheetIn) {
        setTimeout(() => { try { sheetIn.focus(); } catch (_) {} }, 40);
      }
    },

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      const pop = document.getElementById('med-ac-popover');
      const scrim = document.getElementById('med-ac-scrim');
      if (pop) {
        pop.classList.add('is-closing');
        pop.classList.remove('is-open');
        setTimeout(() => pop.classList.remove('is-closing'), 130);
      }
      if (scrim) scrim.classList.remove('is-open');
      document.getElementById('med-search-field')?.classList.remove('is-mac-open');
      document.getElementById('apple-search-master-wrap')?.classList.remove('is-mac-open');
      this.syncComboboxAria();
    },

    setLoading(flag) {
      this.stateMode = flag ? 'loading' : 'normal';
      if (this.isOpen) this.renderList();
    },

    setError(flag) {
      this.stateMode = flag ? 'error' : 'normal';
      if (this.isOpen) this.renderList();
    },

    hookAppAndInput() {
      this.ensurePortalDOM();

      // Remove o portal legado (#portal-med-dropdown injetado por script.js:16842 após 3.5s)
      const legacyPortal = document.getElementById('portal-med-dropdown');
      if (legacyPortal) legacyPortal.remove();

      // Sobrescreve App.filterMeds mantendo o contrato original intacto
      if (global.App) {
        App.filterMeds = (q) => {
          const lp = document.getElementById('portal-med-dropdown');
          if (lp) lp.style.display = 'none';
          this.open(q !== undefined ? q : (document.getElementById('med-search')?.value || ''));
        };

        if (!App.__macHookedAdd) {
          ['handleSave', 'addItem', 'addMed', 'resetInputs'].forEach((fnName) => {
            if (typeof App[fnName] === 'function') {
              const origFn = App[fnName].bind(App);
              App[fnName] = function (...args) {
                PrescriptMedAutocomplete._selectSeq = (PrescriptMedAutocomplete._selectSeq || 0) + 1;
                const prev = Array.isArray(App.items) ? App.items.length : 0;
                const res = origFn(...args);
                const checkClear = () => {
                  const next = Array.isArray(App.items) ? App.items.length : 0;
                  const val = document.getElementById('med-search')?.value || '';
                  if (fnName === 'resetInputs' || next > prev || !val.trim()) PrescriptMedAutocomplete.clearSelectedChip(false);
                };
                if (res && typeof res.then === 'function') res.then(() => setTimeout(checkClear, 40));
                else setTimeout(checkClear, 40);
                return res;
              };
            }
          });
          App.__macHookedAdd = true;
        }
      }

      const addBtn = document.getElementById('add-btn');
      if (addBtn && !addBtn.__macClearBound) {
        addBtn.__macClearBound = true;
        addBtn.addEventListener('click', () => {
          setTimeout(() => {
            const val = document.getElementById('med-search')?.value || '';
            if (!val.trim()) this.clearSelectedChip(false);
          }, 80);
        });
      }

      const input = document.getElementById('med-search');
      if (input) {
        // Evita disparo duplicado pelo oninput do patch legado de 3.5s
        input.oninput = null;
      }
      if (input && !input.__macBound) {
        input.__macBound = true;

        input.addEventListener('focus', () => {
          if (!document.getElementById('med-search-field')?.classList.contains('has-selected-chip')) {
            this.open(input.value);
          }
        });
        input.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!this.isOpen) this.open(input.value);
        });
        input.addEventListener('input', () => {
          if (this._suppressInput) return;
          if (!this.isOpen) this.open(input.value);
          else this.scheduleSearch(input.value);
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            if (this.isOpen) {
              e.preventDefault();
              e.stopPropagation();
              this.close();
            } else if (input.value || this.selectedMeta) {
              e.preventDefault();
              this.clearSelectedChip(false);
              this._suppressInput = true;
              input.value = '';
              input.dispatchEvent(new Event('input', { bubbles: true }));
              this._suppressInput = false;
            }
            return;
          }
          if (!this.isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              this.open(input.value);
            }
            return;
          }
          const len = this.flatOptions.length;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (len) this.setActiveIndex((this.activeIndex + 1) % len, true);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (len) this.setActiveIndex((this.activeIndex - 1 + len) % len, true);
          } else if (e.key === 'Home') {
            e.preventDefault();
            if (len) this.setActiveIndex(0, true);
          } else if (e.key === 'End') {
            e.preventDefault();
            if (len) this.setActiveIndex(len - 1, true);
          } else if (e.key === 'PageDown') {
            e.preventDefault();
            if (len) this.setActiveIndex(Math.min(len - 1, this.activeIndex + 6), true);
          } else if (e.key === 'PageUp') {
            e.preventDefault();
            if (len) this.setActiveIndex(Math.max(0, this.activeIndex - 6), true);
          } else if (e.key === 'Enter' && this.activeIndex >= 0) {
            e.preventDefault();
            this.selectByIndex(this.activeIndex);
          } else if (e.key === 'Tab') {
            this.close();
          } else if (e.key === '*' && this.activeIndex >= 0) {
            e.preventDefault();
            this.toggleFavByIndex(this.activeIndex);
          }
        });
      }

      if (!this._globalBound) {
        this._globalBound = true;
        window.addEventListener('resize', () => { if (this.isOpen) this.positionPopover(); }, { passive: true });
        document.getElementById('pro-form-scrollable')?.addEventListener('scroll', () => {
          if (this.isOpen) this.positionPopover();
        }, { passive: true });
        document.addEventListener('pointerdown', (e) => {
          if (!this.isOpen) return;
          const t = e.target;
          if (t && t.closest && (
            t.closest('#med-ac-popover') ||
            t.closest('#med-search-field') ||
            t.closest('#apple-search-master-wrap') ||
            t.id === 'med-search'
          )) {
            return;
          }
          this.close();
        }, true);
        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && this.isOpen) {
            e.preventDefault();
            this.close();
          }
        });
      }
    }
  };

  function boot() {
    PrescriptMedAutocomplete.hookAppAndInput();
    // Re-vincula após os patches legados de script.js (1500ms e 3500ms)
    setTimeout(() => PrescriptMedAutocomplete.hookAppAndInput(), 1650);
    setTimeout(() => PrescriptMedAutocomplete.hookAppAndInput(), 3650);
    setTimeout(() => PrescriptMedAutocomplete.hookAppAndInput(), 4500);

    // Observa inserção do #portal-med-dropdown legado e reassume imediatamente sem corrida
    if (document.body && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver((muts) => {
        for (const m of muts) {
          for (const node of m.addedNodes) {
            if (node && node.id === 'portal-med-dropdown') {
              node.remove();
              setTimeout(() => PrescriptMedAutocomplete.hookAppAndInput(), 0);
            }
          }
        }
      });
      obs.observe(document.body, { childList: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  global.PrescriptMedAutocomplete = PrescriptMedAutocomplete;
})(window);
