'use strict';

/* ================= Ачивки и профиль ================= */
/* Пороги XP тематической ачивки: [нет ранга, новичок, средний, профессионал] */
const THEME_LEVEL_XP = [0, 100, 300, 600];
const LEVEL_NAMES = ['—', 'Новичок', 'Средний', 'Профессионал'];
const RANKS = [
  { min: 0, name: 'Новичок' },
  { min: 500, name: 'Знаток' },
  { min: 1500, name: 'Мастер' },
  { min: 3000, name: 'Гуру' }
];

/* Каталог обычных (разовых) ачивок. secret — скрытые, показываются как «???» до получения */
const GENERIC_ACHIEVEMENTS = [
  { id: 'first_disc', icon: 'book', name: 'Первый шаг', desc: 'Создать первую дисциплину' },
  { id: 'first_plan', icon: 'calendar', name: 'Маршрут построен', desc: 'Составить план обучения' },
  { id: 'planner', icon: 'calendar', name: 'Планировщик', desc: 'Впервые авто-распределить план по датам' },
  { id: 'steady_rhythm', icon: 'check', name: 'Ровный ритм', desc: 'Закрыть все этапы завершившейся недели' },
  { id: 'first_stage', icon: 'check', name: 'Первый этап', desc: 'Закрыть первый этап плана' },
  { id: 'first_exam', icon: 'award', name: 'Дипломированный', desc: 'Сдать итоговый экзамен по дисциплине' },
  { id: 'exams_3', icon: 'award', name: 'Коллекционер дипломов', desc: 'Сдать итоговые экзамены по 3 дисциплинам' },
  { id: 'perfect_stage', icon: 'target', name: 'Перфекционист', desc: 'Закрыть этап на 100% с первой попытки' },
  { id: 'plan_half', icon: 'activity', name: 'Экватор', desc: 'Закрыть половину этапов одной дисциплины' },
  { id: 'stages_10', icon: 'check', name: 'Десятка', desc: 'Закрыть 10 этапов суммарно' },
  { id: 'stages_25', icon: 'check', name: 'Марафонец', desc: 'Закрыть 25 этапов суммарно' },
  { id: 'discs_3', icon: 'layers', name: 'Многопрофильный', desc: 'Создать 3 дисциплины' },
  { id: 'materials_10', icon: 'book', name: 'Библиотекарь', desc: 'Изучить 10 сгенерированных конспектов' },
  { id: 'cards_100', icon: 'layers', name: 'Карточный маг', desc: 'Повторить 100 флешкарт' },
  { id: 'streak_3', icon: 'flame', name: 'Разгон', desc: 'Заниматься 3 дня подряд' },
  { id: 'streak_7', icon: 'flame', name: 'Неделя огня', desc: 'Заниматься 7 дней подряд' },
  { id: 'streak_30', icon: 'flame', name: 'Месяц дисциплины', desc: 'Заниматься 30 дней подряд' },
  { id: 'msgs_50', icon: 'chat', name: 'Диалог с наставником', desc: 'Отправить тьютору 50 сообщений' },
  { id: 'msgs_200', icon: 'chat', name: 'Приятель тьютора', desc: 'Отправить тьютору 200 сообщений' },
  { id: 'tasks_25', icon: 'pencil', name: 'Решала', desc: 'Получить 25 принятых ИИ ответов на задания' },
  { id: 'tasks_100', icon: 'pencil', name: 'Гроссмейстер практики', desc: 'Получить 100 принятых ИИ ответов на задания' },
  { id: 'first_book', icon: 'library', name: 'Читальный зал', desc: 'Добавить первую книгу в разбор' },
  { id: 'book_done', icon: 'award', name: 'Книголюб', desc: 'Полностью разобрать книгу: все главы и итоговый тест' },
  { id: 'books_3', icon: 'library', name: 'Книжный червь', desc: 'Полностью разобрать 3 книги' },
  { id: 'lang_first_word', icon: 'journal', name: 'Первое слово', desc: 'Добавить первое слово в языковой словарь' },
  { id: 'lang_words_50', icon: 'layers', name: 'Собирататель', desc: 'Накопить 50 слов и оборотов в языковом словаре' },
  { id: 'lang_words_200', icon: 'library', name: 'Лексикон', desc: 'Накопить 200 слов и оборотов в языковом словаре' },
  { id: 'lang_review_100', icon: 'graduation', name: 'Полиглот', desc: 'Повторить 100 языковых карточек' },
  { id: 'pomodoro_first', icon: 'clock', name: 'Первый помидор', desc: 'Завершить первую сессию фокуса' },
  { id: 'pomodoro_flow', icon: 'flame', name: 'В потоке', desc: 'Завершить 10 сессий фокуса' },
  { id: 'pomodoro_marathon', icon: 'target', name: 'Марафонец', desc: 'Набрать 600 минут фокуса суммарно' },
  { id: 'pomodoro_streak', icon: 'check', name: 'Дисциплина', desc: '7 дней подряд с хотя бы одной сессией фокуса' },
  { id: 'night_owl', icon: 'clock', name: 'Ночной студент', desc: 'Заниматься с полуночи до 5 утра', secret: true },
  { id: 'early_bird', icon: 'flame', name: 'Ранняя пташка', desc: 'Заниматься с 5 до 7 утра', secret: true },
  { id: 'weekend', icon: 'calendar', name: 'Выходной? Не слышал', desc: 'Заниматься и в субботу, и в воскресенье одной недели', secret: true },
  { id: 'clicker', icon: 'target', name: 'Щёлкунчик', desc: 'Кликнуть по логотипу 100 раз', secret: true },
  { id: 'comeback', icon: 'refresh', name: 'Возвращение', desc: 'Вернуться к занятиям после перерыва от 7 дней', secret: true }
];

