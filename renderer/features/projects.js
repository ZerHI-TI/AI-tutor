'use strict';

/* ================= Проекты =================
   Помощник в создании проекта по запросу: ИИ составляет план шагов и ведёт
   по ним; есть переключатель «наставник» — без готового кода, только идеи. */
const store_projects = {
  get list() { try { return JSON.parse(localStorage.getItem('projects')) || []; } catch { return []; } },
  set list(v) { safeSet('projects', JSON.stringify(v)); }
};

function getProject(id) { return store_projects.list.find(p => p.id === id); }
function saveProject(p) {
  const list = store_projects.list;
  const i = list.findIndex(x => x.id === p.id);
  if (i >= 0) list[i] = p; else list.push(p);
  store_projects.list = list;
}

function renderProjects() {
  const root = document.getElementById('view-projects');
  root.innerHTML = '';
  root.appendChild(el('<h1><span class="icon" data-icon="layers"></span>Проекты</h1>'));
  root.appendChild(el('<p class="hint">Опишите проект — ИИ составит план шагов и будет вести вас. Включите режим «наставник», чтобы ИИ не писал код, а только направлял.</p>'));

  const form = el(`<div class="settings-group">
    <h3>Новый проект</h3>
    <div class="row" style="flex-direction:column;align-items:stretch;gap:10px">
      <input id="pj-name" type="text" placeholder="Название проекта" maxlength="80">
      <textarea id="pj-desc" class="disc-textarea" placeholder="Что хотите сделать? Например: телеграм-бот для заметок на Python" maxlength="600"></textarea>
      <div class="controls" style="margin-bottom:0">
        <button id="pj-create" class="btn primary">Создать проект</button>
      </div>
    </div>
  </div>`);
  root.appendChild(form);

  form.querySelector('#pj-create').addEventListener('click', () => {
    const name = form.querySelector('#pj-name').value.trim();
    const desc = form.querySelector('#pj-desc').value.trim();
    if (!name) { form.querySelector('#pj-name').focus(); return; }
    if (!desc) { form.querySelector('#pj-desc').focus(); return; }
    const p = {
      id: 'pj' + Date.now(), name, desc, createdAt: Date.now(),
      mentorMode: true, steps: [], chat: [], done: false
    };
    saveProject(p);
    navigate('project', null, 'plan', null, null, p.id);
  });

  const list = store_projects.list;
  const block = el('<div class="dash-block" style="margin-top:24px"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Мои проекты</div></div>');
  if (!list.length) {
    block.appendChild(el('<div class="empty-state"><span class="icon" data-icon="layers"></span><div>Проектов пока нет — создайте первый выше</div></div>'));
  } else {
    const grid = el('<div class="projects-grid"></div>');
    for (const p of list) {
      const doneSteps = p.steps.filter(s => s.done).length;
      const card = el(`<div class="project-card">
        <div class="disc-name"><span class="icon" data-icon="layers"></span>${escapeHtml(p.name)}</div>
        <div class="disc-meta">${escapeHtml(truncateText(p.desc, 90))}</div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">${p.done ? '✓ завершён' : p.steps.length ? `шаги: ${doneSteps}/${p.steps.length}` : 'план не создан'} · ${p.mentorMode ? 'наставник' : 'с кодом'}</div>
      </div>`);
      card.addEventListener('click', () => navigate('project', null, 'plan', null, null, p.id));
      grid.appendChild(card);
    }
    block.appendChild(grid);
  }
  root.appendChild(block);
  hydrateIcons(root);
}

