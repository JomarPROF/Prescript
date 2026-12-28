/* ============================================================================
   PRESCRIPT — FLUXO APERFEIÇOADO DE EDIÇÃO NO FORMULÁRIO SUPERIOR
   1. Preenchimento silencioso: NUNCA abre a lista de busca ao carregar edição
   2. Foco inteligente automático no primeiro campo de posologia/dose
   3. Faixa "Editando item #N" + destaque e trava de ações no card da lista
   4. Botões sóbrios (sem glow neon) + botão "Trocar" intencional na busca
   5. Teclado rápido: Ctrl+Enter / Enter salva; 1º Esc fecha dropdown, 2º cancela
   6. Micro-pulso de 320ms no card atualizado ao salvar + scroll suave
   ============================================================================ */
(function () {
  'use strict';

  const SAVED_PULSE_MS = 350;

  const state = {
    editingIndex: -1,
    allowDropdownInEdit: false, // Só vira true quando o usuário clica em "Trocar" ou digita/apaga no input
    autoEnabledFraction: false,
    pulseTimer: null
  };

  function isBlockingModalOpen() {
    const selectors = [
      '#overdose-modal:not(.hidden)',
      '#lote-guide-modal.is-open',
      '#lote-protocols-modal.is-open',
      '#settings-pro-overlay.is-open',
      '#custom-meds-modal.is-open',
      '#prescript-global-lgpd-lock.is-open',
      '#print-hub-modal.is-open',
      '#print-hub-modal:not(.hidden)',
      '#ph-lightbox-modal',
      '.ag-modal-overlay',
      'dialog[open]'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return true;
    }
    return false;
  }

  function hasAdvancedNonTriadPoso(item) {
    const d = item && item.data;
    if (!d || typeof d !== 'object') return false;
    if (d.type === 'INJECT') return false;
    if (d.isCustomPoso || d.type === 'CUSTOM_POSO' || d.type === 'SOS' || d.type === 'CONDUTA' || d.type === 'OU_GROUP') return true;
    if (d.freq || d.duration || d.q4 || d.momento || d.doseUnica || d.aoDia || d.condition || d.sos || d.ouGroupId) return true;
    if (d.via && !/^(VO|ORAL)$/i.test(String(d.via).trim())) return true;
    if (d.unit && !/^(comprimido|comprimidos|cp|comp|gota|gotas|gt|gts|ampola|ampolas|amp|ml|cápsula|capsula|cápsulas|capsulas)$/i.test(String(d.unit).trim())) return true;
    return false;
  }

  /* --------------------------------------------------------------------------
     UTILITÁRIOS
     -------------------------------------------------------------------------- */
  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function formatMedLabel(raw) {
    if (window.RxSwipeItem && typeof window.RxSwipeItem.formatTitle === 'function') {
      return window.RxSwipeItem.formatTitle(raw);
    }
    return String(raw || '').trim();
  }

  function isSearchDropdownOpen() {
    if (window.PrescriptMedAutocomplete && window.PrescriptMedAutocomplete.isOpen) return true;
    const pop = document.getElementById('med-ac-popover');
    if (pop && pop.classList.contains('is-open')) return true;
    const dd = document.getElementById('med-dropdown');
    if (dd && !dd.classList.contains('hidden') && dd.offsetParent !== null && dd.children.length > 0) return true;
    return false;
  }

  function forceCloseSearchDropdowns() {
    if (window.PrescriptMedAutocomplete && typeof window.PrescriptMedAutocomplete.close === 'function') {
      try {
        window.PrescriptMedAutocomplete.close();
      } catch (_) {}
    }
    const pop = document.getElementById('med-ac-popover');
    if (pop) {
      pop.classList.remove('is-open', 'is-closing');
    }
    const scrim = document.getElementById('med-ac-scrim');
    if (scrim) scrim.classList.remove('is-open');
    const dd = document.getElementById('med-dropdown');
    if (dd) {
      dd.classList.add('hidden');
      dd.innerHTML = '';
    }
    const field = document.getElementById('med-search-field');
    if (field) field.classList.remove('is-mac-open');
    const masterWrap = document.getElementById('apple-search-master-wrap');
    if (masterWrap) masterWrap.classList.remove('is-mac-open');
  }

  function stripLegacyInlineStyles() {
    const medSearch = document.getElementById('med-search');
    if (medSearch) {
      medSearch.style.removeProperty('border');
      medSearch.style.removeProperty('box-shadow');
    }
    const addBtn = document.getElementById('add-btn');
    if (addBtn) {
      addBtn.style.removeProperty('background');
      addBtn.style.removeProperty('color');
      addBtn.style.removeProperty('box-shadow');
      addBtn.style.removeProperty('border');
      addBtn.style.removeProperty('white-space');
    }
    const cancelBtn = document.getElementById('cancel-edit');
    if (cancelBtn) {
      cancelBtn.style.removeProperty('background');
      cancelBtn.style.removeProperty('border');
      cancelBtn.style.removeProperty('color');
      cancelBtn.style.removeProperty('white-space');
    }
    // Remove estilos legados (opacity 0.4 / borda verde) das linhas da lista e da prévia A4
    document.querySelectorAll('#ui-items-list .item-row').forEach((r) => {
      r.style.removeProperty('opacity');
      r.style.removeProperty('border');
      r.style.removeProperty('transition');
    });
    document.querySelectorAll('#preview-container .med-item-wrapper').forEach((w) => {
      w.style.removeProperty('opacity');
      w.style.removeProperty('background');
      w.style.removeProperty('border-radius');
      w.style.removeProperty('padding');
      w.style.removeProperty('margin');
      w.style.removeProperty('box-shadow');
    });
  }

  /* --------------------------------------------------------------------------
     PARSING DE EMBALAGEM E OBSERVAÇÃO (COMPLETA O LEGADO DO script.js)
     -------------------------------------------------------------------------- */
  function restorePackagingAndObs(item) {
    if (!item) return;

    // 1. Embalagem (#pack-type + #pack-qty + #qty-wrapper)
    const packSelect = document.getElementById('pack-type');
    const packQty = document.getElementById('pack-qty');
    const qtyWrap = document.getElementById('qty-wrapper');

    const usageRaw = String(item.usage || 'Uso contínuo').trim();
    const isContinuous = !usageRaw || /uso\s*cont[ií]nuo/i.test(usageRaw) || /^cont[ií]nuo$/i.test(usageRaw);

    if (packSelect) {
      if (isContinuous) {
        packSelect.value = 'Uso contínuo';
        if (qtyWrap) qtyWrap.classList.add('hidden');
        if (packQty) packQty.value = 0;
      } else {
        const m = usageRaw.match(/^(\d+)\s+(.+)$/);
        const qty = m ? Math.max(1, parseInt(m[1], 10) || 1) : Math.max(1, parseInt(item.data?.qty, 10) || 1);
        const typeLabel = m ? m[2].trim() : usageRaw;
        const matchedOpt = Array.from(packSelect.options).find(
          (o) => normalizeText(o.value) === normalizeText(typeLabel) || normalizeText(o.textContent) === normalizeText(typeLabel)
        );
        if (matchedOpt) {
          packSelect.value = matchedOpt.value;
          if (packQty) packQty.value = qty;
          if (qtyWrap) qtyWrap.classList.remove('hidden');
        } else {
          // T01.17: se o rótulo não corresponder a nenhuma opção, volta limpo para Uso contínuo
          packSelect.value = 'Uso contínuo';
          if (packQty) packQty.value = 0;
          if (qtyWrap) qtyWrap.classList.add('hidden');
        }
      }
      // Dispara 'change' para atualizar o rótulo visual do select customizado sem roubar foco para #pack-qty
      const origQtyFocus = packQty ? packQty.focus : null;
      if (packQty) packQty.focus = function () {};
      try {
        packSelect.dispatchEvent(new Event('change', { bubbles: true }));
      } finally {
        if (packQty && origQtyFocus) packQty.focus = origQtyFocus;
      }
    }

    // 2. Observação (extrai sufixo " — OBS." de item.poso para orais e injetáveis)
    const obsField = document.getElementById('med-obs');
    if (obsField) {
      const rawPoso = String(item.poso || '').trim();
      const parts = rawPoso.split(/\s+—\s+/);
      if (parts.length >= 2) {
        obsField.value = parts.slice(1).join(' — ').replace(/\.\s*$/, '').trim();
      } else {
        obsField.value = '';
      }
    }

    // 3. Habilita modo frações se a dose editada tiver decimais (0.25 / 0.5 / 0.75)
    const d = item.data || {};
    const hasFrac = [d.m, d.t, d.n].some((v) => {
      const n = parseFloat(v) || 0;
      return Math.abs(n - Math.round(n)) > 0.001;
    });
    const modeFrac = document.getElementById('mode-fraction');
    if (modeFrac && hasFrac && !modeFrac.checked) {
      state.autoEnabledFraction = true;
      modeFrac.checked = true;
      modeFrac.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // 4. T01.7: preserva posologias avançadas (8/8h, duração, 4 turnos, dose única, SOS, via SC/SL) no painel livre
    if (hasAdvancedNonTriadPoso(item)) {
      if (window.App && typeof window.App.toggleCustomPoso === 'function') {
        window.App.toggleCustomPoso(true);
      }
      const customField = document.getElementById('custom-poso-text');
      if (customField) {
        let text = (item.data && item.data.customPoso) ? item.data.customPoso : (item.poso || '');
        text = String(text).replace(/^Uso:\s*/i, '').replace(/<br\s*\/?>/gi, ' ').trim();
        const parts = text.split(/\s+—\s+/);
        customField.value = parts[0].trim();
      }
    }
  }

  /* --------------------------------------------------------------------------
     UI DO MODO EDIÇÃO: FAIXA NO TOPO, BOTÃO "TROCAR", BOTÕES SÓBRIOS E CARD
     -------------------------------------------------------------------------- */
  function ensureBannerDOM() {
    const box = document.getElementById('region-medication-box');
    if (!box) return null;
    let banner = document.getElementById('rx-top-edit-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'rx-top-edit-banner';
      banner.className = 'rx-te-banner hidden';
      banner.setAttribute('role', 'status');
      banner.innerHTML = `
        <div class="rx-te-banner-left">
          <span class="rx-te-dot" aria-hidden="true"></span>
          <span class="rx-te-banner-tag" id="rx-te-banner-tag">Editando item #1</span>
          <span class="rx-te-banner-sep" aria-hidden="true">·</span>
          <span class="rx-te-banner-med" id="rx-te-banner-med"></span>
        </div>
        <button type="button" class="rx-te-banner-close" id="rx-te-banner-close" title="Cancelar edição (Esc)" aria-label="Cancelar edição">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      `;
      box.insertBefore(banner, box.firstChild);
      banner.querySelector('#rx-te-banner-close')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.App && typeof window.App.cancelEdit === 'function') {
          window.App.cancelEdit();
        }
      });
    }
    return banner;
  }

  function ensureSwapButtonDOM() {
    const field = document.getElementById('med-search-field');
    const medSearch = document.getElementById('med-search');
    if (!field || !medSearch) return null;

    let btn = document.getElementById('rx-te-swap-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'rx-te-swap-btn';
      btn.className = 'rx-te-swap-btn hidden';
      btn.setAttribute('title', 'Trocar medicamento mantendo a edição deste item');
      btn.innerHTML = `
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
          <polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
        </svg>
        <span>Trocar</span>
      `;
      // Insere logo após #med-search (antes dos botões de voz/favoritos)
      medSearch.insertAdjacentElement('afterend', btn);

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.allowDropdownInEdit = true;
        if (window.PrescriptMedAutocomplete && typeof window.PrescriptMedAutocomplete.clearSelectedChip === 'function') {
          window.PrescriptMedAutocomplete.clearSelectedChip(false);
        }
        medSearch.focus();
        try {
          medSearch.select();
        } catch (_) {}
        if (window.PrescriptMedAutocomplete && typeof window.PrescriptMedAutocomplete.open === 'function') {
          window.PrescriptMedAutocomplete.open('');
        }
      });
    }
    return btn;
  }

  function syncLinkedCardHighlight() {
    const list = document.getElementById('ui-items-list');
    if (!list) return;

    list.querySelectorAll(':scope > .item-row[data-item]').forEach((row) => {
      const idx = parseInt(row.dataset.index, 10);
      const isEditingThis = state.editingIndex > -1 && idx === state.editingIndex;
      row.classList.toggle('is-being-edited', isEditingThis);

      const card = row.querySelector(':scope > .rx-item-card');
      if (!card) return;
      const existingBadge = card.querySelector('.rx-te-card-badge');

      if (isEditingThis) {
        if (!existingBadge) {
          const badge = document.createElement('span');
          badge.className = 'rx-te-card-badge';
          badge.innerHTML = `<span class="rx-te-card-badge-dot" aria-hidden="true"></span>Editando`;
          card.appendChild(badge);
        }
      } else if (existingBadge) {
        existingBadge.remove();
      }
    });
  }

  function applyEditModeVisuals(index, item) {
    const box = document.getElementById('region-medication-box');
    if (box) box.classList.add('is-top-editing');

    const banner = ensureBannerDOM();
    if (banner) {
      const tag = banner.querySelector('#rx-te-banner-tag');
      const med = banner.querySelector('#rx-te-banner-med');
      if (tag) tag.textContent = `Editando item #${index + 1}`;
      if (med) med.textContent = formatMedLabel(item.med);
      banner.classList.remove('hidden');
      // Reinicia animação suave de 180ms ao trocar diretamente de um card para outro
      banner.style.animation = 'none';
      void banner.offsetWidth;
      banner.style.animation = '';
    }

    const swapBtn = ensureSwapButtonDOM();
    if (swapBtn) swapBtn.classList.remove('hidden');

    const addBtn = document.getElementById('add-btn');
    if (addBtn) {
      addBtn.classList.remove('is-add-disabled');
      addBtn.setAttribute('aria-disabled', 'false');
      addBtn.classList.add('rx-te-save-btn');
      addBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>Salvar alteração</span>
        <kbd class="rx-te-kbd">Ctrl ↵</kbd>
      `;
    }

    const cancelBtn = document.getElementById('cancel-edit');
    if (cancelBtn) {
      cancelBtn.classList.remove('hidden');
      cancelBtn.classList.add('rx-te-cancel-btn');
      cancelBtn.textContent = 'Cancelar';
    }

    syncLinkedCardHighlight();
  }

  function clearEditModeVisuals() {
    state.editingIndex = -1;
    state.allowDropdownInEdit = false;

    if (state.autoEnabledFraction) {
      state.autoEnabledFraction = false;
      const modeFrac = document.getElementById('mode-fraction');
      if (modeFrac && modeFrac.checked) {
        modeFrac.checked = false;
        modeFrac.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    const box = document.getElementById('region-medication-box');
    if (box) box.classList.remove('is-top-editing');

    const banner = document.getElementById('rx-top-edit-banner');
    if (banner) banner.classList.add('hidden');

    const swapBtn = document.getElementById('rx-te-swap-btn');
    if (swapBtn) swapBtn.classList.add('hidden');

    const addBtn = document.getElementById('add-btn');
    if (addBtn) {
      addBtn.classList.remove('rx-te-save-btn');
      addBtn.style.removeProperty('background');
      addBtn.style.removeProperty('color');
      addBtn.style.removeProperty('box-shadow');
      addBtn.style.removeProperty('border');
    }

    const cancelBtn = document.getElementById('cancel-edit');
    if (cancelBtn) {
      cancelBtn.classList.remove('rx-te-cancel-btn');
      cancelBtn.classList.add('hidden');
      cancelBtn.style.removeProperty('background');
      cancelBtn.style.removeProperty('border');
      cancelBtn.style.removeProperty('color');
    }

    stripLegacyInlineStyles();
    syncLinkedCardHighlight();
  }

  function triggerSavedCardPulse(index) {
    if (typeof index !== 'number' || index < 0) return;
    requestAnimationFrame(() => {
      const row = document.querySelector(`#ui-items-list > .item-row[data-item][data-index="${index}"]`);
      if (!row) return;
      row.classList.remove('is-top-just-saved');
      void row.offsetWidth;
      row.classList.add('is-top-just-saved');
      if (state.pulseTimer) clearTimeout(state.pulseTimer);
      state.pulseTimer = setTimeout(() => {
        row.classList.remove('is-top-just-saved');
      }, SAVED_PULSE_MS);
    });
  }

  /* --------------------------------------------------------------------------
     FOCO INTELIGENTE NA POSOLOGIA + SCROLL SUAVE ATÉ O FORMULÁRIO SUPERIOR
     -------------------------------------------------------------------------- */
  function focusSmartPosologyField(item) {
    const customPanel = document.getElementById('panel-custom-poso');
    const injectPanel = document.getElementById('panel-inject');
    let target = null;

    if (customPanel && !customPanel.classList.contains('hidden')) {
      target = document.getElementById('custom-poso-text');
    } else if ((injectPanel && !injectPanel.classList.contains('hidden')) || item?.data?.type === 'INJECT') {
      target = document.getElementById('inj-qty') || document.getElementById('inj-days');
    } else {
      target = document.getElementById('dose-m');
    }

    if (!target) {
      target = document.getElementById('med-obs');
    }

    if (target) {
      try {
        target.focus({ preventScroll: true });
        if (typeof target.select === 'function' && target.tagName === 'INPUT') {
          target.select();
        } else if (target.tagName === 'TEXTAREA') {
          const len = target.value.length;
          target.setSelectionRange(len, len);
        }
      } catch (_) {
        target.focus();
      }
    }
  }

  function scrollTopFormIntoViewIfNeeded() {
    const box = document.getElementById('region-medication-box');
    const scroller = document.getElementById('pro-form-scrollable');
    if (!box) return;
    if (scroller) {
      const sRect = scroller.getBoundingClientRect();
      const bRect = box.getBoundingClientRect();
      const fullyVisible = bRect.top >= sRect.top - 4 && bRect.bottom <= sRect.bottom + 4;
      if (!fullyVisible) {
        try {
          box.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
        } catch (_) {}
      }
    }
  }

  /* --------------------------------------------------------------------------
     GUARDAS NO AUTOCOMPLETE (NUNCA ABRE SOZINHO EM MODO EDIÇÃO)
     -------------------------------------------------------------------------- */
  function patchAutocomplete() {
    const ac = window.PrescriptMedAutocomplete;
    if (!ac || ac._rxTopEditPatched) return;

    const origOpen = ac.open;
    ac.open = function () {
      // Enquanto em modo edição, bloqueia abertura involuntária (ex.: focus programático/acidental)
      if (state.editingIndex > -1 && !state.allowDropdownInEdit) {
        return;
      }
      return origOpen.apply(this, arguments);
    };

    const origSelect = ac.selectByIndex;
    if (typeof origSelect === 'function') {
      ac.selectByIndex = function () {
        const res = origSelect.apply(this, arguments);
        if (state.editingIndex > -1) {
          // Após escolher o novo medicamento na troca, volta a bloquear reabertura involuntária
          state.allowDropdownInEdit = false;
          setTimeout(() => {
            const ms = document.getElementById('med-search');
            const bannerMed = document.getElementById('rx-te-banner-med');
            if (ms && bannerMed && ms.value.trim()) {
              bannerMed.textContent = formatMedLabel(ms.value.trim());
            }
            // Garante foco no campo de posologia adequado (incluindo injetável!)
            const injectPanel = document.getElementById('panel-inject');
            if (injectPanel && !injectPanel.classList.contains('hidden')) {
              const iq = document.getElementById('inj-qty');
              if (iq) {
                iq.focus();
                iq.select();
              }
            }
          }, 180);
        }
        return res;
      };
    }

    ac._rxTopEditPatched = true;
  }

  function bindMedSearchIntentionalTriggers() {
    const medSearch = document.getElementById('med-search');
    if (!medSearch || medSearch._rxTopEditBound) return;
    medSearch._rxTopEditBound = true;

    // Digitar ou apagar caracteres no input de busca = intenção explícita de trocar o fármaco
    medSearch.addEventListener('input', () => {
      if (state.editingIndex > -1) {
        state.allowDropdownInEdit = true;
        if (window.PrescriptMedAutocomplete && !window.PrescriptMedAutocomplete.isOpen) {
          window.PrescriptMedAutocomplete.open(medSearch.value);
        }
        const bannerMed = document.getElementById('rx-te-banner-med');
        if (bannerMed && medSearch.value.trim()) {
          bannerMed.textContent = formatMedLabel(medSearch.value.trim());
        }
      }
    });
  }

  /* --------------------------------------------------------------------------
     TECLADO RÁPIDO: CTRL+ENTER / ENTER SALVA · ESC EM 2 ETAPAS
     -------------------------------------------------------------------------- */
  function syncEditingIndex(nextIdx) {
    const normalized = (typeof nextIdx === 'number' && Number.isFinite(nextIdx)) ? nextIdx : -1;
    if (normalized < 0 || !window.App || !Array.isArray(window.App.items) || !window.App.items[normalized]) {
      if (state.editingIndex > -1) clearEditModeVisuals();
      return;
    }
    state.editingIndex = normalized;
    const tag = document.getElementById('rx-te-banner-tag');
    if (tag) tag.textContent = `Editando item #${normalized + 1}`;
    const med = document.getElementById('rx-te-banner-med');
    if (med && window.App.items[normalized]) {
      med.textContent = formatMedLabel(window.App.items[normalized].med);
    }
    syncLinkedCardHighlight();
  }

  function onDocumentKeyDownCapture(e) {
    if (state.editingIndex < 0) return;

    // T01.17: se um modal/diálogo estiver aberto acima do editor, deixa-o consumir Escape/Enter
    if (isBlockingModalOpen()) return;

    // 1. Escape: fecha dropdown primeiro; se já fechado, cancela edição limpamente
    if (e.key === 'Escape') {
      if (isSearchDropdownOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        forceCloseSearchDropdowns();
        state.allowDropdownInEdit = false;
        const item = window.App?.items?.[state.editingIndex];
        focusSmartPosologyField(item);
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (window.App && typeof window.App.cancelEdit === 'function') {
        window.App.cancelEdit();
      }
      return;
    }

    // 2. Ctrl+Enter / Cmd+Enter: confirma e salva alteração de qualquer lugar do formulário
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      forceCloseSearchDropdowns();
      if (window.App && typeof window.App.handleSave === 'function') {
        window.App.handleSave();
      }
      return;
    }

    // 3. Enter em inputs de linha única do formulário superior (com dropdown fechado)
    const box = document.getElementById('region-medication-box');
    if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !isSearchDropdownOpen() &&
      box &&
      box.contains(e.target) &&
      e.target &&
      e.target.tagName === 'INPUT'
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (window.App && typeof window.App.handleSave === 'function') {
        window.App.handleSave();
      }
    }
  }

  /* --------------------------------------------------------------------------
     HOOKS NO APP E NO PRONTUARIO-PANEL
     -------------------------------------------------------------------------- */
  function attachHooks() {
    if (!window.App) return;

    patchAutocomplete();
    bindMedSearchIntentionalTriggers();

    // 1. loadItemForEdit — preenchimento silencioso + foco na posologia + destaque limpo
    if (typeof window.App.loadItemForEdit === 'function' && !window.App.loadItemForEdit._rxTopEditWrapped) {
      const prevLoad = window.App.loadItemForEdit;
      const wrappedLoad = function (index) {
        const item = Array.isArray(this.items) ? this.items[index] : null;
        if (!item) return;

        // Fecha qualquer swipe aberto antes de entrar em edição
        if (window.RxSwipeItem && typeof window.RxSwipeItem.closeOpenRow === 'function') {
          try {
            window.RxSwipeItem.closeOpenRow(null, true);
          } catch (_) {}
        }

        // Sai do modo Lote caso estivesse ativo
        const modeFast = document.getElementById('mode-fast');
        if (modeFast && modeFast.checked) {
          modeFast.checked = false;
          modeFast.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // Bloqueia abertura do dropdown e focus legado durante o carregamento síncrono
        state.editingIndex = index;
        state.allowDropdownInEdit = false;
        forceCloseSearchDropdowns();

        const ac = window.PrescriptMedAutocomplete;
        const prevSuppress = ac ? ac._suppressInput : false;
        if (ac) {
          ac._suppressInput = true;
          if (typeof ac.clearSelectedChip === 'function') ac.clearSelectedChip(false);
        }

        const medSearch = document.getElementById('med-search');
        const origFocus = medSearch ? medSearch.focus : null;
        if (medSearch) {
          medSearch.focus = function () {};
        }

        let res;
        try {
          res = prevLoad.call(this, index);
        } finally {
          if (medSearch && origFocus) {
            medSearch.focus = origFocus;
          }
          if (ac) ac._suppressInput = prevSuppress;
        }

        // Completa restauração de Embalagem, Observação e Frações
        restorePackagingAndObs(item);

        // Limpa inline styles legados (borda verde neon, opacity 0.4, etc.)
        stripLegacyInlineStyles();
        forceCloseSearchDropdowns();

        // Aplica visual limpo de edição no formulário superior e no card correspondente
        applyEditModeVisuals(index, item);

        if (window.ProntuarioPanel && typeof window.ProntuarioPanel.syncAllDoseStates === 'function') {
          try {
            window.ProntuarioPanel.syncAllDoseStates();
          } catch (_) {}
        }

        // Foco inteligente na posologia + scroll suave até o formulário se necessário
        scrollTopFormIntoViewIfNeeded();
        requestAnimationFrame(() => {
          forceCloseSearchDropdowns();
          focusSmartPosologyField(item);
        });
        setTimeout(() => {
          if (state.editingIndex === index && !state.allowDropdownInEdit) {
            forceCloseSearchDropdowns();
            const ae = document.activeElement;
            if (!ae || ae.id === 'med-search' || ae.id === 'pack-qty' || ae === document.body) {
              focusSmartPosologyField(item);
            }
          }
        }, 70);

        return res;
      };
      wrappedLoad._rxTopEditWrapped = true;
      window.App.loadItemForEdit = wrappedLoad;
    }

    // 2. handleSave — captura índice editado para disparar micro-pulso de 320ms no card atualizado
    if (typeof window.App.handleSave === 'function' && !window.App.handleSave._rxTopEditWrapped) {
      const prevSave = window.App.handleSave;
      const wrappedSave = function () {
        const wasEditingIdx = state.editingIndex > -1 ? state.editingIndex : this.editingIndex;
        const res = prevSave.apply(this, arguments);
        if (wasEditingIdx > -1) {
          Promise.resolve(res).then(() => {
            // Se salvou com sucesso, editingIndex voltou para -1
            if (this.editingIndex === -1) {
              clearEditModeVisuals();
              triggerSavedCardPulse(wasEditingIdx);
            }
          });
        }
        return res;
      };
      wrappedSave._rxTopEditWrapped = true;
      if (prevSave._isCanonicalSave) wrappedSave._isCanonicalSave = true;
      window.App.handleSave = wrappedSave;
    }

    // 3. resetInputs & cancelEdit — limpam estado e visuais do modo edição
    if (typeof window.App.resetInputs === 'function' && !window.App.resetInputs._rxTopEditWrapped) {
      const prevReset = window.App.resetInputs;
      const wrappedReset = function () {
        const res = prevReset.apply(this, arguments);
        clearEditModeVisuals();
        forceCloseSearchDropdowns();
        return res;
      };
      wrappedReset._rxTopEditWrapped = true;
      window.App.resetInputs = wrappedReset;
    }

    if (typeof window.App.cancelEdit === 'function' && !window.App.cancelEdit._rxTopEditWrapped) {
      const prevCancel = window.App.cancelEdit;
      const wrappedCancel = function () {
        const res = prevCancel.apply(this, arguments);
        clearEditModeVisuals();
        forceCloseSearchDropdowns();
        return res;
      };
      wrappedCancel._rxTopEditWrapped = true;
      window.App.cancelEdit = wrappedCancel;
    }

    // 4. Mantém destaque do card sincronizado após qualquer re-renderização de #ui-items-list
    if (
      window.ProntuarioPanel &&
      typeof window.ProntuarioPanel.syncPrescriptionStateUI === 'function' &&
      !window.ProntuarioPanel.syncPrescriptionStateUI._rxTopEditWrapped
    ) {
      const prevSync = window.ProntuarioPanel.syncPrescriptionStateUI;
      const wrappedSync = function () {
        const res = prevSync.apply(this, arguments);
        if (state.editingIndex > -1) {
          syncLinkedCardHighlight();
        }
        return res;
      };
      wrappedSync._rxTopEditWrapped = true;
      window.ProntuarioPanel.syncPrescriptionStateUI = wrappedSync;
    }
  }

  function allHooksInstalled() {
    return Boolean(
      window.App &&
      window.App.loadItemForEdit?._rxTopEditWrapped &&
      window.App.handleSave?._rxTopEditWrapped &&
      window.App.resetInputs?._rxTopEditWrapped &&
      window.App.cancelEdit?._rxTopEditWrapped &&
      window.PrescriptMedAutocomplete?._rxTopEditPatched &&
      window.ProntuarioPanel?.syncPrescriptionStateUI?._rxTopEditWrapped
    );
  }

  function init() {
    document.addEventListener('keydown', onDocumentKeyDownCapture, true);
    attachHooks();

    if (!allHooksInstalled()) {
      let tries = 0;
      const poll = setInterval(() => {
        tries++;
        attachHooks();
        if (allHooksInstalled() || tries >= 35) clearInterval(poll);
      }, 150);
    }
  }

  window.RxTopEdit = {
    isEditing() {
      return state.editingIndex > -1;
    },
    getEditingIndex() {
      return state.editingIndex;
    },
    syncEditingIndex,
    isDropdownOpen: isSearchDropdownOpen,
    syncLinkedCardHighlight
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
