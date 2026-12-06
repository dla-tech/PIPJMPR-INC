/* Keep the same effect running across the splash and its promotion. */
(() => {
  if (typeof seasonalEffectsBlocked !== 'undefined' && seasonalEffectsBlocked) return;
  if (typeof currentSeason === 'function' && (previewSeason || currentSeason() === 'new-year')) return;
  if (typeof yearCelebration === 'function' && yearCelebration().phase) return;
  const config = window.APP_CONFIG;
  const security = config?.security;
  if (security?.enforceHostCheck && !security.allowedHosts.some(host =>
    location.hostname === host || location.hostname.endsWith('.' + host))) return;

  const api = VisualEffects;
  let published = api.programs(api.read(api.cacheKey));
  let local = api.isLocal ? api.programs(api.read(api.localKey)) : [];
  let current;
  let timer;
  const loader = document.getElementById('loader');
  if (!loader || config?.loader?.enabled === false) return;

  function refresh() {
    clearTimeout(timer);
    const loading = loader.isConnected && !loader.classList.contains('hide') &&
      !loader.classList.contains('has-loader-promo') && !window.__LOADER_DONE__;
    if (!loading || document.hidden) {
      current?.animation.stop();
      current = null;
      loader.classList.remove('has-scheduled-effect');
      return;
    }

    const now = Date.now();
    // Older whole-app and promotion schedules also belong to the startup sequence.
    const targetsStartup = effect => effect.screens.some(id => ['loader', 'app', 'promos'].includes(id));
    const previews = local.filter(targetsStartup);
    const schedules = published.filter(targetsStartup);
    const next = api.nextBoundary([...previews, ...schedules], now);
    if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(2147483647, Math.max(1, next - now)));
    const effect = api.active(previews, now)[0] || api.active(schedules, now)[0];

    if (effect && current?.effect.id === effect.id) {
      if (JSON.stringify(current.effect) !== JSON.stringify(effect)) {
        current.effect = effect;
        current.animation.update(effect);
      }
      return;
    }

    current?.animation.stop();
    current = effect ? { effect, animation: api.render(loader, effect) } : null;
    loader.classList.toggle('has-scheduled-effect', Boolean(current));
  }

  refresh();
  const mutations = new MutationObserver(() => {
    if (loader.classList.contains('hide') || loader.classList.contains('has-loader-promo') || !loader.isConnected) {
      refresh();
      mutations.disconnect();
    }
  });
  mutations.observe(loader, { attributes: true, attributeFilter: ['class'] });
  mutations.observe(document.body, { childList: true });
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('storage', event => {
    if (event.key === api.localKey && api.isLocal) {
      local = api.programs(api.read(api.localKey));
      refresh();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    refresh();
    if (!window.firebase?.firestore || !config?.firebase?.app) return;
    if (!firebase.apps.length) firebase.initializeApp(config.firebase.app);
    firebase.firestore().collection(api.collection).where('enabled', '==', true).onSnapshot(snapshot => {
      if (snapshot.metadata.fromCache) return;
      published = api.programs(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      api.write(api.cacheKey, published);
      refresh();
    }, error => {
      if (error.code === 'permission-denied') {
        published = [];
        api.write(api.cacheKey, []);
        refresh();
      }
      console.warn('No se pudo consultar la programación de efectos visuales.', error.code);
    });
  }, { once: true });
})();
