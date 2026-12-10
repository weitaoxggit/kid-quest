const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kidDesktop', {
  isDesktop: true,
  quitApp: () => ipcRenderer.invoke('kidquest:quit'),
  isAsrReady: () => ipcRenderer.invoke('kidquest:asr-ready'),
});
