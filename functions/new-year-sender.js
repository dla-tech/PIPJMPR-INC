const { createHash, randomUUID } = require('node:crypto');
const { state, verseForYear } = require('./year-content');

const invalidTokens = new Set([
  'messaging/registration-token-not-registered', 'messaging/invalid-registration-token'
]);

function notificationForYear(baseUrl, year, now) {
  const url = new URL('celebracion.html', baseUrl.endsWith('/') ? baseUrl : baseUrl + '/');
  if (url.protocol !== 'https:') throw new Error('NEW_YEAR_APP_URL debe usar HTTPS');
  url.searchParams.set('ano', String(year));
  const verse = verseForYear(year);
  const expiresAt = Date.parse(`${year}-01-02T00:00:00-04:00`);
  return {
    data: {
      kind: 'new-year', id: `new-year-${year}`, tag: `new-year-${year}`,
      title: `🎆 ¡Feliz año ${year}!`,
      body: `${verse.text} ${verse.reference} · ${verse.version}. Toca para celebrar con tu iglesia.`,
      url: url.href, link: url.href, expiresAt: String(expiresAt),
      icon: new URL('icons/icon-192.png', url).href,
      badge: new URL('icons/icon-192.png', url).href
    },
    webpush: { headers: { TTL: String(Math.max(0, Math.floor((expiresAt - now) / 1000))), Urgency: 'high' } }
  };
}

// Dependency injection keeps verification entirely local: tests never send real pushes.
async function sendNewYear({ db, messaging, appUrl, scheduleTime, now = () => Date.now() }) {
  const date = state(new Date(now()));
  const scheduled = state(new Date(scheduleTime));
  if (date.phase !== 'day' || scheduled.phase !== 'day' || scheduled.year !== date.year) {
    return { skipped: true, sent: 0, failed: 0 };
  }
  notificationForYear(appUrl, date.year, now()); // Validate destination before claiming recipients.
  const host = new URL(appUrl).hostname;
  const runId = randomUUID();
  const deliveries = db.collection('newYearDeliveries').doc(String(date.year)).collection('tokens');
  let cursor;
  let sent = 0;
  let failed = 0;
  for (;;) {
    let query = db.collection('fcmTokens').orderBy('__name__').limit(100);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    if (page.empty) break;
    const unique = new Map();
    for (const doc of page.docs) {
      const data = doc.data();
      if (data.host === host && data.enabled !== false && typeof data.token === 'string' && data.token.trim()) {
        unique.set(data.token, data);
      }
    }
    const claimed = [];
    for (const token of unique.keys()) {
      const ref = deliveries.doc(createHash('sha256').update(token).digest('hex'));
      const acquired = await db.runTransaction(async transaction => {
        const old = (await transaction.get(ref)).data();
        if (old?.status === 'sent' || old?.status === 'invalid') return false;
        if (old?.leaseUntil > now()) return 'leased';
        transaction.set(ref, { status: 'sending', runId, leaseUntil: now() + 600000 });
        return true;
      });
      if (acquired === 'leased') failed++;
      else if (acquired) claimed.push({ token, ref });
    }
    if (claimed.length) {
      // Recompute TTL for each page so a slow run never queues messages past January 1.
      if (state(new Date(now())).phase !== 'day') break;
      let responses;
      try {
        const response = await messaging.sendEachForMulticast({
          ...notificationForYear(appUrl, date.year, now()), tokens: claimed.map(item => item.token)
        });
        responses = response.responses;
      } catch (error) {
        responses = claimed.map(() => ({ success: false, error }));
      }
      const batch = db.batch();
      claimed.forEach(({ ref }, index) => {
        const response = responses[index];
        const invalid = invalidTokens.has(response?.error?.code);
        if (response?.success) sent++;
        else if (!invalid) failed++;
        batch.set(ref, {
          status: response?.success ? 'sent' : invalid ? 'invalid' : 'retry',
          runId, leaseUntil: 0, updatedAt: now(),
          errorCode: response?.success ? null : response?.error?.code || 'unknown'
        });
      });
      await batch.commit();
    }
    cursor = page.docs[page.docs.length - 1];
  }
  // Scheduler retries only unsent recipients; successful receipts are retained per year.
  if (failed) throw new Error(`Año Nuevo: ${failed} destinatarios pendientes; ${sent} envíos aceptados en este intento.`);
  return { skipped: false, sent, failed };
}

module.exports = { notificationForYear, sendNewYear };
