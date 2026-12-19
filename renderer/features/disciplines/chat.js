'use strict';

/* ---------- Вкладка «Чат» ---------- */
let chatUiScope = { type: 'general', stageId: '', lessonId: '' };

function chatLessonOpen(d, stage, lesson) {
  if (!stage || !lesson) return false;
  if (typeof isLessonUnlocked !== 'function') return true;
  return isLessonUnlocked(d, stage, lesson);
}

function chatPickLesson(d, stage) {
  if (!stage) return null;
  const lessons = Array.isArray(stage.lessons) ? stage.lessons.filter(Boolean) : [];
  if (!lessons.length) return null;
  const active = stage._activeLessonId ? lessons.find(l => l.id === stage._activeLessonId) : null;
  if (active && chatLessonOpen(d, stage, active)) return active;
  return lessons.find(l => chatLessonOpen(d, stage, l)) || lessons[0];
}

function getChatUiScope(d) {
  const sc = { ...chatUiScope };
  if (sc.type !== 'stage' && sc.type !== 'lesson') return { type: 'general', stageId: '', lessonId: '' };
  const items = d && d.plan && Array.isArray(d.plan.items) ? d.plan.items : [];
  if (!items.some(it => it && it.id === sc.stageId)) {
    if (pendingChatContext && pendingChatContext.discId === (d && d.id) && pendingChatContext.itemId) sc.stageId = pendingChatContext.itemId;
    else sc.stageId = items[0] ? items[0].id : '';
  }
  if (!sc.stageId) return { type: 'general', stageId: '', lessonId: '' };
  if (sc.type === 'lesson') {
    const stage = items.find(it => it && it.id === sc.stageId);
    const lessons = stage && Array.isArray(stage.lessons) ? stage.lessons.filter(Boolean) : [];
    const active = stage && stage._activeLessonId ? lessons.find(l => l.id === stage._activeLessonId) : null;
    const current = lessons.find(l => l.id === sc.lessonId);
    const chosen = (active && chatLessonOpen(d, stage, active) ? active : null)
      || (current && chatLessonOpen(d, stage, current) ? current : null)
      || lessons.find(l => chatLessonOpen(d, stage, l))
      || lessons[0];
    sc.lessonId = chosen ? chosen.id : '';
    if (!sc.lessonId) return { type: 'stage', stageId: sc.stageId, lessonId: '' };
  }
  return sc;
}

function setChatUiScope(scope, discId) {
  const sc = typeof scope === 'string' ? { type: scope } : (scope || {});
  chatUiScope = {
    type: sc.type === 'stage' || sc.type === 'lesson' ? sc.type : 'general',
    stageId: sc.stageId ? String(sc.stageId) : '',
    lessonId: sc.lessonId ? String(sc.lessonId) : ''
  };
  if (discId) safeSet('chat_ui_scope', JSON.stringify({ discId, scope: chatUiScope }));
  return chatUiScope;
}

function openGeneralChat(discId) {
  if (!discId) return false;
  setChatUiScope({ type: 'general' });
  pendingChatContext = null;
  navigate('discipline', discId, 'chat');
  return true;
}

function openStageChat(discId, stageId, lessonId) {
  if (!discId || !stageId) return false;
  const d = getDiscipline(discId);
  const item = d && d.plan ? d.plan.items.find(it => it.id === stageId) : null;
  pendingChatContext = { discId, itemId: stageId, itemTitle: item ? item.title : 'Этап' };
  if (lessonId && item && Array.isArray(item.lessons)) {
    const lesson = item.lessons.find(l => l && l.id === lessonId);
    if (lesson && typeof setActiveLesson === 'function') {
      setActiveLesson(item, lesson.id);
      if (typeof saveDiscipline === 'function') saveDiscipline(d);
    }
  }
  setChatUiScope({ type: lessonId ? 'lesson' : 'stage', stageId, lessonId: lessonId || '' });
  navigate('discipline', discId, 'chat');
  return true;
}

function openLessonChat(discId, stageId, lessonId) {
  return openStageChat(discId, stageId, lessonId);
}

