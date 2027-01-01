/* ============================================================================
   PRESCRIPT — PWA MANAGER (SETUP DE 1ª SESSÃO: APP OFFLINE + EXTENSÃO IDS)
   ============================================================================ */
(() => {
  'use strict';

  const FIRST_RUN_KEY = 'prescript_pwa_install_prompted_v1';
  const SETUP_V2_KEY = 'prescript_setup_prompted_v2';
  const EXT_ZIP_URL = 'assets/downloads/prescript-ids-bridge.zip';
  const EXT_ZIP_FILENAME = 'prescript-ids-bridge.zip';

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
  let escHandlerRef = null;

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

  function isDesktopChromium() {
    try {
      const ua = String(navigator.userAgent || '');
      const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      if (isMobile) return false;
      return /(?:Chrome|Edg|Chromium|OPR|Brave)/i.test(ua);
    } catch (_) {
      return true;
    }
  }

  function detectBrowserInfo() {
    const ua = String(navigator.userAgent || '');
    if (/\bEdg\//i.test(ua)) {
      return {
        name: 'Edge',
        extensionsUrl: 'edge://extensions',
        devLabel: 'Modo de desenvolvedor',
        loadLabel: 'Carregar descompactada'
      };
    }
    if (/\bOPR\//i.test(ua)) {
      return {
        name: 'Opera',
        extensionsUrl: 'opera://extensions',
        devLabel: 'Modo do desenvolvedor',
        loadLabel: 'Carregar sem compactação'
      };
    }
    return {
      name: 'Chrome',
      extensionsUrl: 'chrome://extensions',
      devLabel: 'Modo do desenvolvedor',
      loadLabel: 'Carregar sem compactação'
    };
  }

  function isExtensionConnected() {
    try {
      return Boolean(window.PrescriptIdsBridge && window.PrescriptIdsBridge.isExtensionConnected?.());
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

  function getSetupState() {
    try {
      return localStorage.getItem(SETUP_V2_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setSetupState(val) {
    try {
      localStorage.setItem(SETUP_V2_KEY, String(val || 'dismissed'));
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
        extensionConnected: isExtensionConnected(),
        firstRunState: getFirstRunState(),
        setupState: getSetupState()
      }
    }));
  }

  function triggerZipDownload() {
    try {
      const a = document.createElement('a');
      a.href = EXT_ZIP_URL;
      a.download = EXT_ZIP_FILENAME;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    } catch (_) {
      return false;
    }
  }

  function detachEscListener() {
    if (escHandlerRef) {
      document.removeEventListener('keydown', escHandlerRef);
      escHandlerRef = null;
    }
  }

  function closeFirstRunPrompt(markDismissed) {
    if (firstRunScheduleTimer) {
      clearTimeout(firstRunScheduleTimer);
      firstRunScheduleTimer = null;
    }
    detachEscListener();
    if (markDismissed) {
      if (!getFirstRunState()) setFirstRunState('dismissed');
      if (!getSetupState()) setSetupState('dismissed');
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

  function renderExtensionGuideInCard(card, opts = {}) {
    if (!card) return;
    const browser = detectBrowserInfo();
    const pwaChip = opts.pwaInstalled
      ? `<div class="pwa-fr-status-chip is-ok"><span class="pwa-fr-chip-dot" aria-hidden="true"></span><span>Prescript Offline instalado</span></div>`
      : '';

    card.classList.add('is-guide-mode');
    card.innerHTML = `
      <button type="button" class="pwa-fr-close" id="pwa-fr-close-btn" aria-label="Fechar" title="Fechar">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <div class="pwa-fr-hero is-compact">
        <div class="pwa-fr-icon-wrap is-sm">
          <img class="pwa-fr-icon" src="assets/icons/icon-192.png" alt="" width="40" height="40" decoding="async">
        </div>
        <h3 class="pwa-fr-title" id="pwa-first-run-title">Extensão baixada</h3>
        <p class="pwa-fr-desc" id="pwa-first-run-desc">Ative no ${browser.name} em 3 passos rápidos:</p>
        ${pwaChip}
      </div>
      <ol class="pwa-fr-steps">
        <li>
          <span class="pwa-fr-step-num">1</span>
          <span>Extraia <strong>${EXT_ZIP_FILENAME}</strong> na pasta Downloads</span>
        </li>
        <li>
          <span class="pwa-fr-step-num">2</span>
          <span>Abra <code>${browser.extensionsUrl}</code> em uma nova aba</span>
        </li>
        <li>
          <span class="pwa-fr-step-num">3</span>
          <span>Ative <strong>${browser.devLabel}</strong> → <strong>${browser.loadLabel}</strong> e selecione a pasta</span>
        </li>
      </ol>
      <div class="pwa-fr-actions is-guide">
        <button type="button" class="pwa-fr-btn-primary" id="pwa-fr-copy-ext-url">Copiar endereço</button>
        <button type="button" class="pwa-fr-btn-secondary" id="pwa-fr-done-btn">Concluir</button>
      </div>
      <div class="pwa-fr-guide-foot">
        <button type="button" class="pwa-fr-link-btn" id="pwa-fr-redownload-btn">Baixar .zip novamente</button>
        <span class="pwa-fr-live-wait" id="pwa-fr-live-wait">Aguardando extensão…</span>
      </div>
    `;

    card.querySelector('#pwa-fr-close-btn')?.addEventListener('click', () => closeFirstRunPrompt(false));
    card.querySelector('#pwa-fr-done-btn')?.addEventListener('click', () => closeFirstRunPrompt(false));
    card.querySelector('#pwa-fr-redownload-btn')?.addEventListener('click', () => {
      triggerZipDownload();
      showAppToast(`Download de ${EXT_ZIP_FILENAME} iniciado novamente.`, 'info', { duration: 3000 });
    });

    card.querySelector('#pwa-fr-copy-ext-url')?.addEventListener('click', async () => {
      const btn = card.querySelector('#pwa-fr-copy-ext-url');
      try {
        await navigator.clipboard.writeText(browser.extensionsUrl);
        if (btn) btn.textContent = '✓ Copiado!';
        showAppToast(`"${browser.extensionsUrl}" copiado! Abra uma nova aba, cole (Ctrl+V) e aperte Enter.`, 'success', { duration: 4800 });
      } catch (_) {
        showAppToast(`Digite "${browser.extensionsUrl}" na barra de endereço de uma nova aba.`, 'info', { duration: 4800 });
      }
      setTimeout(() => {
        if (btn && btn.isConnected) btn.textContent = 'Copiar endereço';
      }, 3000);
    });
  }

  function showFirstRunInstallPrompt(forceOpen = false) {
    if (firstRunPromptEl) return;

    const pwaInstalled = isStandaloneInstalled();
    const canInstallPwa = Boolean(deferredInstallPrompt && !pwaInstalled);
    const extSupported = isDesktopChromium();
    const extConnected = isExtensionConnected();
    const showExtOption = extSupported && !extConnected;

    if (!forceOpen) {
      if (getSetupState()) return;
      // Se já tem tudo instalado/conectado ou nada instalável neste dispositivo, não incomoda o usuário
      if (!canInstallPwa && !showExtOption) return;
      // Caso o usuário já tenha recusado PWA antes em celular/Safari sem suporte a extensão, respeita
      if (!showExtOption && getFirstRunState()) return;
    }

    const browser = detectBrowserInfo();
    const card = document.createElement('aside');
    card.id = 'pwa-first-run-prompt';
    card.className = 'pwa-first-run-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'pwa-first-run-title');
    card.setAttribute('aria-describedby', 'pwa-first-run-desc');

    const pwaRowHtml = (canInstallPwa || pwaInstalled || forceOpen) ? `
      <label class="pwa-fr-opt${pwaInstalled ? ' is-done' : ''}" for="pwa-opt-offline">
        <input type="checkbox" id="pwa-opt-offline" class="pwa-fr-chk" ${canInstallPwa ? 'checked' : ''} ${!canInstallPwa ? 'disabled' : ''}>
        <span class="pwa-fr-check-ui" aria-hidden="true">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span class="pwa-fr-opt-copy">
          <span class="pwa-fr-opt-title">Prescript Offline</span>
          <span class="pwa-fr-opt-sub">${pwaInstalled ? 'Já instalado neste computador' : (canInstallPwa ? 'Ícone na Área de Trabalho sem internet' : 'Disponível via ícone na barra do navegador')}</span>
        </span>
        ${pwaInstalled ? '<span class="pwa-fr-opt-badge is-ok">Ativo</span>' : ''}
      </label>` : '';

    const extRowHtml = (extSupported) ? `
      <label class="pwa-fr-opt${extConnected ? ' is-done' : ''}" for="pwa-opt-ext">
        <input type="checkbox" id="pwa-opt-ext" class="pwa-fr-chk" ${!extConnected ? 'checked' : ''} ${extConnected ? 'disabled' : ''}>
        <span class="pwa-fr-check-ui" aria-hidden="true">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span class="pwa-fr-opt-copy">
          <span class="pwa-fr-opt-title">Extensão IDS Saúde (${browser.name})</span>
          <span class="pwa-fr-opt-sub">${extConnected ? 'Já conectada neste navegador' : 'Importa paciente e cola evoluções em 1 clique'}</span>
        </span>
        ${extConnected ? '<span class="pwa-fr-opt-badge is-ok">Ativa</span>' : ''}
      </label>` : '';

    const bothAvailable = canInstallPwa && showExtOption;
    const heroTitle = bothAvailable
      ? 'Configurar neste PC'
      : (canInstallPwa ? 'Instalar Prescript' : 'Extensão IDS Saúde');
    const heroDesc = bothAvailable
      ? 'Prepare o acesso offline e a ponte com o IDS Saúde em um único passo.'
      : (canInstallPwa
        ? 'Acesso direto pela Área de Trabalho, mesmo sem internet.'
        : 'Preencha receitas direto do histórico do IDS Saúde em 1 clique.');

    card.innerHTML = `
      <button type="button" class="pwa-fr-close" id="pwa-fr-close-btn" aria-label="Agora não" title="Agora não">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <div class="pwa-fr-hero">
        <div class="pwa-fr-icon-wrap">
          <img class="pwa-fr-icon" src="assets/icons/icon-192.png" alt="" width="48" height="48" decoding="async">
        </div>
        <h3 class="pwa-fr-title" id="pwa-first-run-title">${heroTitle}</h3>
        <p class="pwa-fr-desc" id="pwa-first-run-desc">${heroDesc}</p>
      </div>
      <div class="pwa-fr-options">
        ${pwaRowHtml}
        ${extRowHtml}
      </div>
      <div class="pwa-fr-actions">
        <button type="button" class="pwa-fr-btn-secondary" id="pwa-fr-later-btn">Agora não</button>
        <button type="button" class="pwa-fr-btn-primary" id="pwa-fr-install-btn">Instalar</button>
      </div>
      <p class="pwa-fr-foot">Disponível depois em Configurações</p>
    `;
    document.body.appendChild(card);
    firstRunPromptEl = card;

    const chkOffline = card.querySelector('#pwa-opt-offline');
    const chkExt = card.querySelector('#pwa-opt-ext');
    const installBtn = card.querySelector('#pwa-fr-install-btn');

    const syncPrimaryLabel = () => {
      if (!installBtn) return;
      const wantPwa = Boolean(chkOffline && !chkOffline.disabled && chkOffline.checked);
      const wantExt = Boolean(chkExt && !chkExt.disabled && chkExt.checked);
      installBtn.disabled = !wantPwa && !wantExt;
      if (wantPwa && wantExt) installBtn.textContent = 'Instalar ambos';
      else if (wantPwa) installBtn.textContent = 'Instalar app';
      else if (wantExt) installBtn.textContent = 'Baixar extensão';
      else installBtn.textContent = 'Selecione';
    };

    chkOffline?.addEventListener('change', syncPrimaryLabel);
    chkExt?.addEventListener('change', syncPrimaryLabel);
    syncPrimaryLabel();

    const handleDecline = () => {
      closeFirstRunPrompt(true);
      showAppToast('Você pode instalar o app e a extensão depois em Configurações.', 'info', { duration: 4600 });
    };

    card.querySelector('#pwa-fr-later-btn')?.addEventListener('click', handleDecline);
    card.querySelector('#pwa-fr-close-btn')?.addEventListener('click', handleDecline);

    installBtn?.addEventListener('click', async () => {
      const wantPwa = Boolean(chkOffline && !chkOffline.disabled && chkOffline.checked);
      const wantExt = Boolean(chkExt && !chkExt.disabled && chkExt.checked);
      if (!wantPwa && !wantExt) return;

      installBtn.disabled = true;
      installBtn.textContent = 'Preparando…';
      setSetupState('configured');

      let pwaAccepted = false;
      if (wantPwa && deferredInstallPrompt) {
        const res = await runNativePwaInstall({ keepCardOpen: wantExt });
        pwaAccepted = Boolean(res && res.outcome === 'accepted');
      }

      if (wantExt) {
        triggerZipDownload();
        showAppToast('Extensão baixada! Siga os 3 passos rápidos no card para ativar.', 'success', { duration: 4500 });
        renderExtensionGuideInCard(card, { pwaInstalled: pwaAccepted });
      } else {
        closeFirstRunPrompt(false);
      }
    });

    detachEscListener();
    escHandlerRef = (e) => {
      if (!firstRunPromptEl) {
        detachEscListener();
        return;
      }
      if (e.key === 'Escape') {
        handleDecline();
      }
    };
    document.addEventListener('keydown', escHandlerRef);
  }

  function scheduleFirstRunPrompt(attempt = 0) {
    if (getSetupState() || firstRunPromptEl) return;
    if (firstRunScheduleTimer) clearTimeout(firstRunScheduleTimer);
    if (isSplashStillVisible() && attempt < 25) {
      firstRunScheduleTimer = setTimeout(() => scheduleFirstRunPrompt(attempt + 1), 350);
      return;
    }
    // Aguarda 1,5s para beforeinstallprompt e o ping da extensão (IDS_BRIDGE_PONG) responderem
    firstRunScheduleTimer = setTimeout(() => {
      firstRunScheduleTimer = null;
      showFirstRunInstallPrompt(false);
    }, 1500);
  }

  function upgradeOpenPromptWithPwaOption() {
    if (!firstRunPromptEl || firstRunPromptEl.classList.contains('is-guide-mode')) return;
    if (!deferredInstallPrompt || isStandaloneInstalled()) return;
    const chk = firstRunPromptEl.querySelector('#pwa-opt-offline');
    if (chk && chk.disabled) {
      chk.disabled = false;
      chk.checked = true;
      const sub = chk.closest('.pwa-fr-opt')?.querySelector('.pwa-fr-opt-sub');
      if (sub) sub.textContent = 'Ícone na Área de Trabalho sem internet';
      chk.dispatchEvent(new Event('change'));
    } else if (!chk) {
      // Recria o card com ambas as opções caso tenha aberto antes do beforeinstallprompt
      closeFirstRunPrompt(false);
      showFirstRunInstallPrompt(false);
    }
  }

  async function runNativePwaInstall(opts = {}) {
    if (isStandaloneInstalled()) return { outcome: 'already-installed' };
    if (!deferredInstallPrompt) return { outcome: 'unavailable' };
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    if (!opts.keepCardOpen) closeFirstRunPrompt(false);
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
  }

  function openExtensionDownloadFlow() {
    triggerZipDownload();
    if (!firstRunPromptEl) {
      const card = document.createElement('aside');
      card.id = 'pwa-first-run-prompt';
      card.className = 'pwa-first-run-card';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-labelledby', 'pwa-first-run-title');
      card.setAttribute('aria-describedby', 'pwa-first-run-desc');
      document.body.appendChild(card);
      firstRunPromptEl = card;

      detachEscListener();
      escHandlerRef = (e) => {
        if (!firstRunPromptEl) { detachEscListener(); return; }
        if (e.key === 'Escape') closeFirstRunPrompt(false);
      };
      document.addEventListener('keydown', escHandlerRef);
    }
    renderExtensionGuideInCard(firstRunPromptEl, { pwaInstalled: false });
    return true;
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
    if (firstRunPromptEl) {
      upgradeOpenPromptWithPwaOption();
    } else {
      scheduleFirstRunPrompt(0);
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setFirstRunState('installed');
    notifyStateChange();
    showAppToast('Prescript instalado como aplicativo no computador!', 'success', { duration: 4500 });
  });

  // Se a extensão conectar ao vivo enquanto o mini-assistente está aberto, comemora e fecha suavemente!
  window.addEventListener('prescript:ids-bridge-status', (ev) => {
    if (!ev?.detail?.connected) return;
    notifyStateChange();
    if (firstRunPromptEl && firstRunPromptEl.classList.contains('is-guide-mode')) {
      const waitEl = firstRunPromptEl.querySelector('#pwa-fr-live-wait');
      if (waitEl) {
        waitEl.textContent = `✓ Conectada v${ev.detail.version || '1.3.0'}`;
        waitEl.classList.add('is-connected');
      }
      showAppToast(`Extensão IDS Saúde v${ev.detail.version || '1.3.0'} conectada e pronta!`, 'success', { duration: 4200 });
      setTimeout(() => closeFirstRunPrompt(false), 1800);
    } else if (firstRunPromptEl) {
      const chk = firstRunPromptEl.querySelector('#pwa-opt-ext');
      if (chk) {
        chk.checked = false;
        chk.disabled = true;
        chk.closest('.pwa-fr-opt')?.classList.add('is-done');
        chk.dispatchEvent(new Event('change'));
      }
    }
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
    getSetupState,
    detectBrowserInfo,
    install: () => runNativePwaInstall({ keepCardOpen: false }),
    downloadExtension: openExtensionDownloadFlow,
    openSetupWizard: () => showFirstRunInstallPrompt(true),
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
        extensionConnected: isExtensionConnected(),
        online: navigator.onLine,
        firstRunState: getFirstRunState(),
        setupState: getSetupState()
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
    // Em PCs novos com Chrome/Edge, agenda o convite unificado mesmo antes do beforeinstallprompt
    if (IS_SECURE_CONTEXT && isDesktopChromium() && !getSetupState()) {
      scheduleFirstRunPrompt(0);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
