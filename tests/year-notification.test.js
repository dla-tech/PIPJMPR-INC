const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '../service-worker.js'), 'utf8');
const scope = 'https://dla-tech.github.io/PIPJMPR-INC/';

function worker(clients = []) {
  const listeners = {}, shown = [], opened = [];
  let receive;
  const self = {
    registration: { scope, showNotification: async (...args) => shown.push(args) },
    clients: { matchAll: async () => clients, openWindow: async url => opened.push(url) },
    addEventListener: (name, callback) => { listeners[name] = callback; }
  };
  vm.runInNewContext(source, {
    self, URL, Date, console, location: new URL(scope), importScripts() {},
    firebase: { initializeApp() {}, messaging: () => ({ onBackgroundMessage: callback => { receive = callback; } }) }
  });
  return { listeners, shown, opened, receive };
}

async function click(runtime, url) {
  let done;
  runtime.listeners.notificationclick({ notification: { close() {}, data: { url } }, waitUntil: promise => { done = promise; } });
  await done;
}

test('notification opens dedicated greeting with no existing app window', async () => {
  const runtime = worker();
  await click(runtime, scope + 'celebracion.html?ano=2027');
  assert.deepEqual(runtime.opened, [scope + 'celebracion.html?ano=2027']);
});

test('existing greeting is navigated again so tapping a notification replays the entrance', async () => {
  const destination = scope + 'celebracion.html?ano=2027';
  const navigated = [];
  let focused = false;
  const runtime = worker([{
    url: destination,
    navigate: async url => { navigated.push(url); return { focus: async () => { focused = true; } }; }
  }]);
  await click(runtime, destination);
  assert.deepEqual(navigated, [destination]);
  assert.equal(focused, true);
  assert.equal(runtime.opened.length, 0);
});

test('failed navigation falls back to opening the greeting', async () => {
  const runtime = worker([{ url: scope + 'index.html', navigate: async () => { throw new Error('closed'); } }]);
  await click(runtime, scope + 'celebracion.html?ano=2028');
  assert.equal(runtime.opened[0], scope + 'celebracion.html?ano=2028');
});

test('expired annual push is discarded before writing an inbox item or showing an alert', async () => {
  const runtime = worker();
  await runtime.receive({ data: { kind: 'new-year', expiresAt: '1' } });
  assert.equal(runtime.shown.length, 0);
});

test('data-only annual message displays a system notification and stable year identifier', async () => {
  const messages = [];
  const runtime = worker([{ postMessage: message => messages.push(message) }]);
  await runtime.receive({ messageId: 'fcm-transport-id', data: {
    kind: 'new-year', id: 'new-year-2027', tag: 'new-year-2027', title: 'Feliz año 2027',
    body: 'Toca para celebrar', url: scope + 'celebracion.html?ano=2027', expiresAt: String(Date.now() + 60000)
  } });
  assert.equal(messages[0].payload.id, 'new-year-2027');
  assert.equal(runtime.shown.length, 1);
  assert.equal(runtime.shown[0][1].data.url, scope + 'celebracion.html?ano=2027');
  assert.equal(runtime.shown[0][1].tag, 'new-year-2027');
});