function chatScopeLabel(d, scope) {
  const sc = scope.type === 'stage' || scope.type === 'lesson' ? scope : { type: 'general' };
  if (sc.type === 'general') return 'Общий чат дисциплины';
  const stage = d && d.plan ? d.plan.items.find(it => it.id === sc.stageId) : null;
  if (sc.type === 'lesson') {
    const lesson = stage && Array.isArray(stage.lessons) ? stage.lessons.find(l => l.id === sc.lessonId) : null;
    return `Чат урока «${lesson ? lesson.title : 'Урок'}»`;
  }
  return `Чат этапа «${stage ? stage.title : 'Этап'}»`;
}

function chatStageOption(d, it, selectedId, onSelect) {
  if (!it) return null;
  const locked = typeof isStageLocked === 'function' && isStageLocked(d, it);
  const active = it.id === selectedId;
  const prog = typeof stageProgress === 'function' ? stageProgress(d, it) : null;
  const option = el(`<button type="button" class="stage-select-option${active ? ' active' : ''}${locked ? ' locked' : ''}" role="option" aria-selected="${active ? 'true' : 'false'}" data-stage-id="${escapeHtml(it.id)}" ${locked ? 'disabled' : ''}>
    <span class="stage-select-status"><span class="icon" data-icon="${locked ? 'lock' : active ? 'check' : 'book'}"></span></span>
    <span class="stage-select-title">${escapeHtml(it.title)}</span>
    <span class="stage-select-meta">${locked ? 'закрыт' : `${prog ? prog.lessonsDone : 0}/${prog ? prog.lessonsTotal : 0}`}</span>
  </button>`);
  if (!locked) option.addEventListener('click', () => {
    closePopupMenu();
    onSelect(it);
  });
  return option;
}

function chatStageSelect(d, items, selectedId, onSelect) {
  const selected = items.find(it => it && it.id === selectedId) || null;
  const selectedLocked = !!(selected && typeof isStageLocked === 'function' && isStageLocked(d, selected));
  const wrap = el('<div class="stage-select"></div>');
  const trigger = el(`<button type="button" class="stage-select-trigger${selectedLocked ? ' locked' : ''}" aria-haspopup="listbox" aria-expanded="false" title="Выбрать этап">
    <span class="icon" data-icon="${selectedLocked ? 'lock' : 'book'}"></span>
    <span class="stage-select-current">${escapeHtml(selected ? selected.title : 'Выберите этап')}</span>
    <span class="icon stage-select-chevron" data-icon="chevron"></span>
  </button>`);
  const menu = el('<div class="stage-select-menu hidden" role="listbox" aria-label="Выбор этапа"></div>');
  for (const it of items) {
    const option = chatStageOption(d, it, selectedId, onSelect);
    if (option) menu.appendChild(option);
  }
  trigger.addEventListener('click', event => {
    event.stopPropagation();
    togglePopupMenu(wrap, trigger, menu, { layerId: 'chat-stage-select' });
  });
  wrap.appendChild(trigger);
  wrap.appendChild(menu);
  hydrateIcons(wrap);
  return wrap;
}

