'use strict';

/* ================= Система уведомлений (рендерер) =================
   Собирает триггеры и просит main процесс показать нативные уведомления.
   Main отвечает за дедупликацию, тихие часы и планировщик.            */

const NOTIFICATIONS_VERSION = 1;

const NOTIF_TRIGGERS = {
  overdue: { label: 'Просроченные этапы', defaultTime: '09:00' },
  today:   { label: 'Этапы на сегодня',   defaultTime: '09:00' },
  srs:     { label: 'Очередь SRS',          defaultTime: '09:00' },
  practice:{ label: 'Напоминание о практике', defaultTime: '19:00' }
};

function defaultNotifConfig() {
  return {
    enabled: false,
    quietFrom: '22:00',
    quietTo: '08:00',
    quietWeekend: false,
    triggers: {
      overdue:  { enabled: true, time: '09:00' },
      today:    { enabled: true, time: '09:00' },
      srs:      { enabled: true, time: '09:00' },
      practice: { enabled: true, time: '19:00' }
    },
    cooldownMinutes: 60
  };
}

function loadNotifConfig() {
  try {
    const raw = localStorage.getItem('notifications_config');
    if (raw) {
      const parsed = JSON.parse(raw);
      return mergeNotifConfig(parsed);
    }
  } catch { /* пусто */ }
  return defaultNotifConfig();
}

function mergeNotifConfig(parsed) {
  const base = defaultNotifConfig();
  const cfg = { ...base, ...parsed, triggers: { ...base.triggers } };
  for (const key of Object.keys(base.triggers)) {
    const t = parsed && parsed.triggers && parsed.triggers[key];
    cfg.triggers[key] = {
      enabled: t && typeof t.enabled === 'boolean' ? t.enabled : base.triggers[key].enabled,
      time: (t && t.time) || base.triggers[key].time
    };
  }
  return cfg;
}

function saveNotifConfig(cfg) {
  localStorage.setItem('notifications_config', JSON.stringify(cfg));
}

