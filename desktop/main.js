'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BaseWindow,
  WebContentsView,
  ipcMain,
  shell,
  screen,
  Menu
} = require('electron');

const TOPBAR_HEIGHT = 44;
const SPLITTER_WIDTH = 6;
const DRAWER_HANDLE_WIDTH = 22;
const DRAWER_HANDLE_HEIGHT = 132;
const DEFAULT_PRESCRIPT_URL = 'https://prescript-yfza.vercel.app/';
const DEFAULT_IDS_URL = 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll';

function parseArgValue(prefix) {
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length).trim() : '';
}

const PRESCRIPT_URL = parseArgValue('--prescript-url=') || DEFAULT_PRESCRIPT_URL;
const INITIAL_IDS_URL = parseArgValue('--ids-url=') || DEFAULT_IDS_URL;
const IS_SMOKE_TEST = process.argv.includes('--smoke-test');

const gotLock = IS_SMOKE_TEST ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let chromeView = null;
let prescriptView = null;
let idsView = null;
let splitterView = null;
let drawerHandleView = null;

const state = {
  activeTab: 'prescript',     // 'prescript' | 'ids'
  layout: 'tabs',             // 'tabs' | 'split' | 'drawer'
  splitRatio: 0.48,           // largura do Prescript no modo Dividir (0.35 - 0.72)
  drawerRatio: 0.50,          // largura do IDS Saúde no modo Gaveta (0.34 - 0.68)
  drawerOpen: false,
  idsLoaded: false,
  idsUrl: INITIAL_IDS_URL,
  prescriptLoading: true,
  idsLoading: false,
  isMaximized: false
};

// Memória volátil da ponte (APENAS RAM — nunca salva dados de paciente em disco, LGPD)
let lastExportPayload = null;
let pendingInboundPayload = null;
let splitterDragging = false;
let drawerPollTimer = null;
let drawerCloseDelayTimer = null;

function getPrefsPath() {
  return path.join(app.getPath('userData'), 'prescript-desktop-prefs.json');
}

function loadPrefs() {
  try {
    const raw = fs.readFileSync(getPrefsPath(), 'utf8');
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') {
      if (['tabs', 'split', 'drawer'].includes(data.layout)) state.layout = data.layout;
      if (typeof data.splitRatio === 'number' && data.splitRatio >= 0.35 && data.splitRatio <= 0.72) {
        state.splitRatio = data.splitRatio;
      }
      if (typeof data.drawerRatio === 'number' && data.drawerRatio >= 0.34 && data.drawerRatio <= 0.68) {
        state.drawerRatio = data.drawerRatio;
      }
      if (typeof data.idsUrl === 'string' && /^https?:\/\//i.test(data.idsUrl) && !parseArgValue('--ids-url=')) {
        state.idsUrl = data.idsUrl;
      }
      return data;
    }
  } catch (_) {}
  return {};
}

function savePrefs() {
  if (IS_SMOKE_TEST) return;
  try {
    const bounds = mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMaximized()
      ? mainWindow.getBounds()
      : null;
    const prev = (() => {
      try { return JSON.parse(fs.readFileSync(getPrefsPath(), 'utf8')); } catch (_) { return {}; }
    })();
    const next = {
      ...prev,
      layout: state.layout,
      splitRatio: Number(state.splitRatio.toFixed(3)),
      drawerRatio: Number(state.drawerRatio.toFixed(3)),
      idsUrl: state.idsUrl,
      maximized: mainWindow && !mainWindow.isDestroyed() ? mainWindow.isMaximized() : false,
      bounds: bounds || prev.bounds || null
    };
    fs.writeFileSync(getPrefsPath(), JSON.stringify(next, null, 2), 'utf8');
  } catch (_) {}
}

function resolveBridgeAssetsDir() {
  if (app.isPackaged) {
    const packagedDir = path.join(process.resourcesPath, 'prescript-ids-bridge');
    if (fs.existsSync(packagedDir)) return packagedDir;
  }
  const repoDir = path.join(__dirname, '..', 'extensions', 'prescript-ids-bridge');
  if (fs.existsSync(repoDir)) return repoDir;
  return '';
}

let cachedIdsAssets = null;
function loadIdsBridgeAssets() {
  if (cachedIdsAssets) return cachedIdsAssets;
  const dir = resolveBridgeAssetsDir();
  if (!dir) return null;
  try {
    const css = fs.readFileSync(path.join(dir, 'content-ids.css'), 'utf8');
    const glassJs = fs.readFileSync(path.join(dir, 'glass', 'liquid-glass.js'), 'utf8');
    const contentJs = fs.readFileSync(path.join(dir, 'content-ids.js'), 'utf8');
    cachedIdsAssets = { css, glassJs, contentJs };
    return cachedIdsAssets;
  } catch (err) {
    console.error('[Prescript Desktop] Falha ao ler assets da ponte IDS:', err.message);
    return null;
  }
}

function isIdsOriginUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    const targetHost = new URL(state.idsUrl).hostname.toLowerCase();
    const host = u.hostname.toLowerCase();
    return host === targetHost || host.endsWith('voipy.com.br') || host === '127.0.0.1' || host === 'localhost';
  } catch (_) {
    return false;
  }
}

function buildInjectedIdsScript(includeGlass, assets) {
  // Encapsula um shim mínimo de `chrome.runtime` apenas na closure local da ponte (sem poluir window.chrome)
  return `(() => {
    if (window.__prescriptDesktopIdsInjected) return;
    window.__prescriptDesktopIdsInjected = true;
    const bridge = window.__prescriptDesktopIdsBridge;
    const chrome = {
      runtime: {
        id: (bridge && bridge.id) || 'prescript-desktop-bridge',
        getManifest: () => ({ version: (bridge && bridge.version) || '2.0.0-desktop' }),
        sendMessage: (msg) => bridge ? bridge.sendMessage(msg) : Promise.resolve({ ok: false }),
        onMessage: {
          addListener: (fn) => { if (bridge) bridge.onMessage(fn); }
        }
      }
    };
    try {
      ${includeGlass ? assets.glassJs : ''}
    } catch (e) { console.warn('[Prescript Desktop] LiquidGlass:', e); }
    try {
      ${assets.contentJs}
    } catch (e) { console.warn('[Prescript Desktop] IDS Bridge:', e); }
  })();`;
}

async function injectIdsBridgeIntoFrame(frame, isMainFrame) {
  if (!frame || frame.isDestroyed()) return;
  const url = frame.url || '';
  if (!url || url === 'about:blank' || !isIdsOriginUrl(url)) return;
  const assets = loadIdsBridgeAssets();
  if (!assets) return;

  try {
    if (isMainFrame && idsView && !idsView.webContents.isDestroyed()) {
      await idsView.webContents.insertCSS(assets.css).catch(() => {});
    }
    const script = buildInjectedIdsScript(isMainFrame, assets);
    await frame.executeJavaScript(script, true);
  } catch (_) {}
}

function getPublicChromeState() {
  return {
    activeTab: state.activeTab,
    layout: state.layout,
    drawerOpen: state.drawerOpen,
    prescriptLoading: state.prescriptLoading,
    idsLoading: state.idsLoading,
    isMaximized: state.isMaximized,
    exportSummary: lastExportPayload
      ? {
          patientName: lastExportPayload.patientName || '',
          medsCount: Number(lastExportPayload.medsCount || 0)
        }
      : null
  };
}

function broadcastChromeState() {
  if (!chromeView || chromeView.webContents.isDestroyed()) return;
  chromeView.webContents.send('chrome:state', getPublicChromeState());
}

function ensureIdsLoaded(overrideUrl) {
  if (!idsView || idsView.webContents.isDestroyed()) return;
  const nextUrl = (overrideUrl && /^https?:\/\//i.test(overrideUrl)) ? overrideUrl : state.idsUrl;
  if (nextUrl !== state.idsUrl) {
    state.idsUrl = nextUrl;
    state.idsLoaded = false;
    savePrefs();
  }
  if (!state.idsLoaded) {
    state.idsLoaded = true;
    state.idsLoading = true;
    broadcastChromeState();
    idsView.webContents.loadURL(state.idsUrl).catch(() => {});
  }
}

function stopDrawerMonitor() {
  if (drawerPollTimer) {
    clearInterval(drawerPollTimer);
    drawerPollTimer = null;
  }
  if (drawerCloseDelayTimer) {
    clearTimeout(drawerCloseDelayTimer);
    drawerCloseDelayTimer = null;
  }
}

function startDrawerMonitor() {
  stopDrawerMonitor();
  if (state.layout !== 'drawer' || !state.drawerOpen) return;

  drawerPollTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || state.layout !== 'drawer' || !state.drawerOpen) {
      stopDrawerMonitor();
      return;
    }
    if (splitterDragging) return;
    if (!mainWindow.isFocused()) return;

    const pt = screen.getCursorScreenPoint();
    const cb = mainWindow.getContentBounds();
    const drawerW = Math.round(cb.width * state.drawerRatio);
    const drawerLeft = cb.x + cb.width - drawerW - SPLITTER_WIDTH - 14;
    const insideTopBar = pt.y >= cb.y && pt.y <= cb.y + TOPBAR_HEIGHT;
    const insideDrawerX = pt.x >= drawerLeft && pt.x <= cb.x + cb.width + 6;
    const insideWindowY = pt.y >= cb.y && pt.y <= cb.y + cb.height + 6;

    if (insideTopBar || (insideDrawerX && insideWindowY)) {
      if (drawerCloseDelayTimer) {
        clearTimeout(drawerCloseDelayTimer);
        drawerCloseDelayTimer = null;
      }
    } else if (!drawerCloseDelayTimer) {
      drawerCloseDelayTimer = setTimeout(() => {
        drawerCloseDelayTimer = null;
        if (state.layout === 'drawer' && state.drawerOpen && !splitterDragging) {
          state.drawerOpen = false;
          applyLayoutBounds();
          broadcastChromeState();
          stopDrawerMonitor();
        }
      }, 280);
    }
  }, 60);
}

function applyLayoutBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const { width, height } = mainWindow.getContentBounds();
  const contentH = Math.max(200, height - TOPBAR_HEIGHT);

  chromeView.setBounds({ x: 0, y: 0, width, height: TOPBAR_HEIGHT });

  if (state.layout === 'tabs') {
    splitterView.setVisible(false);
    drawerHandleView.setVisible(false);

    if (state.activeTab === 'prescript') {
      prescriptView.setBounds({ x: 0, y: TOPBAR_HEIGHT, width, height: contentH });
      prescriptView.setVisible(true);
      idsView.setVisible(false);
    } else {
      ensureIdsLoaded();
      idsView.setBounds({ x: 0, y: TOPBAR_HEIGHT, width, height: contentH });
      idsView.setVisible(true);
      prescriptView.setVisible(false);
    }
    stopDrawerMonitor();
    return;
  }

  if (state.layout === 'split') {
    ensureIdsLoaded();
    drawerHandleView.setVisible(false);
    stopDrawerMonitor();

    const minLeft = Math.min(460, Math.round(width * 0.35));
    const maxLeft = Math.max(minLeft, width - Math.min(420, Math.round(width * 0.30)) - SPLITTER_WIDTH);
    const leftW = Math.max(minLeft, Math.min(maxLeft, Math.round(width * state.splitRatio)));
    const rightW = Math.max(200, width - leftW - SPLITTER_WIDTH);

    prescriptView.setBounds({ x: 0, y: TOPBAR_HEIGHT, width: leftW, height: contentH });
    prescriptView.setVisible(true);

    splitterView.setBounds({ x: leftW, y: TOPBAR_HEIGHT, width: SPLITTER_WIDTH, height: contentH });
    splitterView.setVisible(true);

    idsView.setBounds({ x: leftW + SPLITTER_WIDTH, y: TOPBAR_HEIGHT, width: rightW, height: contentH });
    idsView.setVisible(true);
    return;
  }

  // Modo 'drawer' (gaveta lateral retrátil à direita)
  prescriptView.setBounds({ x: 0, y: TOPBAR_HEIGHT, width, height: contentH });
  prescriptView.setVisible(true);

  if (state.drawerOpen) {
    ensureIdsLoaded();
    const drawerW = Math.max(420, Math.min(Math.round(width * 0.68), Math.round(width * state.drawerRatio)));
    const drawerX = Math.max(0, width - drawerW);
    drawerHandleView.setVisible(false);

    splitterView.setBounds({ x: Math.max(0, drawerX - SPLITTER_WIDTH), y: TOPBAR_HEIGHT, width: SPLITTER_WIDTH, height: contentH });
    splitterView.setVisible(true);

    idsView.setBounds({ x: drawerX, y: TOPBAR_HEIGHT, width: drawerW, height: contentH });
    idsView.setVisible(true);
    startDrawerMonitor();
  } else {
    idsView.setVisible(false);
    splitterView.setVisible(false);
    const handleY = TOPBAR_HEIGHT + Math.max(20, Math.round((contentH - DRAWER_HANDLE_HEIGHT) / 2));
    drawerHandleView.setBounds({
      x: Math.max(0, width - DRAWER_HANDLE_WIDTH),
      y: handleY,
      width: DRAWER_HANDLE_WIDTH,
      height: DRAWER_HANDLE_HEIGHT
    });
    drawerHandleView.setVisible(true);
    stopDrawerMonitor();
  }
}

function selectTab(tab) {
  const next = tab === 'ids' ? 'ids' : 'prescript';
  state.activeTab = next;
  if (state.layout === 'drawer') {
    state.drawerOpen = next === 'ids';
  } else if (state.layout !== 'tabs') {
    state.layout = 'tabs';
    savePrefs();
  }
  applyLayoutBounds();
  broadcastChromeState();
  const targetView = next === 'ids' ? idsView : prescriptView;
  if (targetView && !targetView.webContents.isDestroyed()) {
    targetView.webContents.focus();
  }
}

