'use strict';

/* ================= Инициализация ================= */
function init() {
  hydrateIcons(document);
  if (typeof migrateAppData === 'function') migrateAppData();
  checkOverduePenalties(); // штраф XP за этапы, просроченные с прошлого запуска
  if (typeof recomputeStreak === 'function') recomputeStreak(); // серия и заморозки после старта
  updateApiStatus();
  applyAppearance();
  if (typeof notifications !== 'undefined') notifications.init();
  if (typeof Undo !== 'undefined') {
    Undo.last();
    Undo.purgePendingTexts();
  }
  if (typeof mindmapPruneOrphans === 'function') mindmapPruneOrphans();
  navigate('dashboard');
}

init();
