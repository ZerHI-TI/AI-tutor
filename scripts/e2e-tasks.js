// E2E: реальное окно Electron + мок ИИ внутри рендерера.
// Прогоняет: создание дисциплины → план → поэтапная генерация заданий → подтверждение.
const { app, BrowserWindow } = require('electron');
const path = require('path');

const results = {};
const fail = msg => { console.log('E2E FAIL: ' + msg); app.exit(1); };

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 840, webPreferences: { contextIsolation: true } });
  const js = code => win.webContents.executeJavaScript(code);

  win.webContents.on('console-message', (e, level, message) => {
    if (level >= 3) console.log('[renderer error]', message);
  });

  await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  await new Promise(r => setTimeout(r, 800));

  // 1. Ставим мок fetch внутрь рендерера
  await js(`(() => {
    localStorage.clear();
    let taskCall = 0;
    window.__taskCalls = () => taskCall;
    window.fetch = async (url, opts) => {
      const body = JSON.parse(opts.body);
      const userMsg = body.messages[body.messages.length - 1].content;
      let payload;
      if (userMsg.includes('Составь план')) {
        payload = { summary: 'Мок-стратегия', items: [
          { title: 'Основы Haskell', description: 'синтаксис', days_from_start: 2 },
          { title: 'Функции', description: 'функции высшего порядка', days_from_start: 5 }
        ]};
      } else if (userMsg.includes('практических заданий')) {
        taskCall++;
        payload = { tasks: [
          { question: 'Задание ' + taskCall + '.1: вычислите factorial 5', answer: '120' },
          { question: 'Задание ' + taskCall + '.2: напишите функцию map', answer: 'map f [] = []' }
        ]};
      } else {
        payload = { ok: true };
      }
      const content = JSON.stringify(payload);
      // имитация задержки реального API, чтобы увидеть поэтапное появление
      await new Promise(r => setTimeout(r, 500));
      // ответ без body → приложение само откатится на непотоковый запрос
      return { ok: true, json: async () => ({ choices: [{ message: { content } }] }), text: async () => content };
    };
    return 'mock-installed';
  })()`);

  // 2. Создаём дисциплину через кнопку «+»
  await js(`(() => {
    document.getElementById('add-discipline').click();
    document.querySelector('.modal-overlay input').value = 'Haskell E2E';
    document.querySelector('.modal-ok').click();
  })()`);
  await new Promise(r => setTimeout(r, 300));
  results.disciplineCreated = await js(`document.querySelector('.tree-head .tree-name')?.textContent === 'Haskell E2E'`);
  if (!results.disciplineCreated) return fail('дисциплина не создана');

  // 3. Заполняем и генерируем план
  await js(`(() => {
    document.getElementById('plan-goal').value = 'Выучить Haskell';
    document.getElementById('plan-deadline').value = '2099-12-31';
    document.getElementById('plan-gen').click();
  })()`);
  await new Promise(r => setTimeout(r, 1500));
  results.planStages = await js(`document.querySelectorAll('.stage').length`);
  if (results.planStages !== 2) return fail('этапы плана не появились: ' + results.planStages);

  // 4. Открываем шаг «Задания» первого этапа
  await js(`(() => {
    const steps = document.querySelectorAll('.stage')[0].querySelectorAll('.lesson-step');
    // material обязателен — сначала его (мок вернёт {ok:true} как текст материала)
    steps[0].click();
  })()`);
  await new Promise(r => setTimeout(r, 1200));
  // material сгенерирован → перерисовка через 1.5с; ждём и жмём «Задания»
  await new Promise(r => setTimeout(r, 2000));
  await js(`(() => {
    const steps = document.querySelectorAll('.stage')[0].querySelectorAll('.lesson-step');
    steps[1].click();
  })()`);

  // 5. Следим за появлением заданий порциями
  const snapshots = [];
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 300));
    const n = await js(`document.querySelectorAll('.task-card').length`);
    const last = snapshots[snapshots.length - 1];
    if (last !== n) snapshots.push(n);
    const done = await js(`!!document.querySelector('.tasks-done-row button')`);
    if (done) break;
  }
  results.tasksProgression = snapshots; // ожидаем рост 0→2→4→5
  results.taskCards = await js(`document.querySelectorAll('.task-card').length`);
  results.taskCallsToAI = await js(`window.__taskCalls()`);
  results.doneButtonShown = await js(`!!document.querySelector('.tasks-done-row button')`);

  // 6. Подтверждаем выполнение заданий
  await js(`document.querySelector('.tasks-done-row button')?.click()`);
  await new Promise(r => setTimeout(r, 200));
  // не все ответы приняты ИИ — подтверждаем завершение в модалке
  await js(`document.querySelector('.modal-overlay .modal-yes')?.click()`);
  await new Promise(r => setTimeout(r, 2000));
  results.tasksStepCompleted = await js(`(() => {
    const steps = document.querySelectorAll('.stage')[0].querySelectorAll('.lesson-step');
    return steps[1].classList.contains('completed');
  })()`);
  results.cardsStepUnlocked = await js(`(() => {
    const steps = document.querySelectorAll('.stage')[0].querySelectorAll('.lesson-step');
    return !steps[2].disabled;
  })()`);
  results.journalEntry = await js(`JSON.parse(localStorage.getItem('disciplines'))[0].journal.some(j => j.text.includes('Выполнены задания'))`);
  results.errorsInLog = await js(`JSON.parse(localStorage.getItem('app_logs') || '[]').length`);
  results.lessonsShown = await js(`!!document.querySelector('.stage .stage-lessons .lesson-item')`);
  results.lessonsCount = await js(`(() => { const d = JSON.parse(localStorage.getItem('disciplines'))[0]; return d.plan.items[0].lessons.length; })()`);
  results.lessonKeepsStageCheck = await js(`(() => { const d = JSON.parse(localStorage.getItem('disciplines'))[0]; return !!d.plan.items[0].check; })()`);

  console.log('=== E2E RESULT ===');
  console.log(JSON.stringify(results, null, 2));

  const ok = results.disciplineCreated && results.planStages === 2 &&
    results.taskCards === 5 && results.taskCallsToAI === 3 &&
    results.doneButtonShown && results.tasksStepCompleted &&
    results.cardsStepUnlocked && results.journalEntry && results.lessonsShown && results.lessonsCount === 1 && results.lessonKeepsStageCheck;
  console.log(ok ? 'E2E PASS' : 'E2E FAIL');
  app.exit(ok ? 0 : 1);
});
