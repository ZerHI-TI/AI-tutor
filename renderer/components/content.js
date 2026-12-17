'use strict';

/* ================= Общие рендереры контента ================= */
function renderQuiz(container, questions, onFinish, opts = null) {
  let answered = 0, correctCount = 0, qStart = Date.now();
  questions.forEach((q, qi) => {
    const box = el(`<div class="quiz-q"><div class="q-text">${qi + 1}. ${mdInline(q.q)}</div></div>`);
    q.options.forEach((opt, oi) => {
      const btn = el(`<button class="quiz-opt">${mdInline(opt)}</button>`);
      btn.addEventListener('click', () => {
        const timeSec = Math.max(1, Math.round((Date.now() - qStart) / 1000));
        qStart = Date.now();
        const isCorrect = oi === q.correct;
        box.querySelectorAll('.quiz-opt').forEach((b, bi) => {
          b.disabled = true;
          if (bi === q.correct) b.classList.add('correct');
        });
        if (isCorrect) correctCount++;
        else btn.classList.add('wrong');
        if (q.explanation) box.appendChild(el(`<div class="quiz-expl">${mdInline(q.explanation)}</div>`));
        if (opts && opts.topic) {
          updateTopicMastery({ topic: opts.topic, discId: opts.discId, score: isCorrect ? 1 : 0, attempts: 1, timeSec, difficulty: opts.difficulty || 7 });
          if (!isCorrect) {
            recordMistake({
              topic: opts.topic, discId: opts.discId, discName: opts.discName,
              kind: opts.source || 'quiz', question: q.q, options: q.options,
              correctAnswer: q.options[q.correct], userAnswer: opt, feedback: q.explanation || ''
            });
          }
        }
        answered++;
        if (answered === questions.length) showResult();
      });
      box.appendChild(btn);
    });
    container.appendChild(box);
  });
  function showResult() {
    const pct = Math.round(correctCount / questions.length * 100);
    const wrongCount = questions.length - correctCount;
    const extra = wrongCount && opts && opts.topic ? `<div class="disc-meta" style="margin-top:8px">Ошибки (${wrongCount}) сохранены в журнал — повторение через 10 мин</div>` : '';
    const div = el(`<div class="quiz-result"><div class="score">${correctCount} / ${questions.length}</div><p>${pct}%</p>${extra}</div>`);
    container.prepend(div);
    if (onFinish) onFinish(correctCount, questions.length, { wrongCount });
  }
}