function defaultAchState() {
  return {
    thematic: {},   // { [discId]: { themes: [{id, title, desc, itemIdxs, xp, sources, locked}], bonus: [{id, title, desc, afterStages, unlocked}], reserve, createdAt } }
    unlocked: {},   // { [achId]: timestamp }
    projectAch: [], // ачивки за завершённые проекты: [{id, name, desc, icon, ts}]
    counters: { messages: 0, tasksAccepted: 0, stagesCompleted: 0, materials: 0, cardsReviewed: 0, examsPassed: 0, satWeek: null, sunWeek: null, pomodoroSessions: 0, pomodoroFocusMin: 0, pomodoroStreak: 0 },
    events: [],     // лента: [{date, text, kind}]
    lastActive: null,
    xpPenalty: 0    // суммарный штраф XP за просроченные этапы (вычитается из общего XP)
  };
}
function getAch() {
  try {
    const s = JSON.parse(localStorage.getItem('achievements'));
    if (s && typeof s === 'object') {
      const base = defaultAchState();
      const merged = { ...base, ...s, counters: { ...base.counters, ...(s.counters || {}) } };
      merged.projectAch = Array.isArray(merged.projectAch) ? merged.projectAch : [];
      merged.xpPenalty = Math.max(0, Number(merged.xpPenalty) || 0);
      for (const t of Object.values(merged.thematic)) {
        if (!t || typeof t !== 'object') continue;
        t.reserve = Number(t.reserve) || 0;
        t.bonus = Array.isArray(t.bonus) ? t.bonus : [];
        for (const th of (t.themes || [])) th.locked = !!th.locked;
      }
      return merged;
    }
  } catch { /* пусто */ }
  return defaultAchState();
}
function saveAch(s) { safeSet('achievements', JSON.stringify(s)); }

function getProfile() {
  try {
    return { name: 'Студент', avatarImage: null, ...JSON.parse(localStorage.getItem('profile') || '{}') };
  } catch { return { name: 'Студент', avatarImage: null }; }
}
function saveProfile(p) { safeSet('profile', JSON.stringify(p)); }

/* Аватар: своя картинка (dataURL) или стандартная иконка */
function avatarHTML(p) {
  return p.avatarImage
    ? `<img src="${p.avatarImage}" alt="аватар">`
    : `<span class="icon">${icon('user')}</span>`;
}

