'use strict';

const { ipcRenderer } = require('electron');

const CHANNEL = 'prescript-ids-bridge-v1';
const VERSION = '2.0.0-desktop';

function sendToPage(type, payload) {
  try {
    window.postMessage({
      channel: CHANNEL,
      direction: 'ext-to-page',
      type,
      payload: payload || null,
      ts: Date.now()
    }, window.location.origin);
  } catch (_) {}
}

window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const msg = event.data;
  if (!msg || typeof msg !== 'object' || msg.channel !== CHANNEL || msg.direction !== 'page-to-ext') return;

  if (msg.type === 'IDS_BRIDGE_PING') {
    sendToPage('IDS_BRIDGE_PONG', { version: VERSION, desktop: true });
    ipcRenderer.invoke('bridge:consume-inbound').then((res) => {
      if (res && res.ok && res.payload) {
        sendToPage('IDS_TO_PRESCRIPT_LOAD_PATIENT', res.payload);
      }
    }).catch(() => {});
    return;
  }

  if (msg.type === 'PRESCRIPT_EXPORT_READY' && msg.payload) {
    ipcRenderer.invoke('bridge:set-export', msg.payload).catch(() => {});
    return;
  }

  if (msg.type === 'PRESCRIPT_FOCUS_IDS_TAB') {
    ipcRenderer.invoke('bridge:focus-ids', { url: msg.payload?.url || '' }).catch(() => {});
    return;
  }

  if (msg.type === 'PRESCRIPT_SPLIT_IDS_WINDOWS') {
    ipcRenderer.invoke('bridge:split-ids', {
      action: msg.payload?.action || 'split',
      url: msg.payload?.url || ''
    }).then((res) => {
      if (res && res.ok) sendToPage('IDS_SPLIT_ACK', res);
    }).catch(() => {});
    return;
  }

  if (msg.type === 'PRESCRIPT_HANDOFF_ACK') {
    ipcRenderer.invoke('bridge:ack-inbound', { requestId: msg.payload?.requestId || '' }).catch(() => {});
    return;
  }

  if (msg.type === 'PRESCRIPT_LOGOUT_CLEAR') {
    ipcRenderer.invoke('bridge:clear-memory').catch(() => {});
  }
});

ipcRenderer.on('bridge:deliver-inbound', (_event, payload) => {
  if (payload) sendToPage('IDS_TO_PRESCRIPT_LOAD_PATIENT', payload);
});

function announceReady() {
  sendToPage('IDS_BRIDGE_READY', { version: VERSION, desktop: true });
  ipcRenderer.invoke('bridge:consume-inbound').then((res) => {
    if (res && res.ok && res.payload) {
      sendToPage('IDS_TO_PRESCRIPT_LOAD_PATIENT', res.payload);
    }
  }).catch(() => {});
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    announceReady();
    setTimeout(announceReady, 600);
  }, { once: true });
} else {
  announceReady();
  setTimeout(announceReady, 600);
}
