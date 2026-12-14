'use strict';
// Харнесс: поднимает renderer/index.html в jsdom и выполняет подключённые скрипты
// в изолированном VM-контексте с моком fetch, в том же порядке, что и Electron.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const EXPORTED = [
  'parseJSON', 'md', 'escapeHtml', 'calcStreak', 'recordActivity', 'todayKey',
  'store', 'settings', 'callAI', 'saveDiscipline', 'getDiscipline', 'addJournal',
  'stepUnlocked', 'lessonSteps', 'renderQuiz', 'renderFlashcards', 'renderTasks',
  'stageUnlockDate', 'isStageLocked', 'renderStage',
  'generatePlan', 'navigate', 'renderDashboard', 'DEFAULT_DISC_SETTINGS',
  'genJSON', 'exportDiscipline', 'icon', 'hydrateIcons',
  'showLoader', 'hideLoader', 'loaderChunk', 'openLessonStep', 'appLog', 'getLogs', 'getRoleConfig', 'ROLES', 'sendToAnki', 'exportCardsForAnki',
  'validatePlanItems', 'validateQuestions', 'validateCards', 'validateTasks',
  'exportBackup', 'importBackup', 'cancelActiveAI', 'notifyError', 'applyAppearance',
  'getAch', 'saveAch', 'unlockAchievement', 'themeLevel', 'addThemeXP', 'removeTotalXP', 'checkOverduePenalties',
  'generateDiscAchievements', 'openDiscTheme', 'checkBonusAchievements', 'onProjectCompleted', 'pickClosestDisc',
  'totalXP', 'rankInfo', 'bumpCounter', 'checkStreakAchievements', 'onStageCompleted',
  'onCourseCompleted', 'getProfile', 'saveProfile', 'renderProfile', 'GENERIC_ACHIEVEMENTS',
  'THEME_LEVEL_XP', 'LEVEL_NAMES',
  'detectStructure', 'splitIntoSections', 'decodeTextFile', 'bookUnderstanding',
  'store_books', 'saveBook', 'getBook', 'deleteBook', 'bookTextStore', 'checkBookDone',
  'renderBooks', 'renderBook', 'BOOK_PASS_RATIO',
  'validateLangEntries', 'store_lang', 'addLangEntry', 'removeLangEntry', 'getLangDict',
  'langEntriesForBook', 'renderConfidenceBadges', 'sendLangToAnki', 'exportLangCardsForAnki', 'langEntryToCard',
  'segmentToChapter', 'mergeAuxChapters', 'buildChaptersFromGroups', 'aiStructureBook',
  'reflowText', 'stripRunningLines', 'looksLikeCode', 'readerPrefs',
  'collapseSpacedLetters', 'textForAI', 'findPageRange', 'matchChapterStartPage',
  'parsePdf', 'extractPageImages', 'closeReaderPdf',
  'notifications',
  'store_mastery', 'store_mistakes', 'computeMastery', 'updateTopicMastery', 'getTopicMastery', 'getAllMastery',
  'recordMistake', 'reviewMistake', 'removeMistake', 'getDueMistakes', 'getMistakesForTopic',
  'getAdaptiveDifficulty', 'buildAdaptivePrompt', 'masteryLevelLabel', 'SRS_INTERVALS_MS', 'SRS_MASTERED_STAGE',
  'renderMistakes', 'gradeTaskAnswer', 'updateMistakesBadge',
];

function createApp(fetchImpl) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
  const bodyHtml = html
    .match(/<body>([\s\S]*?)<\/body>/)[1]
    .replace(/<script[\s\S]*?<\/script>/g, '');

  const dom = new JSDOM(`<!DOCTYPE html><html><body>${bodyHtml}</body></html>`, {
    url: 'https://app.local/'
  });
  const { window } = dom;

  const notifyCalls = [];
  window.notify = {
    calls: notifyCalls,
    setConfig: (cfg) => { notifyCalls.push({ type: 'setConfig', cfg }); return Promise.resolve(); },
    show: (opts) => { notifyCalls.push({ type: 'show', opts }); return Promise.resolve(); },
    cancelAll: () => { notifyCalls.push({ type: 'cancelAll' }); return Promise.resolve(); },
    getPermission: () => { notifyCalls.push({ type: 'getPermission' }); return Promise.resolve('default'); }
  };

  const calls = [];
  const fetchMock = fetchImpl || (async () => { throw new Error('fetch не замокан в этом тесте'); });
  const wrappedFetch = (...args) => { calls.push(args); return fetchMock(...args); };

  const blobs = [];
  class SpyBlob extends window.Blob {
    constructor(parts, opts) { super(parts, opts); blobs.push(this); }
  }

  const sandbox = {
    window,
    document: window.document,
    localStorage: window.localStorage,
    fetch: wrappedFetch,
    console,
    prompt: () => null,
    confirm: () => true,
    alert: () => {},
    // no-op таймеры: отключают отложенные перерисовки, чтобы тесты были детерминированными
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: SpyBlob,
    Date, JSON, Math, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Promise,
    TextDecoder, TextEncoder, AbortController
  };
  sandbox.module = { exports: {} };
  sandbox.globalThis = sandbox;

  const rendererDir = path.join(__dirname, '..', 'renderer');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)]
    .map(match => match[1])
    .filter(src => !src.startsWith('../node_modules/'));
  if (scripts.at(-1) !== 'app.js') throw new Error('Не найдены скрипты рендерера в index.html');
  const context = vm.createContext(sandbox);
  for (const script of scripts) {
    const src = fs.readFileSync(path.join(rendererDir, script), 'utf8');
    vm.runInContext(src, context, { filename: script });
  }
  vm.runInContext(`;module.exports = { ${EXPORTED.join(', ')} };`, context, { filename: 'test-exports.js' });

  return { app: sandbox.module.exports, window, document: window.document, calls, dom, blobs, sandbox };
}

// Мок успешного ответа OpenAI-совместимого API
function aiResponse(payload) {
  const content = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content } }] }),
    text: async () => content
  });
}

function aiError(status, body) {
  return async () => ({
    ok: false,
    status,
    json: async () => ({}),
    text: async () => body || 'error'
  });
}

// Готовая дисциплина с планом из n этапов
function makeDiscipline(app, n = 3) {
  const d = {
    id: 'd_test',
    name: 'Тестовая дисциплина',
    createdAt: Date.now(),
    settings: { ...app.DEFAULT_DISC_SETTINGS },
    plan: {
      goal: 'Выучить тестирование',
      deadline: '2099-01-01',
      hoursPerDay: '1',
      createdAt: Date.now(),
      summary: '',
      items: Array.from({ length: n }, (_, i) => ({
        id: 'item_' + i,
        title: 'Тема ' + (i + 1),
        description: 'Описание ' + (i + 1),
        dueDate: Date.now() + (i + 1) * 86400000,
        status: 'pending',
        attempts: 0,
        score: null,
        completedAt: null,
        lesson: { material: false, tasks: false, cards: false },
        materialText: null
      }))
    },
    exam: null,
    chat: [],
    journal: []
  };
  app.saveDiscipline(d);
  return d;
}

module.exports = { createApp, aiResponse, aiError, makeDiscipline };
