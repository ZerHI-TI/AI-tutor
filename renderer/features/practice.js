'use strict';

/* ================= Практика =================
   Генерация заданий по темам из тематических ачивок + по свободному запросу. */
const DIFF_RANGES = {
  easy:   { min: 1,  max: 4,  name: 'Легко' },
  normal: { min: 5,  max: 10, name: 'Нормально' },
  hard:   { min: 11, max: 14, name: 'Сложно' }
};

const store_practice = {
  get sessions() { try { return JSON.parse(localStorage.getItem('practice_sessions')) || []; } catch { return []; } },
  set sessions(v) { safeSet('practice_sessions', JSON.stringify(v)); }
};

function practiceTopics() {
  // темы из тематических ачивок всех дисциплин (включая закрытые — их XP идёт в резерв)
  const s = getAch();
  const topics = [];
  for (const [discId, t] of Object.entries(s.thematic)) {
    const disc = getDiscipline(discId);
    if (!disc) continue; // дисциплина удалена — тема не предлагается
    for (const th of (t.themes || [])) {
      topics.push({ discId, discName: disc.name, title: th.title, xp: th.xp, locked: !!th.locked, reserve: Number(t.reserve) || 0 });
    }
  }
  return topics;
}

function earnedXP(t) { // XP за задание: начисленное, а для старых сессий — базовое 1
  if (!t.accepted) return 0;
  return t.earnedXP != null ? t.earnedXP : (Math.max(1, Math.round(+(t.xp))) || 1);
}

/* Удаление задания из сессий практики. XP не пересчитываем и не отзываем:
   за принятые ответы опыт уже начислен, задача удаляется только из списка. */
function removePracticeTask(ownerSessions, task) {
  for (const s of ownerSessions) {
    const i = s.tasks.indexOf(task);
    if (i >= 0) { s.tasks.splice(i, 1); break; }
  }
  const ss = store_practice.sessions;
  for (const s of ownerSessions) {
    const i = ss.findIndex(x => x.id === s.id);
    if (i >= 0) {
      if (s.tasks.length) ss[i] = s;
      else ss.splice(i, 1); // сессия без заданий больше не нужна
    }
  }
  store_practice.sessions = ss;
  renderPractice();
}