function setLayout(layout, opts = {}) {
  if (!['tabs', 'split', 'drawer'].includes(layout)) return;
  state.layout = layout;
  if (layout === 'drawer') {
    state.drawerOpen = Boolean(opts.openDrawer);
  } else {
    state.drawerOpen = false;
  }
  if (layout === 'split' || (layout === 'drawer' && state.drawerOpen)) {
    ensureIdsLoaded(opts.url);
  }
  applyLayoutBounds();
  broadcastChromeState();
  savePrefs();
}

function getActiveContentView() {
  if (state.layout === 'tabs') {
    return state.activeTab === 'ids' ? idsView : prescriptView;
  }
  if (state.layout === 'drawer' && state.drawerOpen) {
    return idsView;
  }
  return state.activeTab === 'ids' ? idsView : prescriptView;
}

function attachShortcuts(wc, ownerName) {
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = String(input.key || '').toLowerCase();

    if (input.control && !input.alt && !input.shift && key === '1') {
      event.preventDefault();
      selectTab('prescript');
      return;
    }
    if (input.control && !input.alt && !input.shift && key === '2') {
      event.preventDefault();
      selectTab('ids');
      return;
    }
    if (input.alt && !input.control && !input.shift && key === 'i') {
      event.preventDefault();
      setLayout(state.layout === 'split' ? 'tabs' : 'split');
      return;
    }
    if (input.control && input.shift && !input.alt && key === 'd') {
      event.preventDefault();
      setLayout(state.layout === 'drawer' ? 'tabs' : 'drawer', { openDrawer: true });
      return;
    }
    if (key === 'f5' || (input.control && !input.alt && key === 'r')) {
      event.preventDefault();
      wc.reload();
      return;
    }
    if (key === 'f12') {
      event.preventDefault();
      if (wc.isDevToolsOpened()) wc.closeDevTools();
      else wc.openDevTools({ mode: 'detach' });
      return;
    }
    if (input.control && !input.alt && (key === '=' || key === '+')) {
      event.preventDefault();
      wc.setZoomLevel(Math.min(3, wc.getZoomLevel() + 0.5));
      return;
    }
    if (input.control && !input.alt && key === '-') {
      event.preventDefault();
      wc.setZoomLevel(Math.max(-3, wc.getZoomLevel() - 0.5));
      return;
    }
    if (input.control && !input.alt && key === '0') {
      event.preventDefault();
      wc.setZoomLevel(0);
    }
  });

  wc.on('focus', () => {
    if (ownerName === 'ids' || ownerName === 'prescript') {
      state.activeTab = ownerName;
      broadcastChromeState();
    }
  });
}

function configureWindowOpenHandler(wc, allowedHosts) {
  wc.setWindowOpenHandler(({ url }) => {
    if (!url || url === 'about:blank' || url.startsWith('blob:') || url.startsWith('data:')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          width: 1024,
          height: 760
        }
      };
    }
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase();
      const allowed = allowedHosts.some((h) => host === h || host.endsWith('.' + h));
      if (allowed) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            width: 1120,
            height: 780
          }
        };
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url).catch(() => {});
      }
    } catch (_) {}
    return { action: 'deny' };
  });
}

