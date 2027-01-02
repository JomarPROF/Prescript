'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('prescriptSplitter', {
  dragStart: () => ipcRenderer.send('splitter:start'),
  dragMove: (screenX) => ipcRenderer.send('splitter:move', screenX),
  dragEnd: () => ipcRenderer.send('splitter:end'),
  reset: () => ipcRenderer.send('splitter:reset')
});
