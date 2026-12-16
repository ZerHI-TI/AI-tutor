'use strict';

/* ================= Работа над ошибками (журнал + SRS-повторение) ================= */
let mistakesFilter = 'active';
let mistakesTopicFilter = null;

function masteryColor(score) {
  if (score >= 75) return 'var(--good)';
  if (score >= 40) return 'var(--warn)';
  return 'var(--bad)';
}

function mistakeKindLabel(kind) {
  if (kind === 'quiz' || kind === 'exam') return 'Тест';
  if (kind === 'review') return 'Повторение';
  if (kind === 'stage_task') return 'Задание этапа';
  return 'Практика';
}

function renderMistakes() {
  const root = document.getElementById('view-mistakes');
  if (!root) return;
  root.innerHTML = '';
  updateMistakesBadge();

  root.appendChild(el('<h1><span class="icon" data-icon="target"></span>Работа над ошибками</h1>'));
  root.appendChild(el('<p class="hint">Неверные ответы из заданий и тестов сохраняются здесь автоматически. Повторяйте их по расписанию SRS: 10 минут → 1 день → 3 дня → 7 дней. Три верных повторения подряд закрепляют тему.</p>'));

  const all = store_mistakes.entries;
  const now = Date.now();
  const due = getDueMistakes(now);
  const active = all.filter(m => !m.resolvedAt);
  const resolved = all.filter(m => m.resolvedAt);

  root.appendChild(el(`<div class="dash-grid">
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="clock"></span>К повторению сейчас</div><div class="stat-value" style="color:${due.length ? 'var(--warn)' : 'var(--good)'}">${due.length}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="journal"></span>Активных ошибок</div><div class="stat-value accent">${active.length}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="check"></span>Отработано</div><div class="stat-value" style="color:var(--good)">${resolved.length}</div></div>
  </div>`));

  const masteryList = getAllMastery().filter(m => m.totalChecks > 0);
  if (masteryList.length) {
    const mBlock = el(`<div class="dash-block">
      <div class="dash-block-title"><span class="icon" data-icon="activity"></span>Мастерство по темам</div>
      <p class="hint" style="margin-bottom:10px">Учитывает точность, число попыток и время ответа. Слабые темы автоматически передаются в промпты генерации заданий и тестов.</p>
      <div class="mastery-list"></div>
    </div>`);
    const listBox = mBlock.querySelector('.mastery-list');
    for (const m of masteryList.slice(0, 8)) {
      const openCount = active.filter(x => x.normTopic === m.normTopic).length;
      const row = el(`<div class="mastery-row${mistakesTopicFilter === m.normTopic ? ' active' : ''}" title="Нажмите, чтобы отфильтровать журнал по теме">
        <div class="mastery-info">
          <span class="mastery-title">${escapeHtml(m.topic)}</span>
          <span class="disc-meta" style="margin:0">${m.score}/100 · ${masteryLevelLabel(m.score)} · точность ${m.accuracy}% · с 1-й попытки ${m.firstTryRate}%${openCount ? ` · ошибок: ${openCount}` : ''}</span>
        </div>
        <div class="progressbar mastery-bar"><div style="width:${m.score}%;background:${masteryColor(m.score)}"></div></div>
        <button class="icon-btn mastery-del" title="Удалить мастерство по теме"><span class="icon" data-icon="trash"></span></button>
      </div>`);
      row.querySelector('.mastery-del').addEventListener('click', e => {
        e.stopPropagation();
        showConfirmModal('Удалить мастерство по теме?', `Тема «${m.topic}» исчезнет из списка мастерства. Журнал ошибок и задания останутся.`, () => {
          removeTopicMastery(m.key || topicKey(m.normTopic, m.discId));
          if (mistakesTopicFilter === m.normTopic) mistakesTopicFilter = null;
          renderMistakes();
        });
      });
      row.addEventListener('click', () => {
        mistakesTopicFilter = mistakesTopicFilter === m.normTopic ? null : m.normTopic;
        mistakesFilter = 'all';
        renderMistakes();
      });
      listBox.appendChild(row);
    }
    root.appendChild(mBlock);
  }

  const dueBlock = el(`<div class="dash-block">
    <div class="dash-block-title"><span class="icon" data-icon="refresh"></span>Повторение сегодня${due.length ? ` (${due.length})` : ''}</div>
    <div id="mist-due-list"></div>
  </div>`);
  const dueList = dueBlock.querySelector('#mist-due-list');
  if (!due.length) {
    const upcoming = active.filter(m => m.srs && m.srs.dueAt > now).sort((a, b) => a.srs.dueAt - b.srs.dueAt)[0];
    dueList.appendChild(el(`<div class="empty-note">${upcoming ? `Все запланированные повторения выполнены. Следующее — ${new Date(upcoming.srs.dueAt).toLocaleString('ru-RU')}.` : 'Пока нет ошибок к повторению. Они появятся здесь после неверных ответов в заданиях или тестах.'}</div>`));
  } else {
    for (const entry of due) dueList.appendChild(renderReviewCard(entry, true));
  }
  root.appendChild(dueBlock);

  const journalBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Журнал ошибок</div></div>');
  const filters = el('<div class="controls mistake-filters"></div>');
  const tabs = [
    { id: 'active', label: `Активные (${active.length})` },
    { id: 'due', label: `К повторению (${due.length})` },
    { id: 'resolved', label: `Отработанные (${resolved.length})` },
    { id: 'all', label: `Все (${all.length})` }
  ];
  for (const t of tabs) {
    const chip = el(`<button class="topic-chip${mistakesFilter === t.id ? ' active' : ''}">${escapeHtml(t.label)}</button>`);
    chip.addEventListener('click', () => { mistakesFilter = t.id; renderMistakes(); });
    filters.appendChild(chip);
  }
  if (mistakesTopicFilter) {
    const topicEntry = all.find(m => m.normTopic === mistakesTopicFilter);
    const clearChip = el(`<button class="topic-chip active" title="Сбросить фильтр по теме">Тема: ${escapeHtml(topicEntry ? topicEntry.topic : mistakesTopicFilter)} ✕</button>`);
    clearChip.addEventListener('click', () => { mistakesTopicFilter = null; renderMistakes(); });
    filters.appendChild(clearChip);
  }
  journalBlock.appendChild(filters);

  let shown = mistakesFilter === 'due' ? due
    : mistakesFilter === 'resolved' ? resolved
    : mistakesFilter === 'all' ? all
    : active;
  if (mistakesTopicFilter) shown = shown.filter(m => m.normTopic === mistakesTopicFilter);

  if (!shown.length) {
    journalBlock.appendChild(el('<div class="empty-note">Записей по выбранному фильтру нет.</div>'));
  } else {
    for (const entry of shown) journalBlock.appendChild(renderJournalRow(entry));
  }
  root.appendChild(journalBlock);
  hydrateIcons(root);
}

