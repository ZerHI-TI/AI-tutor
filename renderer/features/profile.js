'use strict';

/* ================= Профиль ================= */
function renderActivityHeatmap(container) {
  const a = store.activity;
  const grid = el('<div class="activity-grid"></div>');
  const start = new Date();
  start.setDate(start.getDate() - 83);
  start.setDate(start.getDate() - start.getDay() + 1); // к понедельнику
  for (let d = new Date(start); d <= new Date(); d.setDate(d.getDate() + 1)) {
    const day = activityDayValue(a[d.toISOString().slice(0, 10)]);
    const focusMin = Math.round(day.focusSec / 60);
    const n = day.count + focusMin;
    const lvl = n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : 3;
    const focusNote = focusMin > 0 ? ` · фокус ${focusMin} мин` : '';
    grid.appendChild(el(`<div class="activity-cell${lvl ? ' l' + lvl : ''}" title="${d.toLocaleDateString('ru-RU')}: ${day.count} действий${focusNote}"></div>`));
  }
  container.appendChild(grid);
  container.appendChild(el('<div class="activity-legend">меньше <div class="activity-cell"></div><div class="activity-cell l1"></div><div class="activity-cell l2"></div><div class="activity-cell l3"></div> больше</div>'));
}

function tierPips(level) {
  return `<span class="tier-pips">${[1, 2, 3].map(i =>
    `<i class="tier-pip t${i}${level >= i ? ' on' : ''}" title="${LEVEL_NAMES[i]}"></i>`).join('')}</span>`;
}

/* Кнопка «Сгенерировать картинку» на карточке достижения.
   get/set — чтение и сохранение URL картинки в хранилище достижений. */
function addAchImageBtn(card, get, set, name, desc) {
  const btn = el('<button class="ach-gen" title="Сгенерировать картинку достижения (ИИ)"><span class="icon" data-icon="sparkles"></span></button>');
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    btn.disabled = true;
    showLoader(`Рисую картинку для «${name}»...`);
    try {
      const url = await generateAchImage(name, desc);
      set(url);
      hideLoader();
      renderProfile();
    } catch (err) {
      hideLoader();
      notifyError(err.message);
      btn.disabled = false;
    }
  });
  card.appendChild(btn);
}

/* Карточка пути до следующего ранга дисциплины: шкала и разбивка по источникам XP */
function rankProgressCard(rp) {
  const head = rp.next
    ? `<span class="rank-progress__rank">${escapeHtml(rp.current.title)}</span>
       <span class="rank-progress__arrow">→</span>
       <span class="rank-progress__next">${escapeHtml(rp.next.title)}</span>`
    : `<span class="rank-progress__rank">${escapeHtml(rp.current.title)}</span>`;
  const sources = rp.breakdown.map(b => `<li>${escapeHtml(b.hint)}: +${b.xp} XP</li>`).join('');
  const penalty = rp.penalty > 0
    ? `<li class="rank-progress__penalty" title="Списывается из общего XP, а не из прогресса ранга">Штрафы за просрочку: −${rp.penalty} XP</li>`
    : '';
  const barLabel = rp.next
    ? `До ранга «${rp.next.genitive}»: ${rp.xpCurrent} из ${rp.xpNext} XP`
    : `Ранг «${rp.current.title}»: ${rp.xpCurrent} XP`;
  const hint = rp.next ? `Ещё ${rp.xpRemaining} XP до «${escapeHtml(rp.next.genitive)}»` : 'Максимальный ранг';
  const locked = rp.locked
    ? `<p class="rank-progress__locked"><span class="icon" data-icon="lock"></span> Откроется после экзамена${rp.reserve ? ` · в резерве: ${rp.reserve} XP` : ''}</p>`
    : '';
  return el(`<div class="rank-progress">
    <div class="rank-progress__head">
      <span class="rank-progress__disc">${escapeHtml(rp.discName || rp.themeTitle)}</span>
      ${head}
      <span class="rank-progress__xp">${rp.xpCurrent} / ${rp.xpNext} XP</span>
    </div>
    ${achBarHTML(rp.xpCurrent, rp.xpNext, barLabel, { showLabel: false })}
    <ul class="rank-progress__sources">${sources}${penalty}</ul>
    <p class="rank-progress__hint">${hint}</p>
    ${locked}
  </div>`);
}

