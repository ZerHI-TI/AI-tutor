'use strict';

/* ================= Инициализация ================= */
function init() {
  hydrateIcons(document);
  checkOverduePenalties(); // штраф XP за этапы, просроченные с прошлого запуска
  updateApiStatus();
  applyAppearance();
  if (typeof notifications !== 'undefined') notifications.init();
  navigate('dashboard');
}

init();
