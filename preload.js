// Изоляция включена: рендерер работает через обычный fetch,
// ключ хранится в localStorage и никуда, кроме выбранного API, не уходит.
const { contextBridge, ipcRenderer } = require('electron');

// Небольшой мост для служебных операций главного процесса (версия, обновление).
contextBridge.exposeInMainWorld('tutor', {
  appInfo: () => ipcRenderer.invoke('app:info'),
  updateApp: () => ipcRenderer.invoke('app:update')
});
