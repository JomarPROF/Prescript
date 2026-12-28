/* ============================================================================
   PRESCRIPT · AGENDA — COMPONENTES PERSONALIZADOS (ZERO NATIVOS)
   ----------------------------------------------------------------------------
   3.1 AgSelect     — Dropdown acessível com busca (>7 itens), grupos e teclado
   3.2 AgDatePicker — Calendário escuro 280px, modo intervalo, máscara dd/mm/aaaa
   3.3 AgTimePicker — Passos de 15 min, duração ao lado no fim, entrada livre ("930")
   3.4 AgRepeatPicker — Dropdown Repetir + painel progressivo Personalizar
   ========================================================================== */
(function () {
  'use strict';

  const core = window.PrescriptAgenda && window.PrescriptAgenda.core;
  if (!core) {
    console.error('[agenda-components] core não encontrado');
    return;
  }

  const {
    svg, esc, norm, pad, ymd, hm, parseYmd, addDays, startOfDay, endOfDay,
    sameDay, startOfWeek, diffDays, MESES, MESES_CURTOS, DIAS_CURTOS, DIAS,
    occurrences, config
  } = core;

  /* Gerenciamento global de popovers de componentes (apenas 1 aberto por vez) */
  let activePopup = null;
  function closeActivePopup() {
    if (activePopup) {
      const fn = activePopup.close;
      activePopup = null;
      fn();
    }
  }

  function isLightTheme() {
    const ws = document.getElementById('agenda-workspace');
    return ws && ws.classList.contains('ag-theme-light');
  }

  function makePortal(className, id) {
    const el = document.createElement('div');
    el.className = `ag-portal-scope ${isLightTheme() ? 'ag-theme-light' : ''} ${className || ''}`.trim();
    if (id) el.id = id;
    return el;
  }

  /* Posicionamento inteligente: abre abaixo do gatilho ou acima se faltar espaço */
  function placePopup(popup, trigger, opts = {}) {
    document.body.appendChild(popup);
    const tr = trigger.getBoundingClientRect();
    const pr = popup.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = opts.gap || 6;

    // Mobile bottom sheet para date picker
    if (opts.bottomSheetOnMobile && vw <= 600) {
      popup.classList.add('is-bottom-sheet');
      return { placedAbove: false };
    }

    if (opts.matchWidth) {
      popup.style.minWidth = `${Math.max(tr.width, opts.minWidth || 0)}px`;
    }

    const updatedPr = popup.getBoundingClientRect();
    const spaceBelow = vh - tr.bottom - gap - 12;
    const spaceAbove = tr.top - gap - 12;
    const placedAbove = spaceBelow < updatedPr.height && spaceAbove > spaceBelow;

    let top = placedAbove ? (tr.top - updatedPr.height - gap) : (tr.bottom + gap);
    top = Math.max(12, Math.min(vh - updatedPr.height - 12, top));

    let left = opts.alignRight ? (tr.right - updatedPr.width) : tr.left;
    left = Math.max(12, Math.min(vw - updatedPr.width - 12, left));

    popup.style.left = `${left}px`;
    popup.style.top = `${top}px`;
    popup.classList.toggle('is-above', placedAbove);

    // Posiciona seta (caret) apontando para o centro do gatilho
    const caret = popup.querySelector('.ag-pop-caret');
    if (caret) {
      const caretX = Math.max(16, Math.min(updatedPr.width - 16, (tr.left + tr.width / 2) - left));
      caret.style.left = `${caretX}px`;
    }
    return { placedAbove };
  }

  /* ==========================================================================
     3.1 DROPDOWN / SELECT PERSONALIZADO (AgSelect)
     ========================================================================== */
  function createSelect(opts) {
    const {
      id,
      value: initVal = '',
      options = [], // [{ value, label, color?, icon?, group?, meta? }]
      placeholder = 'Selecionar…',
      compact = false,
      searchable = null, // null = auto quando > 7 itens
      ariaLabel = 'Selecionar opção',
      onChange = () => {}
    } = opts;

    let currentVal = initVal;
    const wrap = document.createElement('div');
    wrap.className = `ag-cselect ${compact ? 'is-compact' : ''}`;

    // Input hidden sincronizado para compatibilidade com seletores por #id
    const hidden = document.createElement('input');
    hidden.type = 'hidden';
    if (id) hidden.id = id;
    hidden.value = currentVal;
    wrap.appendChild(hidden);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ag-cselect-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', ariaLabel);
    wrap.appendChild(trigger);

    function getSelectedOpt() {
      return options.find(o => String(o.value) === String(currentVal)) || null;
    }

    function renderTrigger() {
      const sel = getSelectedOpt();
      trigger.innerHTML = `
        <span class="ag-cselect-val">
          ${sel?.color ? `<span class="ag-color-dot" style="background:${sel.color};"></span>` : (sel?.icon ? svg(sel.icon, 14) : '')}
          <span class="ag-cselect-text ${!sel ? 'is-placeholder' : ''}">${esc(sel ? sel.label : placeholder)}</span>
        </span>
        <span class="ag-cselect-chev">${svg('chevD', 14)}</span>
      `;
    }
    renderTrigger();

    let popup = null;
    let focusIdx = -1;
    let query = '';
    let filteredOpts = options.slice();

    function closeMenu() {
      if (!popup) return;
      popup.remove();
      popup = null;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.classList.remove('is-open');
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    }

    function onOutside(e) {
      if (!popup?.contains(e.target) && !trigger.contains(e.target)) {
        closeActivePopup();
      }
    }

    function selectOption(opt) {
      currentVal = opt.value;
      hidden.value = currentVal;
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
      renderTrigger();
      closeActivePopup();
      onChange(currentVal, opt);
      trigger.focus();
    }

    function renderList() {
      if (!popup) return;
      const listEl = popup.querySelector('.ag-cselect-list');
      const q = norm(query);
      filteredOpts = q ? options.filter(o => norm(o.label + ' ' + (o.group || '')).includes(q)) : options.slice();

      if (!filteredOpts.length) {
        listEl.innerHTML = `<div class="ag-cselect-empty">Nenhuma opção encontrada</div>`;
        return;
      }

      let html = '';
      let lastGroup = null;
      filteredOpts.forEach((o, idx) => {
        if (o.group && o.group !== lastGroup) {
          lastGroup = o.group;
          html += `<div class="ag-cselect-group-lbl">${esc(o.group)}</div>`;
        }
        const isSel = String(o.value) === String(currentVal);
        const isFoc = idx === focusIdx;
        html += `
          <button type="button" class="ag-cselect-opt ${isSel ? 'is-selected' : ''} ${isFoc ? 'is-focused' : ''}" role="option" aria-selected="${isSel}" data-idx="${idx}">
            <span class="ag-cselect-opt-left">
              ${o.color ? `<span class="ag-color-dot" style="background:${o.color};"></span>` : (o.icon ? svg(o.icon, 14) : '')}
              <span class="ag-cselect-opt-lbl">${esc(o.label)}</span>
              ${o.meta ? `<span class="ag-cselect-opt-meta">${esc(o.meta)}</span>` : ''}
            </span>
            <span class="ag-cselect-check">${isSel ? svg('check', 14) : ''}</span>
          </button>
        `;
      });
      listEl.innerHTML = html;

      listEl.querySelectorAll('.ag-cselect-opt').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const opt = filteredOpts[Number(btn.dataset.idx)];
          if (opt) selectOption(opt);
        });
      });

      const focEl = listEl.querySelector('.ag-cselect-opt.is-focused') || listEl.querySelector('.ag-cselect-opt.is-selected');
      focEl?.scrollIntoView({ block: 'nearest' });
    }

    function onKey(e) {
      if (!popup) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeActivePopup(); trigger.focus(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusIdx = Math.min(filteredOpts.length - 1, focusIdx + 1);
        renderList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusIdx = Math.max(0, focusIdx - 1);
        renderList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = filteredOpts[focusIdx >= 0 ? focusIdx : 0];
        if (target) selectOption(target);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const searchInp = popup.querySelector('.ag-cselect-search');
        if (searchInp && document.activeElement !== searchInp) {
          searchInp.focus();
        } else if (!searchInp) {
          // Type-ahead rápido sem caixa de busca
          const matchIdx = filteredOpts.findIndex(o => norm(o.label).startsWith(norm(e.key)));
          if (matchIdx >= 0) { focusIdx = matchIdx; renderList(); }
        }
      }
    }

    function openMenu() {
      if (popup) { closeActivePopup(); return; }
      closeActivePopup();
      query = '';
      focusIdx = Math.max(0, options.findIndex(o => String(o.value) === String(currentVal)));

      const showSearch = searchable === true || (searchable === null && options.length > 7);
      popup = makePortal('ag-cselect-menu');
      popup.setAttribute('role', 'listbox');
      popup.innerHTML = `
        ${showSearch ? `
          <div class="ag-cselect-search-wrap">
            ${svg('search', 13)}
            <input type="text" class="ag-cselect-search" placeholder="Filtrar opções…" aria-label="Filtrar opções">
          </div>
        ` : ''}
        <div class="ag-cselect-list"></div>
      `;

      renderList();
      placePopup(popup, trigger, { matchWidth: true, minWidth: 190 });
      trigger.setAttribute('aria-expanded', 'true');
      trigger.classList.add('is-open');

      const searchInp = popup.querySelector('.ag-cselect-search');
      if (searchInp) {
        searchInp.addEventListener('input', () => {
          query = searchInp.value;
          focusIdx = 0;
          renderList();
        });
        setTimeout(() => searchInp.focus(), 20);
      }

      let bindTimer = null;
      const closeMenuSafe = () => {
        if (bindTimer) { clearTimeout(bindTimer); bindTimer = null; }
        closeMenu();
      };
      activePopup = { close: closeMenuSafe };
      bindTimer = setTimeout(() => {
        bindTimer = null;
        if (!popup || !popup.isConnected) return;
        document.addEventListener('pointerdown', onOutside);
        document.addEventListener('keydown', onKey);
      }, 0);
    }

    trigger.addEventListener('click', (e) => { e.stopPropagation(); openMenu(); });
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
    });

    wrap.getValue = () => currentVal;
    wrap.setValue = (val, silent = true) => {
      currentVal = val;
      hidden.value = val;
      renderTrigger();
      if (!silent) onChange(val, getSelectedOpt());
    };
    wrap.open = openMenu;
    return wrap;
  }

  /* ==========================================================================
     3.2 SELETOR DE DATA PERSONALIZADO (AgDatePicker)
     - Popover escuro 280px, células 36x36, círculo no selecionado, anel em hoje
     - Modo intervalo com faixa contínua, atalhos no rodapé, máscara dd/mm/aaaa
     ========================================================================== */
  function formatBrDate(ymdStr) {
    if (!ymdStr || !/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return '';
    const [y, m, d] = ymdStr.split('-');
    return `${d}/${m}/${y}`;
  }

  function parseBrDate(brStr) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(brStr || '').trim());
    if (!m) return null;
    const d = +m[1], mo = +m[2], y = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return ymd(dt);
  }

  function createDatePicker(opts) {
    const {
      id,
      value: initVal = '',
      placeholder = 'dd/mm/aaaa',
      ariaLabel = 'Data',
      getRange = null, // () => ({ start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', accent: '#38bdf8' })
      onChange = () => {}
    } = opts;

    let currentVal = initVal;
    const wrap = document.createElement('div');
    wrap.className = 'ag-cdate';

    // Hidden input mantendo YYYY-MM-DD para compatibilidade
    const hidden = document.createElement('input');
    hidden.type = 'hidden';
    if (id) hidden.id = id;
    hidden.value = currentVal;
    wrap.appendChild(hidden);

    const field = document.createElement('div');
    field.className = 'ag-cdate-field';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ag-cdate-input';
    input.placeholder = placeholder;
    input.maxLength = 10;
    input.value = formatBrDate(currentVal);
    input.setAttribute('aria-label', ariaLabel);
    input.setAttribute('autocomplete', 'off');

    const iconBtn = document.createElement('button');
    iconBtn.type = 'button';
    iconBtn.className = 'ag-cdate-btn';
    iconBtn.setAttribute('aria-label', 'Abrir calendário');
    iconBtn.innerHTML = svg('calendar', 14);

    field.appendChild(input);
    field.appendChild(iconBtn);
    wrap.appendChild(field);

    let popup = null;
    const safeDateFromYmd = (v) => {
      const parsed = v ? parseYmd(v) : null;
      return (parsed instanceof Date && !isNaN(parsed.getTime())) ? parsed : new Date();
    };
    let viewDate = safeDateFromYmd(currentVal);
    let mode = 'days'; // 'days' | 'months' | 'years'

    // Máscara dd/mm/aaaa ao digitar
    input.addEventListener('input', () => {
      let digits = input.value.replace(/\D/g, '').slice(0, 8);
      let masked = digits;
      if (digits.length > 4) masked = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
      else if (digits.length > 2) masked = `${digits.slice(0, 2)}/${digits.slice(2)}`;
      input.value = masked;

      if (digits.length === 8) {
        const parsed = parseBrDate(masked);
        if (parsed) {
          field.classList.remove('is-invalid');
          commitValue(parsed, false);
          viewDate = parseYmd(parsed);
          if (popup) renderPopup();
        } else {
          field.classList.add('is-invalid');
        }
      } else if (digits.length === 0) {
        field.classList.remove('is-invalid');
        commitValue('', false);
      }
    });

    input.addEventListener('blur', () => {
      if (input.value && !parseBrDate(input.value)) {
        field.classList.add('is-invalid');
      } else {
        field.classList.remove('is-invalid');
      }
    });

    function commitValue(ymdStr, syncText = true) {
      currentVal = ymdStr || '';
      hidden.value = currentVal;
      if (syncText) input.value = formatBrDate(currentVal);
      field.classList.remove('is-invalid');
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
      onChange(currentVal);
    }

    // Permite alteração programática em #ag-ed-end-date + dispatchEvent('change') (compatibilidade)
    hidden.addEventListener('change', () => {
      if (hidden.value !== currentVal) {
        currentVal = hidden.value;
        input.value = formatBrDate(currentVal);
        if (currentVal) viewDate = safeDateFromYmd(currentVal);
      }
    });

    function closeCal() {
      if (!popup) return;
      popup.remove();
      popup = null;
      field.classList.remove('is-open');
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    }

    function onOutside(e) {
      if (!popup?.contains(e.target) && !wrap.contains(e.target)) closeActivePopup();
    }

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeActivePopup(); input.focus(); }
    }

    function renderPopup() {
      if (!popup) return;
      const y = viewDate.getFullYear(), m = viewDate.getMonth();
      const today = new Date();
      const rng = typeof getRange === 'function' ? getRange() : null;
      const accent = (rng && rng.accent) || '#38bdf8';
      popup.style.setProperty('--dp-accent', accent);

      let bodyHtml = '';
      let headerLabel = '';

      if (mode === 'days') {
        headerLabel = `${MESES[m]} ${y}`;
        const firstDay = new Date(y, m, 1);
        const startCal = startOfWeek(firstDay, config().semanaComeca);
        const endCal = addDays(startCal, 41);

        // Pontinhos nos dias que já têm eventos
        const monthOccs = occurrences(startOfDay(startCal), endOfDay(endCal));
        const hasEventSet = new Set();
        monthOccs.forEach(o => {
          for (let d = startOfDay(o.start); d <= startOfDay(o.end); d = addDays(d, 1)) hasEventSet.add(ymd(d));
        });

        const wdays = Array.from({ length: 7 }, (_, i) => DIAS_CURTOS[(i + config().semanaComeca) % 7]);
        let cells = '';
        for (let i = 0; i < 42; i++) {
          const d = addDays(startCal, i);
          const k = ymd(d);
          const isOther = d.getMonth() !== m;
          const isTod = sameDay(d, today);
          const isWk = d.getDay() === 0 || d.getDay() === 6;
          const isSel = k === currentVal;

          let rangeCls = '';
          if (rng && rng.start && rng.end && rng.start <= rng.end) {
            if (k === rng.start && k === rng.end) rangeCls = 'is-range-single';
            else if (k === rng.start) rangeCls = 'is-range-start';
            else if (k === rng.end) rangeCls = 'is-range-end';
            else if (k > rng.start && k < rng.end) rangeCls = 'is-range-mid';
          }

          cells += `
            <button type="button" class="ag-dp-cell ${isOther ? 'is-other' : ''} ${isWk ? 'is-wk' : ''} ${isTod ? 'is-today' : ''} ${isSel ? 'is-selected' : ''} ${rangeCls}" data-dp-date="${k}">
              <span>${d.getDate()}</span>
              ${hasEventSet.has(k) ? '<span class="ag-dp-dot"></span>' : ''}
            </button>
          `;
        }
        bodyHtml = `
          <div class="ag-dp-weekdays">${wdays.map(w => `<span>${w[0]}</span>`).join('')}</div>
          <div class="ag-dp-grid">${cells}</div>
        `;
      } else if (mode === 'months') {
        headerLabel = `${y}`;
        bodyHtml = `
          <div class="ag-dp-months">
            ${MESES_CURTOS.map((mn, idx) => `<button type="button" class="ag-dp-pill ${idx === m ? 'is-active' : ''}" data-dp-month="${idx}">${mn}</button>`).join('')}
          </div>
        `;
      } else {
        const baseY = Math.floor(y / 12) * 12;
        headerLabel = `${baseY} – ${baseY + 11}`;
        bodyHtml = `
          <div class="ag-dp-months">
            ${Array.from({ length: 12 }, (_, i) => {
              const yr = baseY + i;
              return `<button type="button" class="ag-dp-pill ${yr === y ? 'is-active' : ''}" data-dp-year="${yr}">${yr}</button>`;
            }).join('')}
          </div>
        `;
      }

      popup.innerHTML = `
        <span class="ag-pop-caret" aria-hidden="true"></span>
        <div class="ag-dp-header">
          <button type="button" class="ag-dp-nav" data-dp-nav="-1" aria-label="Anterior">${svg('chevL', 14)}</button>
          <button type="button" class="ag-dp-title" id="ag-dp-mode-btn">${esc(headerLabel)}</button>
          <button type="button" class="ag-dp-nav" data-dp-nav="1" aria-label="Próximo">${svg('chevR', 14)}</button>
        </div>
        ${bodyHtml}
        <div class="ag-dp-footer">
          <button type="button" class="ag-dp-quick" data-dp-quick="today">Hoje</button>
          <button type="button" class="ag-dp-quick" data-dp-quick="tomorrow">Amanhã</button>
          <button type="button" class="ag-dp-quick" data-dp-quick="nextweek">Próx. semana</button>
          <button type="button" class="ag-dp-quick is-clear" data-dp-quick="clear">Limpar</button>
        </div>
      `;

      popup.querySelectorAll('[data-dp-nav]').forEach(b => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const d = Number(b.dataset.dpNav);
          if (mode === 'days') viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + d, 1);
          else if (mode === 'months') viewDate = new Date(viewDate.getFullYear() + d, viewDate.getMonth(), 1);
          else viewDate = new Date(viewDate.getFullYear() + d * 12, viewDate.getMonth(), 1);
          renderPopup();
        });
      });

      popup.querySelector('#ag-dp-mode-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        mode = mode === 'days' ? 'months' : mode === 'months' ? 'years' : 'days';
        renderPopup();
      });

      popup.querySelectorAll('[data-dp-date]').forEach(b => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          commitValue(b.dataset.dpDate, true);
          closeActivePopup();
        });
      });

      popup.querySelectorAll('[data-dp-month]').forEach(b => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          viewDate = new Date(viewDate.getFullYear(), Number(b.dataset.dpMonth), 1);
          mode = 'days';
          renderPopup();
        });
      });

      popup.querySelectorAll('[data-dp-year]').forEach(b => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          viewDate = new Date(Number(b.dataset.dpYear), viewDate.getMonth(), 1);
          mode = 'months';
          renderPopup();
        });
      });

      popup.querySelectorAll('[data-dp-quick]').forEach(b => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const q = b.dataset.dpQuick;
          const t = new Date();
          if (q === 'today') commitValue(ymd(t), true);
          else if (q === 'tomorrow') commitValue(ymd(addDays(t, 1)), true);
          else if (q === 'nextweek') commitValue(ymd(addDays(t, 7)), true);
          else commitValue('', true);
          closeActivePopup();
        });
      });
    }

    function openCal() {
      if (popup) { closeActivePopup(); return; }
      closeActivePopup();
      mode = 'days';
      viewDate = safeDateFromYmd(currentVal);
      popup = makePortal('ag-dp-popover');
      popup.setAttribute('role', 'dialog');
      popup.setAttribute('aria-label', 'Seletor de data');
      renderPopup();
      placePopup(popup, field, { bottomSheetOnMobile: true, gap: 8 });
      field.classList.add('is-open');

      let bindTimer = null;
      const closeCalSafe = () => {
        if (bindTimer) { clearTimeout(bindTimer); bindTimer = null; }
        closeCal();
      };
      activePopup = { close: closeCalSafe };
      bindTimer = setTimeout(() => {
        bindTimer = null;
        if (!popup || !popup.isConnected) return;
        document.addEventListener('pointerdown', onOutside);
        document.addEventListener('keydown', onKey);
      }, 0);
    }

    iconBtn.addEventListener('click', (e) => { e.stopPropagation(); openCal(); });
    input.addEventListener('click', (e) => { e.stopPropagation(); if (!popup) openCal(); });

    wrap.getValue = () => currentVal;
    wrap.isInvalid = () => field.classList.contains('is-invalid') || (Boolean(input.value.trim()) && !parseBrDate(input.value));
    wrap.focusInput = () => input.focus();
    wrap.setValue = (val, silent = true) => {
      currentVal = val || '';
      hidden.value = currentVal;
      input.value = formatBrDate(currentVal);
      if (currentVal) viewDate = safeDateFromYmd(currentVal);
      field.classList.remove('is-invalid');
      if (!silent) onChange(currentVal);
    };
    wrap.open = openCal;
    return wrap;
  }

  /* ==========================================================================
     3.3 SELETOR DE HORA PERSONALIZADO (AgTimePicker)
     - Passos de 15 min, rolagem automática até o horário atual
     - Duração ao lado na hora de término ("09:30 · 30 min", "10:00 · 1 h")
     - Aceita digitação livre ("930" -> "09:30", "14" -> "14:00")
     ========================================================================== */
  function parseSmartTime(raw) {
    const clean = String(raw || '').trim().replace(/[^\d:h]/gi, '').replace(/h/i, ':');
    if (!clean) return null;
    let h = 0, m = 0;
    if (clean.includes(':')) {
      const [hh, mm] = clean.split(':');
      h = parseInt(hh, 10);
      m = mm ? parseInt(mm.slice(0, 2), 10) : 0;
    } else if (clean.length <= 2) {
      h = parseInt(clean, 10); m = 0;
    } else if (clean.length === 3) {
      h = parseInt(clean[0], 10); m = parseInt(clean.slice(1), 10);
    } else {
      h = parseInt(clean.slice(0, 2), 10); m = parseInt(clean.slice(2, 4), 10);
    }
    if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return `${pad(h)}:${pad(m)}`;
  }

  function hmToMinutes(hmStr) {
    if (!hmStr) return 0;
    const [h, m] = hmStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  function fmtDeltaMin(diff) {
    if (diff <= 0) return '';
    const h = Math.floor(diff / 60), m = diff % 60;
    if (h > 0 && m > 0) return `${h} h ${m} min`;
    if (h > 0) return `${h} h`;
    return `${m} min`;
  }

  function createTimePicker(opts) {
    const {
      id,
      value: initVal = '09:00',
      ariaLabel = 'Horário',
      getStartRef = null, // () => '09:00' para exibir duração na hora de término
      onChange = () => {}
    } = opts;

    let currentVal = initVal;
    const wrap = document.createElement('div');
    wrap.className = 'ag-ctime';

    const hidden = document.createElement('input');
    hidden.type = 'hidden';
    if (id) hidden.id = id;
    hidden.value = currentVal;
    wrap.appendChild(hidden);

    const field = document.createElement('div');
    field.className = 'ag-ctime-field';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ag-ctime-input';
    input.placeholder = '00:00';
    input.maxLength = 5;
    input.value = currentVal;
    input.setAttribute('aria-label', ariaLabel);
    input.setAttribute('autocomplete', 'off');

    const iconBtn = document.createElement('button');
    iconBtn.type = 'button';
    iconBtn.className = 'ag-ctime-btn';
    iconBtn.setAttribute('aria-label', 'Escolher horário');
    iconBtn.innerHTML = svg('clock', 14);

    field.appendChild(input);
    field.appendChild(iconBtn);
    wrap.appendChild(field);

    let popup = null;
    let focusIdx = -1;
    let slots = [];

    function commitTime(hmStr) {
      currentVal = hmStr;
      hidden.value = hmStr;
      input.value = hmStr;
      field.classList.remove('is-invalid');
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
      onChange(currentVal);
    }

    hidden.addEventListener('change', () => {
      if (hidden.value !== currentVal) {
        currentVal = hidden.value;
        input.value = currentVal;
      }
    });

    // Aceita digitação livre ("930" -> "09:30") ao pressionar Enter ou perder foco
    const parseAndApplyTyped = () => {
      const parsed = parseSmartTime(input.value);
      if (parsed) {
        commitTime(parsed);
      } else {
        input.value = currentVal;
      }
    };

    input.addEventListener('blur', parseAndApplyTyped);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        parseAndApplyTyped();
        closeActivePopup();
      } else if (e.key === 'ArrowDown' && !popup) {
        e.preventDefault();
        openList();
      }
    });

    function closeList() {
      if (!popup) return;
      popup.remove();
      popup = null;
      field.classList.remove('is-open');
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    }

    function onOutside(e) {
      if (!popup?.contains(e.target) && !wrap.contains(e.target)) closeActivePopup();
    }

    function onKey(e) {
      if (!popup) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeActivePopup(); input.focus(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusIdx = Math.min(slots.length - 1, focusIdx + 1);
        highlightFocused();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusIdx = Math.max(0, focusIdx - 1);
        highlightFocused();
      } else if (e.key === 'Enter' && focusIdx >= 0 && slots[focusIdx]) {
        e.preventDefault();
        commitTime(slots[focusIdx].time);
        closeActivePopup();
      }
    }

    function highlightFocused() {
      if (!popup) return;
      popup.querySelectorAll('.ag-tp-opt').forEach((el, i) => el.classList.toggle('is-focused', i === focusIdx));
      popup.querySelector('.ag-tp-opt.is-focused')?.scrollIntoView({ block: 'nearest' });
    }

    function openList() {
      if (popup) { closeActivePopup(); return; }
      closeActivePopup();

      const startRef = typeof getStartRef === 'function' ? getStartRef() : null;
      const refMin = startRef ? hmToMinutes(startRef) : null;

      slots = [];
      for (let m = 0; m < 24 * 60; m += 15) {
        if (refMin != null && m <= refMin) continue;
        const t = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
        const dur = refMin != null ? fmtDeltaMin(m - refMin) : '';
        slots.push({ time: t, dur });
      }
      // Fallback caso startRef seja 23:45
      if (!slots.length) slots.push({ time: '23:59', dur: '' });

      focusIdx = slots.findIndex(s => s.time === currentVal);
      if (focusIdx < 0) {
        const curMin = hmToMinutes(currentVal);
        focusIdx = Math.max(0, slots.findIndex(s => hmToMinutes(s.time) >= curMin));
      }

      popup = makePortal('ag-tp-popover');
      popup.setAttribute('role', 'listbox');
      popup.setAttribute('aria-label', ariaLabel);
      popup.innerHTML = slots.map((s, idx) => {
        const isSel = s.time === currentVal;
        return `
          <button type="button" class="ag-tp-opt ${isSel ? 'is-selected' : ''}" role="option" aria-selected="${isSel}" data-idx="${idx}">
            <span class="ag-tp-time">${s.time}</span>
            ${s.dur ? `<span class="ag-tp-dur">· ${s.dur}</span>` : ''}
            <span class="ag-tp-check">${isSel ? svg('check', 13) : ''}</span>
          </button>
        `;
      }).join('');

      placePopup(popup, field, { matchWidth: true, minWidth: startRef ? 168 : 120 });
      field.classList.add('is-open');

      popup.querySelectorAll('.ag-tp-opt').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const s = slots[Number(btn.dataset.idx)];
          if (s) commitTime(s.time);
          closeActivePopup();
        });
      });

      // Rolagem automática até o horário selecionado
      const selEl = popup.querySelector('.ag-tp-opt.is-selected') || popup.querySelectorAll('.ag-tp-opt')[focusIdx];
      if (selEl) selEl.scrollIntoView({ block: 'center' });

      let bindTimer = null;
      const closeListSafe = () => {
        if (bindTimer) { clearTimeout(bindTimer); bindTimer = null; }
        closeList();
      };
      activePopup = { close: closeListSafe };
      bindTimer = setTimeout(() => {
        bindTimer = null;
        if (!popup || !popup.isConnected) return;
        document.addEventListener('pointerdown', onOutside);
        document.addEventListener('keydown', onKey);
      }, 0);
    }

    iconBtn.addEventListener('click', (e) => { e.stopPropagation(); openList(); });
    input.addEventListener('click', (e) => { e.stopPropagation(); if (!popup) openList(); });

    wrap.getValue = () => currentVal;
    wrap.setValue = (val, silent = true) => {
      currentVal = val || '09:00';
      hidden.value = currentVal;
      input.value = currentVal;
      if (!silent) onChange(currentVal);
    };
    return wrap;
  }

  /* ==========================================================================
     3.4 DROPDOWN "REPETIR" + MINI PAINEL "PERSONALIZAR…" (AgRepeatPicker)
     ========================================================================== */
  function createRepeatPicker(opts) {
    const {
      value: initRec = null, // null | { freq, intervalo, diasSemana, ate, quantidade }
      getRefDate = () => new Date(),
      onChange = () => {}
    } = opts;

    const wrap = document.createElement('div');
    wrap.className = 'ag-crepeat';

    const safeRefDate = () => {
      try {
        const d = typeof getRefDate === 'function' ? getRefDate() : null;
        return (d instanceof Date && !isNaN(d.getTime())) ? d : new Date();
      } catch (_) { return new Date(); }
    };
    const refD = safeRefDate();

    let mode = 'none'; // 'none' | 'diaria' | 'semanal' | 'mensal' | 'custom'
    let customState = {
      freq: initRec?.freq || 'semanal',
      intervalo: initRec?.intervalo || 1,
      diasSemana: Array.isArray(initRec?.diasSemana) && initRec.diasSemana.length ? initRec.diasSemana.slice() : [refD.getDay()],
      endMode: initRec?.ate ? 'date' : initRec?.quantidade ? 'count' : 'never',
      ate: initRec?.ate || '',
      quantidade: initRec?.quantidade || 10
    };

    if (initRec && initRec.freq) {
      const isStandard = (initRec.intervalo || 1) === 1 && !initRec.ate && !initRec.quantidade &&
        (initRec.freq !== 'semanal' || (initRec.diasSemana || []).length <= 1);
      mode = isStandard ? initRec.freq : 'custom';
    }

    const weekdayName = DIAS[refD.getDay()];
    const dayNum = refD.getDate();

    const mainSelect = createSelect({
      id: 'ag-ed-repeat',
      value: mode,
      ariaLabel: 'Repetição do evento',
      searchable: false,
      options: [
        { value: 'none', label: 'Não repete', icon: 'x' },
        { value: 'diaria', label: 'Todos os dias', icon: 'repeat' },
        { value: 'semanal', label: `Toda semana (${weekdayName})`, icon: 'repeat' },
        { value: 'mensal', label: `Todo mês (dia ${dayNum})`, icon: 'repeat' },
        { value: 'custom', label: 'Personalizar…', icon: 'sliders' }
      ],
      onChange: (val) => {
        mode = val;
        if (val !== 'none' && val !== 'custom') {
          customState.freq = val;
          customState.intervalo = 1;
          customState.endMode = 'never';
          customState.ate = '';
          customState.quantidade = null;
        }
        renderCustomPanel();
        onChange(getRecurrenceValue());
      }
    });

    const customPanel = document.createElement('div');
    customPanel.className = 'ag-crepeat-panel';
    wrap.appendChild(mainSelect);
    wrap.appendChild(customPanel);

    const DAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

    function renderCustomPanel() {
      if (mode !== 'custom') {
        customPanel.style.display = 'none';
        customPanel.innerHTML = '';
        return;
      }
      customPanel.style.display = 'flex';
      customPanel.innerHTML = `
        <div class="ag-crepeat-row">
          <span class="ag-label" style="white-space:nowrap;">A cada</span>
          <input type="number" min="1" max="30" class="ag-input" id="ag-rec-int" value="${customState.intervalo}" style="width:64px !important; text-align:center !important;">
          <div id="ag-rec-freq-slot" style="flex:1;"></div>
        </div>
        <div class="ag-crepeat-days" id="ag-rec-days-row" style="${customState.freq === 'semanal' ? '' : 'display:none;'}">
          <span class="ag-label">Repetir nos dias</span>
          <div class="ag-day-circles">
            ${DAY_LETTERS.map((ltr, idx) => `
              <button type="button" class="ag-day-circle ${customState.diasSemana.includes(idx) ? 'is-active' : ''}" data-wd="${idx}" aria-pressed="${customState.diasSemana.includes(idx)}" title="${DIAS[idx]}">${ltr}</button>
            `).join('')}
          </div>
        </div>
        <div class="ag-crepeat-end">
          <span class="ag-label">Termina</span>
          <div id="ag-rec-end-slot"></div>
          <div id="ag-rec-end-extra" style="margin-top:6px;"></div>
        </div>
      `;

      // Frequência (AgSelect)
      const freqSel = createSelect({
        value: customState.freq,
        compact: true,
        searchable: false,
        options: [
          { value: 'diaria', label: 'dia(s)' },
          { value: 'semanal', label: 'semana(s)' },
          { value: 'mensal', label: 'mês(es)' }
        ],
        onChange: (v) => {
          customState.freq = v;
          customPanel.querySelector('#ag-rec-days-row').style.display = v === 'semanal' ? '' : 'none';
          onChange(getRecurrenceValue());
        }
      });
      customPanel.querySelector('#ag-rec-freq-slot').appendChild(freqSel);

      customPanel.querySelector('#ag-rec-int').addEventListener('change', (e) => {
        customState.intervalo = Math.max(1, parseInt(e.target.value, 10) || 1);
        onChange(getRecurrenceValue());
      });

      customPanel.querySelectorAll('.ag-day-circle').forEach(btn => {
        btn.addEventListener('click', () => {
          const wd = Number(btn.dataset.wd);
          if (customState.diasSemana.includes(wd)) {
            if (customState.diasSemana.length > 1) customState.diasSemana = customState.diasSemana.filter(x => x !== wd);
          } else {
            customState.diasSemana.push(wd);
          }
          btn.classList.toggle('is-active', customState.diasSemana.includes(wd));
          btn.setAttribute('aria-pressed', String(customState.diasSemana.includes(wd)));
          onChange(getRecurrenceValue());
        });
      });

      const renderEndExtra = () => {
        const extra = customPanel.querySelector('#ag-rec-end-extra');
        extra.innerHTML = '';
        if (customState.endMode === 'date') {
          const dp = createDatePicker({
            value: customState.ate || ymd(addDays(getRefDate(), 30)),
            ariaLabel: 'Data final da repetição',
            onChange: (v) => { customState.ate = v; onChange(getRecurrenceValue()); }
          });
          customState.ate = dp.getValue();
          extra.appendChild(dp);
        } else if (customState.endMode === 'count') {
          extra.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px;">
              <input type="number" min="1" max="100" class="ag-input" id="ag-rec-count" value="${customState.quantidade || 10}" style="width:76px !important;">
              <span class="ag-label">ocorrências</span>
            </div>
          `;
          extra.querySelector('#ag-rec-count').addEventListener('change', (e) => {
            customState.quantidade = Math.max(1, parseInt(e.target.value, 10) || 1);
            onChange(getRecurrenceValue());
          });
        }
      };

      const endSel = createSelect({
        value: customState.endMode,
        compact: true,
        searchable: false,
        options: [
          { value: 'never', label: 'Nunca' },
          { value: 'date', label: 'Em uma data' },
          { value: 'count', label: 'Após N ocorrências' }
        ],
        onChange: (v) => {
          customState.endMode = v;
          renderEndExtra();
          onChange(getRecurrenceValue());
        }
      });
      customPanel.querySelector('#ag-rec-end-slot').appendChild(endSel);
      renderEndExtra();
    }

    renderCustomPanel();

    function getRecurrenceValue() {
      if (mode === 'none') return null;
      const d0 = getRefDate();
      if (mode !== 'custom') {
        return {
          freq: mode,
          intervalo: 1,
          diasSemana: mode === 'semanal' ? [d0.getDay()] : [],
          ate: null,
          quantidade: null,
          excecoes: initRec?.excecoes || [],
          ocorrencias: initRec?.ocorrencias || {}
        };
      }
      return {
        freq: customState.freq,
        intervalo: customState.intervalo || 1,
        diasSemana: customState.freq === 'semanal' ? customState.diasSemana.slice() : [],
        ate: customState.endMode === 'date' ? (customState.ate || null) : null,
        quantidade: customState.endMode === 'count' ? (customState.quantidade || 10) : null,
        excecoes: initRec?.excecoes || [],
        ocorrencias: initRec?.ocorrencias || {}
      };
    }

    wrap.getValue = getRecurrenceValue;
    return wrap;
  }

  /* Exportação pública dos componentes */
  window.PrescriptAgenda = window.PrescriptAgenda || {};
  window.PrescriptAgenda.components = {
    createSelect,
    createDatePicker,
    createTimePicker,
    createRepeatPicker,
    closeActivePopup,
    formatBrDate,
    parseBrDate,
    parseSmartTime
  };
})();