const notifications = {
  config: loadNotifConfig(),
  lastShown: new Map(),
  scheduleTimers: [],

  init() {
    this.config = loadNotifConfig();
    if (window.notify && window.notify.setConfig) {
      window.notify.setConfig(this.config).catch(() => {});
    }
    this.rescan();
    this._scheduleRescans();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.rescan();
    });
  },

  _sendConfig() {
    if (window.notify && window.notify.setConfig) {
      window.notify.setConfig(this.config).catch(() => {});
    }
  },

  setEnabled(enabled) {
    this.config.enabled = enabled;
    saveNotifConfig(this.config);
    this._sendConfig();
  },

  setQuiet(from, to, weekend) {
    this.config.quietFrom = from;
    this.config.quietTo = to;
    this.config.quietWeekend = weekend;
    saveNotifConfig(this.config);
    this._sendConfig();
  },

  setTrigger(name, enabled, time) {
    if (!this.config.triggers[name]) return;
    this.config.triggers[name].enabled = enabled;
    this.config.triggers[name].time = time;
    saveNotifConfig(this.config);
    this._sendConfig();
    this._scheduleRescans();
  },

  show(opts) {
    if (!this.config.enabled) return;
    if (!window.notify || !window.notify.show) return;
    const tag = opts.tag || String(opts.id || Date.now());
    if (!this._canShow(tag)) return;
    this.lastShown.set(tag, Date.now());
    window.notify.show({ ...opts, tag }).catch(() => {});
  },

  _canShow(tag) {
    const last = this.lastShown.get(tag);
    if (!last) return true;
    const cooldown = (this.config.cooldownMinutes || 60) * 60 * 1000;
    return Date.now() - last >= cooldown;
  },

  _scheduleRescans() {
    this.scheduleTimers.forEach(t => clearTimeout(t));
    this.scheduleTimers = [];
    for (const [key, tcfg] of Object.entries(this.config.triggers)) {
      if (!tcfg.enabled) continue;
      const timer = this._makeDailyTimer(tcfg.time, () => this.rescan(key));
      this.scheduleTimers.push(timer);
    }
  },

  _makeDailyTimer(time, fn) {
    const now = new Date();
    const [h, m] = String(time).split(':').map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 0, m || 0, 0, 0);
    let delay = target - now;
    if (delay <= 0) delay += 24 * 60 * 60 * 1000;
    return setTimeout(() => { fn(); return this._makeDailyTimer(time, fn); }, delay);
  },

  rescan(key) {
    if (!this.config.enabled) return;
    this.collectOverdue();
    this.collectToday();
    this.collectSRS();
    this.collectPractice();
  },

  pushOverdue(list) {
    if (!this.config.enabled || !this.config.triggers.overdue.enabled) return;
    if (!list || !list.length) return;
    for (const { d, it } of list) {
      const overdueDays = Math.max(1, Math.floor((Date.now() - it.dueDate) / 86400000));
      const urgent = overdueDays > 3;
      this.show({
        id: `overdue:${d.id}:${it.id}`,
        tag: `overdue:${d.id}:${it.id}`,
        title: 'Просрочен этап',
        body: `${it.title} — ${d.name} (просрочен ${overdueDays} дн.)`,
        silent: false,
        urgent
      });
    }
  },

  collectOverdue() {
    if (!this.config.enabled || !this.config.triggers.overdue.enabled) return;
    const now = Date.now();
    const list = [];
    for (const d of store.disciplines) {
      if (!d.plan) continue;
      if (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d)) continue;
      for (const it of d.plan.items) {
        if (it.status === 'done' || it.overduePenalized || it.overdueClosed) continue;
        if (now > it.dueDate) list.push({ d, it });
      }
    }
    this.pushOverdue(list);
  },

  collectToday() {
    if (!this.config.enabled || !this.config.triggers.today.enabled) return;
    const todayStr = new Date().toDateString();
    for (const d of store.disciplines) {
      if (!d.plan) continue;
      if (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d)) continue;
      for (const it of d.plan.items) {
        if (it.status === 'done') continue;
        if (new Date(it.dueDate).toDateString() === todayStr) {
          this.show({
            id: `today:${d.id}:${it.id}`,
            tag: `today:${d.id}:${it.id}`,
            title: 'Этап на сегодня',
            body: `${it.title} — ${d.name}`
          });
        }
      }
    }
  },

  collectSRS() {
    if (!this.config.enabled || !this.config.triggers.srs.enabled) return;
    const now = Date.now();
    const due = getLangDict ? getLangDict().filter(e => e.nextReview && e.nextReview <= now) : [];
    if (!due.length) return;
    const bucket = Math.min(100, Math.floor(due.length / 10) * 10);
    this.show({
      id: `srs:${bucket}`,
      tag: `srs:${bucket}`,
      title: 'Очередь SRS',
      body: `Для повторения готово ${due.length} ${decline(due.length, 'карточка', 'карточки', 'карточек')}`
    });
  },

  collectPractice() {
    if (!this.config.enabled || !this.config.triggers.practice.enabled) return;
    const sessions = store_practice.sessions;
    if (!sessions || !sessions.length) return;
    const last = sessions[0].date || 0;
    const hours = Number(this.config.practiceIntervalHours) || 24;
    if (Date.now() - last < hours * 3600000) return;
    this.show({
      id: 'practice:' + todayKey(),
      tag: 'practice:' + todayKey(),
      title: 'Практика ждёт',
      body: 'С последней сессии прошло более суток — время потренироваться'
    });
  },

  isQuiet(now) {
    if (!this.config.enabled) return false;
    if (this.config.quietWeekend) {
      const day = now.getDay();
      if (day === 0 || day === 6) return true;
    }
    const parse = (s) => { const [h = 0, m = 0] = String(s).split(':').map(Number); return h * 60 + m; };
    const cur = now.getHours() * 60 + now.getMinutes();
    const start = parse(this.config.quietFrom);
    const end = parse(this.config.quietTo);
    if (start < end) return cur >= start && cur < end;
    return cur >= start || cur < end;
  }
};

function decline(n, one, few, many) {
  const m = n % 10;
  const mm = n % 100;
  if (mm >= 11 && mm <= 19) return many;
  if (m === 1) return one;
  if (m >= 2 && m <= 4) return few;
  return many;
}
