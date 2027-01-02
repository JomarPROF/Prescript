'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('prescriptDrawerHandle', {
  open: () => ipcRenderer.send('drawer:hover-open'),
  clickToggle: () => ipcRenderer.send('drawer:toggle')
});
