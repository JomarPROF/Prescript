/* ============================================================================
   PRESCRIPT — PWA MANAGER (INSTALAÇÃO DESKTOP + CACHE OFFLINE + AUTO-UPDATE)
   ============================================================================ */
(() => {
  'use strict';

  const IS_SECURE_CONTEXT = (
    location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1'
  );

  let deferredInstallPrompt = null;
  let swRegistration = null;
  let offlineReady = false;
  let refreshingOnControllerChange = false;
  let installBtnEl = null;
  let updateBannerEl = null;

  function isStandaloneInstalled() {
    try {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true
      );
    } catch (_) {
      return false;
    }
  }

  function showAppToast(msg, type = 'info', opts = {}) {
    if (window.App && typeof window.App.showNotification === 'function') {
      window.App.showNotification(msg, type, opts);
    }
  }

  function syncInstallButton() {
    const canShow = Boolean(deferredInstallPrompt && !isStandaloneInstalled());
    if (!installBtnEl) {
      mountLoginInstallButton();
    }
    if (installBtnEl) {
      installBtnEl.classList.toggle('hidden', !canShow);
      installBtnEl.setAttribute('aria-hidden', canShow ? 'false' : 'true');
    }
    window.dispatchEvent(new CustomEvent('prescript:pwa-state', {
      detail: {
        canInstall: canShow,
        installed: isStandaloneInstalled(),
        offlineReady
      }
    }));
  }

  function mountLoginInstallButton() {
    if (installBtnEl && document.body.contains(installBtnEl)) return;
    const lowSpecBtn = document.getElementById('btn-login-low-spec');
    const parent = lowSpecBtn?.parentElement || document.querySelector('#login-screen .portal-footer, #login-screen .login-footer-actions');
    if (!parent) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-login-install-pwa';
    btn.className = 'pwa-install-pill hidden';
    btn.setAttribute('aria-hidden', 'true');
    btn.title = 'Instalar o Prescript como aplicativo no computador (funciona offline)';
    btn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      <span>Instalar no PC</span>
    `;
    btn.addEventListener('click', () => {
      window.PrescriptPWA.install();
    });

    if (lowSpecBtn && lowSpecBtn.parentElement === parent) {
      lowSpecBtn.insertAdjacentElement('afterend', btn);
    } else {
      parent.appendChild(btn);
    }
    installBtnEl = btn;
  }

  function showUpdateBanner(waitingWorker) {
    if (!waitingWorker || updateBannerEl) return;
    const banner = document.createElement('div');
    banner.id = 'pwa-update-banner';
    banner.className = 'pwa-update-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    banner.innerHTML = `
      <div class="pwa-update-copy">
        <span class="pwa-update-dot" aria-hidden="true"></span>
        <span>Nova versão do Prescript pronta</span>
      </div>
      <div class="pwa-update-actions">
        <button type="button" class="pwa-update-btn" id="pwa-btn-apply-update">Atualizar</button>
        <button type="button" class="pwa-update-close" id="pwa-btn-dismiss-update" aria-label="Depois" title="Depois">×</button>
      </div>
    `;
    document.body.appendChild(banner);
    updateBannerEl = banner;

    banner.querySelector('#pwa-btn-apply-update')?.addEventListener('click', () => {
      const btn = banner.querySelector('#pwa-btn-apply-update');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Atualizando...';
      }
      try {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      } catch (_) {
        location.reload();
      }
    });

    banner.querySelector('#pwa-btn-dismiss-update')?.addEventListener('click', () => {
      banner.remove();
      updateBannerEl = null;
    });
  }

  function watchInstallingWorker(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        if (navigator.serviceWorker.controller) {
          // Atualização de versão em segundo plano
          showUpdateBanner(worker);
        } else {
          // Primeira instalação concluída: app 100% pronto offline
          offlineReady = true;
          syncInstallButton();
        }
      }
    });
  }

  async function registerServiceWorker() {
    if (!IS_SECURE_CONTEXT || !('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none'
      });
      swRegistration = reg;

      if (reg.active && !reg.waiting) {
        offlineReady = true;
        syncInstallButton();
      }
      if (reg.waiting) {
        showUpdateBanner(reg.waiting);
      }
      if (reg.installing) {
        watchInstallingWorker(reg.installing);
      }
      reg.addEventListener('updatefound', () => {
        watchInstallingWorker(reg.installing);
      });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshingOnControllerChange) return;
        refreshingOnControllerChange = true;
        location.reload();
      });

      // Verifica atualizações discretamente quando a janela volta ao foco (online)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && navigator.onLine && swRegistration) {
          swRegistration.update().catch(() => {});
        }
      });
    } catch (err) {
      console.warn('[PrescriptPWA] Falha ao registrar Service Worker:', err?.message || err);
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    syncInstallButton();
    showAppToast('Prescript instalado como aplicativo no computador!', 'success', { duration: 4500 });
  });

  window.addEventListener('offline', () => {
    document.documentElement.setAttribute('data-network', 'offline');
    if (offlineReady) {
      showAppToast('Sem internet — Prescript ativo em modo offline local.', 'warning', { duration: 5000 });
    }
  });

  window.addEventListener('online', () => {
    document.documentElement.setAttribute('data-network', 'online');
    if (swRegistration) swRegistration.update().catch(() => {});
  });

  window.PrescriptPWA = {
    isInstalled: isStandaloneInstalled,
    canInstall: () => Boolean(deferredInstallPrompt && !isStandaloneInstalled()),
    isOfflineReady: () => offlineReady,
    async install() {
      if (!deferredInstallPrompt) return { outcome: 'unavailable' };
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      syncInstallButton();
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        return choice || { outcome: 'dismissed' };
      } catch (_) {
        return { outcome: 'error' };
      }
    },
    async checkUpdate() {
      if (!swRegistration) return false;
      try {
        await swRegistration.update();
        return true;
      } catch (_) {
        return false;
      }
    },
    getStatus() {
      return {
        supported: IS_SECURE_CONTEXT && ('serviceWorker' in navigator),
        installed: isStandaloneInstalled(),
        canInstall: Boolean(deferredInstallPrompt && !isStandaloneInstalled()),
        offlineReady,
        online: navigator.onLine
      };
    }
  };

  function boot() {
    document.documentElement.setAttribute('data-network', navigator.onLine ? 'online' : 'offline');
    mountLoginInstallButton();
    syncInstallButton();
    if (document.readyState === 'complete') {
      registerServiceWorker();
    } else {
      window.addEventListener('load', registerServiceWorker, { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
