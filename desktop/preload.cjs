const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aurora', {
  /**
   * Returns the server URL Aurora is configured to talk to. The client should
   * call this on boot and pass the result to setApiBase() so that all REST and
   * Socket.io traffic targets the remote server.
   */
  getConfig: () => ipcRenderer.invoke('aurora:get-config'),
  setServer: (url) => ipcRenderer.invoke('aurora:set-server', url),
  onChangeServer: (cb) => {
    ipcRenderer.on('aurora:change-server', (_event, current) => cb(current));
  },
});

contextBridge.exposeInMainWorld('__AURORA_RUNTIME__', {
  isDesktop: true,
  platform: process.platform,
});
