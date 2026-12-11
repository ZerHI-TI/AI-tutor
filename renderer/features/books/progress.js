'use strict';

/* ---------- Логика разбора ---------- */
function bookUnderstanding(book) {
  const parts = [];
  for (const ch of book.chapters) {
    if (ch.quiz && ch.quiz.best != null) parts.push(ch.quiz.best);
    for (const s of (ch.sections || [])) if (s.quiz && s.quiz.best != null) parts.push(s.quiz.best);
  }
  if (book.finalExam && book.finalExam.best != null) parts.push(book.finalExam.best);
  if (!parts.length) return null;
  return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
}

function checkBookDone(book) {
  if (book.doneAt) return;
  const allCh = book.chapters.every(c => c.status === 'done');
  if (allCh && book.finalExam && book.finalExam.passed) {
    book.doneAt = Date.now();
    saveBook(book);
    unlockAchievement('book_done');
    bumpCounter('booksDone');
  }
}

async function genBookQuiz(book, scopeTitle, text, count) {
  const data = await genJSON(
    'Ты — строгий экзаменатор по прочитанной книге. Отвечай ТОЛЬКО валидным JSON: {"questions":[{"q":"вопрос","options":["а","б","в","г"],"correct":0,"explanation":"..."}]}. correct — индекс правильного варианта. Пиши на русском.',
    `Составь тест из ${count} вопросов по фрагменту книги «${book.title}» (${scopeTitle}). Вопросы — строго по содержанию фрагмента, проверяют понимание прочитанного, а не общие знания или угадывание.\n\nТекст фрагмента:\n${truncateText(textForAI(text), 12000)}`,
    'quiz'
  );
  const questions = validateQuestions(data);
  if (!questions.length) throw new Error('Модель вернула тест без корректных вопросов. Попробуйте ещё раз.');
  return questions;
}