function wireIpcHandlers() {
  ipcMain.handle('chrome:get-state', () => getPublicChromeState());
  ipcMain.handle('chrome:select-tab', (_e, tab) => {
    selectTab(tab);
    return getPublicChromeState();
  });
  ipcMain.handle('chrome:set-layout', (_e, layout) => {
    setLayout(layout, { openDrawer: layout === 'drawer' });
    return getPublicChromeState();
  });
  ipcMain.handle('chrome:reload', (_e, target) => {
    const view = target === 'ids'
      ? idsView
      : target === 'prescript'
        ? prescriptView
        : getActiveContentView();
    if (view && !view.webContents.isDestroyed()) view.webContents.reload();
    return { ok: true };
  });
  ipcMain.handle('chrome:ids-home', () => {
    if (idsView && !idsView.webContents.isDestroyed()) {
      state.idsLoaded = true;
      idsView.webContents.loadURL(state.idsUrl).catch(() => {});
    }
    return { ok: true };
  });
  ipcMain.handle('chrome:window-control', (_e, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false };
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'toggle-maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') {
      mainWindow.close();
    }
    return { ok: true };
  });

  // ── Ponte Prescript <-> IDS Saúde (100% em RAM) ────────────────────────────
  ipcMain.handle('bridge:set-export', (_e, payload) => {
    if (!payload || typeof payload !== 'object') return { ok: false };
    lastExportPayload = {
      patientName: String(payload.patientName || '').trim(),
      pepText: String(payload.pepText || ''),
      medsCount: Number(payload.medsCount || 0),
      hasLme: Boolean(payload.hasLme),
      cidCode: String(payload.cidCode || ''),
      issuedAt: Number(payload.issuedAt || Date.now())
    };
    if (idsView && !idsView.webContents.isDestroyed()) {
      idsView.webContents.send('ids:bridge-message', {
        type: 'PRESCRIPT_EXPORT_UPDATED',
        payload: lastExportPayload
      });
    }
    broadcastChromeState();
    return { ok: true };
  });

  ipcMain.handle('bridge:focus-ids', (_e, data) => {
    if (data?.url && /^https?:\/\//i.test(data.url)) ensureIdsLoaded(data.url);
    if (state.layout === 'tabs') {
      selectTab('ids');
    } else if (state.layout === 'drawer') {
      state.drawerOpen = true;
      applyLayoutBounds();
      broadcastChromeState();
    } else {
      ensureIdsLoaded(data?.url);
      idsView?.webContents?.focus();
    }
    return { ok: true };
  });

  ipcMain.handle('bridge:split-ids', (_e, data) => {
    const action = data?.action === 'restore' ? 'restore' : 'split';
    if (action === 'restore') {
      setLayout('tabs');
      selectTab('prescript');
    } else {
      setLayout('split', { url: data?.url || '' });
    }
    return { ok: true, mode: 'desktop', layout: state.layout };
  });

  ipcMain.handle('bridge:consume-inbound', () => {
    if (!pendingInboundPayload) return { ok: true, payload: null };
    return { ok: true, payload: pendingInboundPayload };
  });

  ipcMain.handle('bridge:ack-inbound', (_e, data) => {
    if (!data?.requestId || (pendingInboundPayload && pendingInboundPayload.requestId === data.requestId)) {
      pendingInboundPayload = null;
    }
    return { ok: true };
  });

  ipcMain.handle('bridge:clear-memory', () => {
    lastExportPayload = null;
    pendingInboundPayload = null;
    if (idsView && !idsView.webContents.isDestroyed()) {
      idsView.webContents.send('ids:bridge-message', {
        type: 'PRESCRIPT_EXPORT_UPDATED',
        payload: null
      });
    }
    broadcastChromeState();
    return { ok: true };
  });

  ipcMain.handle('ids:bridge-send', (_e, msg) => {
    if (!msg || typeof msg !== 'object') return { ok: false };

    if (msg.type === 'GET_PRESCRIPT_EXPORT') {
      return { ok: true, payload: lastExportPayload };
    }

    if (msg.type === 'CLEAR_BRIDGE_MEMORY') {
      lastExportPayload = null;
      pendingInboundPayload = null;
      broadcastChromeState();
      return { ok: true };
    }

    if (msg.type === 'FOCUS_PRESCRIPT') {
      if (state.layout === 'tabs') selectTab('prescript');
      else if (state.layout === 'drawer') {
        state.drawerOpen = false;
        applyLayoutBounds();
        broadcastChromeState();
      }
      prescriptView?.webContents?.focus();
      return { ok: true };
    }

    if (msg.type === 'SEND_IDS_TO_PRESCRIPT' && msg.payload) {
      const enriched = {
        ...msg.payload,
        requestId: 'd_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
        sentAt: Date.now()
      };
      pendingInboundPayload = enriched;

      let deliveredToTab = false;
      if (prescriptView && !prescriptView.webContents.isDestroyed()) {
        prescriptView.webContents.send('bridge:deliver-inbound', enriched);
        deliveredToTab = true;
      }

      // No modo Abas, muda automaticamente para o Prescript; no modo Gaveta, recolhe a gaveta; no modo Dividir, mantém ambos lado a lado!
      if (state.layout === 'tabs') {
        selectTab('prescript');
      } else if (state.layout === 'drawer') {
        state.drawerOpen = false;
        applyLayoutBounds();
        broadcastChromeState();
        prescriptView?.webContents?.focus();
      } else if (state.layout === 'split') {
        prescriptView?.webContents?.focus();
      }

      return { ok: true, deliveredToTab, openedNewTab: false, desktop: true };
    }

    return { ok: false };
  });

  // ── Divisor arrastável ─────────────────────────────────────────────────────
  ipcMain.on('splitter:start', () => {
    splitterDragging = true;
  });

  ipcMain.on('splitter:move', (_e, screenX) => {
    if (!splitterDragging || !mainWindow || mainWindow.isDestroyed()) return;
    const cb = mainWindow.getContentBounds();
    const relX = Number(screenX) - cb.x;
    if (state.layout === 'split') {
      const ratio = Math.max(0.35, Math.min(0.72, relX / Math.max(1, cb.width)));
      state.splitRatio = ratio;
      applyLayoutBounds();
    } else if (state.layout === 'drawer' && state.drawerOpen) {
      const drawerW = cb.width - relX;
      const ratio = Math.max(0.34, Math.min(0.68, drawerW / Math.max(1, cb.width)));
      state.drawerRatio = ratio;
      applyLayoutBounds();
    }
  });

  ipcMain.on('splitter:end', () => {
    splitterDragging = false;
    savePrefs();
  });

  ipcMain.on('splitter:reset', () => {
    if (state.layout === 'split') state.splitRatio = 0.48;
    else if (state.layout === 'drawer') state.drawerRatio = 0.50;
    applyLayoutBounds();
    savePrefs();
  });

  // ── Lingueta retrátil da gaveta ────────────────────────────────────────────
  ipcMain.on('drawer:hover-open', () => {
    if (state.layout !== 'drawer' || state.drawerOpen) return;
    state.drawerOpen = true;
    applyLayoutBounds();
    broadcastChromeState();
  });

  ipcMain.on('drawer:toggle', () => {
    if (state.layout !== 'drawer') return;
    state.drawerOpen = !state.drawerOpen;
    applyLayoutBounds();
    broadcastChromeState();
  });
}

