// Bridge to the machine-local data folder (main process owns the files).
const {contextBridge, ipcRenderer} = require("electron");

contextBridge.exposeInMainWorld("dbLocal", {
    list: () => ipcRenderer.invoke("db:list"),
    set: (key, value) => ipcRenderer.invoke("db:set", key, value),
    del: (key) => ipcRenderer.invoke("db:del", key),
    dir: () => ipcRenderer.invoke("db:dir"),
});

// The platform and full-screen state let the status strip leave the window controls a gutter.
// onFullScreen returns its unsubscribe; a browser has no dbShell.
contextBridge.exposeInMainWorld("dbShell", {
    platform: process.platform,
    isFullScreen: () => ipcRenderer.invoke("shell:fullscreen"),
    onFullScreen: (cb) => {
        const handler = (_e, on) => cb(on);
        ipcRenderer.on("shell:fullscreen", handler);
        return () => ipcRenderer.removeListener("shell:fullscreen", handler);
    },
});

// Bridge to electron/updater.cjs. start() resolves once the install is handed off and rejects with
// the reason; onProgress returns its unsubscribe.
contextBridge.exposeInMainWorld("dbUpdater", {
    start: (targetVersion) => ipcRenderer.invoke("update:start", targetVersion),
    onProgress: (cb) => {
        const handler = (_e, info) => cb(info);
        ipcRenderer.on("update:progress", handler);
        return () => ipcRenderer.removeListener("update:progress", handler);
    },
});
