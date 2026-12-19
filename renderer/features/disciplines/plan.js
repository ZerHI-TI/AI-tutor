'use strict';

/* ================= Дисциплина ================= */
function renderDiscipline() {
  const root = document.getElementById('view-discipline');
  root.innerHTML = '';
  const d = getDiscipline(current.discId);
  if (!d) { navigate('dashboard'); return; }

  const frozenNow = typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d);
  root.appendChild(el(`<h1><span class="icon" data-icon="book"></span>${escapeHtml(d.name)}${frozenNow ? ' ' + freezeBadgeHtml() : ''}</h1>`));

  if (current.tab === 'plan') renderPlanTab(root, d);
  else if (current.tab === 'chat') renderChatTab(root, d, typeof getChatUiScope === 'function' ? getChatUiScope(d) : undefined);
  else if (current.tab === 'exam') renderExamTab(root, d);
  else if (current.tab === 'settings') renderDiscSettingsTab(root, d);
  hydrateIcons(root);
}

/* ---------- Вкладка «План и уроки» ---------- */
function renderPlanTab(root, d) {
  if (!d.plan) {
    const form = el(`<div class="settings-group">
      <h3>Создать программу обучения</h3>
      <p class="hint">Опишите цель — тьютор составит программу по этапам. Каждый этап проходится по шагам: материал, задания, карточки, проверка.</p>
      <div class="controls">
        <input id="plan-goal" type="text" placeholder="Цель, например: выучить Haskell с нуля">
        <input id="plan-deadline" type="date">
        <select id="plan-hours">
          <option value="0.5">~30 мин/день</option>
          <option value="1" selected>~1 час/день</option>
          <option value="2">~2 часа/день</option>
          <option value="4">~4 часа/день</option>
        </select>
        <button id="plan-gen" class="btn primary">Составить план</button>
      </div>
    </div>`);
    root.appendChild(form);
    form.querySelector('#plan-gen').addEventListener('click', () => generatePlan(d, form));
    renderJournalBlock(root, d);
    return;
  }

  const plan = d.plan;
  const done = plan.items.filter(i => i.status === 'done').length;
  const totalLessons = plan.items.reduce((n, it) => n + (Array.isArray(it.lessons) ? it.lessons.length : 0), 0);
  const doneLessons = plan.items.reduce((n, it) => n + (Array.isArray(it.lessons) ? it.lessons.filter(l => l && (l.completedAt || (typeof isLessonComplete === 'function' && isLessonComplete(d, l)))).length : 0), 0);
  const pct = totalLessons ? Math.round(doneLessons / totalLessons * 100) : Math.round(done / plan.items.length * 100);
  const head = el(`<div class="plan-header">
    <div class="plan-goal-text">Цель: ${escapeHtml(plan.goal)}</div>
    <div class="plan-meta">Дедлайн: ${fmtDate(plan.deadline)} · ~${plan.hoursPerDay} ч/день · закрыто ${done} из ${plan.items.length}${totalLessons ? ` · уроков ${doneLessons} из ${totalLessons}` : ''}</div>
    ${plan.summary ? `<div class="plan-meta" style="margin-top:6px">${escapeHtml(plan.summary)}</div>` : ''}
    <div class="progressbar"><div style="width:${pct}%"></div></div>
  </div>`);
  const btnRow = el('<div class="controls" style="margin-top:14px"></div>');
  const exportBtn = el(`<button class="btn small"><span class="icon" data-icon="download"></span>Экспорт в Markdown</button>`);
  exportBtn.addEventListener('click', () => exportDiscipline(d));
  const frozen = typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d);
  const autoBtn = el(`<button class="btn small"${frozen ? ' disabled title="Курс заморожен"' : ''}><span class="icon" data-icon="calendar"></span>Авто-распределить</button>`);
  autoBtn.addEventListener('click', () => {
    if (frozen) return;
    if (typeof openAutoDistributeModal === 'function') openAutoDistributeModal(d.id);
  });
  const rebuildBtn = el(`<button class="btn small danger"><span class="icon" data-icon="trash"></span>Удалить план</button>`);
  rebuildBtn.addEventListener('click', () => {
    showConfirmModal('Удалить план?', 'План и прогресс по нему будут удалены. Журнал сохранится.', () => {
      if (typeof mindmapDeleteForPrefix === 'function') mindmapDeleteForPrefix(`disc:${d.id}:`);
      if (typeof mindmapForgetStage === 'function') mindmapForgetStage(d.id);
      d.plan = null;
      d.exam = null;
      saveDiscipline(d);
      renderDiscipline();
    });
  });
  btnRow.appendChild(exportBtn);
  btnRow.appendChild(autoBtn);
  if (typeof renderFreezeControl === 'function') renderFreezeControl(btnRow, d, () => renderDiscipline());
  btnRow.appendChild(rebuildBtn);
  head.appendChild(btnRow);
  root.appendChild(head);

  const today = Date.now();
  plan.items.forEach((item, idx) => root.appendChild(renderStage(d, item, idx, today)));
  if (typeof consumePendingStageOpen === 'function') consumePendingStageOpen(d, root);
  renderJournalBlock(root, d);
}