function renderProfile() {
  const root = document.getElementById('view-profile');
  root.innerHTML = '';
  const p = getProfile();
  const s = getAch();
  const xp = totalXP();
  const rank = rankInfo(xp);

  // Шапка: аватар, имя, титул
  const head = el(`<div class="profile-head">
    <button class="profile-avatar" title="Загрузить свою картинку">${avatarHTML(p)}</button>
    <div class="profile-id">
      <input id="profile-name" class="profile-name" type="text" value="${escapeHtml(p.name)}" maxlength="30" title="Имя профиля">
      <div class="profile-rank-name">Титул: <strong>${rank.name}</strong></div>
      <div class="progressbar profile-xpbar"><div style="width:${rank.pct}%"></div></div>
      <div class="profile-xp-meta">${xp} XP${rank.next ? ` · до ранга «${rank.next.name}»: ещё ${rank.next.min - xp} XP` : ' · максимальный ранг'}</div>
      ${(Number(s.returnsCount) || 0) > 0
        ? `<div class="profile-return-meta">Возвращался ${s.returnsCount} ${pluralize(s.returnsCount, ['раз', 'раза', 'раз'])}${s.overdueRecoveredCount ? ` · восстановлено просрочек: ${s.overdueRecoveredCount}` : ''}</div>`
        : ''}
    </div>
  </div>`);
  const avatarBtn = head.querySelector('.profile-avatar');
  avatarBtn.addEventListener('click', () => {
    pickAvatarImage(dataUrl => {
      p.avatarImage = dataUrl;
      saveProfile(p);
      avatarBtn.innerHTML = avatarHTML(p);
      resetBtn.classList.remove('hidden');
    });
  });
  const resetBtn = el(`<button class="btn small${p.avatarImage ? '' : ' hidden'}">Сбросить аватар</button>`);
  resetBtn.addEventListener('click', () => {
    p.avatarImage = null;
    saveProfile(p);
    avatarBtn.innerHTML = avatarHTML(p);
    resetBtn.classList.add('hidden');
  });
  head.appendChild(resetBtn);
  head.querySelector('#profile-name').addEventListener('change', e => {
    p.name = e.target.value.trim() || 'Студент';
    e.target.value = p.name;
    saveProfile(p);
  });
  root.appendChild(head);

  // Статистика
  const unlockedCount = Object.keys(s.unlocked).length;
  let themesTotal = 0, themesLeveled = 0;
  for (const t of Object.values(s.thematic)) {
    for (const th of (t.themes || [])) { themesTotal++; if (themeLevel(th.xp) > 0) themesLeveled++; }
  }
  root.appendChild(el(`<div class="dash-grid">
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="award"></span>Ачивок</div><div class="stat-value accent">${unlockedCount} / ${GENERIC_ACHIEVEMENTS.length}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="layers"></span>Тем с рангом</div><div class="stat-value accent">${themesLeveled} / ${themesTotal}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="chat"></span>Сообщений тьютору</div><div class="stat-value accent">${s.counters.messages || 0}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="pencil"></span>Принято ответов</div><div class="stat-value accent">${s.counters.tasksAccepted || 0}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="mindmap"></span>Карт понятий</div><div class="stat-value accent">${s.counters.mindmapsBuilt || 0}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="flame"></span>Серия дней</div><div class="stat-value flame">${calcStreak()}</div></div>
  </div>`));

  // Тематические ачивки (прокачиваемые) — единая сетка без группировок
  const themBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Тематические ачивки</div></div>');
  const allThemes = [];
  for (const [discId, t] of Object.entries(s.thematic)) {
    for (const th of (t.themes || [])) allThemes.push({ discId, th, t });
  }
  if (!allThemes.length) {
    themBlock.appendChild(el('<p class="hint">Тематические ачивки появятся после создания плана обучения. Центральная ачивка открывается после сдачи итогового экзамена — до этого XP из занятий и практики копится в резерве.</p>'));
  } else {
    const grid = el('<div class="theme-grid"></div>');
    for (const { discId, th, t } of allThemes) {
      const lvl = themeLevel(th.xp);
      const nextXp = lvl < 3 ? THEME_LEVEL_XP[lvl + 1] : null;
      const base = THEME_LEVEL_XP[lvl];
      const pct = nextXp ? Math.min(100, Math.round((th.xp - base) / (nextXp - base) * 100)) : 100;
      const reserve = Number(t.reserve) || 0;
      const lockedNote = th.locked
        ? `<div class="theme-xp" style="color:var(--muted)"><span class="icon" data-icon="lock" style="width:12px;height:12px"></span> Откроется после экзамена${reserve ? ` · в резерве: ${reserve} XP` : ''}</div>`
        : (reserve ? `<div class="theme-xp" style="color:var(--muted)">в резерве: ${reserve} XP</div>` : '');
      const card = el(`<div class="theme-card lvl${lvl}${th.locked ? ' locked' : ''}">
        <button class="ach-del" title="Удалить тематическую ачивку"><span class="icon" data-icon="trash"></span></button>
        ${th.image ? `<img class="ach-img" src="${th.image}" alt="" onerror="this.remove()">` : ''}
        <div class="theme-title">${escapeHtml(th.title)}</div>
        ${th.desc ? `<div class="theme-rank-name" style="margin-bottom:8px">${escapeHtml(th.desc)}</div>` : ''}
        <div class="theme-rank">${tierPips(lvl)}<span class="theme-rank-name">${th.locked ? 'закрыто' : LEVEL_NAMES[lvl]}</span></div>
        <div class="progressbar"><div style="width:${th.locked ? 0 : pct}%"></div></div>
        <div class="theme-xp">${th.xp} XP${!th.locked && nextXp ? ` · до «${LEVEL_NAMES[lvl + 1]}»: ${nextXp - th.xp}` : !th.locked ? ' · максимум' : ''}</div>
        ${lockedNote}
      </div>`);
      addAchImageBtn(card, () => th.image, (url) => {
        const st = getAch();
        const tt = st.thematic[discId];
        const th2 = tt && (tt.themes || []).find(x => x.id === th.id);
        if (th2) { th2.image = url; saveAch(st); }
      }, th.title, th.desc);
      card.querySelector('.ach-del').addEventListener('click', e => {
        e.stopPropagation();
        showConfirmModal('Удалить тематическую ачивку?', `«${th.title}» пропадёт из профиля вместе с накопленными ${th.xp} XP${reserve ? ` и резервом (${reserve} XP)` : ''}, а тема исчезнет из «Практики» (старые сессии заданий сохранятся, но XP больше начисляться не будет). Это действие необратимо.`, () => {
          const st = getAch();
          const t = st.thematic[discId];
          if (t) {
            t.themes = (t.themes || []).filter(x => x.id !== th.id || x.title !== th.title);
            if (!t.themes.length) delete st.thematic[discId];
          }
          pushAchEvent(st, `Удалена тематическая ачивка «${th.title}»`, 'system');
          saveAch(st);
          renderProfile();
        });
      });
      grid.appendChild(card);
    }
    themBlock.appendChild(grid);
  }
  root.appendChild(themBlock);

  // Ранги дисциплин: путь до следующей ступени и из чего сложился XP
  const rankBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Ранги дисциплин</div></div>');
  const rankList = el('<div class="rank-progress-list"></div>');
  for (const disc of store.disciplines) {
    const rp = disciplineRankProgress(disc.id, s);
    if (rp) rankList.appendChild(rankProgressCard(rp));
  }
  if (rankList.children.length) {
    rankBlock.appendChild(rankList);
    root.appendChild(rankBlock);
  }
  if (typeof renderPastYouCard === 'function') root.appendChild(renderPastYouCard({ extended: true }));

  // Обычные ачивки — полученные можно удалить (крестик в углу)
  const genBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Достижения</div></div>');
  const collection = typeof getAchievementCollection === 'function' ? getAchievementCollection() : null;
  if (collection) {
    genBlock.appendChild(el(`<div class="ach-collection">
      <div class="ach-collection-text">Открыто ${collection.unlocked} из ${collection.total}</div>
      <div class="progressbar"><div style="width:${collection.percent}%"></div></div>
    </div>`));
  }
  const grid = el('<div class="ach-grid"></div>');
  const orderedAch = GENERIC_ACHIEVEMENTS.slice().sort((a, b) => {
    const ga = !!s.unlocked[a.id];
    const gb = !!s.unlocked[b.id];
    if (ga !== gb) return ga ? -1 : 1;
    if (!!a.secret !== !!b.secret) return a.secret ? 1 : -1;
    return 0;
  });
  for (const a of orderedAch) {
    const got = s.unlocked[a.id];
    const hidden = a.secret && !got;
    const img = (s.images || {})[a.id];
    const prog = got ? null : achProgress(a.id, s);
    const bar = prog && !prog.done && !prog.secret
      ? achBarHTML(prog.current, prog.threshold, `${prog.title}: ${prog.current} из ${prog.threshold}`, { showLabel: true })
      : '';
    const hint = hidden && a.hint ? a.hint : '';
    const card = el(`<div class="ach-card${got ? ' unlocked' : ''}${hidden ? ' secret' : ''}" title="${got ? 'Получено ' + fmtDate(got) : hidden ? 'Секретная ачивка' : escapeHtml(a.desc)}">
      ${got ? '<button class="ach-del" title="Удалить достижение"><span class="icon" data-icon="trash"></span></button>' : ''}
      ${got && img ? `<img class="ach-img" src="${img}" alt="" onerror="this.remove()">` : `<span class="icon" data-icon="${got ? a.icon : 'lock'}"></span>`}
      <div class="ach-name">${hidden ? '???' : escapeHtml(a.name)}</div>
      <div class="ach-desc${hidden && hint ? ' ach-hint' : ''}">${hidden ? escapeHtml(hint || 'Секретная ачивка') : escapeHtml(a.desc)}</div>
      ${bar}
    </div>`);
    if (got) {
      addAchImageBtn(card, () => (getAch().images || {})[a.id], (url) => {
        const st = getAch();
        st.images = st.images || {};
        st.images[a.id] = url;
        saveAch(st);
      }, a.name, a.desc);
      card.querySelector('.ach-del').addEventListener('click', e => {
        e.stopPropagation();
        showConfirmModal('Удалить достижение?', `«${a.name}» пропадёт из профиля (XP за неё будет вычтен). Повторно ачивку можно заработать снова.`, () => {
          const st = getAch();
          delete st.unlocked[a.id];
          saveAch(st);
          renderProfile();
        });
      });
    }
    grid.appendChild(card);
  }
  // Бонусные ачивки дисциплин (ИИ, без прогресса): неполученные показаны приглушённо
  for (const [discId, t] of Object.entries(s.thematic)) {
    const disc = getDiscipline(discId);
    for (const b of (t.bonus || [])) {
      const got = b.unlocked || null;
      const card = el(`<div class="ach-card${got ? ' unlocked' : ''}" title="${got ? 'Получено ' + fmtDate(got) : 'Выдаётся за закрытие этапов плана'}">
        ${got && b.image ? `<img class="ach-img" src="${b.image}" alt="" onerror="this.remove()">` : `<span class="icon" data-icon="${got ? 'award' : 'lock'}"></span>`}
        <div class="ach-name">${escapeHtml(b.title)}</div>
        <div class="ach-desc">${disc ? escapeHtml(disc.name) + ' · ' : ''}${escapeHtml(b.desc || '')}</div>
      </div>`);
      addAchImageBtn(card, () => b.image, (url) => {
        const st = getAch();
        const tt = st.thematic[discId];
        const b2 = tt && (tt.bonus || []).find(x => x.id === b.id);
        if (b2) { b2.image = url; saveAch(st); }
      }, b.title, b.desc);
      grid.appendChild(card);
    }
  }
  // Ачивки за завершённые проекты
  for (const a of (s.projectAch || [])) {
    const card = el(`<div class="ach-card unlocked" title="Получено ${fmtDate(a.ts)}">
      ${a.image ? `<img class="ach-img" src="${a.image}" alt="" onerror="this.remove()">` : `<span class="icon" data-icon="${a.icon || 'layers'}"></span>`}
      <div class="ach-name">${escapeHtml(a.name)}</div>
      <div class="ach-desc">${escapeHtml(a.desc || '')}</div>
    </div>`);
    addAchImageBtn(card, () => a.image, (url) => {
      const st = getAch();
      const a2 = (st.projectAch || []).find(x => x.id === a.id);
      if (a2) { a2.image = url; saveAch(st); }
    }, a.name, a.desc);
    grid.appendChild(card);
  }
  genBlock.appendChild(grid);
  root.appendChild(genBlock);

  // Календарь активности
  const act = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="activity"></span>Активность за 12 недель</div></div>');
  renderActivityHeatmap(act);
  root.appendChild(act);

  // Лента событий
  if (s.events.length) {
    const feed = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Лента событий</div></div>');
    for (const e of s.events.slice(0, 30)) {
      const label = e.kind === 'unlock' ? 'ach-unlock' : e.kind === 'rank' ? 'ach-rank' : '';
      feed.appendChild(el(`<div class="journal-entry ${label}"><strong>${e.date}</strong> — ${escapeHtml(e.text)}</div>`));
    }
    root.appendChild(feed);
  }
  hydrateIcons(root);
}
