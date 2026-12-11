'use strict';

/* ================= Логи ================= */
function appLog(kind, detail) {
  try {
    const logs = JSON.parse(localStorage.getItem('app_logs') || '[]');
    logs.unshift({ date: new Date().toLocaleString('ru-RU'), kind, detail: String(detail).slice(0, 1000) });
    localStorage.setItem('app_logs', JSON.stringify(logs.slice(0, 300)));
  } catch { /* логи не критичны */ }
  console.warn('[ai-tutor]', kind, detail);
}
function getLogs() {
  try { return JSON.parse(localStorage.getItem('app_logs') || '[]'); } catch { return []; }
}