function renderReviewCard(entry, isDue) {
  let startedAt = Date.now();
  const card = el(`<div class="mistake-card" data-id="${entry.id}">
    <div class="mistake-head">
      <div class="mistake-tags">
        <span class="mistake-tag">${escapeHtml(entry.topic)}</span>
        <span class="disc-meta" style="margin:0">${escapeHtml(entry.discName || '')} · ${mistakeKindLabel(entry.kind)} · ошибок: ${entry.errorCount || 1}</span>
      </div>
      <button class="icon-btn mist-del" title="Удалить из журнала ошибок"><span class="icon" data-icon="trash"></span></button>
    </div>
    <div class="task-q">${mdInline(entry.question)}</div>
    ${entry.userAnswer ? `<div class="mistake-prev"><span class="hint" style="margin:0">Ваш прошлый ответ:</span> ${mdInline(entry.userAnswer)}</div>` : ''}
    <div class="mistake-answer-area"></div>
  </div>`);

  card.querySelector('.mist-del').addEventListener('click', () => {
    showConfirmModal('Удалить ошибку?', 'Запись исчезнет из журнала ошибок, статистика мастерства сохранится.', () => {
      removeMistake(entry.id);
      card.remove();
      updateMistakesBadge();
      renderMistakes();
    });
  });

  const area = card.querySelector('.mistake-answer-area');
  const finishReview = (isCorrect, feedbackText, userAnswer) => {
    const timeSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const updated = reviewMistake(entry.id, isCorrect, { userAnswer, feedback: feedbackText || undefined });
    updateTopicMastery({ topic: entry.topic, discId: entry.discId, score: isCorrect ? 1 : 0, attempts: 1, timeSec, difficulty: entry.difficulty });
    updateMistakesBadge();
    const nextText = isCorrect
      ? (updated.resolvedAt ? 'Отлично! Тема закреплена — ошибка переведена в отработанные.' : `Верно! Следующее повторение ${formatSrsInterval(updated.srs.dueAt - Date.now())}.`)
      : `Пока неверно. Правильный ответ: ${entry.correctAnswer}. Следующее повторение через 10 мин.`;
    area.innerHTML = '';
    area.appendChild(el(`<div class="${isCorrect ? 'ok-note' : 'task-fb-bad'}">${mdInline(nextText)}</div>`));
    if (feedbackText) area.appendChild(el(`<div class="disc-meta" style="margin-top:4px">${mdInline(feedbackText)}</div>`));
    if (isDue) setTimeout(() => { if (card.isConnected) card.remove(); }, 4000);
  };

  if (Array.isArray(entry.options) && entry.options.length) {
    for (const opt of entry.options) {
      const btn = el(`<button class="quiz-opt">${mdInline(opt)}</button>`);
      btn.addEventListener('click', () => {
        const ok = opt === entry.correctAnswer;
        area.querySelectorAll('.quiz-opt').forEach((b, bi) => {
          b.disabled = true;
          if (entry.options[bi] === entry.correctAnswer) b.classList.add('correct');
        });
        if (!ok) btn.classList.add('wrong');
        finishReview(ok, ok ? '' : entry.feedback, opt);
      });
      area.appendChild(btn);
    }
  } else {
    const ta = el('<textarea class="task-input" rows="3" placeholder="Дайте правильный ответ своими словами..."></textarea>');
    const row = el('<div class="tasks-done-row"></div>');
    const btn = el('<button class="btn small primary">Проверить ответ</button>');
    const showAnsBtn = el('<button class="btn small">Показать эталон</button>');
    const fb = el('<div class="task-feedback"></div>');
    btn.addEventListener('click', async () => {
      const ans = ta.value.trim();
      if (!ans) return;
      btn.disabled = true;
      btn.textContent = 'Проверяю...';
      try {
        const graded = await gradeTaskAnswer({ question: entry.question, answer: entry.correctAnswer, attempts: 0 }, ans);
        fb.innerHTML = '';
        fb.appendChild(el(`<div class="${graded.accepted ? 'ok-note' : 'task-fb-bad'}">${mdInline(graded.feedback || (graded.accepted ? 'Верно!' : 'Есть ошибки.'))}</div>`));
        if (graded.accepted) {
          finishReview(true, graded.feedback, ans);
        } else {
          const updated = reviewMistake(entry.id, false, { userAnswer: ans, feedback: graded.feedback });
          updateTopicMastery({ topic: entry.topic, discId: entry.discId, score: 0, attempts: graded.attempt, timeSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)), difficulty: entry.difficulty });
          updateMistakesBadge();
          fb.appendChild(el(`<div class="disc-meta" style="margin-top:6px">Правильный ответ: ${mdInline(entry.correctAnswer)} · повторение через 10 мин</div>`));
        }
      } catch (e) {
        showError(fb, e);
      }
      btn.disabled = false;
      btn.textContent = 'Проверить ответ';
    });
    showAnsBtn.addEventListener('click', () => {
      fb.innerHTML = `<div class="disc-meta">Эталонный ответ: ${mdInline(entry.correctAnswer)}</div>`;
    });
    row.appendChild(btn);
    row.appendChild(showAnsBtn);
    area.appendChild(ta);
    area.appendChild(row);
    area.appendChild(fb);
  }
  hydrateIcons(card);
  return card;
}

