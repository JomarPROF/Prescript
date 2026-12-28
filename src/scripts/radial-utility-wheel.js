/* ==========================================================================
   RODA DE UTILITÁRIOS — LIQUID GLASS RADIAL MENU (radial-utility-wheel.js)
   Segure o botão direito do mouse → mova para a ferramenta → solte para executar.
   Configurável em Configurações → Teclas de Atalho (pode ser desativada).
   ========================================================================== */
(function () {
  'use strict';

  const LS_ENABLED = 'prescript_radial_wheel_enabled';
  const LS_LAST_RX = 'prescript_last_prescription_v1';

  const HOLD_DELAY_DEFAULT = 140;
  const HOLD_DELAY_INPUT = 210;
  const DRAG_OPEN_DIST = 18;
  const DEADZONE_RADIUS = 38;
  const ITEM_RADIUS = 79;
  const WHEEL_HALF = 122;
  const EDGE_MARGIN = 18;

  const ICONS = {
    print: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    copy: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    lme: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`,
    rx: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
    trash: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    history: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>`,
    ward: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>`
  };

  function polarToXY(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  }

  function buildWedgePath(cx, cy, rInner, rOuter, startDeg, endDeg) {
    const p1 = polarToXY(cx, cy, rOuter, startDeg);
    const p2 = polarToXY(cx, cy, rOuter, endDeg);
    const p3 = polarToXY(cx, cy, rInner, endDeg);
    const p4 = polarToXY(cx, cy, rInner, startDeg);
    return [
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${rOuter} ${rOuter} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
      `A ${rInner} ${rInner} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
      'Z'
    ].join(' ');
  }

  function buildArcPath(cx, cy, r, startDeg, endDeg) {
    const p1 = polarToXY(cx, cy, r, startDeg);
    const p2 = polarToXY(cx, cy, r, endDeg);
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  function parsePtBrDateToMs(str) {
    if (!str) return 0;
    const s = String(str).trim();
    const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})(?:[\s,]+(\d{2}):(\d{2}))?/);
    if (m) {
      const dt = new Date(
        parseInt(m[3], 10),
        parseInt(m[2], 10) - 1,
        parseInt(m[1], 10),
        m[4] ? parseInt(m[4], 10) : 0,
        m[5] ? parseInt(m[5], 10) : 0
      );
      return dt.getTime() || 0;
    }
    const iso = Date.parse(s);
    return Number.isFinite(iso) ? iso : 0;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const PrescriptRadialWheel = {
    isOpen: false,
    activeIdx: -1,
    anchorX: 0,
    anchorY: 0,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastY: 0,
    isRightDown: false,
    startedOnTextInput: false,
    holdTimer: null,
    suppressContextMenu: false,
    suppressTimer: null,
    closeTimer: null,
    toastTimer: null,
    actions: [],
    rootEl: null,

    /* ---------------- Preferência (Configurações) ---------------- */
    isEnabled() {
      const ls = localStorage.getItem(LS_ENABLED);
      if (ls !== null) return ls !== 'false';
      if (window.App && window.App.config && typeof window.App.config.radialWheelEnabled === 'boolean') {
        return window.App.config.radialWheelEnabled;
      }
      return true;
    },

    setEnabled(enabled) {
      const flag = enabled !== false;
      try { localStorage.setItem(LS_ENABLED, flag ? 'true' : 'false'); } catch (_) {}
      if (window.App && window.App.config) {
        window.App.config.radialWheelEnabled = flag;
      }
      if (!flag && this.isOpen) {
        this.close(false);
      }
    },

    /* ---------------- Captura da Última Prescrição Realizada ---------------- */
    captureLastPrescriptionSnapshot(source) {
      const App = window.App;
      if (!App || !Array.isArray(App.items) || App.items.length === 0) return;
      const patientName = (App.DOM?.patientInput?.value || document.getElementById('patient-name')?.value || '').trim();
      const obs = (App.DOM?.obsInput?.value || document.getElementById('med-obs')?.value || '').trim();
      const actorKey = window.PrescriptSecurity?.getActorKey?.() || '';
      const snapshot = {
        patientName,
        items: JSON.parse(JSON.stringify(App.items)),
        obs,
        actorKey,
        savedAt: Date.now(),
        source: source || 'auto'
      };
      this._memLastRx = snapshot;
      if (App.isAnonymous || window.PrescriptRealtimeSync?.isCloudActive?.()) {
        try { localStorage.removeItem(LS_LAST_RX); } catch (_) {}
        return;
      }
      try {
        localStorage.setItem(LS_LAST_RX, JSON.stringify(snapshot));
      } catch (_) {}
    },

    getLastPrescriptionRecord() {
      const currentActor = window.PrescriptSecurity?.getActorKey?.() || '';
      // 1. Snapshot mais recente salvo em memória (nuvem/anônimo) ou localStorage (modo local)
      if (this._memLastRx && Array.isArray(this._memLastRx.items) && this._memLastRx.items.length > 0) {
        if (!this._memLastRx.actorKey || !currentActor || this._memLastRx.actorKey === currentActor) {
          return this._memLastRx;
        }
      }
      if (!window.App?.isAnonymous && !window.PrescriptRealtimeSync?.isCloudActive?.()) {
        try {
          const raw = localStorage.getItem(LS_LAST_RX);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0 &&
                (!parsed.actorKey || !currentActor || parsed.actorKey === currentActor)) {
              return parsed;
            }
          }
        } catch (_) {}
      }

      // 2. Fallback: varre App.db e encontra a prescrição mais recente registrada no prontuário
      const db = window.App && window.App.db ? window.App.db : null;
      if (!db || typeof db !== 'object') return null;

      let best = null;
      let bestTime = -1;
      for (const [patName, records] of Object.entries(db)) {
        if (!Array.isArray(records)) continue;
        for (const rec of records) {
          if (!rec || !Array.isArray(rec.items) || rec.items.length === 0) continue;
          const ts = parsePtBrDateToMs(rec.d);
          if (ts >= bestTime) {
            bestTime = ts;
            best = {
              patientName: patName,
              items: JSON.parse(JSON.stringify(rec.items)),
              obs: rec.obs || '',
              savedAt: ts
            };
          }
        }
      }
      return best;
    },

    hookHistoryCapture() {
      const wrap = (obj, methodName, tag, beforeFn) => {
        if (!obj || typeof obj[methodName] !== 'function' || obj[methodName].__rwWrapped) return;
        const orig = obj[methodName];
        const wrapped = function (...args) {
          try { beforeFn.apply(this, args); } catch (_) {}
          return orig.apply(this, args);
        };
        wrapped.__rwWrapped = true;
        // Preserva bandeiras existentes (ex.: __lmeClearWrapped)
        Object.keys(orig).forEach((k) => { wrapped[k] = orig[k]; });
        obj[methodName] = wrapped;
      };

      const applyHooks = () => {
        if (window.App) {
          wrap(window.App, 'addToDB', 'addToDB', () => this.captureLastPrescriptionSnapshot('addToDB'));
          wrap(window.App, 'executeDirectPrint', 'print', () => this.captureLastPrescriptionSnapshot('print'));
          wrap(window.App, 'confirmNextPatient', 'nextPatient', () => this.captureLastPrescriptionSnapshot('nextPatient'));
          wrap(window.App, 'confirmClear', 'confirmClear', () => this.captureLastPrescriptionSnapshot('clear'));
          wrap(window.App, 'switchProfile', 'switchProfile', () => {
            this._memLastRx = null;
            this.close(false);
            try { localStorage.removeItem(LS_LAST_RX); } catch (_) {}
          });
          wrap(window.App, 'logout', 'logout', () => {
            this._memLastRx = null;
            this.close(false);
            try { localStorage.removeItem(LS_LAST_RX); } catch (_) {}
          });
        }
        if (window.ProntuarioPanel) {
          wrap(window.ProntuarioPanel, 'confirmClearListInline', 'trash', () => this.captureLastPrescriptionSnapshot('trash'));
        }
      };

      applyHooks();
      [700, 2400, 5200].forEach((ms) => setTimeout(applyHooks, ms));
    },

    /* ---------------- Definição Contextual das 6 Ferramentas ---------------- */
    getContextualActions() {
      const inLme = !!(window.LmeStudio && window.LmeStudio.isOpen) || document.body.classList.contains('lme-mode-active');
      const inWard = !!(window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive());

      return [
        {
          id: 'print',
          label: 'Imprimir',
          hubTitle: 'Imprimir',
          hubSub: inLme ? 'LME + 6m' : (inWard ? 'Internamento' : 'Receita'),
          icon: ICONS.print,
          danger: false,
          run: () => this.actionPrint()
        },
        {
          id: 'copy',
          label: 'Copiar',
          hubTitle: 'Copiar',
          hubSub: 'Prontuário',
          icon: ICONS.copy,
          danger: false,
          run: () => this.actionCopy()
        },
        {
          id: 'lme',
          label: inLme ? 'Prescrição' : 'Alto-Custo',
          hubTitle: inLme ? 'Prescrição' : 'Alto-Custo',
          hubSub: inLme ? 'Voltar' : 'Abrir LME',
          icon: inLme ? ICONS.rx : ICONS.lme,
          danger: false,
          run: () => this.actionToggleLme(inLme)
        },
        {
          id: 'clear',
          label: 'Apagar tudo',
          hubTitle: 'Apagar tudo',
          hubSub: 'Limpar tela',
          icon: ICONS.trash,
          danger: true,
          run: () => this.actionClearAll()
        },
        {
          id: 'last-rx',
          label: 'Última',
          hubTitle: 'Última',
          hubSub: 'Receita',
          icon: ICONS.history,
          danger: false,
          run: () => this.actionRestoreLastRx()
        },
        {
          id: 'ward',
          label: inWard ? 'Prescrição' : 'Internamento',
          hubTitle: inWard ? 'Prescrição' : 'Internamento',
          hubSub: inWard ? 'Voltar' : 'Abrir folha',
          icon: inWard ? ICONS.rx : ICONS.ward,
          danger: false,
          run: () => this.actionToggleWard(inWard)
        }
      ];
    },

    /* ---------------- Execução das Ações ---------------- */
    actionPrint() {
      if (window.LmeStudio && window.LmeStudio.isOpen) {
        window.LmeStudio.printLME();
        return;
      }
      if (window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive()) {
        if (typeof window.PrescriptInternamento.print === 'function') {
          window.PrescriptInternamento.print();
          return;
        }
      }
      if (window.App && typeof window.App.printAndSave === 'function') {
        window.App.printAndSave();
      }
    },

    actionCopy() {
      if (window.LmeStudio && window.LmeStudio.isOpen) {
        const meds = (window.LmeStudio.state.items || []).map((it, idx) => `${idx + 1}. ${it.med} — ${it.poso}`).join('\n');
        const cid = window.LmeStudio.state.cidCode ? `CID: ${window.LmeStudio.state.cidCode} (${window.LmeStudio.state.cidDesc || ''})` : '';
        const text = [cid, meds, window.LmeStudio.state.anamnese].filter(Boolean).join('\n');
        if (!text.trim()) {
          this.showToast('Nada preenchido no Alto-Custo para copiar.');
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text)
            .then(() => this.showToast('Resumo do LME copiado para a área de transferência.'))
            .catch(() => this.showToast('Não foi possível acessar a área de transferência.', { danger: true }));
        } else {
          this.showToast('Área de transferência indisponível neste navegador.', { danger: true });
        }
        return;
      }
      if (window.App && typeof window.App.copyPrescription === 'function') {
        window.App.copyPrescription();
      } else if (typeof window.copyPrescription === 'function') {
        window.copyPrescription();
      } else {
        this.showToast('Função de cópia indisponível nesta tela.');
      }
    },

    actionToggleLme(inLme) {
      if (inLme) {
        if (window.LmeStudio && typeof window.LmeStudio.exitMode === 'function') {
          window.LmeStudio.exitMode({ returnToPrescription: true });
        }
        return;
      }
      const navLme = document.getElementById('nav-item-lme');
      if (navLme) navLme.click();
      else if (window.LmeStudio && typeof window.LmeStudio.open === 'function') window.LmeStudio.open();
    },

    actionToggleWard(inWard) {
      if (inWard) {
        const navPresc = document.getElementById('nav-item-prescription');
        if (navPresc) navPresc.click();
        else if (window.PrescriptInternamento?.exitMode) window.PrescriptInternamento.exitMode(false);
        return;
      }
      const navWard = document.getElementById('nav-item-internamento');
      if (navWard) navWard.click();
    },

    actionClearAll() {
      const App = window.App;
      const inLme = !!(window.LmeStudio && window.LmeStudio.isOpen);
      const inWard = !!(window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive());

      // Salva última receita antes de apagar se houver itens na prescrição
      this.captureLastPrescriptionSnapshot('wheel-clear');

      // Snapshot completo para Desfazer (6 segundos)
      const prevRx = App ? {
        items: JSON.parse(JSON.stringify(App.items || [])),
        patientName: App.DOM?.patientInput?.value || document.getElementById('patient-name')?.value || '',
        obs: App.DOM?.obsInput?.value || document.getElementById('med-obs')?.value || '',
        lmeData: App.lmeData ? JSON.parse(JSON.stringify(App.lmeData)) : null,
        selectedExams: App.selectedExams ? Array.from(App.selectedExams) : [],
        examJustification: App.examJustification || '',
        currentPage: App.currentPage || 0
      } : null;

      const prevLmeState = window.LmeStudio ? JSON.parse(JSON.stringify(window.LmeStudio.state)) : null;
      const hasRxContent = !!(prevRx && (prevRx.items.length > 0 || prevRx.patientName.trim() || prevRx.obs.trim() || prevRx.selectedExams.length > 0 || prevRx.examJustification.trim()));
      const hasLmeContent = !!(window.LmeStudio && window.LmeStudio.hasAnyContent && window.LmeStudio.hasAnyContent());

      if (inWard && window.PrescriptInternamento && typeof window.PrescriptInternamento.clearAll === 'function') {
        window.PrescriptInternamento.clearAll();
        this.showToast('Folha de internamento limpa.', { danger: true });
        return;
      }

      if (!hasRxContent && !hasLmeContent) {
        this.showToast('A tela já está limpa.');
        return;
      }

      // Limpa Prescrição + Alto-Custo juntos
      if (App) {
        App.items = [];
        App.lmeData = null;
        App.lmeTempItems = [];
        if (App.selectedExams && typeof App.selectedExams.clear === 'function') App.selectedExams.clear();
        App.examJustification = '';
        if (App.DOM?.patientInput) App.DOM.patientInput.value = '';
        else {
          const pIn = document.getElementById('patient-name');
          if (pIn) pIn.value = '';
        }
        if (App.DOM?.obsInput) App.DOM.obsInput.value = '';
        else {
          const oIn = document.getElementById('med-obs');
          if (oIn) oIn.value = '';
        }
      }

      if (window.LmeStudio && typeof window.LmeStudio.clearFromExternalReset === 'function') {
        window.LmeStudio.clearFromExternalReset();
      } else {
        try { localStorage.removeItem('prescript_lme_draft_v1'); } catch (_) {}
      }

      if (!inLme && App && typeof App.render === 'function') {
        App.currentPage = 0;
        App.render();
      }

      this.showToast('Tudo apagado.', {
        danger: true,
        undo: () => {
          if (App && prevRx) {
            App.items = prevRx.items;
            App.lmeData = prevRx.lmeData;
            if (App.selectedExams && typeof App.selectedExams.clear === 'function') {
              App.selectedExams.clear();
              (prevRx.selectedExams || []).forEach((ex) => App.selectedExams.add(ex));
            }
            App.examJustification = prevRx.examJustification || '';
            App.currentPage = prevRx.currentPage || 0;
            const pIn = App.DOM?.patientInput || document.getElementById('patient-name');
            const oIn = App.DOM?.obsInput || document.getElementById('med-obs');
            if (pIn) pIn.value = prevRx.patientName;
            if (oIn) oIn.value = prevRx.obs;
          }
          if (window.LmeStudio && prevLmeState) {
            window.LmeStudio.state = prevLmeState;
            window.LmeStudio.syncAppTempItems();
            window.LmeStudio.syncInputsFromState();
            window.LmeStudio.renderMeds();
            window.LmeStudio.renderSelectedCidChip();
            window.LmeStudio.renderTratQuickMeds();
            window.LmeStudio.checkPatientLinkAndRenewal();
            if (window.LmeStudio.isOpen) {
              window.LmeStudio.validateAndRefresh(false);
            }
          }
          if (!inLme && App && typeof App.render === 'function') {
            App.render();
          }
          if (App && typeof App.updatePrintButton === 'function') {
            App.updatePrintButton();
          }
          this.showToast('Alteração desfeita.');
        }
      });
    },

    actionRestoreLastRx() {
      const App = window.App;
      if (!App) return;

      const rec = this.getLastPrescriptionRecord();
      if (!rec || !Array.isArray(rec.items) || rec.items.length === 0) {
        this.showToast('Nenhuma receita anterior encontrada ainda.');
        return;
      }

      // Se estiver no Alto-Custo ou Internamento, retorna à Prescrição antes de restaurar
      if (window.LmeStudio && window.LmeStudio.isOpen) {
        window.LmeStudio.exitMode({ returnToPrescription: true });
      } else if (window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive()) {
        window.PrescriptInternamento.exitMode(false);
      }

      App.items = JSON.parse(JSON.stringify(rec.items));
      const pIn = App.DOM?.patientInput || document.getElementById('patient-name');
      const oIn = App.DOM?.obsInput || document.getElementById('med-obs');
      if (pIn) {
        pIn.value = rec.patientName || '';
        pIn.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (typeof window.PrescriptClosePatientSuggestions === 'function') {
        window.PrescriptClosePatientSuggestions();
      } else {
        const portalSug = document.getElementById('portal-suggestions-box');
        if (portalSug) portalSug.style.display = 'none';
      }
      if (oIn) {
        oIn.value = rec.obs || '';
      }
      App.currentPage = 0;
      if (typeof App.render === 'function') App.render();
      if (typeof App.updatePrintButton === 'function') App.updatePrintButton();

      const count = rec.items.length;
      const who = rec.patientName ? ` · ${rec.patientName}` : '';
      this.showToast(`Última receita restaurada${who} (${count} ${count === 1 ? 'item' : 'itens'}).`);
    },

    /* ---------------- DOM da Roda Liquid Glass ---------------- */
    ensureDOM() {
      if (this.rootEl && this.rootEl.isConnected) return this.rootEl;
      const root = document.createElement('div');
      root.id = 'prescript-radial-wheel';
      root.setAttribute('role', 'menu');
      root.setAttribute('aria-label', 'Roda de utilitários');
      root.setAttribute('aria-hidden', 'true');
      root.innerHTML = `
        <div class="rw-backdrop"></div>
        <div class="rw-anchor" id="rw-anchor">
          <div class="rw-ring-glass">
            <svg class="rw-svg" viewBox="0 0 244 244" aria-hidden="true">
              <g id="rw-wedges"></g>
              <g id="rw-dividers"></g>
              <g id="rw-rims"></g>
            </svg>
            <div class="rw-items-layer" id="rw-items-layer"></div>
          </div>
          <div class="rw-hub" id="rw-hub">
            <div class="rw-pointer-ring" id="rw-pointer-ring"><span class="rw-pointer-dot"></span></div>
            <span class="rw-hub-dot" aria-hidden="true"></span>
            <span class="rw-hub-title" id="rw-hub-title">Cancelar</span>
            <span class="rw-hub-sub" id="rw-hub-sub"></span>
          </div>
        </div>
      `;
      document.body.appendChild(root);
      this.rootEl = root;
      this.buildStaticSvgDividers();
      return root;
    },

    buildStaticSvgDividers() {
      const divGroup = this.rootEl?.querySelector('#rw-dividers');
      if (!divGroup) return;
      let html = '';
      for (let i = 0; i < 6; i++) {
        const angle = 240 + i * 60;
        const p1 = polarToXY(122, 122, 46, angle);
        const p2 = polarToXY(122, 122, 116, angle);
        html += `<line class="rw-divider" x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}"/>`;
      }
      divGroup.innerHTML = html;
    },

    renderActionsIntoWheel() {
      this.actions = this.getContextualActions();
      const wedgesEl = this.rootEl.querySelector('#rw-wedges');
      const rimsEl = this.rootEl.querySelector('#rw-rims');
      const itemsEl = this.rootEl.querySelector('#rw-items-layer');

      let wedgesHtml = '';
      let rimsHtml = '';
      let itemsHtml = '';

      this.actions.forEach((act, idx) => {
        const startDeg = 240 + idx * 60;
        const endDeg = startDeg + 60;
        const midDeg = startDeg + 30;
        const dangerCls = act.danger ? 'is-danger' : '';

        wedgesHtml += `<path class="rw-wedge-bg ${dangerCls}" data-rw-idx="${idx}" d="${buildWedgePath(122, 122, 40, 121, startDeg, endDeg)}"/>`;
        rimsHtml += `<path class="rw-wedge-rim ${dangerCls}" data-rw-idx="${idx}" d="${buildArcPath(122, 122, 120.5, startDeg + 4, endDeg - 4)}"/>`;

        const pos = polarToXY(0, 0, ITEM_RADIUS, midDeg);
        itemsHtml += `
          <div class="rw-item ${dangerCls}" data-rw-idx="${idx}" role="menuitem" style="--ix:${pos.x.toFixed(1)}px;--iy:${pos.y.toFixed(1)}px;--rw-stagger:${idx * 15}ms;">
            <span class="rw-item-icon">${act.icon}</span>
            <span class="rw-item-label">${escapeHtml(act.label)}</span>
          </div>
        `;
      });

      wedgesEl.innerHTML = wedgesHtml;
      rimsEl.innerHTML = rimsHtml;
      itemsEl.innerHTML = itemsHtml;
    },

    openAt(x, y) {
      if (!this.isEnabled()) return;
      const root = this.ensureDOM();
      if (this.closeTimer) {
        clearTimeout(this.closeTimer);
        this.closeTimer = null;
      }

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const pad = WHEEL_HALF + EDGE_MARGIN;
      this.anchorX = Math.max(pad, Math.min(vw - pad, x));
      this.anchorY = Math.max(pad, Math.min(vh - pad, y));

      root.style.setProperty('--rw-x', `${Math.round(this.anchorX)}px`);
      root.style.setProperty('--rw-y', `${Math.round(this.anchorY)}px`);

      this.renderActionsIntoWheel();
      this.activeIdx = -1;
      this.updateSelectionVisual(-1, 0);

      root.classList.remove('is-confirming', 'is-cancelling');
      // Força reflow limpo para animar entrada com curva ease-out
      void root.offsetWidth;
      root.classList.add('is-open');
      root.setAttribute('aria-hidden', 'false');
      this.isOpen = true;

      // Atualiza imediatamente caso o usuário já tenha movido o mouse durante o hold
      this.updatePointer(this.lastX, this.lastY);
    },

    close(confirmed) {
      if (!this.isOpen || !this.rootEl) return;
      this.isOpen = false;
      this.activeIdx = -1;

      this.rootEl.classList.remove('is-open');
      this.rootEl.classList.add(confirmed ? 'is-confirming' : 'is-cancelling');
      this.rootEl.setAttribute('aria-hidden', 'true');

      if (this.closeTimer) clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => {
        if (this.rootEl && !this.isOpen) {
          this.rootEl.classList.remove('is-confirming', 'is-cancelling');
        }
      }, 220);
    },

    updatePointer(clientX, clientY) {
      if (!this.isOpen) return;
      const dx = clientX - this.anchorX;
      const dy = clientY - this.anchorY;
      const dist = Math.hypot(dx, dy);

      if (dist < DEADZONE_RADIUS) {
        if (this.activeIdx !== -1) {
          this.activeIdx = -1;
          this.updateSelectionVisual(-1, 0);
        }
        return;
      }

      const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
      const shifted = (deg - 240 + 360) % 360;
      const idx = Math.floor(shifted / 60) % 6;
      const pointerRot = (deg + 90) % 360;

      const ring = this.rootEl?.querySelector('#rw-pointer-ring');
      if (ring) ring.style.setProperty('--rw-angle', `${pointerRot.toFixed(1)}deg`);

      if (idx !== this.activeIdx) {
        this.activeIdx = idx;
        this.updateSelectionVisual(idx, pointerRot);
      }
    },

    updateSelectionVisual(idx, pointerRot) {
      if (!this.rootEl) return;
      const act = idx >= 0 ? this.actions[idx] : null;

      this.rootEl.querySelectorAll('.rw-wedge-bg').forEach((el) => {
        el.classList.toggle('is-active', parseInt(el.dataset.rwIdx, 10) === idx);
      });
      this.rootEl.querySelectorAll('.rw-wedge-rim').forEach((el) => {
        el.classList.toggle('is-active', parseInt(el.dataset.rwIdx, 10) === idx);
      });
      this.rootEl.querySelectorAll('.rw-item').forEach((el) => {
        el.classList.toggle('is-active', parseInt(el.dataset.rwIdx, 10) === idx);
      });

      const hub = this.rootEl.querySelector('#rw-hub');
      const titleEl = this.rootEl.querySelector('#rw-hub-title');
      const subEl = this.rootEl.querySelector('#rw-hub-sub');
      const ring = this.rootEl.querySelector('#rw-pointer-ring');

      if (hub) {
        hub.classList.toggle('has-selection', !!act);
        hub.classList.toggle('is-danger', !!(act && act.danger));
      }
      if (ring && act) {
        ring.style.setProperty('--rw-angle', `${pointerRot.toFixed(1)}deg`);
      }
      if (titleEl) {
        titleEl.textContent = act ? act.hubTitle : 'Cancelar';
      }
      if (subEl) {
        subEl.textContent = act ? act.hubSub : '';
      }
    },

    /* ---------------- Verificação de Contexto Seguro para Abrir ---------------- */
    canTriggerOn(target) {
      if (!this.isEnabled()) return false;
      if (document.getElementById('boot') || !document.body.classList.contains('logged-in')) return false;
      if (window.PrescriptLGPD?.isLocked || window.PrescriptLGPD?.termsModalOpen) return false;
      if (document.body.classList.contains('lgpd-global-locked') || document.body.classList.contains('lgpd-terms-open')) return false;

      // Não abre por cima de modais bloqueantes ou tela de bloqueio LGPD
      const blockingSelectors = [
        '#prescript-global-lgpd-lock.is-open',
        '#prescript-terms-modal.is-open',
        '#prescript-pending-approval-overlay',
        '#loading-screen.is-open',
        '#logout-glass-screen.is-open',
        '#spotlight-terminal[open]',
        '#overdose-modal-pro.is-open',
        '#prescript-admin-gate',
        '#settings-pro-overlay.is-open',
        '#print-hub-modal',
        '#after-print-modal:not(.hidden)',
        '#confirm-modal',
        '#auth-modal',
        '#custom-meds-overlay.is-open'
      ];
      for (const sel of blockingSelectors) {
        const el = document.querySelector(sel);
        if (el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden') {
          return false;
        }
      }

      // Respeita elementos que possuem menu de contexto próprio do aplicativo
      if (target && target.closest('[oncontextmenu], .item-row, .sched-item, .apple-inner-card, #selected-profile-inner-card, #profile-glass-context-menu, #context-menu, #agenda-ctx-menu, .header-mini, #rx-header-unit-popover, .unit-context-menu')) {
        return false;
      }
      return true;
    },

    isTextEditableTarget(target) {
      if (!target) return false;
      const tag = target.tagName ? target.tagName.toLowerCase() : '';
      return tag === 'input' || tag === 'textarea' || !!target.closest('[contenteditable="true"]');
    },

    /* ---------------- Notificação Unificada (Canto Superior Direito) ---------------- */
    showToast(message, opts = {}) {
      const notify = window.PrescriptNotify || window.App?.showNotification;
      if (typeof notify === 'function') {
        const type = opts.danger ? 'warning' : 'info';
        const notifyOpts = typeof opts.undo === 'function'
          ? { actionLabel: 'Desfazer', onAction: opts.undo, duration: 6000 }
          : { duration: 3500 };
        notify(message, type, notifyOpts);
      }
    },

    /* ---------------- Eventos Globais de Mouse & Teclado ---------------- */
    bindEvents() {
      if (this._bound) return;
      this._bound = true;

      document.addEventListener('mousedown', (e) => {
        // Botão esquerdo com a roda aberta cancela silenciosamente
        if (e.button === 0 && this.isOpen) {
          this.isRightDown = false;
          this.close(false);
          return;
        }
        if (e.button !== 2) return;
        if (!this.canTriggerOn(e.target)) return;

        this.isRightDown = true;
        this.downX = e.clientX;
        this.downY = e.clientY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.startedOnTextInput = this.isTextEditableTarget(e.target);

        if (this.holdTimer) clearTimeout(this.holdTimer);
        const delay = this.startedOnTextInput ? HOLD_DELAY_INPUT : HOLD_DELAY_DEFAULT;
        this.holdTimer = setTimeout(() => {
          this.holdTimer = null;
          if (!this.isRightDown || !this.isEnabled()) return;
          this.suppressContextMenu = true;
          this.openAt(this.downX, this.downY);
        }, delay);
      }, true);

      document.addEventListener('mousemove', (e) => {
        this.lastX = e.clientX;
        this.lastY = e.clientY;

        if (!this.isRightDown) return;

        // Arraste rápido com botão direito fora de campo de texto abre a roda imediatamente
        if (!this.isOpen && !this.startedOnTextInput && this.holdTimer) {
          const moved = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
          if (moved >= DRAG_OPEN_DIST) {
            clearTimeout(this.holdTimer);
            this.holdTimer = null;
            this.suppressContextMenu = true;
            this.openAt(this.downX, this.downY);
            return;
          }
        }

        if (this.isOpen) {
          this.updatePointer(e.clientX, e.clientY);
        }
      }, true);

      document.addEventListener('mouseup', (e) => {
        if (e.button !== 2) return;
        this.isRightDown = false;

        if (this.holdTimer) {
          clearTimeout(this.holdTimer);
          this.holdTimer = null;
        }

        if (this.isOpen) {
          // Atualiza posição final exata antes de soltar
          this.updatePointer(e.clientX, e.clientY);
          const chosen = this.activeIdx >= 0 ? this.actions[this.activeIdx] : null;
          this.suppressContextMenu = true;
          if (this.suppressTimer) clearTimeout(this.suppressTimer);
          this.suppressTimer = setTimeout(() => { this.suppressContextMenu = false; }, 160);

          if (chosen && typeof chosen.run === 'function') {
            this.close(true);
            try { chosen.run(); } catch (err) { console.error('[RadialWheel]', err); }
          } else {
            this.close(false);
          }
        }
      }, true);

      document.addEventListener('contextmenu', (e) => {
        if (this.isOpen || this.suppressContextMenu) {
          e.preventDefault();
          e.stopPropagation();
          if (!this.isOpen) {
            this.suppressContextMenu = false;
          }
        }
      }, true);

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.isOpen) {
          e.preventDefault();
          e.stopPropagation();
          this.isRightDown = false;
          this.close(false);
        }
      }, true);

      window.addEventListener('blur', () => {
        this.isRightDown = false;
        if (this.holdTimer) { clearTimeout(this.holdTimer); this.holdTimer = null; }
        if (this.isOpen) this.close(false);
      });

      window.addEventListener('prescript:radial-wheel-config', (e) => {
        if (e && e.detail && typeof e.detail.enabled === 'boolean') {
          this.setEnabled(e.detail.enabled);
        }
      });
    },

    init() {
      this.bindEvents();
      this.hookHistoryCapture();
    }
  };

  window.PrescriptRadialWheel = PrescriptRadialWheel;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => PrescriptRadialWheel.init());
  } else {
    PrescriptRadialWheel.init();
  }
})();
