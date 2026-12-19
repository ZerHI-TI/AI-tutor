'use strict';

/* ---------- Вкладка «Настройки дисциплины» ---------- */
function renderDiscSettingsTab(root, d) {
  const s = { ...DEFAULT_DISC_SETTINGS, ...d.settings };
  const g = el(`<div class="settings-group">
    <h3>Сценарий урока</h3>
    <p class="hint">Какие шаги обязательны перед проверкой. Проверка обязательна всегда.</p>
    <label class="check-row"><input type="checkbox" id="s-material" ${s.requireMaterial ? 'checked' : ''}> Материал</label>
    <label class="check-row"><input type="checkbox" id="s-tasks" ${s.requireTasks ? 'checked' : ''}> Задания</label>
    <label class="check-row"><input type="checkbox" id="s-cards" ${s.requireCards ? 'checked' : ''}> Флешкарты</label>
    <label class="check-row"><input type="checkbox" id="s-lock-stages" ${s.lockStages ? 'checked' : ''}> Блокировать следующие этапы до наступления срока</label>
    <p class="hint">Каждый следующий этап откроется на следующий день после срока предыдущего — чтобы не пройти весь курс за раз, а успеть усвоить материал.</p>
    <div class="row">
      <label>Количество заданий <span id="s-taskcount-combo"></span></label>
      <label>Вопросов в проверке <span id="s-testq-combo"></span></label>
      <label>Порог сдачи, % <span id="s-pass-combo"></span></label>
    </div>
  </div>`);
  root.appendChild(g);
  const getTaskCount = comboNumberField(g.querySelector('#s-taskcount-combo'), { presets: [3, 5, 8, 10], value: s.taskCount, min: 1, max: 20, label: 'заданий' });
  const getTestQ = comboNumberField(g.querySelector('#s-testq-combo'), { presets: [3, 5, 8, 10], value: s.testQuestions, min: 1, max: 20, label: 'вопросов' });
  const getPass = comboNumberField(g.querySelector('#s-pass-combo'), { presets: [50, 60, 67, 75, 80, 90, 100], value: s.passRatio, min: 30, max: 100, label: 'порог, %' });

  const g2 = el(`<div class="settings-group" style="margin-top:16px">
    <h3>Дисциплина</h3>
    <div class="row">
      <label>Название <input id="s-name" type="text" value="${escapeHtml(d.name)}"></label>
    </div>
    <div class="controls" style="margin-top:14px;margin-bottom:0">
      <button id="s-save" class="btn primary">Сохранить</button>
      <button id="s-ach" class="btn small" title="ИИ заново придумает центральную и бонусные достижения; накопленный XP и резерв сохранятся"><span class="icon" data-icon="award"></span>Перегенерировать достижения</button>
      <button id="s-delete" class="btn danger"><span class="icon" data-icon="trash"></span>Удалить дисциплину</button>
    </div>
  </div>`);
  root.appendChild(g2);

  const gFreeze = el(`<div class="settings-group" style="margin-top:16px">
    <h3>Заморозка курса</h3>
    <p class="hint">Замороженный курс не получает новые просрочки, напоминания и не открывает этапы по календарю. При разморозке сроки незавершённых этапов сдвигаются на число дней заморозки.</p>
    <div class="controls freeze-settings-row"></div>
  </div>`);
  root.appendChild(gFreeze);
  if (typeof renderFreezeControl === 'function') {
    renderFreezeControl(gFreeze.querySelector('.freeze-settings-row'), d, () => renderDiscipline());
  }

  g2.querySelector('#s-save').addEventListener('click', () => {
    d.settings.requireMaterial = g.querySelector('#s-material').checked;
    d.settings.requireTasks = g.querySelector('#s-tasks').checked;
    d.settings.requireCards = g.querySelector('#s-cards').checked;
    d.settings.lockStages = g.querySelector('#s-lock-stages').checked;
    d.settings.taskCount = getTaskCount();
    d.settings.testQuestions = getTestQ();
    d.settings.passRatio = getPass();
    const newName = g2.querySelector('#s-name').value.trim();
    if (newName) d.name = newName;
    saveDiscipline(d);
    renderSidebar();
    const msg = el('<div class="settings-msg ok" style="margin-top:10px">Настройки сохранены</div>');
    g2.appendChild(msg);
    setTimeout(() => msg.remove(), 2000);
  });

  g2.querySelector('#s-ach').addEventListener('click', async e => {
    if (!d.plan) { notifyError('Сначала создайте план обучения — достижения генерируются по этапам.'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    showLoader('Генерирую достижения...');
    try {
      await generateDiscAchievements(d);
      const msg = el('<div class="settings-msg ok" style="margin-top:10px">Достижения обновлены</div>');
      g2.appendChild(msg);
      setTimeout(() => msg.remove(), 2000);
    } catch (err) {
      showError(g2, err);
    }
    hideLoader();
    btn.disabled = false;
  });

  g2.querySelector('#s-delete').addEventListener('click', () => {
    showConfirmModal('Удалить дисциплину?', `«${d.name}» будет удалена со всем прогрессом безвозвратно.`, () => {
      const list = store.disciplines;
      const index = list.findIndex(x => x.id === d.id);
      const related = {};
      const st = getAch();
      if (st.thematic && Object.prototype.hasOwnProperty.call(st.thematic, d.id)) {
        try { related.achThematic = JSON.parse(JSON.stringify(st.thematic[d.id])); } catch { /* пропускаем */ }
      }
      const mastery = {};
      const topics = store_mastery.topics;
      for (const key of Object.keys(topics)) {
        if (topics[key] && topics[key].discId === d.id) {
          try { mastery[key] = JSON.parse(JSON.stringify(topics[key])); } catch { /* пропускаем */ }
        }
      }
      if (Object.keys(mastery).length) related.mastery = mastery;
      const mistakes = store_mistakes.entries.filter(m => m && m.discId === d.id);
      if (mistakes.length) {
        try { related.mistakes = JSON.parse(JSON.stringify(mistakes)); } catch { /* пропускаем */ }
      }
      const mindmaps = typeof mindmapTakeForPrefix === 'function' ? mindmapTakeForPrefix(`disc:${d.id}:`) : {};
      if (Object.keys(mindmaps).length) related.mindmaps = mindmaps;
      if (typeof mindmapForgetStage === 'function') mindmapForgetStage(d.id);
      if (typeof chatTakeScopesForDisc === 'function') {
        const taken = chatTakeScopesForDisc(d.id);
        if (Object.keys(taken).length) related.chats = taken;
      }
      if (typeof Undo !== 'undefined') {
        let snapshot;
        try { snapshot = JSON.parse(JSON.stringify(d)); } catch { snapshot = d; }
        Undo.push({
          kind: 'discipline.delete',
          label: `Дисциплина «${d.name}»`,
          payload: { discipline: snapshot, index, related }
        });
      }
      store.disciplines = store.disciplines.filter(x => x.id !== d.id);
      const st2 = getAch();
      delete st2.thematic[d.id];
      saveAch(st2);
      removeDisciplineMastery(d.id);
      removeDisciplineMistakes(d.id);
      navigate('dashboard');
    });
  });
}

if (typeof Undo !== 'undefined') {
  Undo.registerHandler('discipline.delete', payload => {
    const p = payload || {};
    const disc = p.discipline;
    if (!disc || !disc.id) return false;
    const list = store.disciplines;
    if (list.some(x => x.id === disc.id)) return false;
    let copy;
    try { copy = JSON.parse(JSON.stringify(disc)); } catch { copy = disc; }
    const idx = Math.max(0, Math.min(Number.isInteger(p.index) ? p.index : list.length, list.length));
    list.splice(idx, 0, copy);
    store.disciplines = list;
    const related = p.related && typeof p.related === 'object' ? p.related : null;
    if (related) {
      if (related.achThematic && typeof getAch === 'function' && typeof saveAch === 'function') {
        const st = getAch();
        if (!st.thematic) st.thematic = {};
        if (!st.thematic[disc.id]) {
          st.thematic[disc.id] = JSON.parse(JSON.stringify(related.achThematic));
          saveAch(st);
        }
      }
      if (related.mastery && typeof store_mastery !== 'undefined') {
        const all = store_mastery.topics;
        let changed = false;
        for (const [key, entry] of Object.entries(related.mastery)) {
          if (!all[key]) {
            all[key] = JSON.parse(JSON.stringify(entry));
            changed = true;
          }
        }
        if (changed) store_mastery.topics = all;
      }
      if (Array.isArray(related.mistakes) && typeof store_mistakes !== 'undefined') {
        const entries = store_mistakes.entries;
        const ids = new Set(entries.map(m => m && m.id));
        const added = related.mistakes.filter(m => m && (!m.id || !ids.has(m.id)));
        if (added.length) {
          store_mistakes.entries = entries.concat(JSON.parse(JSON.stringify(added)));
        }
      }
      if (related.mindmaps && typeof mindmapRestore === 'function') {
        mindmapRestore(related.mindmaps);
      }
      if (related.chats && typeof chatRestoreScopes === 'function') {
        chatRestoreScopes(related.chats);
      }
    }
    return true;
  });
}

/* ---------- Экспорт в Markdown ---------- */
function exportDiscipline(d) {
  if (!d.plan) return;
  let out = `# ${d.name}\n\n**Цель:** ${d.plan.goal}\n**Дедлайн:** ${fmtDate(d.plan.deadline)}\n\n`;
  if (d.plan.summary) out += `${d.plan.summary}\n\n`;
  d.plan.items.forEach((it, i) => {
    out += `## ${i + 1}. ${it.title} ${it.status === 'done' ? '(закрыто)' : ''}

${it.description}

Срок: ${fmtDate(it.dueDate)}
`;
    if (it.status === 'done') out += `Результат проверки: ${it.score}, закрыто ${fmtDate(it.completedAt)}
`;
    const lessons = Array.isArray(it.lessons) && it.lessons.length ? it.lessons : [{
      title: it.title, materialText: it.materialText, tasks: it.tasksData || [], cards: it.cardsData || []
    }];
    lessons.forEach((lesson, li) => {
      if (lessons.length > 1) out += `
### Урок ${li + 1}. ${lesson.title}${lesson.completedAt ? ' (завершён)' : ''}
`;
      if (lesson.materialText) out += `
${lessons.length > 1 ? '#### ' : '### '}Материал

${lesson.materialText}
`;
      const tasks = Array.isArray(lesson.tasks) ? lesson.tasks : [];
      if (tasks.length) {
        out += `
${lessons.length > 1 ? '#### ' : '### '}Задания

`;
        tasks.forEach((t, ti) => { out += `**${ti + 1}.** ${t.question}

Решение: ${t.answer}

`; });
      }
      const cards = Array.isArray(lesson.cards) ? lesson.cards : [];
      if (cards.length) {
        out += `
${lessons.length > 1 ? '#### ' : '### '}Флешкарты

`;
        cards.forEach(c => { out += `- **${c.front}** — ${c.back}
`; });
      }
    });
    if (it.check && it.check.questions && it.check.questions.length) {
      out += `
### Итоговая проверка

${it.check.completedAt ? 'Пройдена' : 'Не пройдена'}: ${it.check.score || '—'}
`;
    }
    out += '\n';
  });
  if (d.exam && d.exam.passed) out += `## Итоговый экзамен\n\nСдан ${fmtDate(d.exam.date)} с результатом ${d.exam.pct}%\n`;
  out += `\n## Журнал\n\n`;
  d.journal.forEach(e => { out += `- ${e.date} — ${e.text.replace(/<[^>]+>/g, '')}\n`; });

  const blob = new Blob([out], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = d.name.replace(/[^\wа-яёА-ЯЁ -]/gi, '') + '.md';
  a.click();
  URL.revokeObjectURL(a.href);
}
