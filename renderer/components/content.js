'use strict';

/* ================= Общие рендереры контента ================= */
function renderQuiz(container, questions, onFinish) {
  let answered = 0, correctCount = 0;
  questions.forEach((q, qi) => {
    const box = el(`<div class="quiz-q"><div class="q-text">${qi + 1}. ${escapeHtml(q.q)}</div></div>`);
    q.options.forEach((opt, oi) => {
      const btn = el(`<button class="quiz-opt">${escapeHtml(opt)}</button>`);
      btn.addEventListener('click', () => {
        box.querySelectorAll('.quiz-opt').forEach((b, bi) => {
          b.disabled = true;
          if (bi === q.correct) b.classList.add('correct');
        });
        if (oi === q.correct) correctCount++;
        else btn.classList.add('wrong');
        if (q.explanation) box.appendChild(el(`<div class="quiz-expl">${escapeHtml(q.explanation)}</div>`));
        answered++;
        if (answered === questions.length) showResult();
      });
      box.appendChild(btn);
    });
    container.appendChild(box);
  });
  function showResult() {
    const pct = Math.round(correctCount / questions.length * 100);
    const div = el(`<div class="quiz-result"><div class="score">${correctCount} / ${questions.length}</div><p>${pct}%</p></div>`);
    container.prepend(div);
    if (onFinish) onFinish(correctCount, questions.length);
  }
}

function renderFlashcards(container, cards, onFlip) {
  const grid = el('<div class="cards-grid"></div>');
  cards.forEach((c, idx) => {
    const card = el(`<div class="flashcard">
      <div class="flashcard-inner">
        <div class="flash-face flash-front">${escapeHtml(c.front)}</div>
        <div class="flash-face flash-back">${escapeHtml(c.back)}</div>
      </div>
    </div>`);
    card.addEventListener('click', () => {
      card.classList.toggle('flipped');
      if (card.classList.contains('flipped') && onFlip) onFlip(idx);
    });
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

function renderTasks(container, tasks, offset = 0, ctx = null) {
  tasks.forEach((t, i) => {
    const baseXP = Math.max(1, Math.round(+(t.xp)) || 1);
    const card = el(`<div class="task-card">
      <div class="task-num">Задание ${offset + i + 1} · до ${baseXP} XP<span class="task-status"></span></div>
      <div class="task-q">${escapeHtml(t.question)}</div>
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
      const btn = el('<button class="btn small primary task-submit">Отправить на проверку</button>');
      const fb = el('<div class="task-feedback"></div>');
      const renderFeedback = () => {
        fb.innerHTML = '';
        if (!t.feedback) return;
        fb.appendChild(el(`<div class="${t.accepted ? 'ok-note' : 'task-fb-bad'}">${t.accepted ? 'Ответ принят. ' : ''}${escapeHtml(t.feedback)}</div>`));
      };
      renderFeedback();
      btn.addEventListener('click', async () => {
        const ans = ta.value.trim();
        if (!ans) return;
        btn.disabled = true;
        btn.textContent = 'Проверяю...';
        fb.innerHTML = '';
        try {
          t.attempts = (t.attempts || 0) + 1;
          const res = await genJSON(
            'Ты — проверяющий преподаватель. Оцени ответ ученика по эталонному решению: принимай, если ответ верен по сути (допускай иные формулировки, порядок и способы решения), отклоняй при содержательных ошибках или неполном ответе. Отвечай ТОЛЬКО валидным JSON: {"accepted":true,"score":1,"feedback":"..."} — поле score: 1 (ответ полностью верен), 0.75 (верен, но есть незначительные неточности или неполнота), 0.5 (по сути верен, но заметные недочёты). В feedback кратко: что верно, что не так и что исправить. Пиши на русском.',
            `Задание: ${t.question}\nЭталонное решение: ${t.answer}\nОтвет ученика: ${ans}\nЭто попытка №${t.attempts}.`,
            'tasks'
          );
          t.userAnswer = ans;
          t.accepted = !!res.accepted;
          // точность ответа: строго 50% / 75% / 100%
          const raw = +res.score;
          t.score = !t.accepted ? 0 : (raw >= 0.875 ? 1 : raw >= 0.625 ? 0.75 : 0.5);
          t.feedback = String(res.feedback || '');
          if (t.accepted && t.earnedXP == null) {
            // XP = база за сложность × точность ответа × доля за попытку (1-я = 100%, 2-я = 50%, 3-я = 33%...)
            t.earnedXP = Math.max(1, Math.round(baseXP * t.score / t.attempts));
            if (!t._counted) { t._counted = true; bumpCounter('tasksAccepted'); }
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
          showConfirmModal('Удалить задание?', 'Задание исчезнет из списка, но начисленный за него опыт и прогресс сохранятся.', () => ctx.onDelete(t));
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
