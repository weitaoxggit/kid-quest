const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kidDesktop', {
  isDesktop: true,
  quitApp: () => ipcRenderer.invoke('kidquest:quit'),
  recognize: (pcm) => ipcRenderer.invoke('kidquest:recognize', pcm),
  isAsrReady: () => ipcRenderer.invoke('kidquest:asr-ready'),
});
