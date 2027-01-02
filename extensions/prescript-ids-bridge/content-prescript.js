/* ============================================================================
   PRESCRIPT CONTENT BRIDGE — PONTE SEGURA PAGE <-> EXTENSÃO (MV3)
   Injetado exclusivamente em https://prescript-yfza.vercel.app/*.
   ============================================================================ */
(() => {
  'use strict';

  const ALLOWED_ORIGIN = 'https://prescript-yfza.vercel.app';
  if (window.location.origin !== ALLOWED_ORIGIN) return;

  const CHANNEL = 'prescript-ids-bridge-v1';
  const VERSION = chrome.runtime.getManifest?.().version || '2.6.0';

  function sendToPage(type, payload) {
    try {
      window.postMessage({
        channel: CHANNEL,
        direction: 'ext-to-page',
        type,
        payload: payload || null,
        ts: Date.now()
      }, ALLOWED_ORIGIN);
    } catch (_) {}
  }

  // Ouve mensagens vindas do Prescript (src/scripts/ids-bridge.js)
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== ALLOWED_ORIGIN) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || msg.channel !== CHANNEL || msg.direction !== 'page-to-ext') return;

    if (msg.type === 'IDS_BRIDGE_PING') {
      sendToPage('IDS_BRIDGE_PONG', { version: VERSION });
      checkPendingInbound();
      return;
    }

    if (msg.type === 'PRESCRIPT_EXPORT_READY' && msg.payload && typeof msg.payload === 'object') {
      chrome.runtime.sendMessage({ type: 'SET_PRESCRIPT_EXPORT', payload: msg.payload }).catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_FOCUS_IDS_TAB') {
      chrome.runtime.sendMessage({ type: 'FOCUS_IDS_TAB', url: typeof msg.payload?.url === 'string' ? msg.payload.url : '' })
        .then((res) => {
          if (res && res.ok) sendToPage('IDS_TAB_ACK', res);
        })
        .catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_SPLIT_IDS_WINDOWS') {
      chrome.runtime.sendMessage({
        type: 'SPLIT_IDS_WINDOWS',
        action: msg.payload?.action === 'restore' ? 'restore' : 'split',
        url: typeof msg.payload?.url === 'string' ? msg.payload.url : '',
        screen: (msg.payload?.screen && typeof msg.payload.screen === 'object') ? msg.payload.screen : null
      }).then((res) => {
        if (res && res.ok) sendToPage('IDS_SPLIT_ACK', res);
      }).catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_HANDOFF_ACK') {
      chrome.runtime.sendMessage({ type: 'ACK_IDS_INBOUND', requestId: String(msg.payload?.requestId || '').slice(0, 64) }).catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_IDS_SHORTCUT_SYNC') {
      chrome.runtime.sendMessage({ type: 'SET_IDS_SHORTCUT', key: String(msg.payload?.key || 'S').slice(0, 4) }).catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_IDS_AUTOFIND_SYNC') {
      chrome.runtime.sendMessage({ type: 'SET_IDS_AUTOFIND_RX', enabled: msg.payload?.enabled !== false }).catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_MED_CATALOG_SYNC' && Array.isArray(msg.payload?.bases)) {
      chrome.runtime.sendMessage({ type: 'SET_MED_CATALOG', bases: msg.payload.bases.slice(0, 1200) }).catch(() => {});
      return;
    }

    if (msg.type === 'PRESCRIPT_LOGOUT_CLEAR') {
      chrome.runtime.sendMessage({ type: 'CLEAR_BRIDGE_MEMORY' }).catch(() => {});
    }
  });

  // Ouve entregas em tempo real enviadas pelo background quando o médico clica "Levar p/ Prescript" no IDS
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'DELIVER_IDS_INBOUND' && msg.payload) {
      sendToPage('IDS_TO_PRESCRIPT_LOAD_PATIENT', msg.payload);
    }
  });

  function checkPendingInbound() {
    chrome.runtime.sendMessage({ type: 'CONSUME_IDS_INBOUND' })
      .then((res) => {
        if (res && res.ok && res.payload) {
          sendToPage('IDS_TO_PRESCRIPT_LOAD_PATIENT', res.payload);
        }
      })
      .catch(() => {});
  }

  // Anuncia presença para o Prescript e consome eventual handoff pendente
  sendToPage('IDS_BRIDGE_READY', { version: VERSION });
  setTimeout(() => {
    sendToPage('IDS_BRIDGE_READY', { version: VERSION });
    checkPendingInbound();
  }, 600);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkPendingInbound();
  });
})();
