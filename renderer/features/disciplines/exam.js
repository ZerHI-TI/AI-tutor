'use strict';

/* ---------- Вкладка «Итоговый экзамен» ---------- */
function renderExamTab(root, d) {
  root.appendChild(el('<p class="hint">Итоговый экзамен покрывает все темы плана. После сдачи вы получите сертификат.</p>'));

  if (!d.plan) {
    root.appendChild(el(`<div class="exam-locked"><span class="icon" data-icon="lock"></span><div>Сначала создайте план обучения</div></div>`));
    hydrateIcons(root);
    return;
  }
  const allDone = d.plan.items.every(i => i.status === 'done');

  if (d.exam && d.exam.passed) {
    renderCertificate(root, d);
    return;
  }

  if (!allDone) {
    const left = d.plan.items.filter(i => i.status !== 'done').length;
    root.appendChild(el(`<div class="exam-locked"><span class="icon" data-icon="lock"></span><div>Экзамен откроется, когда будут закрыты все этапы плана.<br>Осталось: <strong>${left}</strong></div></div>`));
    hydrateIcons(root);
    return;
  }

  const s = d.settings;
  const btn = el(`<button class="btn primary"><span class="icon" data-icon="award"></span>Начать итоговый экзамен</button>`);
  root.appendChild(btn);
  const area = el('<div style="margin-top:18px"></div>');
  root.appendChild(area);

  btn.addEventListener('click', async () => {
    btn.remove();
    showLoader('Составляю экзаменационные вопросы...');
    try {
      const topics = d.plan.items.map(i => i.title).join('; ');
      const weakTopics = getAllMastery(d.id).filter(m => m.totalChecks > 0 && m.score < 75).slice(0, 4);
      const weakNote = weakTopics.length
        ? `\n\nСлабые темы ученика по статистике практики (мастерство < 75): ${weakTopics.map(m => `«${m.topic}» (${m.score}/100)`).join(', ')}. Дай этим темам чуть больше внимания в вопросах, проверяя типичные ошибки.` +
          weakTopics.map(m => buildAdaptivePrompt(m.topic, d.id)).join('')
        : '';
      const qCount = Math.max(8, s.testQuestions * 2);
      const data = await genJSON(
        'Ты — строгий экзаменатор. Отвечай ТОЛЬКО валидным JSON: {"questions":[{"q":"вопрос","options":["а","б","в","г"],"correct":0,"explanation":"..."}]}. correct — индекс правильного варианта. Пиши на русском.',
        `Составь итоговый экзамен из ${qCount} вопросов по дисциплине «${d.name}» (цель: ${d.plan.goal}). Темы: ${topics}. Вопросы — по всем темам равномерно, проверяют реальное понимание.` + weakNote,
        'quiz'
      );
      const questions = validateQuestions(data);
      if (!questions.length) throw new Error('Модель вернула экзамен без корректных вопросов. Попробуйте ещё раз.');
      renderQuiz(area, questions, (correct, total) => {
        const pct = Math.round(correct / total * 100);
        const passed = pct >= s.passRatio;
        d.exam = { score: correct, total, pct, passed, date: Date.now() };
        saveDiscipline(d);
        if (passed) onCourseCompleted(d);
        if (typeof achEvent === 'function') achEvent('exam_passed', { pct, discId: d.id });
        addJournal(d, passed
          ? `Сдан итоговый экзамен по «<strong>${escapeHtml(d.name)}</strong>»: ${pct}%`
          : `Экзамен не сдан: ${pct}% (нужно ${s.passRatio}%)`, passed ? 'pass' : 'fail');
        updateMistakesBadge();
        setTimeout(() => renderDiscipline(), 1500);
      }, { topic: d.name, discId: d.id, discName: d.name, source: 'exam' });
    } catch (e) { showError(area, e); }
    hideLoader();
  });
}

function renderCertificate(root, d) {
  const cert = el(`<div class="certificate">
    <span class="icon" data-icon="award"></span>
    <div class="cert-title">Сертификат о прохождении</div>
    <div class="cert-goal">${escapeHtml(d.plan.goal)}</div>
    <div class="disc-meta">Дисциплина: ${escapeHtml(d.name)}</div>
    <div class="cert-score">${d.exam.pct}%</div>
    <div class="cert-date">Выдан ${fmtDate(d.exam.date)} · верных ответов: ${d.exam.score} из ${d.exam.total}</div>
  </div>`);
  root.appendChild(cert);
  const row = el('<div class="controls"></div>');
  const printBtn = el('<button class="btn"><span class="icon" data-icon="printer"></span>Печать / сохранить в PDF</button>');
  printBtn.addEventListener('click', () => window.print());
  const retakeBtn = el('<button class="btn danger small"><span class="icon" data-icon="refresh"></span>Пересдать</button>');
  retakeBtn.addEventListener('click', () => {
    showConfirmModal('Пересдать экзамен?', 'Текущий результат будет сброшен.', () => {
      d.exam = null;
      saveDiscipline(d);
      renderDiscipline();
    });
  });
  row.appendChild(printBtn);
  row.appendChild(retakeBtn);
  root.appendChild(row);
}

/* Комбо-поле: выпадающий список пресетов + «своё значение» с ограничениями min/max */
function comboNumberField(anchor, { presets, value, min, max, label }) {
  const own = !presets.includes(value);
  anchor.appendChild(el(`<span class="combo-field">
    <select>
      ${presets.map(n => `<option value="${n}" ${n === value ? 'selected' : ''}>${n}</option>`).join('')}
      <option value="__own"${own ? ' selected' : ''}>Своё…</option>
    </select>
    <span class="combo-own${own ? '' : ' hidden'}">
      <input type="number" min="${min}" max="${max}" value="${own ? value : ''}" placeholder="${min}–${max}">
    </span>
    <span class="combo-limits">${label}: от ${min} до ${max}</span>
  </span>`));
  const sel = anchor.querySelector('select');
  const ownBox = anchor.querySelector('.combo-own');
  const input = anchor.querySelector('input');
  sel.addEventListener('change', () => ownBox.classList.toggle('hidden', sel.value !== '__own'));
  return () => {
    if (sel.value !== '__own') return Math.min(max, Math.max(min, +sel.value));
    let v = Math.round(+input.value);
    if (!Number.isFinite(v)) v = min;
    v = Math.min(max, Math.max(min, v));
    input.value = v;
    return v;
  };
}