/* Загрузка картинки: ужимаем до 128×128, чтобы не раздувать localStorage */
function pickAvatarImage(onDone) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const SIZE = 128;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE; canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
        onDone(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => notifyError('Не удалось прочитать картинку. Попробуйте другой файл.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  input.click();
}

function themeLevel(xp) {
  if (xp >= THEME_LEVEL_XP[3]) return 3;
  if (xp >= THEME_LEVEL_XP[2]) return 2;
  if (xp >= THEME_LEVEL_XP[1]) return 1;
  return 0;
}

function pushAchEvent(s, text, kind) {
  s.events.unshift({ date: new Date().toLocaleString('ru-RU'), text, kind });
  s.events = s.events.slice(0, 100);
}

function unlockAchievement(id) {
  const s = getAch();
  if (s.unlocked[id]) return false;
  const def = GENERIC_ACHIEVEMENTS.find(a => a.id === id);
  if (!def) return false;
  s.unlocked[id] = Date.now();
  pushAchEvent(s, `Получена ачивка «${def.name}»`, 'unlock');
  saveAch(s);
  showAchToast('Ачивка получена!', def.name, def.icon);
  return true;
}

/* Начисление XP тематическим ачивкам дисциплины.
   match: 'all' — всем темам, либо индекс этапа плана. source: 'course' | 'quest' | 'practice' | 'project'
   Если тема ещё закрыта (locked, центральная ачивка открывается после экзамена),
   XP не начисляется, а копится в резерве дисциплины. */
function addThemeXP(discId, match, amount, source) {
  const s = getAch();
  const t = s.thematic[discId];
  if (!t || !t.themes) return;
  const promoted = [];
  let toReserve = 0;
  for (const th of t.themes) {
    if (match !== 'all' && !(th.itemIdxs || []).includes(match)) continue;
    th.sources = th.sources || { course: 0, quest: 0, practice: 0 };
    th.sources[source] = (th.sources[source] || 0) + amount;
    if (th.locked) { toReserve += amount; continue; }
    const before = themeLevel(th.xp);
    th.xp += amount;
    const after = themeLevel(th.xp);
    if (after > before) {
      pushAchEvent(s, `«${th.title}»: ранг повышен до «${LEVEL_NAMES[after]}»`, 'rank');
      promoted.push({ title: th.title, level: after });
    } else {
      pushAchEvent(s, `«${th.title}»: +${amount} XP`, 'xp');
    }
  }
  if (toReserve > 0) {
    t.reserve = (Number(t.reserve) || 0) + toReserve;
    pushAchEvent(s, `«${t.themes[0] ? t.themes[0].title : discId}»: +${toReserve} XP в резерв (до экзамена)`, 'xp');
  }
  saveAch(s);
  promoted.forEach(p => showAchToast('Ранг повышен!', `${p.title} — ${LEVEL_NAMES[p.level]}`, 'award'));
}

/* Списание XP из общего опыта за просроченный этап плана (не ниже нуля).
   Возвращает фактически списанную сумму. */
const OVERDUE_XP_PENALTY = 15;
function removeTotalXP(amount) {
  const s = getAch();
  const deducted = Math.min(amount, totalXP());
  if (deducted > 0) {
    s.xpPenalty = (Number(s.xpPenalty) || 0) + deducted;
    pushAchEvent(s, `−${deducted} XP из общего опыта (просрочен этап)`, 'xp');
    saveAch(s);
  }
  return deducted;
}

/* Штрафуем каждый этап, срок которого прошёл, один раз (флаг overduePenalized).
   Вызывается при старте и при открытии дашборда, чтобы просрочка не оставалась незамеченной. */
function checkOverduePenalties() {
  const now = Date.now();
  let penalized = 0, totalDeducted = 0;
  const penalizedItems = [];
  for (const d of store.disciplines) {
    if (!d.plan) continue;
    let changed = false;
    d.plan.items.forEach((item, idx) => {
      if (item.status === 'done' || item.overduePenalized || now <= item.dueDate) return;
      item.overduePenalized = true;
      changed = true;
      penalized++;
      const deducted = removeTotalXP(OVERDUE_XP_PENALTY);
      totalDeducted += deducted;
      addJournal(d, `Просрочен этап <strong>${escapeHtml(item.title)}</strong> — штраф −${deducted} XP`, 'fail');
      penalizedItems.push({ d, it: item });
    });
    if (changed) saveDiscipline(d);
  }
  if (penalized) showAchToast('Штраф за просрочку', `−${totalDeducted} XP за ${penalized} просроченный этап`, 'alert');
  if (typeof notifications !== 'undefined') notifications.pushOverdue(penalizedItems);
  return penalized;
}

/* Проверяем, что URL реально отдаёт картинку (data:, http(s):). Через fetch —
   так же, как идут остальные запросы приложения. */
async function verifyImageUrl(url, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.startsWith('image/')) throw new Error('content-type: ' + ct);
    return url;
  } catch (e) {
    throw new Error('Ссылка на картинку недоступна: ' + (controller.signal.aborted ? 'не ответила за 30 секунд' : e.message));
  } finally {
    clearTimeout(timer);
  }
}

