const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jobs', { on: (f) => ipcRenderer.on('pdf-job', (_e, m) => f(m)), onStop: (f) => ipcRenderer.on('pdf-stop', (_e, id) => f(id)), reply: (m) => ipcRenderer.send('pdf-reply', m) });