function renderJournalRow(entry) {
  const now = Date.now();
  const dueNow = !entry.resolvedAt && entry.srs && entry.srs.dueAt <= now;
  const status = entry.resolvedAt
    ? '<span style="color:var(--good)">Отработана</span>'
    : dueNow ? '<span style="color:var(--warn)">Пора повторить</span>'
    : `Повторить ${new Date(entry.srs.dueAt).toLocaleDateString('ru-RU')}`;
  const row = el(`<div class="mistake-card compact">
    <div class="mistake-head">
      <div class="mistake-tags">
        <span class="mistake-tag">${escapeHtml(entry.topic)}</span>
        <span class="disc-meta" style="margin:0">${status} · ошибок: ${entry.errorCount || 1}</span>
      </div>
      <div class="mistake-actions">
        <button class="btn small mist-review-btn">Повторить</button>
        <button class="icon-btn mist-del" title="Удалить запись"><span class="icon" data-icon="trash"></span></button>
      </div>
    </div>
    <div class="task-q">${mdInline(entry.question)}</div>
    <div class="disc-meta" style="margin-top:6px">Ваш ответ: ${mdInline(entry.userAnswer || '—')} · Верно: ${mdInline(entry.correctAnswer)}</div>
    ${entry.feedback ? `<div class="mistake-fb">${mdInline(entry.feedback)}</div>` : ''}
    <div class="mistake-review-slot hidden"></div>
  </div>`);
  row.querySelector('.mist-del').addEventListener('click', () => {
    showConfirmModal('Удалить ошибку?', 'Запись будет удалена из журнала ошибок.', () => { removeMistake(entry.id); renderMistakes(); });
  });
  row.querySelector('.mist-review-btn').addEventListener('click', () => {
    const slot = row.querySelector('.mistake-review-slot');
    slot.classList.toggle('hidden');
    if (!slot.classList.contains('hidden') && !slot.childElementCount) {
      const clone = renderReviewCard(entry, false);
      clone.querySelector('.mist-del').remove();
      slot.appendChild(clone);
    }
  });
  hydrateIcons(row);
  return row;
}
