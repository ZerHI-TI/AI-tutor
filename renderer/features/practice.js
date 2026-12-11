'use strict';

/* ================= Практика =================
   Генерация заданий по темам из тематических ачивок + по свободному запросу. */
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
      <button id="pr-gen" class="btn primary">Сгенерировать</button>
    </div>
  </div>`);
  root.appendChild(form);

  let selected = null; // {discId, title} | null
  const chipsBox = form.querySelector('#pr-topics');
  if (!topics.length) {
    chipsBox.appendChild(el('<span class="hint" style="margin:0">Тематические ачивки появятся после создания плана обучения. Можно ввести свой запрос.</span>'));
  }
  for (const t of topics) {
    const chip = el(`<button class="topic-chip${t.locked ? ' locked' : ''}" title="${t.locked ? 'Центральная ачивка ещё закрыта — XP будет копиться в резерве до экзамена' : 'Тема ачивки'}"><span class="icon" data-icon="${t.locked ? 'lock' : 'layers'}"></span>${escapeHtml(t.discName)} · ${escapeHtml(t.title)}</button>`);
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
    const topic = selected ? selected.title : custom;
    if (!topic) { form.querySelector('#pr-custom').focus(); return; }
    area.innerHTML = '';
    const listBox = el('<div class="tasks-list"></div>');
    area.appendChild(el(`<h3>${escapeHtml(topic)}</h3>`));
    area.appendChild(listBox);
    showLoader('Генерирую задания для практики...');
    try {
      const data = await genJSON(
        'Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"..."}]} без пояснений. Пиши на русском.',
        `Составь ровно ${count} практических заданий по теме «${topic}». Каждое задание — строго ОДИН вопрос или ОДНА задача. К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим).`,
        'tasks'
      );
      const tasks = validateTasks(data);
      if (!tasks.length) throw new Error('Модель вернула пустой набор заданий. Попробуйте ещё раз.');
      // свободный запрос: ИИ определяет ближайшую тематическую ачивку, XP пойдёт в неё (или в её резерв)
      const discId = selected ? selected.discId : await pickClosestDisc(topic);
      const session = { id: 'ps' + Date.now(), topic, discId, tasks, date: Date.now() };
      const sessions = store_practice.sessions;
      sessions.unshift(session);
      store_practice.sessions = sessions.slice(0, 50);
      let countedAccepted = tasks.filter(t => t.accepted).length;
      const ctx = {
        onChange: () => {
          const ss = store_practice.sessions;
          const i = ss.findIndex(x => x.id === session.id);
          if (i >= 0) { ss[i] = session; store_practice.sessions = ss; }
          // XP за вновь принятые ИИ ответы
          const now = tasks.filter(t => t.accepted).length;
          if (session.discId && now > countedAccepted) {
            addThemeXP(session.discId, 'all', now - countedAccepted, 'practice');
            countedAccepted = now;
          }
        }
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
    area.appendChild(el(`<h3 style="margin-top:20px">${escapeHtml(last.topic)}</h3>`));
    const listBox = el('<div class="tasks-list"></div>');
    area.appendChild(listBox);
    let countedAccepted = last.tasks.filter(t => t.accepted).length;
    const ctx = {
      onChange: () => {
        const ss = store_practice.sessions;
        const i = ss.findIndex(x => x.id === last.id);
        if (i >= 0) { ss[i] = last; store_practice.sessions = ss; }
        const now = last.tasks.filter(t => t.accepted).length;
        if (last.discId && now > countedAccepted) {
          addThemeXP(last.discId, 'all', now - countedAccepted, 'practice');
          countedAccepted = now;
        }
      }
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
          <span class="disc-meta" style="margin:0">принято ИИ: ${accepted} из ${allTasks.length}</span>
          <button class="btn small">Ещё 5 заданий</button>
        </div>`);
        hist.appendChild(headRow);
        const gList = el('<div class="tasks-list"></div>');
        hist.appendChild(gList);
        // XP: начисляем разницу принятых ответов по всем сессиям группы
        const counted = new Map(g.sessions.map(s => [s.id, s.tasks.filter(t => t.accepted).length]));
        const gCtx = {
          onChange: () => {
            const ss = store_practice.sessions;
            for (const s of g.sessions) {
              const i = ss.findIndex(x => x.id === s.id);
              if (i >= 0) ss[i] = s;
            }
            store_practice.sessions = ss;
            if (g.discId) {
              const nowTotal = g.sessions.reduce((a, s) => a + s.tasks.filter(t => t.accepted).length, 0);
              const countedTotal = [...counted.values()].reduce((a, b) => a + b, 0);
              if (nowTotal > countedTotal) {
                addThemeXP(g.discId, 'all', nowTotal - countedTotal, 'practice');
                for (const s of g.sessions) counted.set(s.id, s.tasks.filter(t => t.accepted).length);
              }
            }
          }
        };
        renderTasks(gList, allTasks, 0, gCtx);

        // догенерация: новые задания дописываются в группу и накапливаются
        const moreBtn = headRow.querySelector('button');
        moreBtn.addEventListener('click', async () => {
          moreBtn.disabled = true;
          moreBtn.textContent = 'Генерирую...';
          try {
            const asked = allTasks.map(t => String(t.question));
            const data = await genJSON(
              'Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"..."}]} без пояснений. Пиши на русском.',
              `Составь ровно 5 новых практических заданий по теме «${g.topic}». Каждое задание — строго ОДИН вопрос или ОДНА задача. К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим). Не повторяй уже созданные задания: ${asked.map(q => '«' + q.slice(0, 80) + '»').join('; ')}.`,
              'tasks'
            );
            const norm = q => String(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
            const fresh = validateTasks(data).filter(t => !asked.some(a => norm(a) === norm(t.question)));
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
