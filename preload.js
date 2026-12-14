// Изоляция включена: рендерер работает через обычный fetch,
// ключ хранится в localStorage и никуда, кроме выбранного API, не уходит.
const { contextBridge, ipcRenderer } = require('electron');

// Небольшой мост для служебных операций главного процесса (версия, обновление).
contextBridge.exposeInMainWorld('tutor', {
  appInfo: () => ipcRenderer.invoke('app:info'),
  updateApp: () => ipcRenderer.invoke('app:update'),
  onUpdateStatus: (cb) => ipcRenderer.on('update:status', (_e, text) => cb(text))
});

// Мост для системы уведомлений.
contextBridge.exposeInMainWorld('notify', {
  setConfig: (cfg) => ipcRenderer.invoke('notify:setConfig', cfg),
  show: (opts) => ipcRenderer.invoke('notify:show', opts),
  cancelAll: () => ipcRenderer.invoke('notify:cancelAll'),
  getPermission: () => ipcRenderer.invoke('notify:permission')
});