function renderJournalBlock(root, d) {
  if (!d.journal.length) return;
  const block = el('<div class="dash-block" style="margin-top:26px"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Журнал прогресса</div></div>');
  for (const e of d.journal.slice(0, 30)) {
    block.appendChild(el(`<div class="journal-entry ${e.type || ''}"><strong>${e.date}</strong> — ${e.text}</div>`));
  }
  root.appendChild(block);
}

function recomputeStageUnlockChain(d) {
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return;
  if (typeof recomputeUnlockChain === 'function') {
    recomputeUnlockChain(d);
    return;
  }
  const items = d.plan.items;
  items.forEach((item, idx) => {
    if (idx === 0) { item.unlockDate = 0; return; }
    item.unlockDate = null;
    item.unlockDate = stageUnlockDate(d, item);
  });
}

function deleteStage(discId, stageId) {
  const d = getDiscipline(discId);
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return false;
  const index = d.plan.items.findIndex(it => it.id === stageId);
  if (index < 0) return false;
  const item = d.plan.items[index];
  const mapKey = `disc:${discId}:${stageId}`;
  const mindmaps = typeof mindmapTakeKeys === 'function' ? mindmapTakeKeys([mapKey]) : {};
  if (typeof mindmapForgetStage === 'function') mindmapForgetStage(discId, stageId);
  if (typeof Undo !== 'undefined') {
    let snapshot;
    try { snapshot = JSON.parse(JSON.stringify(item)); } catch { snapshot = item; }
    Undo.push({
      kind: 'stage.delete',
      label: `Этап «${item.title}»`,
      payload: { discId, stage: snapshot, index, mindmaps }
    });
  }
  d.plan.items.splice(index, 1);
  recomputeStageUnlockChain(d);
  saveDiscipline(d);
  renderDiscipline();
  return true;
}

