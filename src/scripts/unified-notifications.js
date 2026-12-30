/* ==========================================================================
   SISTEMA UNIFICADO DE NOTIFICAÇÕES — CANTO SUPERIOR DIREITO (unified-notifications.js)
   Centraliza 100% das notificações do Prescript em um único ponto fixo no canto
   superior direito (#cyber-toast-container / .cyber-toast), com suporte nativo
   a botão de ação (ex.: "Desfazer") e barra de progresso sincronizada.
   ========================================================================== */
(function () {
  'use strict';

  function renderUnifiedNotification(msg, type = 'info', opts = null) {
    const rawType = String(type || 'info').toLowerCase();
    const safeType = rawType === 'danger' ? 'error' : (['success', 'error', 'warning', 'info'].includes(rawType) ? rawType : 'info');
    const options = (opts && typeof opts === 'object') ? opts : {};
    const hasAction = typeof options.onAction === 'function';
    const duration = (typeof options.duration === 'number' && options.duration > 0)
      ? options.duration
      : (hasAction ? 6000 : 4000);

    // Registra na Central de Notificações (sino lateral), respeitando avisos efêmeros de formulário
    if (window.PrescriptNotifications && typeof window.PrescriptNotifications.recordActivity === 'function') {
      try { window.PrescriptNotifications.recordActivity(String(msg || ''), safeType, options); } catch (_) {}
    }

    let container = document.getElementById('cyber-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'cyber-toast-container';
      document.body.appendChild(container);
    }

    let iconChar = 'i';
    let titleText = 'Informação';
    if (safeType === 'success') {
      iconChar = '✓';
      titleText = 'Sucesso';
    } else if (safeType === 'error') {
      iconChar = '✕';
      titleText = 'Erro';
    } else if (safeType === 'warning') {
      iconChar = '!';
      titleText = 'Atenção';
    }
    if (options.title) titleText = String(options.title);

    const toast = document.createElement('div');
    toast.className = `cyber-toast ${safeType}`;
    toast.style.setProperty('--toast-duration', `${duration}ms`);
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.title = 'Clique para fechar';

    const iconBox = document.createElement('div');
    iconBox.className = 'cyber-toast-icon-box';
    iconBox.textContent = iconChar;

    const content = document.createElement('div');
    content.className = 'cyber-toast-content';

    const titleEl = document.createElement('div');
    titleEl.className = 'cyber-toast-title';
    titleEl.textContent = titleText;

    const msgEl = document.createElement('div');
    msgEl.className = 'cyber-toast-msg';
    msgEl.textContent = String(msg || '');

    content.appendChild(titleEl);
    content.appendChild(msgEl);
    toast.appendChild(iconBox);
    toast.appendChild(content);

    let actionBtn = null;
    if (hasAction) {
      actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'cyber-toast-action-btn';
      actionBtn.textContent = options.actionLabel ? String(options.actionLabel) : 'Desfazer';
      toast.appendChild(actionBtn);
    }

    const progress = document.createElement('div');
    progress.className = 'cyber-toast-progress';
    progress.style.animationDuration = `${duration}ms`;
    toast.appendChild(progress);

    const AL = window.PrescriptAnimatedList;
    const useAnimatedList = Boolean(AL && !AL.isDisabled());
    if (useAnimatedList) {
      toast.classList.add('ps-al-managed');
    }

    let dismissed = false;
    let autoTimer = null;
    let remainingMs = duration;
    let timerStartedAt = 0;
    const pauseOnHover = options.pauseOnHover !== undefined ? Boolean(options.pauseOnHover) : hasAction;

    const clearAutoTimer = () => {
      if (autoTimer) {
        clearTimeout(autoTimer);
        autoTimer = null;
      }
    };

    const dismissToast = (fast, reason = 'manual') => {
      if (dismissed) return;
      dismissed = true;
      clearAutoTimer();
      toast.style.pointerEvents = 'none';
      if (typeof options.onDismiss === 'function') {
        try { options.onDismiss(reason); } catch (err) { console.error('[UnifiedToast]', err); }
      }

      if (AL && !AL.isDisabled()) {
        toast.classList.add('hiding');
        AL.animateExit(toast, { fast: Boolean(fast) }).then(() => {
          if (!toast.parentNode) return;
          const siblings = Array.from(container.querySelectorAll(':scope > .cyber-toast')).filter((el) => el !== toast);
          const prevRects = AL.captureElements(siblings);
          toast.remove();
          AL.flipElements(prevRects);
        });
        return;
      }

      toast.classList.add('hiding');
      if (fast) toast.classList.add('is-fast-exit');
      const exitMs = fast ? 145 : 265;
      const onEnd = (ev) => {
        if (ev.target === toast && (ev.animationName === 'psToastExitFast' || ev.animationName === 'psToastExitAuto' || ev.animationName === 'cyberExitRight')) {
          toast.removeEventListener('animationend', onEnd);
          if (toast.parentNode) toast.remove();
        }
      };
      toast.addEventListener('animationend', onEnd);
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, exitMs + 80);
    };

    const startAutoTimer = () => {
      if (dismissed) return;
      clearAutoTimer();
      timerStartedAt = performance.now();
      progress.style.animationPlayState = 'running';
      autoTimer = setTimeout(() => dismissToast(false, 'timeout'), Math.max(50, remainingMs));
    };

    const pauseAutoTimer = () => {
      if (dismissed || !autoTimer) return;
      clearAutoTimer();
      remainingMs = Math.max(80, remainingMs - (performance.now() - timerStartedAt));
      progress.style.animationPlayState = 'paused';
    };

    toast._dismissToast = dismissToast;

    if (pauseOnHover) {
      toast.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') pauseAutoTimer();
      });
      toast.addEventListener('pointerleave', () => {
        if (!toast.matches(':focus-within')) startAutoTimer();
      });
      toast.addEventListener('focusin', pauseAutoTimer);
      toast.addEventListener('focusout', () => {
        requestAnimationFrame(() => {
          if (!toast.matches(':hover, :focus-within')) startAutoTimer();
        });
      });
    }

    if (actionBtn) {
      actionBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      actionBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { options.onAction(); } catch (err) { console.error('[UnifiedToast]', err); }
        dismissToast(true, 'action');
      });
    }

    toast.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && !e.target.closest('.cyber-toast-action-btn')) {
        e.stopPropagation();
        dismissToast(true, 'manual');
      }
    });

    // FLIP (FIRST): captura posição atual dos toasts existentes antes de empilhar o novo no topo
    const existingBefore = useAnimatedList
      ? Array.from(container.querySelectorAll(':scope > .cyber-toast:not(.hiding)'))
      : [];
    const prevToastRects = useAnimatedList ? AL.captureElements(existingBefore) : null;

    container.prepend(toast);

    // Mantém pilha enxuta (máx. 4 notificações simultâneas no canto superior direito)
    const active = container.querySelectorAll('.cyber-toast:not(.hiding)');
    if (active.length > 4) {
      for (let i = 4; i < active.length; i++) active[i].remove();
    }

    if (useAnimatedList) {
      AL.animateEnter(toast, { fromScale: 0.25, fromY: -8 });
      AL.flipElements(prevToastRects);
    }

    startAutoTimer();
    return toast;
  }

  renderUnifiedNotification.__unifiedTopRight = true;

  function installUnifiedNotifications() {
    window.PrescriptNotify = renderUnifiedNotification;
    if (window.App) {
      // T01.12: trava App.showNotification para impedir que patches tardios do script.js (V96) sobrescrevam a função
      const desc = Object.getOwnPropertyDescriptor(window.App, 'showNotification');
      if (!desc || typeof desc.get !== 'function' || !desc.get.__unifiedTopRightGetter) {
        const getter = function () { return renderUnifiedNotification; };
        getter.__unifiedTopRightGetter = true;
        try {
          Object.defineProperty(window.App, 'showNotification', {
            configurable: true,
            enumerable: true,
            get: getter,
            set(nextFn) {
              if (nextFn && nextFn.__unifiedTopRight) {
                // Permite atualização apenas por versões compatíveis do motor unificado
              }
            }
          });
        } catch (_) {
          window.App.showNotification = renderUnifiedNotification;
        }
      }
      window.App.notify = renderUnifiedNotification;
    }
  }

  installUnifiedNotifications();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installUnifiedNotifications);
  }
  // Reaplica após o patch de 1000ms do script.js para manter o suporte unificado a ações/Desfazer
  [250, 1150, 2200, 4800].forEach((ms) => setTimeout(installUnifiedNotifications, ms));
})();
