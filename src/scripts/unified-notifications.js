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

    // Registra na Central de Notificações (sino lateral)
    if (window.PrescriptNotifications && typeof window.PrescriptNotifications.recordActivity === 'function') {
      try { window.PrescriptNotifications.recordActivity(String(msg || ''), safeType); } catch (_) {}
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

    let dismissed = false;
    let autoTimer = null;

    const dismissToast = (fast) => {
      if (dismissed) return;
      dismissed = true;
      if (autoTimer) {
        clearTimeout(autoTimer);
        autoTimer = null;
      }
      toast.style.pointerEvents = 'none';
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

    if (actionBtn) {
      actionBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      actionBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dismissToast(true);
        try { options.onAction(); } catch (err) { console.error('[UnifiedToast]', err); }
      });
    }

    toast.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && !e.target.closest('.cyber-toast-action-btn')) {
        e.stopPropagation();
        dismissToast(true);
      }
    });

    container.prepend(toast);

    // Mantém pilha enxuta (máx. 4 notificações simultâneas no canto superior direito)
    const active = container.querySelectorAll('.cyber-toast:not(.hiding)');
    if (active.length > 4) {
      for (let i = 4; i < active.length; i++) active[i].remove();
    }

    autoTimer = setTimeout(() => dismissToast(false), duration);
    return toast;
  }

  renderUnifiedNotification.__unifiedTopRight = true;

  function installUnifiedNotifications() {
    window.PrescriptNotify = renderUnifiedNotification;
    if (window.App) {
      if (!window.App.showNotification || !window.App.showNotification.__unifiedTopRight) {
        window.App.showNotification = renderUnifiedNotification;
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
