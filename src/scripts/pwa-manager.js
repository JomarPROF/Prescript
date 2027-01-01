/* ============================================================================
   PRESCRIPT — PWA MANAGER (PROMPT DE 1ª SESSÃO + CONFIGURAÇÕES + AUTO-UPDATE)
   ============================================================================ */
(() => {
  'use strict';

  const FIRST_RUN_KEY = 'prescript_pwa_install_prompted_v1';
  const IS_SECURE_CONTEXT = (
    location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1'
  );

  let deferredInstallPrompt = null;
  let swRegistration = null;
  let offlineReady = false;
  let refreshingOnControllerChange = false;
  let firstRunPromptEl = null;
  let firstRunScheduleTimer = null;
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

  function getFirstRunState() {
    try {
      return localStorage.getItem(FIRST_RUN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setFirstRunState(val) {
    try {
      localStorage.setItem(FIRST_RUN_KEY, String(val || 'dismissed'));
    } catch (_) {}
  }

  function showAppToast(msg, type = 'info', opts = {}) {
    if (window.App && typeof window.App.showNotification === 'function') {
      window.App.showNotification(msg, type, opts);
    }
  }

  function notifyStateChange() {
    window.dispatchEvent(new CustomEvent('prescript:pwa-state', {
      detail: {
        canInstall: Boolean(deferredInstallPrompt && !isStandaloneInstalled()),
        installed: isStandaloneInstalled(),
        offlineReady,
        firstRunState: getFirstRunState()
      }
    }));
  }

  function closeFirstRunPrompt(markDismissed) {
    if (firstRunScheduleTimer) {
      clearTimeout(firstRunScheduleTimer);
      firstRunScheduleTimer = null;
    }
    if (markDismissed && !getFirstRunState()) {
      setFirstRunState('dismissed');
    }
    if (firstRunPromptEl) {
      const el = firstRunPromptEl;
      firstRunPromptEl = null;
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 180);
    }
    notifyStateChange();
  }

  function isSplashStillVisible() {
    if (document.documentElement.getAttribute('data-splash-open') === 'true') return true;
    const intro = document.querySelector('#prescript-intro, #prescript-intro-overlay, .prescript-intro-overlay');
    if (intro && intro.offsetParent !== null) return true;
    const loading = document.getElementById('loading-screen');
    if (loading && !loading.classList.contains('hidden')) return true;
    return false;
  }

  function showFirstRunInstallPrompt() {
    if (firstRunPromptEl || isStandaloneInstalled() || !deferredInstallPrompt) return;
    if (getFirstRunState()) return;

    const card = document.createElement('aside');
    card.id = 'pwa-first-run-prompt';
    card.className = 'pwa-first-run-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'pwa-first-run-title');
    card.setAttribute('aria-describedby', 'pwa-first-run-desc');
    card.innerHTML = `
      <button type="button" class="pwa-fr-close" id="pwa-fr-close-btn" aria-label="Agora não" title="Agora não">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <div class="pwa-fr-hero">
        <div class="pwa-fr-icon-wrap">
          <img class="pwa-fr-icon" src="assets/icons/icon-192.png" alt="" width="52" height="52" decoding="async">
        </div>
        <h3 class="pwa-fr-title" id="pwa-first-run-title">Instalar Prescript</h3>
        <p class="pwa-fr-desc" id="pwa-first-run-desc">Acesso direto pela Área de Trabalho, mesmo sem internet.</p>
      </div>
      <div class="pwa-fr-actions">
        <button type="button" class="pwa-fr-btn-secondary" id="pwa-fr-later-btn">Agora não</button>
        <button type="button" class="pwa-fr-btn-primary" id="pwa-fr-install-btn">Instalar</button>
      </div>
      <p class="pwa-fr-foot">Disponível depois em Configurações</p>
    `;
    document.body.appendChild(card);
    firstRunPromptEl = card;

    const handleDecline = () => {
      closeFirstRunPrompt(true);
      showAppToast('Você pode instalar o aplicativo depois em Configurações → Aparência & Tema.', 'info', { duration: 4800 });
    };

    card.querySelector('#pwa-fr-later-btn')?.addEventListener('click', handleDecline);
    card.querySelector('#pwa-fr-close-btn')?.addEventListener('click', handleDecline);
    card.querySelector('#pwa-fr-install-btn')?.addEventListener('click', async () => {
      const res = await window.PrescriptPWA.install();
      if (res && res.outcome === 'accepted') {
        setFirstRunState('installed');
      } else {
        setFirstRunState('dismissed');
      }
      closeFirstRunPrompt(false);
    });

    const onEsc = (e) => {
      if (!firstRunPromptEl) {
        document.removeEventListener('keydown', onEsc);
        return;
      }
      if (e.key === 'Escape') {
        document.removeEventListener('keydown', onEsc);
        handleDecline();
      }
    };
    document.addEventListener('keydown', onEsc);
  }

  function scheduleFirstRunPrompt(attempt = 0) {
    if (isStandaloneInstalled() || !deferredInstallPrompt || getFirstRunState() || firstRunPromptEl) return;
    if (firstRunScheduleTimer) clearTimeout(firstRunScheduleTimer);
    if (isSplashStillVisible() && attempt < 25) {
      firstRunScheduleTimer = setTimeout(() => scheduleFirstRunPrompt(attempt + 1), 350);
      return;
    }
    firstRunScheduleTimer = setTimeout(() => {
      firstRunScheduleTimer = null;
      showFirstRunInstallPrompt();
    }, 850);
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
          showUpdateBanner(worker);
        } else {
          offlineReady = true;
          notifyStateChange();
        }
      }
    });
  }

  async function registerServiceWorker() {
    if (!IS_SECURE_CONTEXT || !('serviceWorker' in navigator)) return;
    const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none'
      });
      swRegistration = reg;

      if (reg.active && !reg.waiting) {
        offlineReady = true;
        notifyStateChange();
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
        // Na 1ª instalação em um PC novo (sem controller anterior), clients.claim() dispara controllerchange:
        // não recarrega a página para não interromper o login/splash; apenas marca modo offline pronto.
        if (!hadControllerAtBoot) {
          offlineReady = true;
          notifyStateChange();
          return;
        }
        if (refreshingOnControllerChange) return;
        refreshingOnControllerChange = true;
        location.reload();
      });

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
    notifyStateChange();
    scheduleFirstRunPrompt(0);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setFirstRunState('installed');
    closeFirstRunPrompt(false);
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
    getFirstRunState,
    async install() {
      if (isStandaloneInstalled()) return { outcome: 'already-installed' };
      if (!deferredInstallPrompt) return { outcome: 'unavailable' };
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      closeFirstRunPrompt(false);
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          setFirstRunState('installed');
        } else {
          setFirstRunState('dismissed');
        }
        notifyStateChange();
        return choice || { outcome: 'dismissed' };
      } catch (_) {
        notifyStateChange();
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
        online: navigator.onLine,
        firstRunState: getFirstRunState()
      };
    }
  };

  function boot() {
    document.documentElement.setAttribute('data-network', navigator.onLine ? 'online' : 'offline');
    if (isStandaloneInstalled()) setFirstRunState('installed');
    notifyStateChange();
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
