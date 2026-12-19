const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mchoseApi', {
  getStatus: (force = false) => ipcRenderer.invoke('device:status', force),
  getDiag: () => ipcRenderer.invoke('device:diag'),
  getMeter: () => ipcRenderer.invoke('device:meter'),
  setEq: (mode) => ipcRenderer.invoke('device:setEq', mode),
  setSpeakerVolume: (value) => ipcRenderer.invoke('audio:setSpeakerVolume', value),
  setSpeakerMute: (muted) => ipcRenderer.invoke('audio:setSpeakerMute', muted),
  setMicVolume: (value) => ipcRenderer.invoke('audio:setMicVolume', value),
  setMicMute: (muted) => ipcRenderer.invoke('audio:setMicMute', muted),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),

  getUpdateState: () => ipcRenderer.invoke('update:getState'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),

  minimizeToTray: () => ipcRenderer.send('window:hide'),
  openMainWindow: () => ipcRenderer.send('window:openMain'),
  hidePopup: () => ipcRenderer.send('popup:hide'),
  quitApp: () => ipcRenderer.send('app:quit'),

  onStatusUpdate: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('status:update', listener);
    return () => ipcRenderer.removeListener('status:update', listener);
  },
  onSettingsUpdate: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('settings:update', listener);
    return () => ipcRenderer.removeListener('settings:update', listener);
  },
  onUpdateState: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('update:state', listener);
    return () => ipcRenderer.removeListener('update:state', listener);
  }
});