/* Генерация через эндпоинт генерации изображений. Поддержаны два формата ответа:
   — OpenAI-стиль /images/generations: {data:[{url} | {b64_json}]} — результат сразу;
   — асинхронный медиа-API plusvibe (https://plusvibeapi.ru/docs/media-generation):
     POST возвращает {jobId}, результат опрашиваем до status:"success". */
async function generateAchImageMediaApi(endpoint, model, prompt) {
  const headers = {
    'Content-Type': 'application/json',
    ...(settings.apiKey ? { 'Authorization': 'Bearer ' + settings.apiKey } : {})
  };
  // Тело зависит от типа endpoint'а:
  // — OpenAI-стиль /v1/images/generations принимает СТРОГО model/prompt/n/size/quality/response_format,
  //   любое другое поле (например opts) отклоняется с 400;
  // — асинхронный медиа-API /api/media/generate принимает model/prompt/opts.
  const isOpenAIImages = /images\/generations/i.test(endpoint);
  const body = isOpenAIImages
    ? { model, prompt, n: 1, size: '1024x1024', response_format: 'url' }
    : { model, prompt, opts: { aspect_ratio: '1:1' } };
  const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  // при 504 (image_generation_timeout) id задачи приходит в заголовке — генерация продолжается
  const headerJobId = res.headers.get('x-pv-media-job-id');
  if (!res.ok && !headerJobId) {
    let msg = (data.error && (data.error.message || data.error)) || data.message || ('HTTP ' + res.status);
    // понятная расшифровка типовых отказов медиа-API
    if (/image_url|исходн(ый|ого) файл/i.test(String(msg))) {
      msg += '\n\nЭта модель работает в режиме «доработки картинки» (image-to-image) и не умеет рисовать с нуля. Выберите в роли «Картинки достижений» text-to-image модель (например nano-banana, gpt-image-2 или flux-2).';
    }
    throw new Error('Не удалось запустить генерацию картинки: ' + msg);
  }
  const fail = (msg) => { appLog('ach_image_fail', `${endpoint}: ${msg}`); throw new Error(msg); };
  // 1) OpenAI-стиль: {data:[{url} | {b64_json}]}
  const item = Array.isArray(data.data) && data.data[0];
  if (item && (item.url || item.b64_json)) {
    const url = item.url || ('data:image/png;base64,' + item.b64_json);
    try { await verifyImageUrl(url); } catch (e) { fail(`${e.message} (${url.slice(0, 160)})`); }
    return url;
  }
  // 2) Асинхронный медиа-API: {ok, jobId} или 504 с id в заголовке
  const jobId = data.jobId || headerJobId;
  if (!jobId) {
    fail('Неожиданный ответ генерации: ' + JSON.stringify(data).slice(0, 300));
  }
  // адрес опроса задачи: тот же origin, путь /api/media/jobs/{id}
  let origin = endpoint;
  try { origin = new URL(endpoint).origin; } catch { /* оставляем как есть */ }
  const jobsBase = origin === endpoint ? endpoint.replace(/\/generate\/?$/, '/jobs') : origin + '/api/media/jobs';
  const deadline = Date.now() + 240000; // до 4 минут на генерацию
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 3000));
    let j = null;
    try {
      const r2 = await fetch(`${jobsBase}/${jobId}`, { headers });
      j = await r2.json();
    } catch { /* сетевая ошибка — повторим опрос */ }
    if (!j) continue;
    if (j.status === 'success' && j.resultUrls && j.resultUrls.length) {
      const url = j.resultUrls[0];
      try { await verifyImageUrl(url); } catch (e) { fail(`${e.message} (${url.slice(0, 160)})`); }
      return url;
    }
    if (j.status === 'fail' || j.status === 'failed') {
      fail('Генерация картинки не удалась: ' + (j.failMsg || j.error || 'ошибка провайдера'));
    }
  }
  fail('Генерация картинки заняла больше 4 минут. Попробуйте ещё раз.');
}

