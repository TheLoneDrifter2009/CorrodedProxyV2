const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  
  // App info
  getVersion: () => ipcRenderer.invoke('get-version'),
  
  // Development tools
  openDevTools: () => ipcRenderer.invoke('open-dev-tools'),
  
  // Window dragging
  startDrag: () => ipcRenderer.invoke('start-drag'),
  stopDrag: () => ipcRenderer.invoke('stop-drag'),
  
  // App restart
  restart: () => ipcRenderer.invoke('restart-app'),
  
  // System Audio Capture
  getSystemAudioSources: () => ipcRenderer.invoke('get-system-audio-sources'),
  startSystemAudioCapture: (sourceId) => ipcRenderer.invoke('start-system-audio-capture', sourceId),
  getDefaultAudioDevice: () => ipcRenderer.invoke('get-default-audio-device'),
  
  // Window state
  isWindowMaximized: () => ipcRenderer.invoke('is-window-maximized')
});
