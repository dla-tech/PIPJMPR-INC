const { test } = require('node:test');
const assert = require('node:assert/strict');
const { state, verseForYear, fireworksAllowed } = require('./year-content');
const { notificationForYear, sendNewYear } = require('./new-year-sender');

const appUrl = 'https://dla-tech.github.io/PIPJMPR-INC/';
const midnight = '2027-01-01T04:00:00Z';
const now = () => Date.parse(midnight);

function fakeDb(records) {
  const store = new Map();
  const docs = records.map((data, index) => ({ id: String(index), data: () => data }));
  const ref = path => ({
    path, doc: id => ref(`${path}/${id}`), collection: id => ref(`${path}/${id}`),
    orderBy() {
      let offset = 0, size = 100;
      return {
        limit(value) { size = value; return this; },
        startAfter(doc) { offset = Number(doc.id) + 1; return this; },
        async get() { const page = docs.slice(offset, offset + size); return { docs: page, empty: !page.length }; }
      };
    }
  });
  return {
    store, collection: name => ref(name),
    async runTransaction(fn) {
      return fn({
        get: async ref => ({ data: () => store.get(ref.path) }),
        set: (ref, data) => store.set(ref.path, data)
      });
    },
    batch() {
      const writes = [];
      return { set: (ref, data) => writes.push([ref.path, data]), commit: async () => writes.forEach(([key, value]) => store.set(key, value)) };
    }
  };
}
const record = token => ({ token, host: 'dla-tech.github.io' });

test('fireworks stop at 23:50 Puerto Rico while greeting remains active until midnight', () => {
  assert.equal(fireworksAllowed(2027, new Date('2027-01-02T03:49:59.999Z')), true);
  assert.equal(fireworksAllowed(2027, new Date('2027-01-02T03:50:00Z')), false);
  assert.equal(fireworksAllowed(2027, new Date('2027-01-02T03:59:59Z')), false);
  assert.equal(state(new Date('2027-01-02T03:50:00Z')).phase, 'day');
  assert.equal(fireworksAllowed(2027, new Date('2027-07-01T12:00:00Z')), false);
  assert.equal(fireworksAllowed(2028, new Date('2028-01-02T03:49:59Z')), true);
  assert.equal(fireworksAllowed(2028, new Date('2028-01-02T03:50:00Z')), false);
});

test('Puerto Rico boundaries, countdown and future years independent of device timezone', () => {
  const cases = [
    ['2026-12-31T03:59:59Z', null, 2026, 0],
    ['2026-12-31T04:00:00Z', 'eve', 2027, 86400],
    ['2027-01-01T03:59:59Z', 'eve', 2027, 1],
    [midnight, 'day', 2027, 0],
    ['2027-01-02T03:59:59Z', 'day', 2027, 0],
    ['2027-01-02T04:00:00Z', null, 2027, 0],
    ['2028-12-31T04:00:00Z', 'eve', 2029, 86400]
  ];
  for (const [date, phase, year, seconds] of cases) assert.deepEqual(state(new Date(date)), { phase, year, seconds });
});

test('verified RVR1960 selection rotates annually and repeats only after the full cycle', () => {
  assert.equal(verseForYear(2027).reference, 'Números 6:24');
  assert.equal(verseForYear(2028).reference, 'Salmos 23:1');
  assert.equal(verseForYear(2029).reference, 'Proverbios 16:3');
  assert.equal(verseForYear(2030).reference, verseForYear(2027).reference);
  for (let year = 2027; year < 2040; year++) {
    assert.equal(verseForYear(year).version, 'RVR1960');
    assert.notEqual(verseForYear(year).reference, verseForYear(year + 1).reference);
  }
});

test('notification opens dedicated greeting, carries the same verse and expires January 2', () => {
  const message = notificationForYear(appUrl, 2027, now());
  assert.equal(message.data.url, appUrl + 'celebracion.html?ano=2027');
  assert.ok(message.data.body.includes(verseForYear(2027).text));
  assert.equal(message.webpush.headers.TTL, '86400');
  assert.equal(notificationForYear(appUrl, 2027, now() + 10000).webpush.headers.TTL, '86390');
  assert.throws(() => notificationForYear('http://example.com/', 2027, now()), /HTTPS/);
});

test('pagination, duplicate tokens, host filtering and reruns send each recipient only once', async () => {
  const db = fakeDb([
    ...Array.from({ length: 105 }, (_, i) => record(`token-${i}`)), record('token-0'),
    { ...record('local'), host: 'localhost' }, { ...record('off'), enabled: false }
  ]);
  const sent = [];
  const messaging = { async sendEachForMulticast(message) {
    sent.push(...message.tokens);
    assert.ok(message.tokens.length <= 100);
    return { responses: message.tokens.map(() => ({ success: true })) };
  } };
  const args = { db, messaging, appUrl, scheduleTime: midnight, now };
  assert.equal((await sendNewYear(args)).sent, 105);
  assert.equal((await sendNewYear(args)).sent, 0);
  assert.equal(new Set(sent).size, 105);
  assert.equal(sent.length, 105);
});

test('partial failure retries only transient failures, not accepted or invalid tokens', async () => {
  const db = fakeDb(['ok', 'transient', 'invalid'].map(record));
  const calls = [];
  const messaging = { async sendEachForMulticast(message) {
    calls.push(message.tokens);
    return { responses: message.tokens.map(token => calls.length > 1 || token === 'ok' ? { success: true } :
      { success: false, error: { code: token === 'invalid' ? 'messaging/registration-token-not-registered' : 'messaging/server-unavailable' } }) };
  } };
  const args = { db, messaging, appUrl, scheduleTime: midnight, now };
  await assert.rejects(sendNewYear(args), /1 destinatarios pendientes/);
  assert.equal((await sendNewYear(args)).sent, 1);
  assert.deepEqual(calls[1], ['transient']);
});

test('transport failures release claims and allow a later retry', async () => {
  const db = fakeDb([record('token')]);
  const messaging = { async sendEachForMulticast() { throw new Error('network'); } };
  await assert.rejects(sendNewYear({ db, messaging, appUrl, scheduleTime: midnight, now }));
  assert.equal([...db.store.values()][0].status, 'retry');
  assert.equal([...db.store.values()][0].leaseUntil, 0);
});

test('no sends before midnight, after January 1 or from an old scheduled event', async () => {
  const messaging = { sendEachForMulticast() { throw new Error('must not send'); } };
  for (const [time, scheduleTime] of [
    ['2027-01-01T03:59:59Z', midnight], ['2027-01-02T04:00:00Z', midnight],
    [midnight, '2026-01-01T04:00:00Z']
  ]) {
    assert.equal((await sendNewYear({ db: fakeDb([]), messaging, appUrl, scheduleTime, now: () => Date.parse(time) })).skipped, true);
  }
});
