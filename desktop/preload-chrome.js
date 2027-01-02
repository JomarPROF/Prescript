'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('prescriptChrome', {
  getState: () => ipcRenderer.invoke('chrome:get-state'),
  selectTab: (tab) => ipcRenderer.invoke('chrome:select-tab', tab),
  setLayout: (layout) => ipcRenderer.invoke('chrome:set-layout', layout),
  reloadActive: (target) => ipcRenderer.invoke('chrome:reload', target),
  navigateIdsHome: () => ipcRenderer.invoke('chrome:ids-home'),
  toggleDrawerPin: () => ipcRenderer.invoke('chrome:toggle-drawer-pin'),
  windowControl: (action) => ipcRenderer.invoke('chrome:window-control', action),
  onStateChange: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_event, state) => cb(state);
    ipcRenderer.on('chrome:state', handler);
    return () => ipcRenderer.removeListener('chrome:state', handler);
  }
});