async function generatePlan(d, form) {
  const goal = form.querySelector('#plan-goal').value.trim();
  const deadline = form.querySelector('#plan-deadline').value;
  const hours = form.querySelector('#plan-hours').value;
  if (!goal) { form.querySelector('#plan-goal').focus(); return; }
  if (!deadline) { form.querySelector('#plan-deadline').style.borderColor = 'var(--bad)'; return; }
  const daysTotal = Math.max(1, Math.round((new Date(deadline) - new Date()) / 86400000));
  showLoader('Составляю программу обучения...');
  try {
    const data = await genJSON(
      'Ты — методист. Составляешь реалистичные планы обучения. Отвечай ТОЛЬКО валидным JSON: {"summary":"2-3 предложения о стратегии","items":[{"title":"тема/этап","description":"что изучить и что сделать","days_from_start":1,"lessons":[{"title":"урок","description":"что разобрать в уроке"}],"final_check":true}]}. days_from_start — к какому дню от старта этап должен быть закрыт. В этапе 1-4 урока, каждый урок — самостоятельная единица (материал → задания → карточки → проверка). final_check — нужна ли итоговая проверка этапа после уроков. Не генерируй учебный материал, задания, карточки и тесты — верни только структуру плана и уроков. Пиши на русском.',
      `Цель: «${goal}». Срок: ${daysTotal} дней (до ${deadline}). Время: ~${hours} ч/день. Составь план из 5-15 этапов от простого к сложному, с равномерной нагрузкой. В каждом этапе выдели 1-4 урока с названием и описанием. Материал, задания, карточки и проверки будут сгенерированы позже по запросу — сейчас их не создавай.`,
      'quiz'
    );
    const rawItems = validatePlanItems(data);
    if (!rawItems.length) throw new Error('Модель вернула план без корректных этапов. Попробуйте ещё раз.');
    const now = Date.now();
    const planStamp = now.toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    let prevDays = 0;
    const items = rawItems.map((it, i) => {
      const minDay = i === 0 ? 1 : prevDays + 1;
      const days = Math.min(Math.max(it.days, minDay), Math.max(minDay, daysTotal));
      prevDays = days;
      const rawLessons = Array.isArray(it.lessons) && it.lessons.length ? it.lessons : [{
        title: it.title,
        description: it.description,
        materialText: null,
        tasks: [],
        cards: [],
        check: null
      }];
      const lessons = rawLessons.map((l, li) => ({
        id: `lesson_${planStamp}_${i}_${li}`,
        title: l.title || `${it.title}: урок ${li + 1}`,
        description: l.description || '',
        order: li,
        materialText: null,
        tasks: [],
        cards: [],
        check: l.check === null ? null : {
          questions: [],
          currentAttempt: null,
          attempts: 0,
          score: null,
          passRatio: null,
          completedAt: null
        },
        completedAt: null,
        progress: { material: false, tasks: false, cards: false, cardsReviewed: [] }
      }));
      return {
        id: `item_${planStamp}_${i}`,
        title: it.title,
        description: it.description,
        dueDate: now + days * 86400000,
        unlockDate: null,
        status: 'pending',
        attempts: 0,
        score: null,
        completedAt: null,
        lessons,
        check: it.finalCheck === false ? null : {
          questions: [],
          currentAttempt: null,
          attempts: 0,
          score: null,
          passRatio: null,
          completedAt: null
        }
      };
    });
    items.forEach((it, i) => {
      it.unlockDate = i === 0 ? 0 : stageUnlockDate({ plan: { items } }, it);
    });
    if (typeof mindmapDeleteForPrefix === 'function') mindmapDeleteForPrefix(`disc:${d.id}:`);
    if (typeof mindmapForgetStage === 'function') mindmapForgetStage(d.id);
    d.plan = {
      goal, deadline, hoursPerDay: hours, createdAt: now,
      summary: asStr(data.summary),
      items
    };
    saveDiscipline(d);
    addJournal(d, `Создан план: <strong>${escapeHtml(goal)}</strong>, дедлайн ${fmtDate(deadline)}`, 'pass');
    unlockAchievement('first_plan');
    renderDiscipline();
    try { await generateDiscAchievements(d); }
    catch (e) { appLog('ach_gen_fail', e && e.message); }
  } catch (e) {
    showError(document.getElementById('view-discipline'), e);
  }
  hideLoader();
}

if (typeof Undo !== 'undefined') {
  Undo.registerHandler('stage.delete', payload => {
    const p = payload || {};
    const stage = p.stage;
    if (!stage || !stage.id) return false;
    const d = getDiscipline(p.discId);
    if (!d || !d.plan || !Array.isArray(d.plan.items)) return false;
    if (d.plan.items.some(it => it.id === stage.id)) return false;
    let copy;
    try { copy = JSON.parse(JSON.stringify(stage)); } catch { copy = stage; }
    const idx = Math.max(0, Math.min(Number.isInteger(p.index) ? p.index : d.plan.items.length, d.plan.items.length));
    d.plan.items.splice(idx, 0, copy);
    recomputeStageUnlockChain(d);
    saveDiscipline(d);
    if (p.mindmaps && typeof mindmapRestore === 'function') mindmapRestore(p.mindmaps);
    return true;
  });
}
