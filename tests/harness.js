'use strict';
// Харнесс: поднимает renderer/index.html в jsdom и выполняет подключённые скрипты
// в изолированном VM-контексте с моком fetch, в том же порядке, что и Electron.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const EXPORTED = [
  'parseJSON', 'md', 'mdInline', 'escapeHtml', 'calcStreak', 'recordActivity', 'todayKey',
  'store', 'settings', 'callAI', 'saveDiscipline', 'getDiscipline', 'addJournal',
  'normalizeDiscipline', 'normalizeStage', 'normalizeLesson', 'normalizeCheck', 'normalizeFreeze', 'migrateAppData',
  'stageProgress', 'isLessonComplete', 'allLessonsComplete', 'activeLessonOf', 'setActiveLesson', 'completeLessonIfReady',
  'isLessonUnlocked', 'lessonIndexInStage', 'lessonProgressLabel', 'renderLessonList',
  'completeStageIfReady', 'deleteLesson', 'regenerateLessonFields', 'updateStageCompletion',
  'renderLessonTabs', 'regenerateStageLessons', 'isStageRegenerating', 'validateStageLessonBreakdown',
  'chatStageSelect', 'chatLessonSelect', 'togglePopupMenu', 'closePopupMenu',
  'normalizeChatMessage', 'normalizeChatData', 'chatScopeKey', 'chatScopeString', 'getChatScope', 'saveChatScope',
  'migrateDisciplineChats', 'exportChatScopes', 'replaceAllChatScopes', 'normalizeImportedChatKey',
  'chatMemoryForScope', 'appendChatMessage', 'saveChatDraft', 'buildTutorContext', 'listChatKeys',
  'getChatUiScope', 'setChatUiScope', 'openGeneralChat', 'openStageChat', 'openLessonChat', 'chatTakeScopesForDisc', 'chatRestoreScopes',
  'isDisciplineFrozen', 'effectiveCourseNow', 'freezeDiscipline', 'unfreezeDiscipline', 'freezeLocalDayDiff',
  'shiftTimestampLocalDays', 'freezeDiscipline', 'toggleCourseFreeze', 'renderFreezeControl',
  'normalizeTaskText', 'taskTextKey', 'filterUniqueTasks', 'generateUniqueTasks',
  'shuffleFisherYates', 'createQuizAttempt', 'prepareQuizAttempt', 'finishQuizAttempt', 'resetQuizAttempt', 'quizAttemptValid',
  'stepUnlocked', 'lessonSteps', 'renderQuiz', 'renderFlashcards', 'renderTasks',
  'stageUnlockDate', 'isStageLocked', 'renderStage',
  'generatePlan', 'navigate', 'renderDashboard', 'DEFAULT_DISC_SETTINGS',
  'genJSON', 'exportDiscipline', 'icon', 'hydrateIcons',
  'showLoader', 'hideLoader', 'loaderChunk', 'openLessonStep', 'appLog', 'getLogs', 'getRoleConfig', 'ROLES', 'sendToAnki', 'exportCardsForAnki',
  'validatePlanItems', 'validateQuestions', 'validateCards', 'validateTasks',
  'exportBackup', 'importBackup', 'buildSyncDocument', 'applySyncDocument', 'exportSyncForVSCode', 'importSyncFromVSCode',
  'cancelActiveAI', 'notifyError', 'applyAppearance',
  'getAch', 'saveAch', 'unlockAchievement', 'themeLevel', 'addThemeXP', 'removeTotalXP', 'checkOverduePenalties',
  'checkReturnedAchievement', 'achXP',
  'questEvent', 'getQuests', 'saveQuests', 'importQuests', 'questDayKey', 'questWeekKey', 'questRoll', 'seededShuffle',
  'renderQuestsCard', 'QUESTS_KEY', 'QUEST_POOL_DAILY', 'QUEST_POOL_WEEKLY',
  'getPeriodSummary', 'compareWithPast', 'pastYouPeriod', 'getPastYouRange', 'setPastYouRange', 'renderPastYouCard',
  'getAchievementCollection', 'achEvent', 'addQuestXP', 'requestDashboardFocus',
  'generateDiscAchievements', 'openDiscTheme', 'checkBonusAchievements', 'onProjectCompleted', 'pickClosestDisc',
  'totalXP', 'rankInfo', 'bumpCounter', 'checkStreakAchievements', 'onStageCompleted',
  'onCourseCompleted', 'getProfile', 'saveProfile', 'renderProfile', 'GENERIC_ACHIEVEMENTS',
  'THEME_LEVEL_XP', 'LEVEL_NAMES', 'pluralize',
  'DISCIPLINE_RANKS', 'achProgress', 'achCounterProgress', 'achAlmostDone', 'disciplineRankProgress',
  'achBarHTML', 'ACH_COUNTER_UNITS', 'ACH_ALMOST_DONE_MIN_RATIO',
  'detectStructure', 'splitIntoSections', 'decodeTextFile', 'bookUnderstanding',
  'store_books', 'saveBook', 'getBook', 'deleteBook', 'bookTextStore', 'checkBookDone', 'cleanBookTitle',
  'renderBooks', 'renderBook', 'BOOK_PASS_RATIO',
  'validateLangEntries', 'store_lang', 'addLangEntry', 'removeLangEntry', 'getLangDict',
  'langEntriesForBook', 'renderConfidenceBadges', 'sendLangToAnki', 'exportLangCardsForAnki', 'langEntryToCard',
  'segmentToChapter', 'mergeAuxChapters', 'buildChaptersFromGroups', 'aiStructureBook',
  'reflowText', 'stripRunningLines', 'looksLikeCode', 'readerPrefs',
  'collapseSpacedLetters', 'textForAI', 'findPageRange', 'matchChapterStartPage',
  'parsePdf', 'extractPageImages', 'closeReaderPdf',
  'notifications',
  'store_mastery', 'store_mistakes', 'computeMastery', 'updateTopicMastery', 'getTopicMastery', 'getAllMastery',
  'recordMistake', 'reviewMistake', 'removeMistake', 'removeTopicMastery', 'getDueMistakes', 'getMistakesForTopic',
  'getAdaptiveDifficulty', 'buildAdaptivePrompt', 'masteryLevelLabel', 'SRS_INTERVALS_MS', 'SRS_MASTERED_STAGE',
  'renderMistakes', 'gradeTaskAnswer', 'updateMistakesBadge',
  'safeSet', 'removeDisciplineMastery', 'removeDisciplineMistakes', 'removeTopicMasterySource', 'removeTopicMistakes',
  'getDailyLog', 'saveDailyLog', 'sanitizeDailyLog', 'recordDailyCount', 'getDailyCount', 'getReviewsToday', 'getCardsToday',
  'getEveningSummaryDate', 'markEveningSummaryShown',
  'getDashboardDayStats', 'buildNowActions', 'getEveningSummary', 'winsToastOnProgress', 'renderNowCard', 'renderWinsCard',
  'openEveningSummary', 'maybeAutoShowEveningSummary', 'dashShortText', 'DASH_WIN_METRICS',
  'requestStageOpen', 'consumePendingStageOpen', 'fireConfetti',
  'removePracticeTask', 'store_practice', 'renderExamTab', 'renderChatTab', 'renderDiscSettingsTab',
  'comboNumberField', 'renderCertificate', 'renderDiscipline', 'loadNotifConfig',
  'openCommandPalette', 'closeCommandPalette', 'toggleCommandPalette',
  'buildCommands', 'filterCommands', 'renderCommandPalette',
  'ACTIONS', 'getBindings', 'getBinding', 'setBinding', 'resetBinding', 'resetBindings',
  'getHotkeyOverrides', 'validateHotkeyCombo', 'matchEvent', 'comboFromEvent', 'comboLabel',
  'parseCombo', 'normalizeCombo', 'getHotkeyHelp', 'navigateBack', 'navigateForward',
  'toggleSidebar', 'setSidebarCollapsed', 'getActiveChat', 'sendActiveChat', 'focusActiveChat',
  'hotkeyIsMac', 'openHotkeyHelp', 'closeHotkeyHelp', 'renderHotkeySettings',
  'openHotkeyRecorder', 'applyHotkeyTitles', 'hotkeyEscape',
  'activityDayValue', 'recordFocusActivity',
  'navPushLayer', 'navPopLayer', 'navLayerIsOpen', 'closeTopNavLayer', 'showConfirmModal', 'showInputModal',
  'setPomodoroStreak', 'renderActivityHeatmap',
  'POMODORO_MODES', 'POMODORO_DEFAULTS', 'POMODORO_LIMITS', 'getPomodoroSettings', 'savePomodoroSettings',
  'resetPomodoroSettings', 'pomodoroPlannedSec', 'pomodoroNow', 'pomodoroDateKey', 'pomodoroSessionDateKey',
  'pomodoroMergeCtx', 'pomodoroCurrentContext', 'pomodoroGetState', 'pomodoroSubscribe', 'pomodoroSetContext',
  'pomodoroRestore', 'pomodoroTakeRestoreNotice', 'pomodoroStart', 'pomodoroPause', 'pomodoroResume',
  'pomodoroToggle', 'pomodoroReset', 'pomodoroSkip', 'pomodoroStop', 'pomodoroTick', 'pomodoroNextMode',
  'pomodoroFinish', 'pomodoroEnsureTicker', 'pomodoroSessionId', 'pomodoroNormalizeSession',
  'pomodoroPruneSessions', 'pomodoroSanitizeSessions', 'getPomodoroSessions', 'pomodoroBuildSession',
  'pomodoroLogSession', 'pomodoroFocusStreak', 'pomodoroShiftDateKey', 'pomodoroRegisterAchievements',
  'getFocusStats', 'getFocusToday', 'pomodoroEnsureAudio', 'pomodoroPlaySound', 'pomodoroToast',
  'pomodoroNotify', 'applyPomodoroImport',
  'POMODORO_STREAK_KEY', 'POMODORO_STREAK_FREEZES_CAP', 'pomodoroStreakDefaults', 'pomodoroValidDayKey', 'pomodoroDayDiff',
  'pomodoroSanitizeStreakState', 'getPomodoroStreak', 'savePomodoroStreak', 'pomodoroActiveDays', 'getFreezesState',
  'applyPendingFreezes', 'pomodoroStreakCurrent', 'recomputeStreak', 'getStreakState', 'pomodoroTrackStreak',
  'pomodoroFormatTime', 'renderPomodoroWidget', 'updatePomodoroWidget', 'openPomodoroOverlay',
  'closePomodoroOverlay', 'togglePomodoroFocus', 'updatePomodoroOverlay', 'pomodoroUpdateTitle',
  'renderPomodoroSettings', 'renderPomodoroCard', 'pomodoroInitUI',
  'pomodoroStreakText', 'updatePomodoroStreakTooltip', 'renderPomodoroFreezes', 'pomodoroMaybeReturnToast',
  'calendarToday', 'dayKey', 'parseDayKey', 'addDays', 'addWorkDays', 'workdayCount', 'calendarDayCount',
  'isWorkday', 'nextWorkday', 'getWeekStart', 'getWeekDays', 'getMonthGrid',
  'DEFAULT_CALENDAR_SETTINGS', 'getCalendarSettings', 'setCalendarSettings',
  'stageDueKey', 'stageUnlockKey', 'stageStarted', 'dayStartTs', 'dayEndTs',
  'collectStageEntries', 'getStagesForDay', 'getUndatedStages', 'getWeekLoad', 'getMonthLoad', 'countOverdueStages',
  'computeXpPenalty', 'getOverduePenalties', 'markOverdueRecovered', 'markComebackBonus',
  'planStageMove', 'setStageDueDate', 'recomputeUnlockChain', 'applyStageChanges',
  'undoLastCalendarChange', 'calendarUndoDepth', 'autoDistributePlan', 'applyAutoDistribute',
  'checkCalendarAchievements',
  'renderCalendar', 'renderWeekGrid', 'renderMonthGrid', 'renderDayCell', 'calendarChip',
  'openStageDateEditor', 'openAutoDistributeModal', 'renderCalendarSettings',
  'updateCalendarBadge', 'calendarToast', 'calendarShiftPeriod', 'calendarGoToday', 'refreshCalendarRelated',
  'calendarWeekTitle', 'calendarMonthTitle', 'renderWeekCard',
  'Undo', 'showToast', 'deleteBookSoft',
  'USAGE_LOG_KEY', 'USAGE_BUDGET_KEY', 'USAGE_PRICES_KEY', 'USAGE_LOG_LIMIT', 'USAGE_LOG_DAYS',
  'MODEL_PRICES', 'DEFAULT_USAGE_BUDGET', 'BudgetExceededError',
  'getUsageLog', 'getUsageBudget', 'saveUsageBudget', 'getUsagePrices', 'saveUsagePrices',
  'usagePriceFor', 'usageCost', 'recordUsage', 'getUsageStats', 'checkBudget', 'getUsageToday',
  'resetUsage', 'applyUsageImport', 'fmtTokens', 'fmtUsd', 'normalizeAIUsage', 'consumeBudgetBypassOnce',
  'CHAT_SUMMARY_THRESHOLD', 'CHAT_CONTEXT_TOKEN_LIMIT', 'CHAT_KEEP_RECENT',
  'chatMemoryEstimateTokens', 'chatMemoryChat', 'chatMemoryNeedsSummary', 'chatMemorySummarize',
  'chatMemorySummarizeNow', 'chatMemoryPrepare', 'chatMemoryTrim', 'chatMemoryVisibleMessages',
  'chatSummaryBanner', 'chatBudgetBanner', 'renderUsageCard', 'renderUsageSettings',
  'getActiveSummaryTarget', 'deleteStage', 'deleteFlashcard', 'undoRefreshUI', 'undoRunLastHotkey',
  'UNDO_LIMIT', 'UNDO_TEXT_TTL_MS', 'recomputeStageUnlockChain',
  'getMermaid', 'validateMindmap', 'store_mindmaps', 'getMindmaps', 'saveMindmap', 'deleteMindmap',
  'MINDMAPS_KEY', 'MINDMAPS_LIMIT', 'mindmapKey', 'mindmapTrimText', 'buildMindmapPrompts',
  'mindmapLoadSource', 'mindmapThemeName', 'mindmapSanitizeTitle', 'mindmapFileName',
  'downloadMindmapSvg', 'downloadMindmapPng', 'copyMindmapSource', 'mindmapRememberStage', 'mindmapForgetStage',
  'getMindmapContext', 'openMindmapForContext', 'openMindmap', 'closeMindmap', 'generateMindmap', 'cancelMindmap',
  'mindmapZoom', 'mindmapResetView', 'mindmapRenderSvg', 'mindmapParseTree', 'mindmapSubtreeLabels',
  'mindmapNormalizeMindmap', 'mindmapCleanLabel', 'mindmapExtractLabel', 'mindmapNodeDescription',
  'mindmapIndentLevels', 'mindmapIndentDepth', 'mindmapIndentDepths', 'mindmapParseSource', 'mindmapStripNotes',
  'mindmapSourceHash', 'mindmapHashString', 'mindmapSubtreeIndices', 'mindmapSearchNext',
  'mindmapTakeForPrefix', 'mindmapTakeKeys', 'mindmapDeleteForPrefix', 'mindmapRestore', 'mindmapPruneOrphans',
  'mindmapFitView', 'mindmapSvgElementSize', 'mindmapFixNodeLabels', 'mindmapCenterNodeLabel', 'mindmapFitNodeLabel', 'mindmapThemeVariables', 'extractMindmapNotes',
  'MINDMAP_SOURCE_LIMIT', 'MINDMAP_SYSTEM_PROMPT', 'MINDMAP_MIN_NODES', 'MINDMAP_MIN_ZOOM', 'MINDMAP_MAX_ZOOM',
];

