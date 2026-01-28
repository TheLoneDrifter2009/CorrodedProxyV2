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
  isWindowMaximized: () => ipcRenderer.invoke('is-window-maximized'),
  
  // Discord RPC
  setDiscordRpcEnabled: (enabled) => ipcRenderer.invoke('set-discord-rpc-enabled', enabled),
  getDiscordRpcStatus: () => ipcRenderer.invoke('get-discord-rpc-status'),
  
  // Download management
  cancelDownload: (downloadId) => ipcRenderer.invoke('cancel-download', downloadId),
  
  // Context menu functionality
  savePage: () => ipcRenderer.invoke('save-page'),
  showContextMenu: (x, y) => ipcRenderer.invoke('show-context-menu', { x, y }),
  hideContextMenu: () => ipcRenderer.invoke('hide-context-menu'),
  
  // Download event listeners
  onDownloadStarted: (callback) => {
    ipcRenderer.on('download-started', (event, download) => callback(download));
  },
  
  onDownloadProgress: (callback) => {
    ipcRenderer.on('download-progress', (event, download) => callback(download));
  },
  
  onDownloadCompleted: (callback) => {
    ipcRenderer.on('download-completed', (event, download) => callback(download));
  },
  
  onDownloadCancelled: (callback) => {
    ipcRenderer.on('download-cancelled', (event, download) => callback(download));
  },
  
  onCloseDownloadingTab: (callback) => {
    ipcRenderer.on('close-downloading-tab', (event) => callback());
  },
  
  // Remove download listeners
  removeAllDownloadListeners: () => {
    ipcRenderer.removeAllListeners('download-started');
    ipcRenderer.removeAllListeners('download-progress');
    ipcRenderer.removeAllListeners('download-completed');
    ipcRenderer.removeAllListeners('download-cancelled');
    ipcRenderer.removeAllListeners('close-downloading-tab');
  }
});