function renderPractice() {
  const root = document.getElementById('view-practice');
  root.innerHTML = '';
  root.appendChild(el('<h1><span class="icon" data-icon="pencil"></span>Практика</h1>'));
  root.appendChild(el('<p class="hint">Задания по темам из ваших тематических ачивок или по любому своему запросу. Принятые ИИ ответы дают XP темам.</p>'));

  const topics = practiceTopics();
  const form = el(`<div class="settings-group">
    <h3>Новая практическая сессия</h3>
    <div class="practice-topics" id="pr-topics"></div>
    <div class="controls">
      <input id="pr-custom" type="text" placeholder="Или свой запрос: тема, технология, задача…" maxlength="200">
      <select id="pr-count">${[3, 5, 8].map(n => `<option value="${n}"${n === 5 ? ' selected' : ''}>${n} заданий</option>`).join('')}</select>
      <select id="pr-diff" title="Сложность заданий — определяет базовый XP за каждое. «Адаптивно» подбирает уровень по вашему мастерству и ошибкам">
        <option value="auto" selected>Адаптивно (по уровню)</option>
        <option value="easy">Легко · 1–4 XP</option>
        <option value="normal">Нормально · 5–10 XP</option>
        <option value="hard">Сложно · 11–14 XP</option>
      </select>
      <button id="pr-gen" class="btn primary">Сгенерировать</button>
    </div>
    <p class="hint" style="margin:8px 0 0">Итоговый XP = база за сложность × точность ответа (50/75/100%) × доля за попытку (первая 100%, вторая 50%, третья 33%…). В режиме «Адаптивно» ИИ учитывает ваши ошибки и мастерство по теме.</p>
  </div>`);
  root.appendChild(form);

  let selected = null; // {discId, title} | null
  const chipsBox = form.querySelector('#pr-topics');
  if (!topics.length) {
    chipsBox.appendChild(el('<span class="hint" style="margin:0">Тематические ачивки появятся после создания плана обучения. Можно ввести свой запрос.</span>'));
  }
  for (const t of topics) {
    const tm = getTopicMastery(t.title, t.discId);
    const masteryBadge = tm && tm.totalChecks ? ` · <span style="color:${masteryColor(tm.score)}">${tm.score}%</span>` : '';
    const chip = el(`<button class="topic-chip${t.locked ? ' locked' : ''}" title="${t.locked ? 'Центральная ачивка ещё закрыта — XP будет копиться в резерве до экзамена' : 'Тема ачивки'}"><span class="icon" data-icon="${t.locked ? 'lock' : 'layers'}"></span>${escapeHtml(t.discName)} · ${escapeHtml(t.title)}${masteryBadge}</button>`);
    chip.addEventListener('click', () => {
      chipsBox.querySelectorAll('.topic-chip').forEach(c => c.classList.remove('active'));
      if (selected && selected.title === t.title && selected.discId === t.discId) { selected = null; return; }
      chip.classList.add('active');
      selected = { discId: t.discId, title: t.title };
      form.querySelector('#pr-custom').value = '';
    });
    chipsBox.appendChild(chip);
  }

  const area = el('<div style="margin-top:20px"></div>');
  root.appendChild(area);

  form.querySelector('#pr-gen').addEventListener('click', async () => {
    const custom = form.querySelector('#pr-custom').value.trim();
    const count = +form.querySelector('#pr-count').value;
    const requestedDiff = form.querySelector('#pr-diff').value;
    const topic = selected ? selected.title : custom;
    if (!topic) { form.querySelector('#pr-custom').focus(); return; }
    const discId = selected ? selected.discId : getTopicMastery(topic)?.discId || null;
    const diffKey = requestedDiff === 'auto' ? getAdaptiveDifficulty(topic, discId) : requestedDiff;
    const diff = DIFF_RANGES[diffKey] || DIFF_RANGES.normal;
    area.innerHTML = '';
    const listBox = el('<div class="tasks-list"></div>');
    area.appendChild(el(`<h3>${escapeHtml(topic)}</h3>`));
    if (requestedDiff === 'auto') {
      area.appendChild(el(`<p class="hint">Режим «Адаптивно»: выбран уровень «${diff.name}» на основе вашего мастерства по теме и журнала ошибок.</p>`));
    }
    area.appendChild(listBox);
    showLoader('Генерирую задания для практики...');
    try {
      const data = await genJSON(
        `Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"...","xp":N}]} без пояснений. Пиши на русском.`,
        `Составь ровно ${count} практических заданий по теме «${topic}» уровня сложности «${diff.name}». Каждое задание — строго ОДИН вопрос или ОДНА задача. К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим). Для каждого задания назначь поле xp — целое число от ${diff.min} до ${diff.max}: чем труднее и объёмнее задание внутри уровня «${diff.name}», тем больше xp.` +
        buildAdaptivePrompt(topic, discId, { diffMin: diff.min, diffMax: diff.max }),
        'tasks'
      );
      const tasks = validateTasks(data, diff);
      if (!tasks.length) throw new Error('Модель вернула пустой набор заданий. Попробуйте ещё раз.');
      // свободный запрос: ИИ определяет ближайшую тематическую ачивку, XP пойдёт в неё (или в её резерв)
      const sessionDiscId = selected ? selected.discId : await pickClosestDisc(topic);
      const session = { id: 'ps' + Date.now(), topic, discId: sessionDiscId, difficulty: diffKey, adaptive: requestedDiff === 'auto', tasks, date: Date.now() };
      const sessions = store_practice.sessions;
      sessions.unshift(session);
      store_practice.sessions = sessions.slice(0, 50);
      let countedXP = session.tasks.reduce((a, t) => a + earnedXP(t), 0);
      const ctx = {
        topic: session.topic, discId: session.discId, source: 'practice',
        onChange: () => {
          const ss = store_practice.sessions;
          const i = ss.findIndex(x => x.id === session.id);
          if (i >= 0) { ss[i] = session; store_practice.sessions = ss; }
          // XP за вновь принятые ИИ ответы (сумма начисленного по каждому заданию)
          const now = session.tasks.reduce((a, t) => a + earnedXP(t), 0);
          if (session.discId && now > countedXP) {
            addThemeXP(session.discId, 'all', now - countedXP, 'practice');
            countedXP = now;
          }
          updateMistakesBadge();
        },
        onDelete: (t) => removePracticeTask([session], t),
        onAccepted: () => { if (typeof questEvent === 'function') questEvent('practice_answer'); }
      };
      hideLoader();
      renderTasks(listBox, tasks, 0, ctx);
      bumpCounter('tasksAccepted', 0); // пересчёт порогов без инкремента
    } catch (e) { hideLoader(); showError(area, e); }
  });

  // Последняя сессия открывается сразу, чтобы работа не терялась;
  // ниже — все задания, сгруппированные по темам: накапливаются между сессиями.
  const sessions = store_practice.sessions;
  const withTasks = sessions.filter(s => s.tasks && s.tasks.length);
  if (withTasks.length) {
    const last = withTasks[0];
    const lastHead = el(`<div class="practice-group-head" style="margin-top:20px;padding-bottom:0;border-bottom:none">
      <h3>${escapeHtml(last.topic)}</h3>
      <div class="actions">
        <button class="btn small danger del-last">Удалить сессию</button>
      </div>
    </div>`);
    lastHead.querySelector('.del-last').addEventListener('click', () => {
      showConfirmModal('Удалить сессию?', `Все задания по теме «${escapeHtml(last.topic)}» будут удалены вместе с мастерством и ошибками.`, () => {
        for (const t of last.tasks) if (t.id) removeTopicMasterySource(t.id);
        store_practice.sessions = store_practice.sessions.filter(s => s.id !== last.id);
        removeTopicMistakes(last.topic, last.discId);
        renderPractice();
      });
    });
    area.appendChild(lastHead);
    const listBox = el('<div class="tasks-list"></div>');
    area.appendChild(listBox);
    let countedXP = last.tasks.reduce((a, t) => a + earnedXP(t), 0);
    const ctx = {
      topic: last.topic, discId: last.discId, source: 'practice',
      onChange: () => {
        const ss = store_practice.sessions;
        const i = ss.findIndex(x => x.id === last.id);
        if (i >= 0) { ss[i] = last; store_practice.sessions = ss; }
        const now = last.tasks.reduce((a, t) => a + earnedXP(t), 0);
        if (last.discId && now > countedXP) {
          addThemeXP(last.discId, 'all', now - countedXP, 'practice');
          countedXP = now;
        }
        updateMistakesBadge();
      },
      onDelete: (t) => removePracticeTask([last], t),
      onAccepted: () => { if (typeof questEvent === 'function') questEvent('practice_answer'); }
    };
    renderTasks(listBox, last.tasks, 0, ctx);

    // группировка по темам (без самой свежей сессии — она уже открыта выше)
    const groups = new Map();
    for (const s of withTasks.slice(1)) {
      const key = String(s.topic || '').trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, { topic: s.topic, discId: s.discId, sessions: [] });
      groups.get(key).sessions.push(s);
    }
    if (groups.size) {
      const hist = el('<div class="dash-block" style="margin-top:24px"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Задания по темам</div></div>');
      for (const g of groups.values()) {
        const allTasks = g.sessions.flatMap(s => s.tasks);
        const accepted = allTasks.filter(t => t.accepted).length;
        const headRow = el(`<div class="practice-group-head">
          <h3>${escapeHtml(g.topic)}</h3>
          <span class="disc-meta" style="margin:0">принято ИИ: ${accepted} из ${allTasks.length} · ${(DIFF_RANGES[g.sessions[0].difficulty] || DIFF_RANGES.normal).name}</span>
          <div class="actions">
            <button class="btn small danger del-group">Удалить блок</button>
            <button class="btn small more-btn">Ещё 5 заданий</button>
          </div>
        </div>`);
        hist.appendChild(headRow);
        headRow.querySelector('.del-group').addEventListener('click', () => {
          showConfirmModal('Удалить блок?', `Все задания по теме «${escapeHtml(g.topic)}» будут удалены вместе с мастерством и ошибками.`, () => {
            for (const s of g.sessions) {
              for (const t of s.tasks) if (t.id) removeTopicMasterySource(t.id);
            }
            const ids = new Set(g.sessions.map(s => s.id));
            store_practice.sessions = store_practice.sessions.filter(s => !ids.has(s.id));
            removeTopicMistakes(g.topic, g.discId);
            renderPractice();
          });
        });
        const gList = el('<div class="tasks-list"></div>');
        hist.appendChild(gList);
        // XP: начисляем разницу начисленного опыта по всем сессиям группы
        const counted = new Map(g.sessions.map(s => [s.id, s.tasks.reduce((a, t) => a + earnedXP(t), 0)]));
        const gCtx = {
          topic: g.topic, discId: g.discId, source: 'practice',
          onChange: () => {
            const ss = store_practice.sessions;
            for (const s of g.sessions) {
              const i = ss.findIndex(x => x.id === s.id);
              if (i >= 0) ss[i] = s;
            }
            store_practice.sessions = ss;
            if (g.discId) {
              const nowTotal = g.sessions.reduce((a, s) => a + s.tasks.reduce((x, t) => x + earnedXP(t), 0), 0);
              const countedTotal = [...counted.values()].reduce((a, b) => a + b, 0);
              if (nowTotal > countedTotal) {
                addThemeXP(g.discId, 'all', nowTotal - countedTotal, 'practice');
                for (const s of g.sessions) counted.set(s.id, s.tasks.reduce((a, t) => a + earnedXP(t), 0));
              }
            }
            updateMistakesBadge();
          },
          onDelete: (t) => removePracticeTask(g.sessions, t),
          onAccepted: () => { if (typeof questEvent === 'function') questEvent('practice_answer'); }
        };
        renderTasks(gList, allTasks, 0, gCtx);

        // догенерация: новые задания дописываются в группу и накапливаются
        const moreBtn = headRow.querySelector('.more-btn');
        moreBtn.addEventListener('click', async () => {
          moreBtn.disabled = true;
          moreBtn.textContent = 'Генерирую...';
          try {
            // догенерация идёт в той же сложности, что исходная сессия группы
            const diff = DIFF_RANGES[g.sessions[0].difficulty] || DIFF_RANGES.normal;
            const asked = allTasks.map(t => String(t.question));
            const data = await genJSON(
              `Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"...","xp":N}]} без пояснений. Пиши на русском.`,
              `Составь ровно 5 новых практических заданий по теме «${g.topic}» уровня сложности «${diff.name}». Каждое задание — строго ОДИН вопрос или ОДНА задача. К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим). Для каждого задания назначь поле xp — целое число от ${diff.min} до ${diff.max}: чем труднее и объёмнее задание внутри уровня «${diff.name}», тем больше xp.` +
              buildAdaptivePrompt(g.topic, g.discId, { diffMin: diff.min, diffMax: diff.max }) +
              ` Не повторяй уже созданные задания: ${asked.map(q => '«' + q.slice(0, 80) + '»').join('; ')}.`,
              'tasks'
            );
            const norm = q => String(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
            const fresh = validateTasks(data, diff).filter(t => !asked.some(a => norm(a) === norm(t.question)));
            if (!fresh.length) throw new Error('Модель вернула только дубли уже созданных заданий. Попробуйте ещё раз.');
            const target = g.sessions[0];
            target.tasks.push(...fresh);
            const ss = store_practice.sessions;
            const i = ss.findIndex(x => x.id === target.id);
            if (i >= 0) { ss[i] = target; store_practice.sessions = ss; }
            renderPractice();
          } catch (e) {
            showError(hist, e);
            moreBtn.disabled = false;
            moreBtn.textContent = 'Ещё 5 заданий';
          }
        });
      }
      root.appendChild(hist);
    }
  }
  hydrateIcons(root);
}