function chatLessonSelect(d, items, stage, selectedLessonId, onSelect, onStageSelect) {
  const lessons = stage && Array.isArray(stage.lessons) ? stage.lessons.filter(Boolean) : [];
  const selected = lessons.find(l => l.id === selectedLessonId) || null;
  const selectedLocked = !!(selected && !chatLessonOpen(d, stage, selected));
  const wrap = el('<div class="stage-select lesson-select"></div>');
  const trigger = el(`<button type="button" class="stage-select-trigger${selectedLocked ? ' locked' : ''}" aria-haspopup="listbox" aria-expanded="false" title="Выбрать урок">
    <span class="icon" data-icon="${selectedLocked ? 'lock' : 'book'}"></span>
    <span class="stage-select-current">${escapeHtml(selected ? selected.title : 'Выберите урок')}</span>
    <span class="icon stage-select-chevron" data-icon="chevron"></span>
  </button>`);
  const menu = el('<div class="stage-select-menu hidden" role="listbox" aria-label="Выбор урока"></div>');

  const stageRow = el(`<button type="button" class="stage-select-stage-switch" aria-expanded="false" title="Сменить этап">
    <span class="icon" data-icon="target"></span>
    <span class="stage-select-stage-name">Этап: ${escapeHtml(stage.title)}</span>
    <span class="icon stage-select-chevron" data-icon="chevron"></span>
  </button>`);
  const stageList = el('<div class="stage-select-stage-list hidden" role="group" aria-label="Выбор этапа"></div>');
  for (const it of items) {
    const option = chatStageOption(d, it, stage.id, onStageSelect);
    if (option) stageList.appendChild(option);
  }
  stageRow.addEventListener('click', event => {
    event.stopPropagation();
    const expanded = stageList.classList.toggle('hidden') === false;
    stageRow.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  });
  menu.appendChild(stageRow);
  menu.appendChild(stageList);
  menu.appendChild(el('<div class="stage-select-sep"></div>'));

  for (const lesson of lessons) {
    const locked = !chatLessonOpen(d, stage, lesson);
    const active = lesson.id === selectedLessonId;
    const complete = !!lesson.completedAt || (typeof isLessonComplete === 'function' && isLessonComplete(d, lesson));
    const meta = locked ? 'закрыт' : (typeof lessonProgressLabel === 'function' ? lessonProgressLabel(d, lesson) : (complete ? 'завершён' : ''));
    const option = el(`<button type="button" class="stage-select-option${active ? ' active' : ''}${locked ? ' locked' : ''}" role="option" aria-selected="${active ? 'true' : 'false'}" data-lesson-id="${escapeHtml(lesson.id)}" ${locked ? 'disabled' : ''}>
      <span class="stage-select-status"><span class="icon" data-icon="${locked ? 'lock' : (active || complete) ? 'check' : 'book'}"></span></span>
      <span class="stage-select-title">${escapeHtml(lesson.title)}</span>
      <span class="stage-select-meta">${escapeHtml(meta)}</span>
    </button>`);
    if (!locked) option.addEventListener('click', () => {
      closePopupMenu();
      onSelect(lesson, stage);
    });
    menu.appendChild(option);
  }
  trigger.addEventListener('click', event => {
    event.stopPropagation();
    togglePopupMenu(wrap, trigger, menu, { layerId: 'chat-lesson-select' });
  });
  wrap.appendChild(trigger);
  wrap.appendChild(menu);
  hydrateIcons(wrap);
  return wrap;
}

