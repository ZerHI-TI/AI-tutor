'use strict';

/* ================= Логи ================= */
function appLog(kind, detail, level) {
  try {
    const logs = JSON.parse(localStorage.getItem('app_logs') || '[]');
    const entry = { date: new Date().toLocaleString('ru-RU'), kind, detail: String(detail).slice(0, 1000) };
    if (level) entry.level = String(level);
    logs.unshift(entry);
    localStorage.setItem('app_logs', JSON.stringify(logs.slice(0, 300)));
  } catch { /* логи не критичны */ }
  console.warn('[ai-tutor]', kind, detail);
}
function getLogs() {
  try { return JSON.parse(localStorage.getItem('app_logs') || '[]'); } catch { return []; }
}
