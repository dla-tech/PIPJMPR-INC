const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineString } = require('firebase-functions/params');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { sendNewYear } = require('./new-year-sender');

const appUrl = defineString('NEW_YEAR_APP_URL', { default: 'https://dla-tech.github.io/PIPJMPR-INC/' });

exports.sendAnnualNewYear = onSchedule({
  schedule: '0 0 1 1 *', timeZone: 'America/Puerto_Rico',
  region: 'us-central1', timeoutSeconds: 540, maxInstances: 1, concurrency: 1,
  retryCount: 5, minBackoffSeconds: 600, maxBackoffSeconds: 3600, maxRetrySeconds: 21600
}, async event => {
  if (!getApps().length) initializeApp();
  const result = await sendNewYear({
    db: getFirestore(), messaging: getMessaging(), appUrl: appUrl.value(), scheduleTime: event.scheduleTime
  });
  console.info('Envío anual de Año Nuevo', result);
});