function renderFlashcards(container, cards, onFlip, opts = null) {
  const grid = el('<div class="cards-grid"></div>');
  cards.forEach((c, idx) => {
    const card = el(`<div class="flashcard">
      <div class="flashcard-inner">
        <div class="flash-face flash-front">${mdInline(c.front)}</div>
        <div class="flash-face flash-back">${mdInline(c.back)}</div>
      </div>
    </div>`);
    if (opts && typeof opts.onDelete === 'function') {
      const del = el('<button class="btn small danger flashcard-del" title="Удалить карточку"><span class="icon" data-icon="trash"></span></button>');
      del.addEventListener('click', e => {
        e.stopPropagation();
        opts.onDelete(idx, c);
      });
      card.appendChild(del);
    }
    card.addEventListener('click', () => {
      card.classList.toggle('flipped');
      if (card.classList.contains('flipped') && onFlip) onFlip(idx);
    });
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

async function gradeTaskAnswer(task, ans) {
  const attempt = (task.attempts || 0) + 1;
  const res = await genJSON(
    'Ты — проверяющий преподаватель. Оцени ответ ученика по эталонному решению: принимай, если ответ верен по сути (допускай иные формулировки, порядок и способы решения), отклоняй при содержательных ошибках или неполном ответе. Отвечай ТОЛЬКО валидным JSON: {"accepted":true,"score":1,"feedback":"..."} — поле score: 1 (ответ полностью верен), 0.75 (верен, но есть незначительные неточности или неполнота), 0.5 (по сути верен, но заметные недочёты). В feedback кратко: что верно, что не так и что исправить. Пиши на русском.',
    `Задание: ${task.question}\nЭталонное решение: ${task.answer}\nОтвет ученика: ${ans}\nЭто попытка №${attempt}.`,
    'tasks'
  );
  const raw = +res.score;
  return {
    accepted: !!res.accepted,
    score: !res.accepted ? 0 : (raw >= 0.875 ? 1 : raw >= 0.625 ? 0.75 : 0.5),
    feedback: String(res.feedback || ''),
    attempt
  };
}

function renderTasks(container, tasks, offset = 0, ctx = null) {
  tasks.forEach((t, i) => {
    const baseXP = Math.max(1, Math.round(+(t.xp)) || 1);
    let shownAt = Date.now(), focusedAt = null;
    const card = el(`<div class="task-card">
      <div class="task-num">Задание ${offset + i + 1} · до ${baseXP} XP<span class="task-status"></span></div>
      <div class="task-q">${mdInline(t.question)}</div>
    </div>`);
    const status = card.querySelector('.task-status');
    const renderStatus = () => {
      status.textContent = t.accepted ? ` · принято ИИ · +${t.earnedXP != null ? t.earnedXP : baseXP} XP` : (t.attempts ? ` · попытка ${t.attempts + 1}` : '');
      status.className = 'task-status' + (t.accepted ? ' ok' : '');
    };
    renderStatus();
    if (ctx) {
      const ta = el('<textarea class="task-input" rows="3" placeholder="Ваш ответ..."></textarea>');
      ta.value = t.userAnswer || '';
      ta.addEventListener('focus', () => { if (!focusedAt) focusedAt = Date.now(); }, { once: true });
      const btn = el('<button class="btn small primary task-submit">Отправить на проверку</button>');
      const fb = el('<div class="task-feedback"></div>');
      const renderFeedback = () => {
        fb.innerHTML = '';
        if (!t.feedback) return;
        const srsNote = !t.accepted && ctx.topic ? '<div class="disc-meta" style="margin-top:4px">Ошибка записана в журнал — авто-повторение через 10 мин</div>' : '';
        fb.appendChild(el(`<div class="${t.accepted ? 'ok-note' : 'task-fb-bad'}">${t.accepted ? 'Ответ принят. ' : ''}${mdInline(t.feedback)}</div>`));
        if (srsNote) fb.appendChild(el(`<div>${srsNote}</div>`));
      };
      renderFeedback();
      btn.addEventListener('click', async () => {
        const ans = ta.value.trim();
        if (!ans) return;
        btn.disabled = true;
        btn.textContent = 'Проверяю...';
        fb.innerHTML = '';
        try {
          const timeSec = Math.max(1, Math.round((Date.now() - (focusedAt || shownAt)) / 1000));
          focusedAt = null;
          shownAt = Date.now();
          const graded = await gradeTaskAnswer(t, ans);
          const wasAccepted = !!t.accepted;
          t.attempts = graded.attempt;
          t.userAnswer = ans;
          t.accepted = graded.accepted;
          t.score = graded.score;
          t.feedback = graded.feedback;
          if (t.accepted && t.earnedXP == null) {
            // XP = база за сложность × точность ответа × доля за попытку (1-я = 100%, 2-я = 50%, 3-я = 33%...)
            t.earnedXP = Math.max(1, Math.round(baseXP * t.score / t.attempts));
            if (!t._counted) { t._counted = true; bumpCounter('tasksAccepted'); }
          }
          if (!wasAccepted && t.accepted && typeof ctx.onAccepted === 'function') {
            try { ctx.onAccepted(t); } catch { /* квесты не должны ломать проверку ответа */ }
          }
          if (ctx.topic) {
            updateTopicMastery({ topic: ctx.topic, discId: ctx.discId, score: t.accepted ? t.score : 0, attempts: t.attempts, timeSec, difficulty: t.xp || null, sourceId: t.id });
            if (!t.accepted) {
              const mis = recordMistake({
                topic: ctx.topic, discId: ctx.discId, discName: ctx.discName,
                kind: ctx.source || 'task', question: t.question, correctAnswer: t.answer,
                userAnswer: ans, feedback: t.feedback, difficulty: t.xp || null
              });
              t._mistakeId = mis ? mis.id : null;
            } else if (t._mistakeId) {
              reviewMistake(t._mistakeId, true, { userAnswer: ans });
              t._mistakeId = null;
            }
          }
          ctx.onChange();
          renderStatus();
          renderFeedback();
        } catch (e) {
          showError(fb, e);
        }
        btn.disabled = false;
        btn.textContent = 'Отправить на проверку';
      });
      const row = el('<div class="task-answer-row"></div>');
      row.appendChild(btn);
      if (ctx.onDelete) {
        const del = el('<button class="btn small danger" title="Удалить задание — начисленный за него опыт сохранится"><span class="icon" data-icon="trash"></span></button>');
        del.addEventListener('click', () => {
          showConfirmModal('Удалить задание?', 'Задание исчезнет из списка. Мастерство по теме будет пересчитано без учёта этого задания.', () => {
            if (t.id) removeTopicMasterySource(t.id);
            ctx.onDelete(t);
          });
        });
        row.appendChild(del);
      }
      card.appendChild(ta);
      card.appendChild(row);
      card.appendChild(fb);
    }
    container.appendChild(card);
  });
}