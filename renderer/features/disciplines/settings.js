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
      store.disciplines = store.disciplines.filter(x => x.id !== d.id);
      const st = getAch();
      delete st.thematic[d.id];
      saveAch(st);
      navigate('dashboard');
    });
  });
}

/* ---------- Экспорт в Markdown ---------- */
function exportDiscipline(d) {
  if (!d.plan) return;
  let out = `# ${d.name}\n\n**Цель:** ${d.plan.goal}\n**Дедлайн:** ${fmtDate(d.plan.deadline)}\n\n`;
  if (d.plan.summary) out += `${d.plan.summary}\n\n`;
  d.plan.items.forEach((it, i) => {
    out += `## ${i + 1}. ${it.title} ${it.status === 'done' ? '(закрыто)' : ''}\n\n${it.description}\n\nСрок: ${fmtDate(it.dueDate)}\n`;
    if (it.status === 'done') out += `Результат проверки: ${it.score}, закрыто ${fmtDate(it.completedAt)}\n`;
    if (it.materialText) out += `\n### Материал\n\n${it.materialText}\n`;
    if (it.tasksData && it.tasksData.length) {
      out += `\n### Задания\n\n`;
      it.tasksData.forEach((t, ti) => { out += `**${ti + 1}.** ${t.question}\n\nРешение: ${t.answer}\n\n`; });
    }
    if (it.cardsData && it.cardsData.length) {
      out += `\n### Флешкарты\n\n`;
      it.cardsData.forEach(c => { out += `- **${c.front}** — ${c.back}\n`; });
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
