/**
 * ============================================================================
 * PRESCRIPT — CONFORMIDADE LGPD, BLOQUEIO 2 NÍVEIS (Alt+L), TERMO 1º ACESSO,
 * POLÍTICA DE PRIVACIDADE, PIN PESSOAL & AVISOS NÃO-SaMD / PORTARIA 344/98
 * ============================================================================
 */
(function (global) {
  'use strict';

  const LEVEL1_IDLE_MS = 5 * 60 * 1000;   // 5 min: privacidade visual
  const LEVEL2_IDLE_MS = 15 * 60 * 1000;  // 15 min: exige PIN pessoal de 4 dígitos
  const AUTO_LOGOUT_MS = 60 * 60 * 1000;  // 60 min: auto-logout seguro
  const PIN_LENGTH = 4;
  const MAX_PIN_ATTEMPTS = 5;

  const ICO = {
    lock: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>`,
    miniLock: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>`,
    shieldLock: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><rect x="9" y="11" width="6" height="5" rx="1.2"></rect><path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11"></path></svg>`,
    shieldUnlock: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="8.8 12.4 11.1 14.7 15.6 9.8"></polyline></svg>`,
    termsShield: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="lgpd-terms-shield-grad" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#2563EB"/></linearGradient></defs><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="url(#lgpd-terms-shield-grad)" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="rgba(56, 189, 248, 0.14)"></path><rect x="8.8" y="11" width="6.4" height="5.2" rx="1.3" stroke="url(#lgpd-terms-shield-grad)" stroke-width="1.8" fill="rgba(37, 99, 235, 0.22)"></rect><path d="M10.4 11V9.4a1.6 1.6 0 0 1 3.2 0V11" stroke="url(#lgpd-terms-shield-grad)" stroke-width="1.8" stroke-linecap="round"></path></svg>`,
    check: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    checkSmall: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    logout: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>`,
    info: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`,
    close: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`
  };

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function isWorkspaceActive() {
    const app = document.getElementById('app-interface');
    return !!(app && !app.classList.contains('hidden') && document.body.classList.contains('logged-in'));
  }

  const PrescriptLGPD = {
    isLocked: false,
    lockLevel: 0, // 0 = unlocked, 1 = visual privacy, 2 = PIN/reauth required
    lastActivityAt: Date.now(),
    idleTicker: null,
    termsModalOpen: false,
    isValidatingPin: false,
    pinDigits: ['', '', '', ''],
    failedAttempts: 0,
    _pinResetTimer: null,
    _pinVerifyTimer: null,
    _lockExitTimer: null,
    _lockGlassThemeObs: null,
    _prevFocusEl: null,

    init() {
      this.ensureGlobalLockOverlay();
      this.injectSidebarLockButton();
      this.injectLoginInstitutionalNotice();
      this.injectRegulatoryNotices();
      this.bindGlobalShortcutsAndIdle();
      this.observeWorkspaceEntry();
      this.hookAuditEvents();
    },

    /* ---------------- 1. BLOQUEIO GLOBAL EM 2 NÍVEIS + ALT + L ---------------- */
    ensureGlobalLockOverlay() {
      if (document.getElementById('prescript-global-lgpd-lock')) return;
      const isLight = () => ['classic-light', 'light'].includes(document.documentElement.getAttribute('data-theme'));

      const el = document.createElement('div');
      el.id = 'prescript-global-lgpd-lock';
      el.className = 'lgpd-lock-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-labelledby', 'lgpd-lock-title');
      el.setAttribute('aria-describedby', 'lgpd-lock-desc');

      const slotsHtml = Array.from({ length: PIN_LENGTH }, (_, idx) => `
        <div class="lgpd-pin-slot" data-slot-index="${idx}">
          <input
            type="password"
            id="lgpd-pin-slot-${idx}"
            class="lgpd-pin-slot-input"
            data-slot-index="${idx}"
            inputmode="numeric"
            pattern="[0-9]*"
            maxlength="1"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            name="prescript_clinical_pin_${idx}"
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            aria-label="Dígito ${idx + 1} de ${PIN_LENGTH} do PIN pessoal">
          <span class="lgpd-pin-dot" aria-hidden="true"></span>
        </div>
      `).join('');

      // Scrim é IRMÃO do stage/card para nunca criar backdrop-root acima do .glass no Chromium
      el.innerHTML = `
        <div class="lgpd-lock-scrim" id="lgpd-lock-scrim" aria-hidden="true">
          <div class="lgpd-lock-aura lgpd-lock-aura--error"></div>
          <div class="lgpd-lock-aura lgpd-lock-aura--success"></div>
        </div>
        <div class="lgpd-lock-stage" id="lgpd-lock-stage">
          <div class="lgpd-lock-card glass"
               id="lgpd-lock-card"
               data-glass="clear"
               data-glass-appearance="${isLight() ? 'light' : 'dark'}"
               data-glass-bezel="22"
               data-glass-refraction="34"
               data-glass-dispersion="0.06"
               data-glass-magnify="1">
            <div class="lgpd-lock-card-inner">
              <div class="lgpd-lock-emblem" id="lgpd-lock-emblem">${ICO.shieldLock}</div>
              <span class="lgpd-lock-pill" id="lgpd-lock-pill">Proteção LGPD · Nível 1</span>
              <h2 class="lgpd-lock-title" id="lgpd-lock-title">Tela clínica protegida</h2>
              <p class="lgpd-lock-desc" id="lgpd-lock-desc">Dados de pacientes, prescrição e LME foram ocultados para proteção em terminal compartilhado.</p>
              <div class="lgpd-lock-prof" id="lgpd-lock-prof">Sessão ativa</div>

              <div class="lgpd-pin-form hidden" id="lgpd-level2-box">
                <div class="lgpd-pin-slots" id="lgpd-pin-slots" role="group" aria-label="PIN pessoal de 4 dígitos">
                  ${slotsHtml}
                </div>
                <div class="lgpd-pin-status" id="lgpd-pin-status" role="status" aria-live="polite">
                  <span class="lgpd-pin-status-text" id="lgpd-pin-status-text">Digite os 4 dígitos do seu PIN</span>
                </div>
              </div>

              <button type="button" class="lgpd-btn-primary" id="lgpd-lock-unlock-btn">
                ${ICO.lock}<span id="lgpd-lock-unlock-label">Retomar visualização</span>
              </button>

              <button type="button" class="lgpd-btn-secondary is-danger" id="lgpd-lock-logout-btn">
                ${ICO.logout}<span>Trocar profissional / Sair com segurança</span>
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(el);

      const unlockBtn = el.querySelector('#lgpd-lock-unlock-btn');
      const logoutBtn = el.querySelector('#lgpd-lock-logout-btn');
      const slotInputs = Array.from(el.querySelectorAll('.lgpd-pin-slot-input'));
      const slotsGroup = el.querySelector('#lgpd-pin-slots');

      // Clique em qualquer área do grupo foca o primeiro quadrado vazio (ou o clicado se preenchido)
      slotsGroup?.addEventListener('mousedown', (e) => {
        if (this.isValidatingPin) { e.preventDefault(); return; }
        const slotWrap = e.target.closest('.lgpd-pin-slot');
        if (!slotWrap) {
          e.preventDefault();
          this.focusNextPinSlot();
        }
      });

      slotInputs.forEach((inp, idx) => {
        inp.addEventListener('focus', () => {
          this.syncPinSlotVisuals(idx);
        });
        inp.addEventListener('blur', () => {
          this.syncPinSlotVisuals(-1);
        });

        inp.addEventListener('keydown', (e) => {
          if (this.isValidatingPin) {
            e.preventDefault();
            return;
          }
          if (e.ctrlKey || e.metaKey || e.altKey) return;

          if (e.key === 'Backspace') {
            e.preventDefault();
            this.clearPinFeedbackIfError();
            if (this.pinDigits[idx]) {
              this.pinDigits[idx] = '';
              inp.value = '';
              this.syncPinSlotVisuals(idx);
            } else if (idx > 0) {
              this.pinDigits[idx - 1] = '';
              slotInputs[idx - 1].value = '';
              slotInputs[idx - 1].focus({ preventScroll: true });
              this.syncPinSlotVisuals(idx - 1);
            }
            return;
          }

          if (e.key === 'Delete') {
            e.preventDefault();
            this.clearPinFeedbackIfError();
            this.pinDigits[idx] = '';
            inp.value = '';
            this.syncPinSlotVisuals(idx);
            return;
          }

          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (idx > 0) slotInputs[idx - 1].focus({ preventScroll: true });
            return;
          }

          if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (idx < PIN_LENGTH - 1) slotInputs[idx + 1].focus({ preventScroll: true });
            return;
          }

          if (e.key === 'Tab' || e.key === 'Escape') return;

          // Ignora silenciosamente letras/símbolos não numéricos sem sujar os quadrados
          if (e.key.length === 1 && !/^\d$/.test(e.key)) {
            e.preventDefault();
            return;
          }

          // Permite digitação direta rápida mesmo se o quadrado atual já estiver preenchido
          if (/^\d$/.test(e.key)) {
            e.preventDefault();
            this.handlePinDigitEntry(idx, e.key);
          }
        });

        // Suporte a composição/IME, teclado virtual mobile ou preenchimento via input direto
        inp.addEventListener('input', () => {
          if (this.isValidatingPin) {
            inp.value = this.pinDigits[idx] || '';
            return;
          }
          const digits = String(inp.value || '').replace(/\D/g, '');
          if (!digits) {
            inp.value = this.pinDigits[idx] || '';
            return;
          }
          this.applyPinDigitsSequence(idx, digits);
        });

        // Suporte a Paste de até 4 dígitos preenchendo em sequência
        inp.addEventListener('paste', (e) => {
          e.preventDefault();
          if (this.isValidatingPin) return;
          const pasted = (e.clipboardData || global.clipboardData)?.getData('text') || '';
          const digits = String(pasted).replace(/\D/g, '').slice(0, PIN_LENGTH);
          if (!digits) return;
          const startIdx = digits.length >= PIN_LENGTH ? 0 : idx;
          this.applyPinDigitsSequence(startIdx, digits);
        });
      });

      unlockBtn?.addEventListener('click', () => this.attemptUnlock());
      logoutBtn?.addEventListener('click', () => {
        this.clearPinTimersAndMemory();
        this.releaseBackgroundInert();
        global.PrescriptSecurity?.secureLogout({ reason: 'troca_profissional_bloqueio' });
      });

      // Focus trap rigoroso enquanto bloqueado (Tab nunca sai do card)
      el.addEventListener('keydown', (e) => {
        if (!this.isLocked) return;
        if (e.key === 'Tab') {
          const focusables = Array.from(el.querySelectorAll('button:not(.hidden):not([disabled]), input:not(.hidden):not([disabled])'))
            .filter((n) => n.offsetParent !== null);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        } else if (e.key === ' ' && this.lockLevel === 1 && document.activeElement?.tagName !== 'INPUT') {
          e.preventDefault();
          this.attemptUnlock();
        }
      });
    },

    applyLockCardGlass() {
      const card = document.getElementById('lgpd-lock-card');
      if (!card || !global.LiquidGlass) return;
      const isLight = ['classic-light', 'light'].includes(document.documentElement.getAttribute('data-theme'));
      card.setAttribute('data-glass-appearance', isLight ? 'light' : 'dark');
      try {
        if (typeof global.LiquidGlass.apply === 'function') {
          global.LiquidGlass.apply(card, {
            variant: 'clear',
            bezel: 22,
            refraction: 34,
            dispersion: 0.06,
            magnify: 1,
            mode: 'backdrop'
          });
        }
        if (typeof global.LiquidGlass.refresh === 'function') {
          global.LiquidGlass.refresh(card);
        }
      } catch (_) {}
    },

    getPinSlotInputs() {
      return Array.from(document.querySelectorAll('#lgpd-pin-slots .lgpd-pin-slot-input'));
    },

    focusNextPinSlot() {
      const inputs = this.getPinSlotInputs();
      if (!inputs.length) return;
      const firstEmpty = this.pinDigits.findIndex((d) => !d);
      const targetIdx = firstEmpty === -1 ? PIN_LENGTH - 1 : firstEmpty;
      inputs[targetIdx]?.focus({ preventScroll: true });
      this.syncPinSlotVisuals(targetIdx);
    },

    clearPinFeedbackIfError() {
      const statusEl = document.getElementById('lgpd-pin-status');
      if (statusEl && statusEl.dataset.state === 'error') {
        this.setPinStatus('neutral', 'Digite os 4 dígitos do seu PIN');
      }
    },

    setPinStatus(state, text) {
      const statusEl = document.getElementById('lgpd-pin-status');
      const textEl = document.getElementById('lgpd-pin-status-text');
      if (!statusEl || !textEl) return;
      statusEl.dataset.state = state;
      statusEl.classList.remove('is-neutral', 'is-validating', 'is-error', 'is-success');
      statusEl.classList.add(`is-${state}`);
      if (state === 'validating') {
        textEl.innerHTML = `<span class="lgpd-pin-spinner" aria-hidden="true"></span><span>${esc(text || 'Verificando...')}</span>`;
      } else {
        textEl.textContent = text || '';
      }
    },

    syncPinSlotVisuals(focusedIdx = -1) {
      const slots = Array.from(document.querySelectorAll('#lgpd-pin-slots .lgpd-pin-slot'));
      const activeIdx = focusedIdx >= 0
        ? focusedIdx
        : slots.findIndex((s) => s.querySelector('.lgpd-pin-slot-input') === document.activeElement);

      slots.forEach((slotEl, i) => {
        const filled = /^\d$/.test(this.pinDigits[i] || '');
        const wasFilled = slotEl.classList.contains('is-filled');
        slotEl.classList.toggle('is-filled', filled);
        slotEl.classList.toggle('is-focused', i === activeIdx && !this.isValidatingPin);
        if (filled && !wasFilled) {
          slotEl.classList.remove('is-pop');
          void slotEl.offsetWidth;
          slotEl.classList.add('is-pop');
        } else if (!filled) {
          slotEl.classList.remove('is-pop');
        }
      });
    },

    handlePinDigitEntry(idx, digit) {
      this.clearPinFeedbackIfError();
      const inputs = this.getPinSlotInputs();
      // Se clicou num quadrado à frente mas existem vazios anteriores, mantém sequência natural
      const firstEmpty = this.pinDigits.findIndex((d) => !d);
      const targetIdx = (firstEmpty !== -1 && idx > firstEmpty) ? firstEmpty : idx;

      this.pinDigits[targetIdx] = digit;
      if (inputs[targetIdx]) inputs[targetIdx].value = digit;
      this.syncPinSlotVisuals(targetIdx);

      if (targetIdx < PIN_LENGTH - 1) {
        inputs[targetIdx + 1]?.focus({ preventScroll: true });
        this.syncPinSlotVisuals(targetIdx + 1);
      }

      this.checkAndAutoVerifyPin();
    },

    applyPinDigitsSequence(startIdx, digitsStr) {
      this.clearPinFeedbackIfError();
      const inputs = this.getPinSlotInputs();
      let cursor = Math.max(0, Math.min(PIN_LENGTH - 1, startIdx));
      for (let i = 0; i < digitsStr.length && cursor < PIN_LENGTH; i++) {
        this.pinDigits[cursor] = digitsStr[i];
        if (inputs[cursor]) inputs[cursor].value = digitsStr[i];
        cursor++;
      }
      const nextFocus = Math.min(cursor, PIN_LENGTH - 1);
      inputs[nextFocus]?.focus({ preventScroll: true });
      this.syncPinSlotVisuals(nextFocus);
      this.checkAndAutoVerifyPin();
    },

    checkAndAutoVerifyPin() {
      if (this.isValidatingPin || this.lockLevel !== 2) return;
      if (!this.pinDigits.every((d) => /^\d$/.test(d))) return;

      // Trava entradas imediatamente para impedir digitação dupla durante a animação
      this.isValidatingPin = true;
      const slotsGroup = document.getElementById('lgpd-pin-slots');
      if (slotsGroup) slotsGroup.setAttribute('data-validating', 'true');
      this.getPinSlotInputs().forEach((inp) => { inp.readOnly = true; });
      this.syncPinSlotVisuals(-1);
      this.setPinStatus('validating', 'Verificando...');

      // Micro-respiro visual de 90ms para o olho registrar o 4º ponto antes da validação
      clearTimeout(this._pinVerifyTimer);
      this._pinVerifyTimer = setTimeout(() => {
        this.attemptUnlock();
      }, 90);
    },

    resetPinSlots(keepStatusMessage = false) {
      this.pinDigits = ['', '', '', ''];
      this.isValidatingPin = false;
      const slotsGroup = document.getElementById('lgpd-pin-slots');
      if (slotsGroup) slotsGroup.removeAttribute('data-validating');
      this.getPinSlotInputs().forEach((inp) => {
        inp.value = '';
        inp.readOnly = false;
      });
      this.syncPinSlotVisuals(-1);
      if (!keepStatusMessage) {
        this.setPinStatus('neutral', 'Digite os 4 dígitos do seu PIN');
      }
    },

    clearPinTimersAndMemory() {
      clearTimeout(this._pinResetTimer);
      clearTimeout(this._pinVerifyTimer);
      clearTimeout(this._lockExitTimer);
      this._pinResetTimer = null;
      this._pinVerifyTimer = null;
      this._lockExitTimer = null;
      this.pinDigits = ['', '', '', ''];
      this.isValidatingPin = false;
      this.getPinSlotInputs().forEach((inp) => {
        inp.value = '';
        inp.readOnly = false;
      });
    },

    setBackgroundInert(inertVal) {
      const app = document.getElementById('app-interface');
      if (app) {
        app.inert = !!inertVal;
        if (inertVal) app.setAttribute('aria-hidden', 'true');
        else app.removeAttribute('aria-hidden');
      }
    },

    releaseBackgroundInert() {
      this.setBackgroundInert(false);
      document.body.classList.remove('lgpd-global-locked');
    },

    resetForLogout() {
      this.clearPinTimersAndMemory();
      this.isLocked = false;
      this.lockLevel = 0;
      this.failedAttempts = 0;
      this.termsModalOpen = false;
      this.releaseBackgroundInert();
      if (this._lockGlassThemeObs) {
        try { this._lockGlassThemeObs.disconnect(); } catch (_) {}
        this._lockGlassThemeObs = null;
      }
      if (this._termsCleanup) {
        try { this._termsCleanup(); } catch (_) {}
        this._termsCleanup = null;
      }
      document.getElementById('prescript-terms-modal')?.remove();
      document.getElementById('prescript-terms-scrim')?.remove();
      const overlay = document.getElementById('prescript-global-lgpd-lock');
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.classList.remove('is-open', 'is-exiting', 'pin-state--error', 'pin-state--success');
      }
    },

    lock(level = 2, reason = 'manual') {
      if (!isWorkspaceActive()) return;
      this.ensureGlobalLockOverlay();
      const overlay = document.getElementById('prescript-global-lgpd-lock');
      if (!overlay) return;

      const wasLocked = this.isLocked;
      const prevLevel = this.lockLevel;
      const nextLevel = level >= 2 ? 2 : 1;

      // Fecha overlays interativos que poderiam ficar no Top Layer ou acima do bloqueio LGPD
      try {
        const term = document.getElementById('spotlight-terminal');
        if (term?.open) term.close();
      } catch (_) {}
      try { global.PrescriptRadialWheel?.close?.(false); } catch (_) {}
      try { document.getElementById('prescript-admin-gate')?.remove(); } catch (_) {}

      // Se já estiver bloqueado no Nível 2, NÃO reseta failedAttempts (evita bypass brute-force via Alt+L)
      if (wasLocked && prevLevel >= 2 && nextLevel >= 2) {
        if (!this.isValidatingPin) {
          requestAnimationFrame(() => this.focusNextPinSlot());
        }
        return;
      }

      this._prevFocusEl = document.activeElement;
      this.clearPinTimersAndMemory();
      this.isLocked = true;
      this.lockLevel = nextLevel;
      if (!wasLocked || prevLevel < 2) {
        this.failedAttempts = 0;
      }

      const profName = global.App?.currentProfile?.name || (global.App?.isAnonymous ? 'Modo Temporário' : 'Profissional');
      const crm = global.App?.currentProfile?.crm ? ` · CRM ${global.App.currentProfile.crm}` : '';
      const hasPin = !!global.PrescriptSecurity?.hasPersonalPin();

      const pill = document.getElementById('lgpd-lock-pill');
      const title = document.getElementById('lgpd-lock-title');
      const desc = document.getElementById('lgpd-lock-desc');
      const profEl = document.getElementById('lgpd-lock-prof');
      const emblemEl = document.getElementById('lgpd-lock-emblem');
      const level2Box = document.getElementById('lgpd-level2-box');
      const unlockBtn = document.getElementById('lgpd-lock-unlock-btn');
      const unlockLbl = document.getElementById('lgpd-lock-unlock-label');

      overlay.classList.remove('pin-state--error', 'pin-state--success', 'is-exiting');
      if (emblemEl) emblemEl.innerHTML = ICO.shieldLock;
      if (profEl) profEl.textContent = `${profName}${crm}`;

      if (this.lockLevel === 2) {
        if (pill) {
          pill.textContent = reason === 'manual' ? 'Bloqueio manual (Alt + L) · Nível 2' : 'Inatividade prolongada · Nível 2';
          pill.classList.add('is-level2');
        }
        if (title) title.textContent = 'Reautenticação necessária';
        if (desc) desc.textContent = 'Informe seu PIN pessoal de 4 dígitos para retomar o atendimento ou encerre a sessão para outro profissional.';
        level2Box?.classList.remove('hidden');
        unlockBtn?.classList.add('hidden');
        this.resetPinSlots(false);
      } else {
        if (pill) { pill.textContent = 'Privacidade LGPD · Nível 1 (5 min)'; pill.classList.remove('is-level2'); }
        if (title) title.textContent = 'Prontuário oculto por inatividade';
        if (desc) desc.textContent = 'Os dados clínicos foram desfocados após 5 min sem uso. Pressione Espaço ou clique abaixo para retomar.';
        level2Box?.classList.add('hidden');
        unlockBtn?.classList.remove('hidden');
        if (unlockLbl) unlockLbl.textContent = 'Retomar visualização';
      }

      document.body.classList.add('lgpd-global-locked');
      this.setBackgroundInert(true);
      overlay.classList.remove('hidden');

      // Mantém aparência óptica Liquid Glass sincronizada com mudanças de tema
      if (!this._lockGlassThemeObs) {
        this._lockGlassThemeObs = new MutationObserver(() => {
          if (this.isLocked) this.applyLockCardGlass();
        });
        this._lockGlassThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      }
      this.applyLockCardGlass();

      void overlay.offsetWidth;
      overlay.classList.add('is-open');

      requestAnimationFrame(() => {
        if (this.lockLevel === 2) {
          const firstSlot = document.getElementById('lgpd-pin-slot-0');
          if (firstSlot) {
            firstSlot.focus({ preventScroll: true });
            this.syncPinSlotVisuals(0);
          }
        } else {
          unlockBtn?.focus({ preventScroll: true });
        }
      });

      if (!wasLocked || prevLevel !== this.lockLevel) {
        global.PrescriptAudit?.log('bloqueio_lgpd', {
          entidade: 'sessao',
          entidadeId: `nivel_${this.lockLevel}`,
          detalhesResumidos: `Bloqueio LGPD Nível ${this.lockLevel} (${reason})`
        });
      }
    },

    async attemptUnlock() {
      if (!this.isLocked) return;

      const overlay = document.getElementById('prescript-global-lgpd-lock');

      if (this.lockLevel === 2) {
        let candidate = this.pinDigits.join('');
        const hasPin = !!global.PrescriptSecurity?.hasPersonalPin();

        if (!/^\d{4}$/.test(candidate)) {
          candidate = '';
          this.isValidatingPin = false;
          this.getPinSlotInputs().forEach((inp) => { inp.readOnly = false; });
          this.focusNextPinSlot();
          return;
        }

        let isValid = false;
        try {
          // Valida contra o hash pessoal salvo ou, caso ainda não criado, contra o PIN padrão (1308)
          isValid = await global.PrescriptSecurity.verifyPersonalPin(candidate);
        } catch (_) {
          isValid = false;
        } finally {
          candidate = '';
        }

        if (!isValid) {
          this.handlePinErrorReaction(overlay);
          return;
        }

        this.handlePinSuccessReaction(overlay);
        return;
      }

      // Nível 1: saída direta e suave
      this.completeUnlockTransition(overlay);
    },

    handlePinErrorReaction(overlay) {
      this.failedAttempts += 1;
      const remaining = Math.max(0, MAX_PIN_ATTEMPTS - this.failedAttempts);
      const reachedLimit = remaining === 0;

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate([35, 30, 35]); } catch (_) {}
      }

      const msg = reachedLimit
        ? 'Limite de tentativas excedido. Encerrando sessão com segurança...'
        : (remaining <= 2
            ? `PIN incorreto. Restam ${remaining} ${remaining === 1 ? 'tentativa' : 'tentativas'}.`
            : 'PIN incorreto. Tente novamente.');
      this.setPinStatus('error', msg);

      if (overlay) {
        overlay.classList.remove('pin-state--error', 'pin-state--success');
        void overlay.offsetWidth;
        overlay.classList.add('pin-state--error');
      }

      clearTimeout(this._pinResetTimer);
      if (reachedLimit) {
        this._pinResetTimer = setTimeout(() => {
          this.clearPinTimersAndMemory();
          this.releaseBackgroundInert();
          global.PrescriptSecurity?.secureLogout({ reason: 'limite_tentativas_pin' });
        }, 780);
        return;
      }

      // Após o shake de 420ms (~520ms total), limpa os 4 quadrados e devolve foco ao 1º quadrado
      this._pinResetTimer = setTimeout(() => {
        if (!this.isLocked) return;
        overlay?.classList.remove('pin-state--error');
        this.resetPinSlots(true);
        const firstSlot = document.getElementById('lgpd-pin-slot-0');
        if (firstSlot) {
          firstSlot.focus({ preventScroll: true });
          this.syncPinSlotVisuals(0);
        }
      }, 520);
    },

    handlePinSuccessReaction(overlay) {
      this.failedAttempts = 0;
      const emblemEl = document.getElementById('lgpd-lock-emblem');
      if (emblemEl) emblemEl.innerHTML = ICO.shieldUnlock;
      this.setPinStatus('success', 'Sessão desbloqueada');

      if (overlay) {
        overlay.classList.remove('pin-state--error');
        overlay.classList.add('pin-state--success');
      }

      // Após 340ms de confirmação positiva em esmeralda, inicia saída fluida do card e backdrop
      clearTimeout(this._lockExitTimer);
      this._lockExitTimer = setTimeout(() => {
        this.completeUnlockTransition(overlay);
      }, 340);
    },

    completeUnlockTransition(overlay) {
      const prevLevel = this.lockLevel;
      this.isLocked = false;
      this.lockLevel = 0;
      this.lastActivityAt = Date.now();
      this.clearPinTimersAndMemory();

      if (overlay) {
        overlay.classList.add('is-exiting');
        overlay.classList.remove('is-open');
        const reduced = global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const exitMs = reduced ? 120 : 270;
        this._lockExitTimer = setTimeout(() => {
          if (!this.isLocked) {
            overlay.classList.add('hidden');
            overlay.classList.remove('is-exiting', 'pin-state--success', 'pin-state--error');
            const emblemEl = document.getElementById('lgpd-lock-emblem');
            if (emblemEl) emblemEl.innerHTML = ICO.shieldLock;
            try { global.LiquidGlass?.destroy?.(document.getElementById('lgpd-lock-card')); } catch (_) {}
          }
        }, exitMs);
      }

      this.releaseBackgroundInert();
      if (this._prevFocusEl && this._prevFocusEl.isConnected && typeof this._prevFocusEl.focus === 'function') {
        try { this._prevFocusEl.focus({ preventScroll: true }); } catch (_) {}
      }
      this._prevFocusEl = null;

      global.PrescriptAudit?.log('desbloqueio_lgpd', {
        entidade: 'sessao',
        entidadeId: `nivel_${prevLevel}`,
        detalhesResumidos: `Sessão retomada a partir do Nível ${prevLevel}`
      });
    },

    bindGlobalShortcutsAndIdle() {
      const markActivity = () => {
        if (!this.isLocked) this.lastActivityAt = Date.now();
      };
      ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => {
        document.addEventListener(ev, markActivity, { passive: true });
      });

      // Atalho global Alt + L (ativo inclusive durante digitação em campos clínicos — Bug #22)
      document.addEventListener('keydown', (e) => {
        if (!isWorkspaceActive() || this.termsModalOpen) return;
        const isAltL = e.altKey && !e.ctrlKey && !e.metaKey &&
          (e.key === 'l' || e.key === 'L' || e.code === 'KeyL');
        if (isAltL) {
          e.preventDefault();
          e.stopPropagation();
          if (this.isLocked && this.lockLevel >= 2) return;
          this.lock(2, 'manual');
        }
      }, true);

      // Verificação periódica de inatividade (Nível 1: 5m -> Nível 2: 15m -> Auto-logout: 60m)
      if (this.idleTicker) clearInterval(this.idleTicker);
      this.idleTicker = setInterval(() => {
        if (!isWorkspaceActive() || this.termsModalOpen) return;
        const idleMs = Date.now() - this.lastActivityAt;
        if (idleMs >= AUTO_LOGOUT_MS) {
          global.PrescriptSecurity?.secureLogout({ reason: 'auto_logout_60min' });
          return;
        }
        if (idleMs >= LEVEL2_IDLE_MS && this.lockLevel < 2) {
          this.lock(2, 'inatividade_15min');
        } else if (idleMs >= LEVEL1_IDLE_MS && this.lockLevel === 0) {
          this.lock(1, 'inatividade_5min');
        }
      }, 10000);
    },

    injectSidebarLockButton() {
      const header = document.getElementById('prescript-sidebar-header');
      const collapseBtn = document.getElementById('sidebar-collapse-btn');
      if (!header || !collapseBtn || document.getElementById('lgpd-sidebar-lock-btn')) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'lgpd-sidebar-lock-btn';
      btn.className = 'lgpd-sidebar-lock-btn';
      btn.title = 'Bloquear tela clínica (Alt + L)';
      btn.setAttribute('aria-label', 'Bloquear tela clínica (Alt + L)');
      btn.innerHTML = ICO.lock;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.lock(2, 'manual');
      });
      header.insertBefore(btn, collapseBtn);
    },

    /* ---------------- 2. TERMO OBRIGATÓRIO DE 1º ACESSO & POLÍTICA LGPD ---------------- */
    checkAndShowFirstAccessTerms() {
      if (!isWorkspaceActive()) return;
      if (global.PrescriptSecurity?.hasAcceptedCurrentTerms()) return;
      this.openTermsModal({ mandatory: true });
    },

    openTermsModal(options = {}) {
      const mandatory = !!options.mandatory;
      const prevStage = document.getElementById('prescript-terms-modal');
      if (prevStage) prevStage.remove();
      const prevScrim = document.getElementById('prescript-terms-scrim');
      if (prevScrim) prevScrim.remove();
      if (this._termsCleanup) {
        try { this._termsCleanup(); } catch (_) {}
        this._termsCleanup = null;
      }

      const dpo = global.PrescriptSecurity?.getDpoContact() || {
        nome: 'Coordenação Técnica — CAPS III',
        email: 'coordenacao.caps3@saude.gov.br',
        unidade: 'CAPS III Dr. João Carlos Lopes Cavalcante'
      };
      const ver = global.PrescriptSecurity?.TERMOS_VERSAO || '1.0.0';
      const isLightTheme = () => ['classic-light', 'light'].includes(document.documentElement.getAttribute('data-theme'));

      // 1. Backdrop desfocado como IRMÃO (nunca ancestral de .glass — evita backdrop root no Chromium)
      const scrim = document.createElement('div');
      scrim.id = 'prescript-terms-scrim';
      scrim.className = 'lgpd-terms-scrim';
      scrim.setAttribute('aria-hidden', 'true');

      // 2. Palco do diálogo (sem backdrop-filter / opacity<1 em repouso para preservar refração SVG)
      const stage = document.createElement('div');
      stage.id = 'prescript-terms-modal';
      stage.className = 'lgpd-terms-stage';
      stage.setAttribute('role', 'dialog');
      stage.setAttribute('aria-modal', 'true');
      stage.setAttribute('aria-labelledby', 'lgpd-terms-title');
      stage.setAttribute('aria-describedby', 'lgpd-terms-subtitle');

      const dpoLine = `<strong>${esc(dpo.nome)}</strong>${dpo.email ? ` • ${esc(dpo.email)}` : ''}${dpo.unidade ? ` • ${esc(dpo.unidade)}` : ''}.`;

      stage.innerHTML = `
        <div class="lgpd-terms-card glass"
             id="lgpd-terms-card"
             data-glass="clear"
             data-glass-appearance="${isLightTheme() ? 'light' : 'dark'}"
             data-glass-bezel="22"
             data-glass-refraction="38"
             data-glass-dispersion="0.08"
             data-glass-magnify="1">
          <div class="lgpd-terms-header">
            <div class="lgpd-terms-header-top">
              <div class="lgpd-terms-pill">
                <span class="lgpd-terms-pill-ico">${ICO.miniLock}</span>
                <span>Conformidade LGPD • CFM Res. 2.299/2021 • v${esc(ver)}</span>
              </div>
              ${mandatory ? '' : `<button type="button" class="lgpd-modal-close" id="lgpd-terms-close" aria-label="Fechar">${ICO.close}</button>`}
            </div>
            <div class="lgpd-terms-emblem-wrap" aria-hidden="true">
              <div class="lgpd-terms-emblem">${ICO.termsShield}</div>
            </div>
            <h2 class="lgpd-terms-title" id="lgpd-terms-title">Termo de Ciência, Sigilo e Responsabilidade Clínica</h2>
            <p class="lgpd-terms-sub" id="lgpd-terms-subtitle">Leitura obrigatória para uso institucional no CAPS III.</p>
          </div>

          <div class="lgpd-terms-scroll-wrap">
            <div class="lgpd-terms-scroll" id="lgpd-terms-scroll" tabindex="0" aria-label="Cláusulas do Termo de Ciência e Responsabilidade">
              <article class="lgpd-terms-clause">
                <div class="lgpd-terms-num" aria-hidden="true">01</div>
                <div class="lgpd-terms-clause-body">
                  <h4>Papel do software (Apoio à formatação — Não-SaMD)</h4>
                  <p>O Prescript é uma ferramenta institucional de apoio à formatação e impressão de receitas médicas e LMEs. Ele <strong>não substitui o prontuário eletrônico oficial</strong> da unidade (e-SUS/PEC ou prontuário físico) nem realiza diagnóstico ou decisão clínica autônoma (RDC ANVISA nº 657/2022).</p>
                </div>
              </article>

              <article class="lgpd-terms-clause">
                <div class="lgpd-terms-num" aria-hidden="true">02</div>
                <div class="lgpd-terms-clause-body">
                  <h4>Responsabilidade clínica exclusiva do prescritor</h4>
                  <p>A escolha do medicamento, posologia, interações, enquadramento na <strong>Portaria SVS/MS nº 344/1998</strong> (incluindo talonário físico para Notificação B1/A), código CID-10, justificativa clínica do LME e revisão integral do conteúdo são de responsabilidade exclusiva do médico prescritor habilitado.</p>
                </div>
              </article>

              <article class="lgpd-terms-clause">
                <div class="lgpd-terms-num" aria-hidden="true">03</div>
                <div class="lgpd-terms-clause-body">
                  <h4>Validade jurídica dos documentos emitidos</h4>
                  <p>Enquanto não houver assinatura digital qualificada ICP-Brasil integrada, as receitas, folhas de internamento e LMEs gerados pelo sistema <strong>somente possuem validade legal após impressão em papel, assinatura manuscrita e carimbo físico</strong> do profissional.</p>
                </div>
              </article>

              <article class="lgpd-terms-clause">
                <div class="lgpd-terms-num" aria-hidden="true">04</div>
                <div class="lgpd-terms-clause-body">
                  <h4>Sigilo profissional, LGPD e terminais compartilhados</h4>
                  <p>Em conformidade com a <strong>Lei nº 13.709/2018 (LGPD)</strong> e o Código de Ética Médica, é estritamente proibido compartilhar login, senha ou PIN. Ao se ausentar de computadores compartilhados, o profissional deve bloquear a tela (<kbd class="lgpd-kbd">Alt + L</kbd>) ou utilizar <strong>Sair com segurança</strong>. Ações críticas são registradas em trilha de auditoria imutável.</p>
                </div>
              </article>

              <article class="lgpd-terms-clause">
                <div class="lgpd-terms-num" aria-hidden="true">05</div>
                <div class="lgpd-terms-clause-body">
                  <h4>Encarregado de Dados / Coordenação da Unidade</h4>
                  <p>${dpoLine}</p>
                </div>
              </article>
            </div>
          </div>

          <div class="lgpd-terms-footer">
            ${mandatory ? `
              <label class="lgpd-terms-check" for="lgpd-terms-checkbox">
                <input type="checkbox" id="lgpd-terms-checkbox" class="lgpd-terms-check-input">
                <span class="lgpd-terms-check-box" aria-hidden="true">${ICO.checkSmall}</span>
                <span class="lgpd-terms-check-label">Declaro que li, compreendi e concordo integralmente com o Termo de Ciência, Sigilo LGPD e Responsabilidade Clínica (versão ${esc(ver)}).</span>
              </label>
              <div class="lgpd-terms-actions">
                <button type="button" class="lgpd-terms-btn-logout" id="lgpd-terms-logout">
                  ${ICO.logout}<span>Sair com segurança</span>
                </button>
                <button type="button" class="lgpd-terms-btn-accept" id="lgpd-terms-accept" disabled>
                  ${ICO.check}<span>Li, compreendi e concordo</span>
                </button>
              </div>
            ` : `
              <div class="lgpd-terms-actions">
                <button type="button" class="lgpd-terms-btn-logout is-neutral" id="lgpd-open-pin-from-terms">
                  ${ICO.lock}<span>Configurar PIN / DPO</span>
                </button>
                <button type="button" class="lgpd-terms-btn-accept" id="lgpd-terms-ok">
                  ${ICO.check}<span>Fechar</span>
                </button>
              </div>
            `}
          </div>
        </div>
      `;

      document.body.appendChild(scrim);
      document.body.appendChild(stage);
      document.body.classList.add('lgpd-terms-open');

      const card = stage.querySelector('#lgpd-terms-card');
      const scrollEl = stage.querySelector('#lgpd-terms-scroll');

      // Aplica Liquid Glass real (SVG feDisplacementMap) sem .glass aninhado
      const applyModalGlass = () => {
        if (!card || !global.LiquidGlass) return;
        const appearance = isLightTheme() ? 'light' : 'dark';
        card.setAttribute('data-glass-appearance', appearance);
        try {
          if (typeof global.LiquidGlass.apply === 'function') {
            global.LiquidGlass.apply(card, {
              variant: 'clear',
              bezel: 22,
              refraction: 38,
              dispersion: 0.08,
              magnify: 1,
              mode: 'backdrop'
            });
          }
          if (typeof global.LiquidGlass.refresh === 'function') {
            global.LiquidGlass.refresh(card);
          }
        } catch (_) {}
      };

      // Atualiza fade inferior da área rolável conforme posição do scroll
      const syncScrollFade = () => {
        if (!scrollEl) return;
        const canScroll = scrollEl.scrollHeight - scrollEl.clientHeight > 6;
        const atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 8;
        scrollEl.classList.toggle('has-bottom-fade', canScroll && !atBottom);
      };
      scrollEl?.addEventListener('scroll', syncScrollFade, { passive: true });

      // Sincroniza aparência óptica se o tema (Obsidian Dark <-> Classic Light) mudar com o modal aberto
      const themeObs = new MutationObserver(() => applyModalGlass());
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      if (mandatory) {
        this.termsModalOpen = true;
        this.setBackgroundInert(true);
      }

      // Aplica o filtro óptico e dispara entrada fluida 60 FPS
      applyModalGlass();
      void stage.offsetWidth;
      scrim.classList.add('is-open');
      stage.classList.add('is-open');
      syncScrollFade();

      const refreshTimer = setTimeout(() => {
        if (mandatory && this.termsModalOpen) this.setBackgroundInert(true);
        applyModalGlass();
        syncScrollFade();
      }, 280);

      // Focus trap + bloqueio de Escape no modo obrigatório
      const handleKeydown = (e) => {
        if (e.key === 'Escape') {
          if (mandatory) {
            e.preventDefault();
            e.stopPropagation();
          } else {
            e.preventDefault();
            closeViewer();
          }
          return;
        }
        if (e.key === 'Tab') {
          const focusables = Array.from(stage.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )).filter((n) => n.offsetParent !== null || n.classList.contains('lgpd-terms-check-input'));
          if (!focusables.length) return;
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
      document.addEventListener('keydown', handleKeydown, true);

      const cleanup = () => {
        clearTimeout(refreshTimer);
        themeObs.disconnect();
        document.removeEventListener('keydown', handleKeydown, true);
        document.body.classList.remove('lgpd-terms-open');
        try { global.LiquidGlass?.destroy?.(card); } catch (_) {}
      };
      this._termsCleanup = cleanup;

      const closeViewer = () => {
        scrim.classList.remove('is-open');
        stage.classList.remove('is-open');
        setTimeout(() => {
          cleanup();
          if (this._termsCleanup === cleanup) this._termsCleanup = null;
          scrim.remove();
          stage.remove();
        }, 230);
      };

      // Foco inicial seguro dentro do modal
      requestAnimationFrame(() => {
        const initialFocus = mandatory
          ? (stage.querySelector('#lgpd-terms-scroll') || stage.querySelector('#lgpd-terms-checkbox'))
          : stage.querySelector('#lgpd-terms-ok');
        try { initialFocus?.focus({ preventScroll: true }); } catch (_) {}
      });

      if (mandatory) {
        const cb = stage.querySelector('#lgpd-terms-checkbox');
        const acceptBtn = stage.querySelector('#lgpd-terms-accept');
        const logoutBtn = stage.querySelector('#lgpd-terms-logout');
        cb?.addEventListener('change', () => {
          if (acceptBtn) acceptBtn.disabled = !cb.checked;
        });
        acceptBtn?.addEventListener('click', async () => {
          if (!cb?.checked) return;
          acceptBtn.disabled = true;
          await global.PrescriptSecurity?.recordTermsAcceptance();
          this.termsModalOpen = false;
          this.setBackgroundInert(false);
          closeViewer();
        });
        logoutBtn?.addEventListener('click', () => {
          this.termsModalOpen = false;
          this.setBackgroundInert(false);
          cleanup();
          scrim.remove();
          stage.remove();
          global.PrescriptSecurity?.secureLogout({ reason: 'recusa_termos' });
        });
      } else {
        stage.querySelector('#lgpd-terms-close')?.addEventListener('click', closeViewer);
        stage.querySelector('#lgpd-terms-ok')?.addEventListener('click', closeViewer);
        stage.querySelector('#lgpd-open-pin-from-terms')?.addEventListener('click', () => {
          closeViewer();
          this.openSecuritySettingsModal();
        });
        stage.addEventListener('mousedown', (e) => { if (e.target === stage) closeViewer(); });
      }
    },

    /* ---------------- 3. MODAL DE CONFIGURAÇÃO DE PIN & ENCARREGADO (DPO) ---------------- */
    openSecuritySettingsModal() {
      const existing = document.getElementById('prescript-security-settings-modal');
      if (existing) existing.remove();

      const hasPin = !!global.PrescriptSecurity?.hasPersonalPin();
      const dpo = global.PrescriptSecurity?.getDpoContact() || {};

      const backdrop = document.createElement('div');
      backdrop.id = 'prescript-security-settings-modal';
      backdrop.className = 'lgpd-modal-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');

      backdrop.innerHTML = `
        <div class="lgpd-modal-card" style="width:min(480px,95vw)!important;">
          <div class="lgpd-modal-header">
            <div>
              <div class="lgpd-modal-badge">Segurança & Privacidade LGPD</div>
              <h2 class="lgpd-modal-title">PIN de desbloqueio e Encarregado (DPO)</h2>
              <p class="lgpd-modal-sub">O PIN é salvo exclusivamente como hash criptográfico PBKDF2-SHA256 + salt.${hasPin ? '' : ' Defina um PIN pessoal de 4 dígitos para substituir o PIN inicial da unidade.'}</p>
            </div>
            <button type="button" class="lgpd-modal-close" id="lgpd-sec-close" aria-label="Fechar">${ICO.close}</button>
          </div>
          <div class="lgpd-modal-scroll">
            <div class="lgpd-field-group">
              <label for="lgpd-new-pin">${hasPin ? 'Alterar PIN pessoal (4 dígitos)' : 'Criar PIN pessoal (4 dígitos)'}</label>
              <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="new-password" id="lgpd-new-pin" class="lgpd-text-input" placeholder="Ex.: 4829">
            </div>
            <div class="lgpd-field-group">
              <label for="lgpd-dpo-name">Encarregado de Dados / Coordenação da Unidade</label>
              <input type="text" id="lgpd-dpo-name" class="lgpd-text-input" value="${esc(dpo.nome || '')}" placeholder="Ex.: Coordenação Técnica — CAPS III">
            </div>
            <div class="lgpd-field-group">
              <label for="lgpd-dpo-email">E-mail institucional do Encarregado (LGPD)</label>
              <input type="email" id="lgpd-dpo-email" class="lgpd-text-input" value="${esc(dpo.email || '')}" placeholder="Ex.: coordenacao.caps3@saude.gov.br">
            </div>
            <div class="lgpd-pin-error" id="lgpd-sec-feedback" role="alert"></div>
          </div>
          <div class="lgpd-modal-footer">
            <div class="lgpd-modal-actions">
              <button type="button" class="lgpd-btn-secondary" id="lgpd-sec-open-terms">Ver Termos & LGPD</button>
              <button type="button" class="lgpd-btn-primary" id="lgpd-sec-save">Salvar configurações</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(backdrop);
      void backdrop.offsetWidth;
      backdrop.classList.add('is-open');

      const closeFn = () => {
        backdrop.classList.remove('is-open');
        setTimeout(() => backdrop.remove(), 190);
      };

      const pinIn = backdrop.querySelector('#lgpd-new-pin');
      pinIn?.addEventListener('input', () => { pinIn.value = pinIn.value.replace(/\D/g, '').slice(0, 4); });

      backdrop.querySelector('#lgpd-sec-close')?.addEventListener('click', closeFn);
      backdrop.querySelector('#lgpd-sec-open-terms')?.addEventListener('click', () => { closeFn(); this.openTermsModal({ mandatory: false }); });
      backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeFn(); });

      backdrop.querySelector('#lgpd-sec-save')?.addEventListener('click', async () => {
        const fb = backdrop.querySelector('#lgpd-sec-feedback');
        const pinVal = (pinIn?.value || '').trim();
        if (pinVal && !/^\d{4}$/.test(pinVal)) {
          if (fb) fb.textContent = 'O PIN deve ter exatamente 4 dígitos numéricos.';
          return;
        }
        if (pinVal) await global.PrescriptSecurity?.savePersonalPin(pinVal);
        global.PrescriptSecurity?.saveDpoContact({
          nome: backdrop.querySelector('#lgpd-dpo-name')?.value,
          email: backdrop.querySelector('#lgpd-dpo-email')?.value,
          unidade: dpo.unidade || 'CAPS III'
        });
        global.App?.showNotification?.('Configurações de segurança e LGPD salvas.', 'success');
        closeFn();
      });
    },

    /* ---------------- 4. AVISOS NÃO-SaMD, VALIDADE FÍSICA & LOGIN RESTRITO ---------------- */
    injectLoginInstitutionalNotice() {
      const card = document.getElementById('prescript-login-card');
      if (!card || document.getElementById('lgpd-login-institutional-note')) return;
      const target = card.querySelector('#wrap-cloud-security') || card.querySelector('.login-actions-wrapper');
      if (!target) return;
      const note = document.createElement('div');
      note.id = 'lgpd-login-institutional-note';
      note.className = 'lgpd-login-institutional-note morph-item-a';
      note.textContent = 'Acesso institucional restrito a profissionais autorizados pela coordenação do CAPS III (sem cadastro público aberto).';
      target.insertAdjacentElement('afterend', note);
    },

    injectRegulatoryNotices() {
      // 1. Micro-indicação discreta de validade física junto ao rodapé de impressão (oculta em @media print)
      const printDock = document.getElementById('btn-print')?.parentElement;
      if (printDock && !document.getElementById('lgpd-print-validity-note')) {
        const pNote = document.createElement('div');
        pNote.id = 'lgpd-print-validity-note';
        pNote.className = 'lgpd-print-validity-note';
        pNote.textContent = 'Validade legal mediante impressão, assinatura manuscrita e carimbo profissional.';
        printDock.appendChild(pNote);
      }

      // 2. Injeta aviso Não-SaMD abaixo do campo Anamnese quando o LME abrir (sem observar todo o body)
      const attachLmeNote = () => {
        if (document.getElementById('lgpd-lme-nonsamd-note')) return true;
        const anam = document.getElementById('lme-anamnese');
        if (!anam) return false;
        const note = document.createElement('div');
        note.id = 'lgpd-lme-nonsamd-note';
        note.className = 'lgpd-non-samd-note';
        note.innerHTML = `${ICO.info}<span>Texto sugestivo editável — revisão obrigatória do prescritor (ferramenta de apoio, Não-SaMD).</span>`;
        anam.insertAdjacentElement('afterend', note);
        return true;
      };

      if (!attachLmeNote() && !this._lmeNoteObsBound) {
        this._lmeNoteObsBound = true;
        const mo = new MutationObserver(() => {
          if (!document.body.classList.contains('lme-mode-active') && !document.getElementById('lme-anamnese')) return;
          if (attachLmeNote()) mo.disconnect();
        });
        mo.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
      }
    },

    /* ---------------- 5. OBSERVAR ENTRADA NO WORKSPACE & GANCHOS DE AUDITORIA ---------------- */
    observeWorkspaceEntry() {
      let wasInWorkspace = false;
      const check = () => {
        const nowIn = isWorkspaceActive();
        if (nowIn && !wasInWorkspace) {
          wasInWorkspace = true;
          this.lastActivityAt = Date.now();
          this.injectSidebarLockButton();
          this.injectRegulatoryNotices();
          global.PrescriptAudit?.log('login', {
            entidade: 'sessao',
            entidadeId: global.App?.userUID || 'local',
            detalhesResumidos: global.App?.isAnonymous ? 'Entrada em modo temporário' : 'Entrada autenticada na central de prescrições'
          });
          // Exibe o Termo obrigatório após breve respiro da entrada visual
          setTimeout(() => this.checkAndShowFirstAccessTerms(), 720);
        } else if (!nowIn) {
          wasInWorkspace = false;
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      const app = document.getElementById('app-interface');
      if (app) obs.observe(app, { attributes: true, attributeFilter: ['class'] });
      check();
    },

    hookAuditEvents() {
      const attach = () => {
        const App = global.App;
        if (!App || App._lgpdAuditHooked) return;
        App._lgpdAuditHooked = true;

        // Hook em addItem / render / printAndSave / LME
        if (typeof App.addItem === 'function') {
          const origAdd = App.addItem.bind(App);
          App.addItem = function (...args) {
            const res = origAdd(...args);
            global.PrescriptAudit?.log('gerou_receita', {
              entidade: 'prescricao',
              entidadeId: `itens_${(App.items || []).length}`,
              detalhesResumidos: `Item adicionado à prescrição (${(App.items || []).length} itens ativos)`
            });
            return res;
          };
        }

        if (typeof App.printAndSave === 'function') {
          const origPrint = App.printAndSave.bind(App);
          App.printAndSave = function (...args) {
            global.PrescriptAudit?.log('imprimiu_receita', {
              entidade: 'prescricao',
              entidadeId: `itens_${(App.items || []).length}`,
              detalhesResumidos: `Acionada impressão/registro de prescrição (${(App.items || []).length} itens)`
            });
            return origPrint(...args);
          };
        }

        if (global.LmeStudio && typeof global.LmeStudio.submitPrint === 'function' && !global.LmeStudio._lgpdHooked) {
          global.LmeStudio._lgpdHooked = true;
          const origLme = global.LmeStudio.submitPrint.bind(global.LmeStudio);
          global.LmeStudio.submitPrint = function (...args) {
            global.PrescriptAudit?.log('imprimiu_lme', {
              entidade: 'lme',
              entidadeId: global.LmeStudio.state?.cidCode || 'LME',
              detalhesResumidos: `Emissão/impressão de LME (${(global.LmeStudio.state?.meds || []).length} medicações)`
            });
            return origLme(...args);
          };
        }

        // Adiciona botão rápido de Termos & PIN no popover do perfil quando aberto
        if (typeof App.toggleProfilePopover === 'function' && !App._lgpdProfileHooked) {
          App._lgpdProfileHooked = true;
          const origToggle = App.toggleProfilePopover.bind(App);
          App.toggleProfilePopover = function (...args) {
            const out = origToggle(...args);
            setTimeout(() => {
              const pop = document.getElementById('sidebar-profile-popover') || document.querySelector('.profile-popover-menu, .sp-profile-popover');
              if (pop && !pop.querySelector('#lgpd-pop-sec-btn')) {
                const btnSec = document.createElement('button');
                btnSec.type = 'button';
                btnSec.id = 'lgpd-pop-sec-btn';
                btnSec.className = 'profile-pop-item';
                btnSec.style.cssText = 'width:100%;display:flex;align-items:center;gap:8px;padding:8px 10px;border:none;border-radius:8px;background:transparent;color:inherit;font-size:12.5px;cursor:pointer;text-align:left;';
                btnSec.innerHTML = `${ICO.lock}<span>PIN, Termos e LGPD</span>`;
                btnSec.addEventListener('click', (e) => {
                  e.stopPropagation();
                  PrescriptLGPD.openSecuritySettingsModal();
                });
                pop.appendChild(btnSec);
              }
            }, 30);
            return out;
          };
        }
      };

      attach();
      setTimeout(attach, 900);
      setTimeout(attach, 2200);
    }
  };

  global.PrescriptLGPD = PrescriptLGPD;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => PrescriptLGPD.init(), 180));
  } else {
    setTimeout(() => PrescriptLGPD.init(), 180);
  }
})(window);
