'use strict';

/* Чистая логика главного процесса без зависимостей от Electron:
   уведомления (тихие часы, дедупликация, дайджест) и разбор результата git pull. */

function parseTime(hhmm) {
  const [h = 0, m = 0] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

function isQuietNow(config, now) {
  if (!config || !config.enabled) return false;
  if (config.quietWeekend) {
    const day = now.getDay();
    if (day === 0 || day === 6) return true;
  }
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseTime(config.quietFrom);
  const end = parseTime(config.quietTo);
  if (start < end) return cur >= start && cur < end;
  return cur >= start || cur < end;
}

function nextQuietEnd(config, now) {
  const [h = 0, m = 0] = String(config && config.quietTo || '0:0').split(':').map(Number);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (end <= now) end.setDate(end.getDate() + 1);
  return end;
}

function canShowDedup(dedupMap, tag, cooldownMinutes, now = Date.now()) {
  const last = dedupMap.get(tag);
  if (!last) return true;
  const cooldown = (cooldownMinutes || 60) * 60 * 1000;
  return now - last >= cooldown;
}

function gitPullUpdated(output) {
  return !/Already up to date/i.test(output)
    && /files? changed|\d+ insertions?|Updating/i.test(output);
}

function createNotificationEngine({ showNotification, now = () => Date.now(), setTimeout: setT = setTimeout, clearTimeout: clearT = clearTimeout } = {}) {
  let notifyConfig = {
    enabled: true,
    quietFrom: '22:00',
    quietTo: '08:00',
    quietWeekend: false,
    triggers: {},
    cooldownMinutes: 60
  };
  const notifyDedup = new Map();
  const digestQueue = [];
  let digestTimer = null;

  function flushDigest() {
    if (!digestQueue.length) return;
    const titles = new Set();
    const bodies = [];
    for (const item of digestQueue) {
      if (!titles.has(item.title)) {
        titles.add(item.title);
        bodies.push(item.body);
      }
    }
    showNotification({
      title: `Уведомления AI-тьютора (${digestQueue.length})`,
      body: bodies.join('; ').slice(0, 160) || 'Есть новые напоминания',
      silent: true
    });
    digestQueue.length = 0;
    digestTimer = null;
  }

  function scheduleDigestFlush() {
    if (digestTimer) clearT(digestTimer);
    if (!digestQueue.length) return;
    const current = now();
    const delay = nextQuietEnd(notifyConfig, new Date(current)) - current;
    digestTimer = setT(flushDigest, Math.max(0, delay));
  }

  function showNotif(opts) {
    if (!notifyConfig.enabled) return;
    const { tag, urgent } = opts || {};
    if (!tag || !canShowDedup(notifyDedup, tag, notifyConfig.cooldownMinutes, now())) return;
    const quiet = isQuietNow(notifyConfig, new Date(now()));
    if (quiet && !urgent) {
      digestQueue.push({ title: opts.title, body: opts.body });
      scheduleDigestFlush();
      notifyDedup.set(tag, now());
      return;
    }
    showNotification(opts);
    notifyDedup.set(tag, now());
  }

  function setConfig(cfg) {
    if (cfg && typeof cfg === 'object') {
      notifyConfig = { ...notifyConfig, ...cfg };
    }
  }

  function cancelAll() {
    if (digestTimer) clearT(digestTimer);
    digestTimer = null;
    digestQueue.length = 0;
  }

  return {
    setConfig,
    showNotif,
    cancelAll,
    flushDigest,
    scheduleDigestFlush,
    isQuietNow: (at = now()) => isQuietNow(notifyConfig, new Date(at)),
    nextQuietEnd: (at = now()) => nextQuietEnd(notifyConfig, new Date(at)),
    canShowDedup: (tag, at = now()) => canShowDedup(notifyDedup, tag, notifyConfig.cooldownMinutes, at)
  };
}

module.exports = {
  parseTime,
  isQuietNow,
  nextQuietEnd,
  canShowDedup,
  gitPullUpdated,
  createNotificationEngine
};
