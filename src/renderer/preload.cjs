const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');
const SEND = new Set(['faint', 'hits', 'small', 'raise', 'open', 'keys', 'no-picture', 'stop', 'reveal', 'open-file', 'copy', 'snipped']);
const CALL = new Set(['move-end', 'describe', 'suggest', 'run', 'tool', 'pick', 'paste-back', 'undo', 'drag', 'copy-files', 'hello', 'media', 'song-now', 'volume', 'outputs', 'use-output', 'today', 'batteries', 'add-calendar', 'drop-calendar', 'join', 'shelf', 'shelf-add', 'shelf-drop', 'clip-list', 'clip-pin', 'clip-forget', 'clip-copy', 'clip-use', 'clip-paste', 'undo-list', 'undo-do', 'settings', 'set', 'new-code', 'alert-settings', 'scratch', 'stop-sharing', 'home', 'share-hidden', 'timer-stop', 'claude-list', 'claude-answer', 'look', 'behind', 'lyrics', 'printers', 'share-system', 'send-info', 'peer', 'weather', 'set-city', 'player', 'open-player', 'fav-now', 'fav-lists', 'fav-choose', 'fav-play', 'mail-forget', 'camera', 'update', 'warm', 'brains', 'cities', 'use-city', 'find-me', 'cal-open', 'cal-stop', 'cal-file', 'mail-ways', 'mail-link', 'mail-unlink', 'brain']);
const HEAR = new Set(['place', 'pointer', 'context', 'blur', 'progress', 'partial', 'timers', 'timer-done', 'toggle', 'deliver', 'recording', 'shot', 'accent', 'media', 'clips', 'undo', 'cover', 'grip', 'bar', 'room', 'acts', 'front', 'loaded', 'ears', 'drive', 'claude-back', 'dots', 'dragging', 'press', 'notch', 'alert', 'soon', 'day', 'got', 'sent', 'trouble', 'shelf', 'settings', 'power', 'said', 'claude', 'update', 'calendar', 'brain']);
contextBridge.exposeInMainWorld('mote', {
  send: (c, a) => { if (SEND.has(c)) ipcRenderer.send(c, a); },
  call: (c, a) => (CALL.has(c) ? ipcRenderer.invoke(c, a) : Promise.reject(new Error(c))),
  on: (c, f) => { if (HEAR.has(c)) ipcRenderer.on(c, (_e, a) => f(a)); },
  pathOf: (f) => webUtils.getPathForFile(f),
  tidy: () => webFrame.clearCache(),
});