function renderChatTab(root, d, scopeArg) {
  const scope = scopeArg ? getChatUiScope(d) && (() => {
    const s = scopeArg;
    return {
      type: s.type === 'stage' || s.type === 'lesson' ? s.type : 'general',
      stageId: s.stageId || '',
      lessonId: s.lessonId || ''
    };
  })() : { type: 'general', stageId: '', lessonId: '' };

  const rerender = () => {
    if (typeof current !== 'undefined' && current && current.type === 'discipline' && current.discId === d.id && current.tab === 'chat') {
      renderDiscipline();
    } else {
      root.innerHTML = '';
      renderChatTab(root, d, typeof getChatUiScope === 'function' ? getChatUiScope(d) : chatScopeForRender(d, scope));
    }
  };

  const items = d.plan && Array.isArray(d.plan.items) ? d.plan.items : [];
  const stage = scope.type !== 'general' ? items.find(it => it && it.id === scope.stageId) : null;
  const lessons = stage && Array.isArray(stage.lessons) ? stage.lessons.filter(Boolean) : [];
  const lesson = scope.type === 'lesson' && stage ? lessons.find(l => l && l.id === scope.lessonId) || null : null;

  const scopeBar = el('<div class="chat-scope-bar"></div>');
  const scopeTabs = el('<div class="chat-scope-tabs"></div>');
  scopeBar.appendChild(scopeTabs);
  const resetScope = () => {
    pendingChatContext = null;
    setChatUiScope({ type: 'general', stageId: '', lessonId: '' });
    rerender();
  };
  const generalBtn = el(`<button class="chat-scope-tab${scope.type === 'general' ? ' active' : ''}" data-chat-scope="general">Общий чат</button>`);
  generalBtn.addEventListener('click', resetScope);
  scopeTabs.appendChild(generalBtn);
  const stageBtn = el(`<button class="chat-scope-tab${scope.type === 'stage' ? ' active' : ''}" data-chat-scope="stage">Чат этапа</button>`);
  stageBtn.addEventListener('click', () => {
    const target = scope.stageId || (items[0] && items[0].id) || '';
    const next = { type: 'stage', stageId: target, lessonId: '' };
    setChatUiScope(next);
    rerender();
  });
  scopeTabs.appendChild(stageBtn);

  const switchLessonScope = (targetStage, targetLesson) => {
    if (!targetStage || !targetLesson) return false;
    const fresh = typeof getDiscipline === 'function' ? getDiscipline(d.id) : null;
    const freshStage = fresh && fresh.plan && Array.isArray(fresh.plan.items)
      ? fresh.plan.items.find(it => it && it.id === targetStage.id)
      : null;
    const freshLesson = freshStage && Array.isArray(freshStage.lessons)
      ? freshStage.lessons.find(l => l && l.id === targetLesson.id)
      : null;
    if (fresh && freshStage && freshLesson && typeof setActiveLesson === 'function') {
      setActiveLesson(freshStage, freshLesson.id);
      if (typeof saveDiscipline === 'function') saveDiscipline(fresh);
    }
    setChatUiScope({ type: 'lesson', stageId: targetStage.id, lessonId: targetLesson.id });
    rerender();
    return true;
  };

  const canOpenLesson = scope.type === 'lesson' || lessons.some(l => chatLessonOpen(d, stage, l));
  if (scope.type !== 'general' && stage && canOpenLesson) {
    const lessonBtn = el(`<button class="chat-scope-tab${scope.type === 'lesson' ? ' active' : ''}" data-chat-scope="lesson">Чат урока</button>`);
    lessonBtn.addEventListener('click', () => {
      if (scope.type === 'lesson') return;
      const targetStage = stage;
      const targetLesson = chatPickLesson(d, targetStage);
      if (!targetLesson || !chatLessonOpen(d, targetStage, targetLesson)) return;
      switchLessonScope(targetStage, targetLesson);
    });
    scopeTabs.appendChild(lessonBtn);
  }

  if (scope.type !== 'general' && stage && items.length) {
    if (scope.type === 'lesson') {
      scopeBar.appendChild(chatLessonSelect(d, items, stage, scope.lessonId, (pickedLesson, pickedStage) => {
        switchLessonScope(pickedStage, pickedLesson);
      }, pickedStage => {
        const targetLesson = chatPickLesson(d, pickedStage);
        if (!targetLesson || !chatLessonOpen(d, pickedStage, targetLesson)) return;
        switchLessonScope(pickedStage, targetLesson);
      }));
    } else {
      scopeBar.appendChild(chatStageSelect(d, items, scope.stageId, target => {
        setChatUiScope({ type: 'stage', stageId: target.id, lessonId: '' });
        rerender();
      }));
    }
  }
  root.appendChild(scopeBar);

  if (scope.type !== 'general') {
    if (!stage) {
      root.appendChild(el('<div class="chat-context-note"><span class="icon" data-icon="target"></span><span class="chat-scope-title">Выберите этап и создайте план, чтобы открыть чат этапа.</span></div>'));
      return;
    }
    const chip = el(`<div class="chat-context-note">
      <span class="icon" data-icon="target"></span>
      <span class="chat-scope-title">${escapeHtml(chatScopeLabel(d, { ...scope, stageId: stage.id }))}</span>
      <button type="button" class="chat-context-reset" title="Сбросить контекст">Сбросить</button>
    </div>`);
    chip.querySelector('.chat-context-reset').addEventListener('click', resetScope);
    root.appendChild(chip);
  } else if (pendingChatContext && pendingChatContext.discId === d.id) {
    root.appendChild(el(`<div class="chat-context-note"><span class="icon" data-icon="target"></span><span class="chat-scope-title">Контекст: этап «${escapeHtml(pendingChatContext.itemTitle)}»</span></div>`));
  }

  root.appendChild(el('<p class="hint">Тьютор знает контекст выбранного чата. История и сводка у каждого чата свои.</p>'));

  const mem = chatMemoryForScope(d.id, scope);
  const toolbar = el('<div class="chat-toolbar"></div>');
  if (mem.messages.length > CHAT_KEEP_RECENT) {
    toolbar.appendChild(chatMemoryToolbarButton(mem, rerender));
  }
  if (toolbar.childNodes.length) root.appendChild(toolbar);

  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text);
    else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  const summaryEl = chatSummaryBanner(mem);
  if (summaryEl) box.appendChild(summaryEl);
  for (const m of chatMemoryVisibleMessages(mem)) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!mem.messages.length) {
    const greet = scope.type === 'general'
      ? 'Привет! Я ваш тьютор по дисциплине «' + d.name + '». Спрашивайте что угодно по теме.'
      : scope.type === 'lesson'
        ? 'Привет! Разберём материал урока «' + (lesson ? lesson.title : '') + '». Задайте вопрос по этой теме.'
        : 'Привет! Задайте вопрос по материалу этапа «' + stage.title + '».';
    addMsg(greet, 'ai');
  }

  const row = el(`<div class="chat-input-row">
    <input id="chat-input" type="text" placeholder="Ваш вопрос..." data-chat-input data-chat-scope-input="${escapeHtml(scope.type)}">
    <button id="chat-send" class="btn primary" data-chat-send><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  root.appendChild(box);
  const budgetBanner = chatBudgetBanner();
  if (budgetBanner) root.appendChild(budgetBanner);
  root.appendChild(row);

  const input = row.querySelector('#chat-input');
  const scopeData = getChatScope(d.id, scope);
  input.value = scopeData.draft || '';
  if (scope.type === 'general' && pendingChatContext && pendingChatContext.discId === d.id) {
    input.placeholder = `Вопрос по этапу «${pendingChatContext.itemTitle}»...`;
  } else if (scope.type === 'stage') {
    input.placeholder = `Вопрос по этапу «${stage.title}»...`;
  } else if (scope.type === 'lesson' && lesson) {
    input.placeholder = `Вопрос по уроку «${lesson.title}»...`;
  }
  input.addEventListener('input', () => {
    if (typeof saveChatDraft === 'function') saveChatDraft(d.id, scope, input.value);
  });

  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    saveChatDraft(d.id, scope, '');
    addMsg(text, 'user');
    appendChatMessage(d.id, scope, {
      role: 'user', content: text, ts: Date.now(), scope: chatScopeString(scope),
      model: null, usage: null, meta: { discId: d.id }
    });
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    try {
      let sys = buildTutorContext(d.id, scope);
      if (scope.type === 'general' && pendingChatContext && pendingChatContext.discId === d.id) {
        sys += `\nУченик спрашивает в контексте этапа «${pendingChatContext.itemTitle}».`;
      }
      const memForSend = chatMemoryForScope(d.id, scope);
      const { promptMessages } = await chatMemoryPrepare(memForSend);
      const rc = getRoleConfig('chat');
      const result = await callAI([
        { role: 'system', content: sys },
        ...promptMessages
      ], { role: 'chat', meta: true, onChunk: partial => {
        thinking.innerHTML = md(partial);
        box.scrollTop = box.scrollHeight;
      } });
      const reply = typeof result === 'string' ? result : result.content;
      thinking.innerHTML = md(reply);
      appendChatMessage(d.id, scope, {
        role: 'assistant', content: reply, ts: Date.now(), scope: chatScopeString(scope),
        model: rc.model,
        usage: result && result.usage ? result.usage : null,
        meta: { discId: d.id, finishReason: result && result.finishReason ? result.finishReason : null }
      });
      const memAfter = chatMemoryForScope(d.id, scope);
      chatMemoryTrim(memAfter, 60);
      memAfter.save();
      chatMemoryWarm(memAfter);
    } catch (e) {
      thinking.textContent = 'Ошибка: ' + e.message;
    }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('#chat-send').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) send(); });
  pendingChatContext = null;
}

function chatScopeForRender(d, scope) {
  return { ...scope };
}