function renderProject() {
  const root = document.getElementById('view-project');
  root.innerHTML = '';
  const p = getProject(current.projectId);
  if (!p) { navigate('projects'); return; }

  const head = el(`<div class="project-head">
    <button class="btn small project-back"><span class="icon" data-icon="chevron" style="transform:rotate(180deg)"></span>К списку проектов</button>
    <h1 class="project-title"><span class="icon" data-icon="layers"></span>${escapeHtml(p.name)}</h1>
  </div>`);
  head.querySelector('.project-back').addEventListener('click', () => navigate('projects'));
  root.appendChild(head);
  root.appendChild(el(`<p class="hint">${escapeHtml(p.desc)}</p>`));

  // Переключатель «режим наставника» — ИИ не пишет код, только направляет
  const switchRow = el(`<div class="switch-row">
    <label class="switch"><input type="checkbox" id="pj-mentor"${p.mentorMode ? ' checked' : ''}><span class="track"></span></label>
    <span>Режим наставника: ИИ не пишет код, а только направляет и объясняет</span>
  </div>`);
  root.appendChild(switchRow);
  switchRow.querySelector('#pj-mentor').addEventListener('change', e => {
    p.mentorMode = e.target.checked;
    saveProject(p);
    renderProject();
  });

  // План шагов
  if (!p.steps.length) {
    const genBtn = el('<button class="btn primary"><span class="icon" data-icon="calendar"></span>Составить план проекта</button>');
    root.appendChild(genBtn);
    genBtn.addEventListener('click', async () => {
      genBtn.disabled = true;
      showLoader('Составляю план проекта...');
      try {
        const data = await genJSON(
          'Ты — ментор по разработке проектов. Отвечай ТОЛЬКО валидным JSON: {"steps":[{"title":"кратко","hint":"что сделать и как подойти"}]}. 5-8 шагов от простого к сложному. Пиши на русском.',
          `Проект: «${p.name}». Описание: ${p.desc}. Составь пошаговый план реализации.`,
          'quiz'
        );
        const raw = Array.isArray(data && data.steps) ? data.steps : [];
        p.steps = raw.map(s => ({ title: asStr(s && s.title), hint: asStr(s && s.hint), done: false })).filter(s => s.title);
        if (!p.steps.length) throw new Error('Модель вернула план без шагов. Попробуйте ещё раз.');
        saveProject(p);
        hideLoader();
        renderProject();
      } catch (e) { hideLoader(); showError(root, e); genBtn.disabled = false; }
    });
  } else {
    const stepsBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="calendar"></span>План проекта</div></div>');
    p.steps.forEach((st, i) => {
      const row = el(`<div class="proj-step${st.done ? ' done' : ''}">
        <input type="checkbox" class="step-check"${st.done ? ' checked' : ''} title="Отметить шаг">
        <div style="flex:1">
          <div class="step-title"><strong>${i + 1}.</strong> ${escapeHtml(st.title)}</div>
          ${st.hint ? `<div class="step-hint">${escapeHtml(st.hint)}</div>` : ''}
          <div class="proj-step-actions"></div>
          <div class="proj-step-detail hidden"></div>
        </div>
      </div>`);
      row.querySelector('.step-check').addEventListener('change', async e => {
        st.done = e.target.checked;
        p.done = p.steps.every(s => s.done);
        saveProject(p);
        if (p.done && !p.completedAt) {
          // первое завершение проекта: ачивка + XP ближайшей тематической ачивке
          p.completedAt = Date.now();
          saveProject(p);
          onProjectCompleted(p);
          const discId = await pickClosestDisc(`${p.name}. ${p.desc}`);
          if (discId) addThemeXP(discId, 'all', 50, 'project');
        }
        renderProject();
      });

      const actions = row.querySelector('.proj-step-actions');
      const detail = row.querySelector('.proj-step-detail');
      st.subtasks = st.subtasks || [];
      st.notes = st.notes || '';
      st.chat = st.chat || [];

      const toggleBtn = el(`<button class="btn small">${st.subtasks.length || st.chat.length || st.notes ? 'Шаг ▾' : 'Детализировать шаг ▾'}</button>`);
      actions.appendChild(toggleBtn);
      toggleBtn.addEventListener('click', () => {
        detail.classList.toggle('hidden');
        toggleBtn.textContent = detail.classList.contains('hidden')
          ? (st.subtasks.length || st.chat.length || st.notes ? 'Шаг ▸' : 'Детализировать шаг ▸')
          : (st.subtasks.length || st.chat.length || st.notes ? 'Шаг ▾' : 'Детализировать шаг ▾');
      });

      /* --- содержимое детализации --- */
      // 1. Подзадачи от ИИ
      const subBox = el('<div class="proj-subtasks"></div>');
      const renderSubtasks = () => {
        subBox.innerHTML = '';
        st.subtasks.forEach((sub, si) => {
          const line = el(`<label class="check-row" style="font-size:13px">
            <input type="checkbox" ${sub.done ? 'checked' : ''}> ${escapeHtml(sub.text)}
          </label>`);
          line.querySelector('input').addEventListener('change', e => {
            sub.done = e.target.checked;
            saveProject(p);
          });
          subBox.appendChild(line);
        });
      };
      renderSubtasks();
      const detailBtn = el('<button class="btn small" style="margin:6px 0">Разбить на подзадачи (ИИ)</button>');
      detailBtn.addEventListener('click', async () => {
        detailBtn.disabled = true;
        detailBtn.textContent = 'Работаю...';
        try {
          const data = await genJSON(
            'Ты — ментор по разработке. Отвечай ТОЛЬКО валидным JSON: {"subtasks":["короткая подзадача", "..."]}. 4-8 конкретных подзадач для этого шага, от простого к сложному. Пиши на русском.' +
            (p.mentorMode ? ' Режим наставника: подзадачи должны вести ученика к самостоятельной реализации, без готового кода.' : ''),
            `Проект: «${p.name}» (${p.desc}). Шаг проекта: «${st.title}» — ${st.hint || ''}. Разбей шаг на подзадачи.`,
            'tasks'
          );
          const raw = Array.isArray(data && data.subtasks) ? data.subtasks : [];
          st.subtasks = raw.map(asStr).filter(Boolean).map(text => ({ text, done: false }));
          if (!st.subtasks.length) throw new Error('Модель вернула пустой список подзадач. Попробуйте ещё раз.');
          saveProject(p);
          renderSubtasks();
        } catch (e) { showError(detail, e); }
        detailBtn.disabled = false;
        detailBtn.textContent = 'Разбить на подзадачи (ИИ)';
      });
      detail.appendChild(subBox);
      detail.appendChild(detailBtn);

      // 2. Заметки
      detail.appendChild(el('<div class="disc-meta" style="margin:8px 0 4px">Заметки по шагу</div>'));
      const notes = el('<textarea class="disc-textarea" placeholder="Свои мысли, ссылки, черновики..." maxlength="4000"></textarea>');
      notes.value = st.notes;
      notes.addEventListener('change', () => { st.notes = notes.value; saveProject(p); });
      detail.appendChild(notes);

      // 3. Чат по шагу
      detail.appendChild(el('<div class="disc-meta" style="margin:12px 0 4px">Вопросы по этому шагу</div>'));
      const stepMem = chatMemoryChat(st, 'chat', { save: () => saveProject(p) });
      if (stepMem.messages.length > CHAT_KEEP_RECENT) {
        const stepTools = el('<div class="chat-toolbar"></div>');
        stepTools.appendChild(chatMemoryToolbarButton(stepMem, () => renderProject()));
        detail.appendChild(stepTools);
      }
      const stepBox = el('<div class="chat-messages" style="max-height:28vh"></div>');
      const addStepMsg = (text, who) => {
        const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
        if (who === 'ai') m.innerHTML = md(text); else m.textContent = text;
        stepBox.appendChild(m);
        stepBox.scrollTop = stepBox.scrollHeight;
        return m;
      };
      const stepSummaryEl = chatSummaryBanner(stepMem);
      if (stepSummaryEl) stepBox.appendChild(stepSummaryEl);
      for (const m of chatMemoryVisibleMessages(stepMem)) addStepMsg(m.content, m.role === 'user' ? 'user' : 'ai');
      detail.appendChild(stepBox);
      const stepBudgetBanner = chatBudgetBanner();
      if (stepBudgetBanner) detail.appendChild(stepBudgetBanner);
      const stepRow = el(`<div class="chat-input-row">
        <input type="text" placeholder="Вопрос по шагу «${escapeHtml(truncateText(st.title, 30))}»..." data-chat-input>
        <button type="button" class="btn small primary" data-chat-send>Отправить</button>
      </div>`);
      detail.appendChild(stepRow);
      if (typeof applyHotkeyTitles === 'function') applyHotkeyTitles();
      const stepInput = stepRow.querySelector('input');
      stepRow.querySelector('button').addEventListener('click', async () => {
        const text = stepInput.value.trim();
        if (!text) return;
        stepInput.value = '';
        addStepMsg(text, 'user');
        st.chat.push({ role: 'user', content: text });
        saveProject(p);
        bumpCounter('messages');
        const thinking = addStepMsg('Думаю...', 'ai');
        let sys = `Ты — ментор по проекту «${p.name}» (${p.desc}). Конкретный шаг: «${st.title}» (${st.hint || 'без описания'}). Пиши на русском.`;
        sys += p.mentorMode
          ? '\nВАЖНО: режим наставника. НЕ пиши готовый код — только идеи, подход, объяснения и наводящие вопросы.'
          : '\nМожешь приводить примеры кода с объяснениями.';
        try {
          const { promptMessages } = await chatMemoryPrepare(stepMem);
          const reply = await callAI([
            { role: 'system', content: sys },
            ...promptMessages
          ], { role: 'chat', onChunk: part => { thinking.innerHTML = md(part); stepBox.scrollTop = stepBox.scrollHeight; } });
          thinking.innerHTML = md(reply);
          st.chat.push({ role: 'assistant', content: reply });
          chatMemoryTrim(stepMem, 60);
          saveProject(p);
          chatMemoryWarm(stepMem);
        } catch (e) { thinking.textContent = 'Ошибка: ' + e.message; }
        stepBox.scrollTop = stepBox.scrollHeight;
      });

      stepsBlock.appendChild(row);
    });
    root.appendChild(stepsBlock);
    if (p.done) root.appendChild(el('<p class="ok-note">Проект завершён — поздравляем!</p>'));
  }

  // Чат ментора по проекту — на всю оставшуюся высоту экрана
  const chatBlock = el('<div class="dash-block project-chat-fill" style="margin-top:20px"><div class="dash-block-title"><span class="icon" data-icon="chat"></span>Чат ментора</div></div>');
  root.appendChild(chatBlock);
  const mem = chatMemoryChat(p, 'chat', { save: () => saveProject(p) });
  if (mem.messages.length > CHAT_KEEP_RECENT) {
    const mentorTools = el('<div class="chat-toolbar"></div>');
    mentorTools.appendChild(chatMemoryToolbarButton(mem, () => renderProject()));
    chatBlock.appendChild(mentorTools);
  }
  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text); else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  const mentorSummaryEl = chatSummaryBanner(mem);
  if (mentorSummaryEl) box.appendChild(mentorSummaryEl);
  for (const m of chatMemoryVisibleMessages(mem)) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!mem.messages.length) addMsg('Задавайте вопросы по проекту — помогу с любым шагом.', 'ai');
  chatBlock.appendChild(box);

  const row = el(`<div class="chat-input-row">
    <input id="pj-chat-input" type="text" placeholder="Вопрос по проекту..." data-chat-input>
    <button id="pj-chat-send" class="btn primary" data-chat-send><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  const mentorBudgetBanner = chatBudgetBanner();
  if (mentorBudgetBanner) chatBlock.appendChild(mentorBudgetBanner);
  chatBlock.appendChild(row);

  const input = row.querySelector('#pj-chat-input');
  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg(text, 'user');
    p.chat.push({ role: 'user', content: text });
    saveProject(p);
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    let sys = `Ты — ментор по проекту «${p.name}» (${p.desc}). Шаги: ${p.steps.map((s, i) => (i + 1) + '. ' + s.title).join('; ') || 'план ещё не составлен'}. Пиши на русском.`;
    sys += p.mentorMode
      ? '\nВАЖНО: режим наставника. НЕ пиши готовый код. Объясняй идеи, подход, алгоритм словами, направляй вопросами и подсказками. Можешь описывать структуру решения, но не давай готовых фрагментов кода — пусть ученик напишет сам.'
      : '\nМожешь приводить примеры кода, но объясняй их и подталкивай ученика самостоятельно разбираться.';
    try {
      const { promptMessages } = await chatMemoryPrepare(mem);
      const reply = await callAI([
        { role: 'system', content: sys },
        ...promptMessages
      ], { role: 'chat', onChunk: partial => { thinking.innerHTML = md(partial); box.scrollTop = box.scrollHeight; } });
      thinking.innerHTML = md(reply);
      p.chat.push({ role: 'assistant', content: reply });
      chatMemoryTrim(mem, 60);
      saveProject(p);
      chatMemoryWarm(mem);
    } catch (e) { thinking.textContent = 'Ошибка: ' + e.message; }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('#pj-chat-send').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) send(); });

  const delBtn = el('<button class="btn danger small" style="margin-top:16px"><span class="icon" data-icon="trash"></span>Удалить проект</button>');
  delBtn.addEventListener('click', () => {
    showConfirmModal('Удалить проект?', `«${p.name}» будет удалён безвозвратно.`, () => {
      store_projects.list = store_projects.list.filter(x => x.id !== p.id);
      navigate('projects');
    });
  });
  root.appendChild(delBtn);
  hydrateIcons(root);
}
