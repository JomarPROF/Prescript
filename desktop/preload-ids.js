'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_TYPES = new Set([
  'SEND_IDS_TO_PRESCRIPT',
  'GET_PRESCRIPT_EXPORT',
  'CLEAR_BRIDGE_MEMORY',
  'FOCUS_PRESCRIPT'
]);

const listeners = new Set();

ipcRenderer.on('ids:bridge-message', (_event, msg) => {
  for (const fn of listeners) {
    try { fn(msg); } catch (_) {}
  }
});

contextBridge.exposeInMainWorld('__prescriptDesktopIdsBridge', {
  id: 'prescript-desktop-bridge',
  version: '2.0.0-desktop',
  sendMessage: (msg) => {
    if (!msg || typeof msg !== 'object' || !ALLOWED_TYPES.has(msg.type)) {
      return Promise.resolve({ ok: false, error: 'unsupported_type' });
    }
    return ipcRenderer.invoke('ids:bridge-send', msg);
  },
  onMessage: (cb) => {
    if (typeof cb !== 'function') return () => {};
    listeners.add(cb);
    return () => listeners.delete(cb);
  }
});
