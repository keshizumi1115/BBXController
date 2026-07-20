const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', Object.freeze({
  getMicrophoneStatus: () => ipcRenderer.invoke('microphone:status'),
  requestMicrophoneAccess: () => ipcRenderer.invoke('microphone:request'),
  openMicrophoneSettings: () => ipcRenderer.invoke('microphone:open-settings'),
}));