function createApp(fetchImpl, options = {}) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
  const bodyHtml = html
    .match(/<body>([\s\S]*?)<\/body>/)[1]
    .replace(/<script[\s\S]*?<\/script>/g, '');

  const dom = new JSDOM(`<!DOCTYPE html><html><body>${bodyHtml}</body></html>`, {
    url: 'https://app.local/'
  });
  const { window } = dom;
  if (options && options.localStorage && typeof options.localStorage === 'object') {
    for (const [key, value] of Object.entries(options.localStorage)) {
      if (value == null) continue;
      window.localStorage.setItem(key, String(value));
    }
  }

  const notifyCalls = [];
  window.notify = {
    calls: notifyCalls,
    setConfig: (cfg) => { notifyCalls.push({ type: 'setConfig', cfg }); return Promise.resolve(); },
    show: (opts) => { notifyCalls.push({ type: 'show', opts }); return Promise.resolve(); },
    cancelAll: () => { notifyCalls.push({ type: 'cancelAll' }); return Promise.resolve(); },
    getPermission: () => { notifyCalls.push({ type: 'getPermission' }); return Promise.resolve('default'); }
  };

  // jsdom не даёт DataTransfer — минимальный мок для drag-and-drop календаря
  if (!window.DataTransfer) {
    window.DataTransfer = class DataTransfer {
      constructor() { this._data = {}; this.effectAllowed = 'all'; this.dropEffect = 'none'; }
      setData(type, value) { this._data[String(type)] = String(value); }
      getData(type) { return this._data[String(type)] || ''; }
      clearData(type) { if (type == null) this._data = {}; else delete this._data[String(type)]; }
    };
  }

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
    DataTransfer: window.DataTransfer,
    Date, JSON, Math, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Promise,
    TextDecoder, TextEncoder, AbortController
  };
  sandbox.module = { exports: {} };
  sandbox.globalThis = sandbox;

  const rendererDir = path.join(__dirname, '..', 'renderer');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)]
    .map(match => match[1])
    .filter(src => !src.startsWith('../node_modules/') && !src.startsWith('vendor/mermaid/'));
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
    json: async () => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }),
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