function createMainWindow() {
  const prefs = loadPrefs();
  const primaryDisplay = screen.getPrimaryDisplay();
  const workArea = primaryDisplay.workAreaSize;
  const defaultW = Math.min(1500, Math.max(1180, Math.round(workArea.width * 0.92)));
  const defaultH = Math.min(940, Math.max(720, Math.round(workArea.height * 0.92)));
  const iconPath = path.join(__dirname, 'assets', 'icon.ico');

  mainWindow = new BaseWindow({
    width: prefs.bounds?.width || defaultW,
    height: prefs.bounds?.height || defaultH,
    x: typeof prefs.bounds?.x === 'number' ? prefs.bounds.x : undefined,
    y: typeof prefs.bounds?.y === 'number' ? prefs.bounds.y : undefined,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    show: false,
    backgroundColor: '#070d1a',
    title: 'Prescript',
    icon: fs.existsSync(iconPath) ? iconPath : undefined
  });

  Menu.setApplicationMenu(null);

  prescriptView = new WebContentsView({
    webPreferences: {
      partition: 'persist:prescript',
      preload: path.join(__dirname, 'preload-prescript.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  idsView = new WebContentsView({
    webPreferences: {
      partition: 'persist:ids',
      preload: path.join(__dirname, 'preload-ids.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  splitterView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-splitter.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  drawerHandleView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-drawer-handle.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  chromeView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-chrome.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Z-order: Prescript -> IDS -> Splitter -> DrawerHandle -> Topbar
  mainWindow.contentView.addChildView(prescriptView);
  mainWindow.contentView.addChildView(idsView);
  mainWindow.contentView.addChildView(splitterView);
  mainWindow.contentView.addChildView(drawerHandleView);
  mainWindow.contentView.addChildView(chromeView);

  prescriptView.setBackgroundColor('#070d1a');
  idsView.setBackgroundColor('#0b1220');
  chromeView.setBackgroundColor('#070d1a');

  attachShortcuts(prescriptView.webContents, 'prescript');
  attachShortcuts(idsView.webContents, 'ids');
  attachShortcuts(chromeView.webContents, 'chrome');

  configureWindowOpenHandler(prescriptView.webContents, ['prescript-yfza.vercel.app', 'localhost', '127.0.0.1', 'accounts.google.com']);
  configureWindowOpenHandler(idsView.webContents, ['feira.voipy.com.br', 'voipy.com.br', 'localhost', '127.0.0.1']);

  prescriptView.webContents.on('did-start-loading', () => {
    state.prescriptLoading = true;
    broadcastChromeState();
  });
  prescriptView.webContents.on('did-stop-loading', () => {
    state.prescriptLoading = false;
    broadcastChromeState();
  });

  idsView.webContents.on('did-start-loading', () => {
    state.idsLoading = true;
    broadcastChromeState();
  });
  idsView.webContents.on('did-stop-loading', () => {
    state.idsLoading = false;
    broadcastChromeState();
  });

  // Injeta o motor nativo da ponte IDS Saúde (v1.6 + Dock Liquid Glass v1.7) no frame principal e subframes
  idsView.webContents.on('did-finish-load', () => {
    injectIdsBridgeIntoFrame(idsView.webContents.mainFrame, true);
    for (const f of idsView.webContents.mainFrame.framesInSubtree) {
      if (f !== idsView.webContents.mainFrame) injectIdsBridgeIntoFrame(f, false);
    }
  });
  idsView.webContents.on('did-frame-finish-load', (_event, isMainFrame, frameProcessId, frameRoutingId) => {
    try {
      const target = idsView.webContents.mainFrame.framesInSubtree.find(
        (f) => f.processId === frameProcessId && f.routingId === frameRoutingId
      );
      if (target) injectIdsBridgeIntoFrame(target, isMainFrame);
    } catch (_) {}
  });

  idsView.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // -3 = ERR_ABORTED normal em redirects
    const safeUrl = String(validatedURL || state.idsUrl).replace(/[<>"'&]/g, '');
    const safeErr = String(errorDescription || 'Erro de conexão').replace(/[<>"'&]/g, '');
    const offlineHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>
      body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#091020;color:#e2e8f0;font-family:'Segoe UI',system-ui,sans-serif;}
      .card{max-width:420px;padding:28px;border-radius:18px;background:rgba(15,23,42,.88);border:1px solid rgba(255,255,255,.10);box-shadow:0 20px 50px rgba(0,0,0,.55);text-align:center;}
      h2{margin:0 0 8px;font-size:18px;color:#fff;}
      p{margin:0 0 18px;font-size:13.5px;line-height:1.5;color:#94a3b8;word-break:break-word;}
      button{padding:10px 18px;border-radius:10px;border:1px solid rgba(124,200,255,.35);background:rgba(56,189,248,.18);color:#fff;font-weight:600;cursor:pointer;}
      button:hover{background:rgba(56,189,248,.28);}
    </style></head><body><div class="card">
      <h2>Não foi possível carregar o IDS Saúde</h2>
      <p>${safeErr}<br><small>${safeUrl}</small></p>
      <button onclick="location.href='${safeUrl}'">Tentar novamente</button>
    </div></body></html>`;
    idsView.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(offlineHtml)).catch(() => {});
  });

  chromeView.webContents.loadFile(path.join(__dirname, 'chrome', 'topbar.html'));
  splitterView.webContents.loadFile(path.join(__dirname, 'chrome', 'splitter.html'));
  drawerHandleView.webContents.loadFile(path.join(__dirname, 'chrome', 'drawer-handle.html'));
  prescriptView.webContents.loadURL(PRESCRIPT_URL);

  mainWindow.on('resize', applyLayoutBounds);
  mainWindow.on('maximize', () => {
    state.isMaximized = true;
    applyLayoutBounds();
    broadcastChromeState();
    savePrefs();
  });
  mainWindow.on('unmaximize', () => {
    state.isMaximized = false;
    applyLayoutBounds();
    broadcastChromeState();
    savePrefs();
  });
  mainWindow.on('close', () => {
    // Limpa memória volátil da ponte (LGPD)
    lastExportPayload = null;
    pendingInboundPayload = null;
    stopDrawerMonitor();
    savePrefs();
  });

  applyLayoutBounds();

  if (prefs.maximized && !IS_SMOKE_TEST) {
    mainWindow.maximize();
  }
  mainWindow.show();

  if (IS_SMOKE_TEST) {
    runSmokeTest();
  }
}

async function runSmokeTest() {
  const outDir = parseArgValue('--smoke-out=') || path.join(__dirname, '..', 'scratch', 'desktop-smoke');
  fs.mkdirSync(outDir, { recursive: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitStopLoading = (wc, timeoutMs = 12000) => new Promise((resolve) => {
    if (!wc || wc.isDestroyed() || !wc.isLoading()) return resolve('already-loaded');
    const done = (why) => {
      clearTimeout(t);
      wc.removeListener('did-stop-loading', onStop);
      resolve(why);
    };
    const onStop = () => done('did-stop-loading');
    const t = setTimeout(() => done('timeout'), timeoutMs);
    wc.once('did-stop-loading', onStop);
  });

  const logs = [];
  const captureLogs = (name, wc) => {
    wc.on('console-message', (_e, level, msg) => logs.push({ view: name, level, msg }));
    wc.on('did-fail-load', (_e, code, desc, url) => logs.push({ view: name, fail: { code, desc, url } }));
  };
  captureLogs('chrome', chromeView.webContents);
  captureLogs('prescript', prescriptView.webContents);
  captureLogs('ids', idsView.webContents);

  const results = { ok: true, steps: [], logs };

  try {
    mainWindow.focus();
    await waitStopLoading(chromeView.webContents, 5000);
    await waitStopLoading(prescriptView.webContents, 12000);
    await wait(900);

    const chromeHasApi = await chromeView.webContents.executeJavaScript('Boolean(window.prescriptChrome)').catch(() => false);
    const bridgeConnected = await prescriptView.webContents.executeJavaScript('Boolean(window.PrescriptIdsBridge && window.PrescriptIdsBridge.isExtensionConnected())').catch(() => false);
    const bridgeVer = await prescriptView.webContents.executeJavaScript('(window.PrescriptIdsBridge && window.PrescriptIdsBridge.getExtensionVersion()) || ""').catch(() => '');
    const tab1Active = await chromeView.webContents.executeJavaScript('document.getElementById("tab-prescript").classList.contains("is-active")').catch(() => false);

    results.steps.push({
      step: 'tabs-prescript',
      activeTab: state.activeTab,
      layout: state.layout,
      tab1Active,
      chromeHasApi,
      bridgeConnected,
      bridgeVer,
      prescriptUrl: prescriptView.webContents.getURL()
    });

    // Troca para a aba IDS Saúde
    selectTab('ids');
    await waitStopLoading(idsView.webContents, 15000);
    await wait(1200);
    const tab2Active = await chromeView.webContents.executeJavaScript('document.getElementById("tab-ids").classList.contains("is-active")').catch(() => false);
    const dockPresent = await idsView.webContents.executeJavaScript('Boolean(document.getElementById("prescript-ids-dock"))').catch(() => false);
    const idsTitle = await idsView.webContents.executeJavaScript('document.title').catch(() => '');
    const extractorVer = await idsView.webContents.executeJavaScript('(window.__PrescriptIdsDomExtractor && window.__PrescriptIdsDomExtractor.VERSION) || ""').catch(() => '');
    results.steps.push({
      step: 'tabs-ids',
      activeTab: state.activeTab,
      tab2Active,
      idsLoaded: state.idsLoaded,
      idsUrl: idsView.webContents.getURL(),
      idsTitle,
      dockPresent,
      extractorVer
    });

    // Testa ponte bidirecional em RAM (Prescript -> IDS Saúde) com dados fictícios
    await prescriptView.webContents.executeJavaScript(`
      window.PrescriptIdsBridge.publishPrescriptionForIds({
        patientName: 'Paciente Teste Ficticio',
        items: [{ med: 'Sertralina 50 mg', usage: '01 cp manhã', qty: 'Uso contínuo' }]
      }, { copyToClipboard: false });
    `).catch(() => {});
    await wait(400);
    const idsPasteEnabled = await idsView.webContents.executeJavaScript('Boolean(document.getElementById("pids-btn-paste") && !document.getElementById("pids-btn-paste").disabled)').catch(() => false);
    const chromeBadgeText = await chromeView.webContents.executeJavaScript('document.getElementById("bridge-text")?.textContent || ""').catch(() => '');
    // Limpa memória da ponte (LGPD)
    await prescriptView.webContents.executeJavaScript('window.PrescriptIdsBridge.clearMemoryForLogout();').catch(() => {});
    await wait(250);
    const clearedOk = lastExportPayload === null;
    results.steps.push({
      step: 'bridge-roundtrip',
      idsPasteEnabled,
      chromeBadgeText,
      clearedOk
    });

    // Modo Dividir (Prescript + IDS lado a lado na mesma janela)
    setLayout('split');
    await wait(600);
    const splitSegActive = await chromeView.webContents.executeJavaScript('document.getElementById("mode-split").classList.contains("is-active")').catch(() => false);
    results.steps.push({
      step: 'split',
      splitSegActive,
      prescriptBounds: prescriptView.getBounds(),
      splitterBounds: splitterView.getBounds(),
      idsBounds: idsView.getBounds()
    });

    // Modo Gaveta retrátil
    setLayout('drawer', { openDrawer: true });
    await wait(400);
    const drawerSegActive = await chromeView.webContents.executeJavaScript('document.getElementById("mode-drawer").classList.contains("is-active")').catch(() => false);
    const drawerBounds = idsView.getBounds();
    setLayout('drawer', { openDrawer: false });
    await wait(250);
    const handleBounds = drawerHandleView.getBounds();
    results.steps.push({ step: 'drawer', drawerSegActive, openIdsBounds: drawerBounds, collapsedHandleBounds: handleBounds });

    // Restaura para modo Abas
    setLayout('tabs');
    selectTab('prescript');
    fs.writeFileSync(path.join(outDir, 'smoke-results.json'), JSON.stringify(results, null, 2), 'utf8');
    console.log('SMOKE_OK');
  } catch (err) {
    results.ok = false;
    results.error = err.message;
    fs.writeFileSync(path.join(outDir, 'smoke-results.json'), JSON.stringify(results, null, 2), 'utf8');
    console.error('SMOKE_FAIL', err);
    process.exitCode = 1;
  } finally {
    setTimeout(() => app.quit(), 250);
  }
}

app.on('second-instance', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(() => {
  wireIpcHandlers();
  createMainWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});