/* Скачиваем картинку по ссылке и ужимаем до dataURL (максимум maxSize px).
   Внешние ссылки (у plusvibe — 5 дней жизни, защита от хотлинка по Referer) в хранилище
   сохранять нельзя — через <img> с referer file:// они могут не открываться. */
async function imageUrlToDataUrl(url, maxSize = 256) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } finally {
    if (bmp.close) bmp.close();
  }
}

/* Генерация картинки достижения через модель из роли 'image'.
   Адрес медиа-API берём из поля «Адрес генерации»; если пусто — для plusvibe подставляем
   /api/media/generate автоматически, для остальных — markdown-ссылка из чат-ответа. */
async function generateAchImage(name, desc) {
  const rc = getRoleConfig('image');
  const prompt = `Иконка достижения для учебной платформы: «${name}» — ${desc || 'учебное достижение'}. Плоская векторная иллюстрация, тёмный фон, яркие акценты, без текста.`;
  // автоопределение: у plusvibe медиа-API живёт на корне сайта, а не под /v1
  const endpoint = rc.endpoint || (/plusvibeapi\.ru/i.test(settings.baseUrl)
    ? settings.baseUrl.replace(/\/v1\/?$/, '') + '/api/media/generate' : '');
  if (endpoint) {
    const url = await generateAchImageMediaApi(endpoint, rc.model, prompt);
    return imageUrlToDataUrl(url); // храним локальную копию, а не внешнюю ссылку
  }
  const raw = await callAI([
    { role: 'system', content: 'Ты генерируешь изображения для достижений учебной платформы. Отвечай ТОЛЬКО прямой ссылкой на изображение (URL, оканчивающийся на .png, .jpg, .webp) или data:image URL — без пояснений и текста.' },
    { role: 'user', content: `Нарисуй иконку достижения: «${name}» — ${desc || 'учебное достижение'}. Стиль: плоская векторная иллюстрация, тёмный фон, яркие акценты, без текста на картинке.` }
  ], { role: 'image', temperature: 0.8 });
  // нормализуем ответ: убираем markdown-ограждение, html-сущности, кавычки и хвосты
  let t = raw.trim()
    .replace(/^```[\w-]*\s*/, '').replace(/\s*```$/, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  const m = t.match(/\!\[[^\]]*\]\(\s*<?([^>\s)]+)>?\s*\)/i)
    || t.match(/\b(https?:\/\/[^\s'"<>]+?\.(?:png|jpe?g|webp|gif|avif)(?:\?[^\s'"<>]*)?)/i)
    || t.match(/\b(data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+)/i);
  if (!m) {
    appLog('ach_image_fail', `модель вернула: ${raw.slice(0, 300)}`);
    throw new Error('Модель не вернула картинку. В настройках роли «Картинки достижений» должна быть выбрана модель, умеющая генерировать изображения.');
  }
  const url = m[1].replace(/[\s'"<>)]+$/, '');
  try {
    await verifyImageUrl(url);
    return await imageUrlToDataUrl(url); // храним локальную копию, а не внешнюю ссылку
  } catch (e) {
    appLog('ach_image_fail', `ссылка не грузится: ${url.slice(0, 200)}`);
    throw new Error(e.message + ' Модель вернула нерабочую ссылку — попробуйте сгенерировать ещё раз или смените модель для роли «Картинки достижений».');
  }
}

/* Открытие центральной тематической ачивки после сдачи экзамена:
   весь резерв XP сливается в прогресс темы. */
function openDiscTheme(d) {
  const s = getAch();
  const t = s.thematic[d.id];
  if (!t || !t.themes) return;
  let opened = false;
  for (const th of t.themes) {
    if (!th.locked) continue;
    th.locked = false;
    const reserve = Number(t.reserve) || 0;
    if (reserve > 0) {
      const before = themeLevel(th.xp);
      th.xp += reserve;
      const after = themeLevel(th.xp);
      pushAchEvent(s, `«${th.title}»: открыта после экзамена, из резерва начислено ${reserve} XP`, 'rank');
      if (after > before) showAchToast('Ранг повышен!', `${th.title} — ${LEVEL_NAMES[after]}`, 'award');
    } else {
      pushAchEvent(s, `«${th.title}»: открыта после экзамена`, 'rank');
    }
    opened = true;
  }
  t.reserve = 0;
  if (opened) {
    saveAch(s);
    const th = t.themes[0];
    showAchToast('Достижение открыто!', th ? th.title : d.name, 'award');
  }
}

/* Бонусные ачивки дисциплины (без прогресса): выдаются за закрытие N этапов. */
function checkBonusAchievements(d) {
  const s = getAch();
  const t = s.thematic[d.id];
  if (!t || !t.bonus || !d.plan) return;
  const done = d.plan.items.filter(i => i.status === 'done').length;
  let changed = false;
  for (const b of t.bonus) {
    if (!b.unlocked && done >= (b.afterStages || 1)) {
      b.unlocked = Date.now();
      pushAchEvent(s, `Получена ачивка «${b.title}» (${d.name})`, 'unlock');
      showAchToast('Ачивка получена!', b.title, 'award');
      changed = true;
    }
  }
  if (changed) saveAch(s);
}

/* Ачивка за завершённый проект + XP ближайшей тематической ачивке */
function onProjectCompleted(p) {
  const s = getAch();
  if (s.projectAch.some(a => a.id === p.id)) return;
  s.projectAch.push({ id: p.id, name: `Проект «${p.name}» завершён`, desc: `Все шаги проекта «${p.name}» отмечены выполненными`, icon: 'layers', ts: Date.now() });
  pushAchEvent(s, `Получена ачивка «Проект «${p.name}» завершён»`, 'unlock');
  saveAch(s);
  showAchToast('Ачивка получена!', `Проект «${p.name}» завершён`, 'layers');
}

/* ИИ выбирает тематическую ачивку, ближайшую к теме. Возвращает discId или null. */
async function pickClosestDisc(themeText) {
  const s = getAch();
  const entries = [];
  for (const [discId, t] of Object.entries(s.thematic)) {
    if (!getDiscipline(discId)) continue;
    for (const th of (t.themes || [])) entries.push({ discId, title: th.title });
  }
  if (!entries.length) return null;
  try {
    const data = await genJSON(
      'Ты — классификатор тем. Отвечай ТОЛЬКО валидным JSON: {"index":число} — индекс ближайшей темы из списка пользователя (с 0). Если ни одна тема не подходит, верни {"index":-1}.',
      `Запрос: «${themeText}». Темы: ${entries.map((e, i) => `${i}. ${e.title}`).join('; ')}.`,
      'quiz'
    );
    const i = Number(data && data.index);
    if (Number.isInteger(i) && i >= 0 && i < entries.length) return entries[i].discId;
  } catch { /* без ИИ — без XP */ }
  return null;
}

/* Генерация достижений дисциплины: одна центральная тематическая ачивка (с прогрессом,
   открывается после экзамена, до этого XP копится в резерве) и несколько бонусных
   разовых ачивок за этапы. При перегенерации накопленный XP и резерв сохраняются. */
async function generateDiscAchievements(d) {
  const s = getAch();
  const idxs = d.plan ? d.plan.items.map((_, i) => i) : [];
  const old = s.thematic[d.id];
  const fallback = () => {
    const st = getAch();
    st.thematic[d.id] = {
      themes: [{ id: 'th0', title: d.name, desc: 'Центральное достижение дисциплины', itemIdxs: idxs, xp: old && old.themes ? (old.themes[0].xp || 0) : 0, sources: { course: 0, quest: 0, practice: 0 }, locked: !(old && old.themes && !old.themes[0].locked) }],
      bonus: old && old.bonus ? old.bonus : [],
      reserve: old ? (Number(old.reserve) || 0) : 0,
      createdAt: old && old.createdAt ? old.createdAt : Date.now()
    };
    saveAch(st);
  };
  try {
    const stageHint = d.plan ? ` План из ${d.plan.items.length} этапов: ${d.plan.items.map(i => i.title).join('; ')}.` : '';
    const data = await genJSON(
      'Ты — гейм-дизайнер достижений для учебной платформы. Отвечай ТОЛЬКО валидным JSON: {"main":{"title":"короткое название центральной ачивки","desc":"одно предложение"},"bonus":[{"title":"...","desc":"...","afterStages":число}, ...]}. bonus — 3-5 разовых ачивок без прогресса, afterStages — после закрытия скольких этапов плана выдать (от 1 до числа этапов, по возрастанию). Пиши на русском, кратко.',
      `Дисциплина: «${d.name}». Цель: ${d.plan ? d.plan.goal : 'обучение'}.${stageHint}`,
      'quiz'
    );
    const main = data && data.main && asStr(data.main.title) ? { title: asStr(data.main.title).slice(0, 60), desc: asStr(data.main.desc).slice(0, 140) } : null;
    const bonusRaw = Array.isArray(data && data.bonus) ? data.bonus : [];
    const totalStages = d.plan ? d.plan.items.length : 1;
    const bonus = bonusRaw.map((b, i) => ({
      id: 'b' + i + '_' + Date.now(),
      title: asStr(b && b.title).slice(0, 60),
      desc: asStr(b && b.desc).slice(0, 140),
      afterStages: Math.min(totalStages, Math.max(1, Math.round(Number(b && b.afterStages) || 1))),
      unlocked: null
    })).filter(b => b.title);
    if (!main) throw new Error('Модель вернула достижения без центральной ачивки.');
    const st = getAch();
    const prev = st.thematic[d.id];
    const prevTheme = prev && prev.themes && prev.themes[0];
    const wasLocked = prevTheme ? !!prevTheme.locked : true;
    const keepBonus = prev && prev.bonus ? prev.bonus.filter(b => b.unlocked) : [];
    st.thematic[d.id] = {
      themes: [{
        id: 'th0', title: main.title, desc: main.desc, itemIdxs: idxs,
        xp: prevTheme ? (prevTheme.xp || 0) : 0,
        sources: prevTheme && prevTheme.sources ? prevTheme.sources : { course: 0, quest: 0, practice: 0 },
        locked: wasLocked
      }],
      bonus: [...keepBonus, ...bonus],
      reserve: prev ? (Number(prev.reserve) || 0) : 0,
      createdAt: prev && prev.createdAt ? prev.createdAt : Date.now()
    };
    saveAch(st);
    pushAchEvent(getAch(), `Сгенерированы достижения для «${d.name}»: «${main.title}» + ${bonus.length} бонусных`, 'system');
  } catch (e) {
    if (!old) fallback();
    throw e;
  }
}

/* ---------- События-триггеры ---------- */
function onStageCompleted(d, item) {
  unlockAchievement('first_stage');
  const [c, total] = String(item.score || '').split('/').map(Number);
  if (item.attempts === 1 && c === total) unlockAchievement('perfect_stage');
  const idx = d.plan ? d.plan.items.findIndex(i => i.id === item.id) : -1;
  if (idx >= 0) addThemeXP(d.id, idx, 20, 'course');
  if (d.plan) {
    const done = d.plan.items.filter(i => i.status === 'done').length;
    if (done >= Math.ceil(d.plan.items.length / 2)) unlockAchievement('plan_half');
  }
  checkBonusAchievements(d);
  bumpCounter('stagesCompleted');
  checkStreakAchievements();
  if (typeof checkCalendarAchievements === 'function') checkCalendarAchievements();
}

function onCourseCompleted(d) {
  unlockAchievement('first_exam');
  openDiscTheme(d); // центральная ачивка открывается, резерв XP сливается в прогресс
  addThemeXP(d.id, 'all', 100, 'course'); // завершённый курс = ранг «Новичок» по всем темам
  checkBonusAchievements(d);
  bumpCounter('examsPassed');
}

function bumpCounter(name, n = 1) {
  const s = getAch();
  s.counters[name] = (s.counters[name] || 0) + n;
  saveAch(s);
  const c = s.counters;
  if (c.messages >= 50) unlockAchievement('msgs_50');
  if (c.messages >= 200) unlockAchievement('msgs_200');
  if (c.tasksAccepted >= 25) unlockAchievement('tasks_25');
  if (c.tasksAccepted >= 100) unlockAchievement('tasks_100');
  if (c.stagesCompleted >= 10) unlockAchievement('stages_10');
  if (c.stagesCompleted >= 25) unlockAchievement('stages_25');
  if (c.materials >= 10) unlockAchievement('materials_10');
  if (c.cardsReviewed >= 100) unlockAchievement('cards_100');
  if (c.langWords >= 1) unlockAchievement('lang_first_word');
  if (c.langWords >= 50) unlockAchievement('lang_words_50');
  if (c.langWords >= 200) unlockAchievement('lang_words_200');
  if (c.langReviewed >= 100) unlockAchievement('lang_review_100');
  if (c.examsPassed >= 3) unlockAchievement('exams_3');
  if (c.booksDone >= 3) unlockAchievement('books_3');
  if (c.pomodoroSessions >= 1) unlockAchievement('pomodoro_first');
  if (c.pomodoroSessions >= 10) unlockAchievement('pomodoro_flow');
  if (c.pomodoroFocusMin >= 600) unlockAchievement('pomodoro_marathon');
}

function setPomodoroStreak(streak) {
  const s = getAch();
  const value = Math.max(0, Math.round(Number(streak) || 0));
  if (s.counters.pomodoroStreak !== value) {
    s.counters.pomodoroStreak = value;
    saveAch(s);
  }
  if (value >= 7) unlockAchievement('pomodoro_streak');
}

function checkStreakAchievements() {
  const st = calcStreak();
  if (st >= 3) unlockAchievement('streak_3');
  if (st >= 7) unlockAchievement('streak_7');
  if (st >= 30) unlockAchievement('streak_30');
}

function isoWeekKey(dt) {
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return d.getUTCFullYear() + '-W' + Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function checkActivityAchievements() {
  const now = new Date();
  const h = now.getHours();
  if (h >= 0 && h < 5) unlockAchievement('night_owl');
  if (h >= 5 && h < 7) unlockAchievement('early_bird');
  const day = now.getDay();
  if (day === 6 || day === 0) {
    const s = getAch();
    const week = isoWeekKey(now);
    if (day === 6) s.counters.satWeek = week; else s.counters.sunWeek = week;
    saveAch(s);
    if (s.counters.satWeek === week && s.counters.sunWeek === week) unlockAchievement('weekend');
  }
  const s = getAch();
  const today = todayKey();
  if (s.lastActive && s.lastActive !== today) {
    const gap = Math.round((new Date(today) - new Date(s.lastActive)) / 86400000);
    if (gap >= 7) unlockAchievement('comeback');
  }
  if (s.lastActive !== today) {
    s.lastActive = today;
    saveAch(s);
  }
  checkStreakAchievements();
}

/* ---------- Общий ранг ---------- */
function totalXP() {
  const s = getAch();
  let xp = Object.keys(s.unlocked).length * 25;
  for (const d of Object.values(s.thematic)) {
    for (const th of (d.themes || [])) xp += th.xp || 0;
    for (const b of (d.bonus || [])) if (b.unlocked) xp += 25;
  }
  xp += (s.projectAch || []).length * 25;
  return Math.max(0, xp - (Number(s.xpPenalty) || 0));
}
function rankInfo(xp) {
  let cur = RANKS[0], next = null;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].min) cur = RANKS[i];
    else { next = RANKS[i]; break; }
  }
  const pct = next ? Math.min(100, Math.round((xp - cur.min) / (next.min - cur.min) * 100)) : 100;
  return { name: cur.name, cur, next, pct };
}

/* ---------- Тост + конфетти ---------- */
function showAchToast(title, subtitle, iconName) {
  let wrap = document.getElementById('ach-toasts');
  if (!wrap) {
    wrap = el('<div id="ach-toasts" class="ach-toasts"></div>');
    document.body.appendChild(wrap);
  }
  const t = el(`<div class="ach-toast">
    <span class="icon">${icon(iconName || 'award')}</span>
    <div><div class="ach-toast-title">${escapeHtml(title)}</div><div class="ach-toast-sub">${escapeHtml(subtitle)}</div></div>
  </div>`);
  wrap.appendChild(t);
  confettiBurst();
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 500);
  }, 4200);
}

function confettiBurst() {
  const colors = ['#6c8cff', '#9a6cff', '#ffd166', '#06d6a0', '#ef476f'];
  const c = el('<div class="confetti"></div>');
  for (let i = 0; i < 44; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random() * 0.6) + 's';
    p.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
    if (Math.random() < 0.5) p.style.borderRadius = '50%';
    c.appendChild(p);
  }
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 4000);
}

