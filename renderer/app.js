'use strict';

/* ================= Инициализация ================= */
hydrateIcons(document);
checkOverduePenalties(); // штраф XP за этапы, просроченные с прошлого запуска
updateApiStatus();
applyAppearance();
navigate('dashboard');
