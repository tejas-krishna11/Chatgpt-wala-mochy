const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mochyDesktop', {
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  chooseMusicFolder: () => ipcRenderer.invoke('dialog:choose-music-folder'),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url)
});
