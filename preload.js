const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  showNotification: (title, body) => ipcRenderer.invoke('show-notification', { title, body }),
  toggleAlwaysOnTop: (isOnTop) => ipcRenderer.invoke('toggle-always-on-top', isOnTop),
  updateTrayTooltip: (tooltip) => ipcRenderer.invoke('update-tray-tooltip', tooltip),
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  onResetTimer: (callback) => ipcRenderer.on('reset-timer', callback),
});
