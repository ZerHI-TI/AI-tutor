'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const mainSrc = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');

function collectMatches(re, src) {
  const out = [];
  for (const m of src.matchAll(re)) out.push(m[1]);
  return out;
}

function mainHandledChannels() {
  return collectMatches(/ipcMain\.handle\(\s*['"]([^'"]+)['"]/g, mainSrc);
}

function mainSentChannels() {
  return collectMatches(/webContents\.send\(\s*['"]([^'"]+)['"]/g, mainSrc);
}

function preloadInvokeChannels() {
  return collectMatches(/ipcRenderer\.invoke\(\s*['"]([^'"]+)['"]/g, preloadSrc);
}

function preloadOnChannels() {
  return collectMatches(/ipcRenderer\.on\(\s*['"]([^'"]+)['"]/g, preloadSrc);
}

function preloadExposedMethods(bridgeName) {
  const re = new RegExp(`contextBridge\\.exposeInMainWorld\\(\\s*['"]${bridgeName}['"]\\s*,\\s*\\{([\\s\\S]*?)\\}\\s*\\)`);
  const m = preloadSrc.match(re);
  if (!m) return [];
  return [...m[1].matchAll(/(\w+)\s*:\s*\(/g)].map(x => x[1]);
}

function rendererSources(dir = path.join(root, 'renderer')) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...rendererSources(full));
    else if (entry.name.endsWith('.js')) out.push(fs.readFileSync(full, 'utf8'));
  }
  return out;
}

test('main.js: каждый канал notify:* обрабатывается и совпадает с preload', () => {
  const handled = mainHandledChannels();
  const invoked = preloadInvokeChannels();
  const notifyHandled = handled.filter(c => c.startsWith('notify:')).sort();
  const notifyInvoked = invoked.filter(c => c.startsWith('notify:')).sort();
  assert.deepStrictEqual(notifyHandled, notifyInvoked);
  assert.deepStrictEqual(notifyHandled, [
    'notify:cancelAll',
    'notify:permission',
    'notify:setConfig',
    'notify:show'
  ]);
});

test('IPC-контракт: invoke-каналы preload и handle-каналы main взаимно соответствуют', () => {
  const handled = new Set(mainHandledChannels());
  const invoked = new Set(preloadInvokeChannels());
  for (const ch of invoked) {
    assert.ok(handled.has(ch), `preload вызывает ${ch}, но main.js не обрабатывает этот канал`);
  }
  for (const ch of handled) {
    assert.ok(invoked.has(ch), `main.js обрабатывает ${ch}, но preload.js не вызывает этот канал`);
  }
});

test('IPC-контракт: каналы main→renderer отправляются и слушаются', () => {
  const sent = new Set(mainSentChannels());
  const listened = new Set(preloadOnChannels());
  for (const ch of sent) {
    assert.ok(listened.has(ch), `main.js отправляет ${ch}, но preload.js его не слушает`);
  }
  for (const ch of listened) {
    assert.ok(sent.has(ch), `preload.js слушает ${ch}, но main.js его не отправляет`);
  }
  assert.ok(sent.has('update:status'));
});

test('IPC-контракт: renderer использует только методы, экспортированные preload', () => {
  const tutorMethods = new Set(preloadExposedMethods('tutor'));
  const notifyMethods = new Set(preloadExposedMethods('notify'));
  assert.deepStrictEqual([...tutorMethods].sort(), ['appInfo', 'onUpdateStatus', 'updateApp']);
  assert.deepStrictEqual([...notifyMethods].sort(), ['cancelAll', 'getPermission', 'setConfig', 'show']);

  const used = { tutor: new Set(), notify: new Set() };
  for (const src of rendererSources()) {
    for (const m of src.matchAll(/window\.(tutor|notify)\.(\w+)/g)) {
      used[m[1]].add(m[2]);
    }
  }
  assert.ok(used.tutor.size > 0, 'renderer должен использовать window.tutor');
  assert.ok(used.notify.size > 0, 'renderer должен использовать window.notify');
  for (const method of used.tutor) {
    assert.ok(tutorMethods.has(method), `renderer вызывает window.tutor.${method}, но preload его не экспортирует`);
  }
  for (const method of used.notify) {
    assert.ok(notifyMethods.has(method), `renderer вызывает window.notify.${method}, но preload его не экспортирует`);
  }
});
