(() => {
  const api = VisualEffects;
  const byId = id => document.getElementById(id);
  const form = byId('settings');
  const fields = form.elements;
  const presetsKey = 'pipjm:effect-presets';
  const presets = new Map(api.programs(api.read(presetsKey)).map(effect => [effect.id, effect]));
  const local = new Map(api.programs(api.read(api.localKey)).map(effect => [effect.id, effect]));
  let published = new Map();
  let editing;
  let auth;
  let db;
  let admin = false;
  let stopListening;
  let busy = false;
  let suggesting = false;
  let suggestion;
  let accountSequence = 0;
  const notice = text => { byId('status').textContent = text; };

  const colors = {
    snow: ['#eaf7ff', '#76a8cb'], confetti: ['#fa587a', '#3da9c9'],
    gold: ['#fff1af', '#d89d2a'], sparkles: ['#fff1cc', '#a88de2'],
    rays: ['#fff3bb', '#e0ad46'], stars: ['#fff4c5', '#9d94e8'],
    leaves: ['#ffd284', '#a24925'], bubbles: ['#e2faff', '#61abc9']
  };
  const labels = { intensity: 'Intensidad', speed: 'Velocidad', size: 'Tamaño', count: 'Cantidad', opacity: 'Transparencia' };

  fields.type.replaceChildren(...Object.entries(api.types).map(([id, label]) => new Option(label, id)));
  for (const [id, [min, max]] of Object.entries(api.limits)) {
    const label = document.createElement('label');
    const range = id === 'opacity' ? [100 - max, 100 - min] : [min, max];
    label.innerHTML = `<span>${labels[id]} · <output id="value-${id}"></output></span><input type="range" name="${id}" min="${range[0]}" max="${range[1]}">`;
    byId('sliders').append(label);
  }
  const preview = api.render(byId('preview'), api.defaults);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = byId('preview-motion');
  let playingPreview = false;
  function updateMotionNote() {
    motionButton.hidden = !motion.matches;
    motionButton.textContent = playingPreview ? 'Pausar animación' : 'Reproducir animación';
    byId('preview-note').textContent = motion.matches && !playingPreview
      ? 'Reducir movimiento está activado. Se muestra un fotograma fijo.'
      : 'La vista previa usa los valores del editor.';
  }
  motionButton.addEventListener('click', () => {
    playingPreview = !playingPreview;
    preview.playPreview(playingPreview);
    updateMotionNote();
  });
  motion.addEventListener('change', () => {
    playingPreview = false;
    preview.playPreview(false);
    updateMotionNote();
  });
  updateMotionNote();

  function styleValues() {
    const settings = {};
    for (const key of ['type', 'color', 'accent', ...Object.keys(api.limits)]) settings[key] = fields[key].value;
    settings.opacity = 100 - Number(settings.opacity);
    return settings;
  }

  function updatePreview() {
    const settings = styleValues();
    for (const key of Object.keys(api.limits)) {
      byId('value-' + key).textContent = key === 'opacity' ? (100 - settings[key]) + '%' : settings[key];
    }
    preview.update(settings);
  }

  // Puerto Rico uses UTC−04:00 throughout the year.
  const localDate = millis => new Date(millis - 4 * 3600000).toISOString().slice(0, 16);
  const parseDate = value => Date.parse(value + '-04:00');

  function populate(effect, source) {
    editing = effect.id ? { id: effect.id, source } : null;
    byId('editing').textContent = effect.id ? (effect.name || api.types[effect.type]) : 'Nueva configuración';
    for (const key of ['name', 'type', 'color', 'accent', ...Object.keys(api.limits)]) fields[key].value = effect[key] || '';
    fields.opacity.value = 100 - effect.opacity;
    fields.enabled.checked = effect.enabled;
    fields.start.value = localDate(effect.start);
    fields.end.value = localDate(effect.end);
    updatePreview();
  }

  function newEffect() {
    const now = Math.floor(Date.now() / 60000) * 60000;
    populate({ ...api.defaults, start: now, end: now + 86400000 });
    notice('');
  }

  function readForm() {
    if (!form.reportValidity()) return null;
    const effect = api.clean({
      ...styleValues(), name: fields.name.value, enabled: fields.enabled.checked,
      start: parseDate(fields.start.value), end: parseDate(fields.end.value), screens: api.defaults.screens
    });
    if (!effect) notice('Selecciona una hora de finalización posterior al inicio.');
    return effect;
  }

  function fillList(target, records, source, empty) {
    target.replaceChildren();
    if (!records.size) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = empty;
      target.append(p);
    }
    for (const effect of records.values()) {
      const row = document.createElement('div');
      row.className = 'record';
      const label = document.createElement('span');
      label.textContent = (effect.name || api.types[effect.type]) + (effect.enabled ? '' : ' · Desactivado');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Cargar';
      button.addEventListener('click', () => {
        populate(effect, source);
        notice('Configuración cargada en el editor.');
      });
      row.append(label, button);
      target.append(row);
    }
  }

  function store(source, records, key) {
    const effect = readForm();
    if (!effect) return;
    const id = editing?.id || crypto.randomUUID();
    const record = { ...effect, id };
    const updated = new Map(records).set(id, record);
    if (!api.write(key, [...updated.values()])) {
      notice('El navegador no pudo guardar la configuración.');
      return;
    }
    records.set(id, record);
    if (!editing) populate(record, source);
    updateLists();
    notice(source === 'local' ? 'Programación aplicada a la app de este navegador.' : 'Configuración guardada para reutilizar.');
  }

  function updateLists() {
    fillList(byId('saved'), presets, 'preset', 'Todavía no hay configuraciones guardadas.');
    fillList(byId('local-list'), local, 'local', 'Todavía no hay programaciones de prueba.');
    fillList(byId('published'), published, 'published', admin ? 'Todavía no hay programaciones publicadas.' : 'Inicia sesión con acceso administrativo.');
  }

  function updateAccount() {
    byId('effects-editor').hidden = !api.isLocal && !admin;
    byId('publish').disabled = !admin || busy;
    byId('sign-in').hidden = Boolean(auth?.currentUser);
    byId('sign-out').hidden = !auth?.currentUser;
    byId('suggest').disabled = !admin || suggesting || !firebase.functions;
  }

  byId('effect-ai').addEventListener('submit', async event => {
    event.preventDefault();
    if (!admin || suggesting || !firebase.functions) return;
    const prompt = byId('effect-prompt').value.trim();
    const status = byId('ai-status');
    if (!prompt) {
      status.textContent = 'Describe el efecto que quieres.';
      return;
    }
    const sequence = accountSequence;
    suggesting = true;
    suggestion = null;
    byId('apply-suggestion').hidden = true;
    status.textContent = 'Generando propuesta…';
    updateAccount();
    try {
      const { data } = await firebase.functions().httpsCallable('suggestVisualEffect')({ prompt });
      if (sequence !== accountSequence) return;
      if (!data || !Object.hasOwn(api.types, data.type)) throw new Error('Propuesta inválida');
      suggestion = data;
      status.textContent = `${data.name} · ${api.types[data.type]}`;
      byId('apply-suggestion').hidden = false;
    } catch (error) {
      if (sequence !== accountSequence) return;
      status.textContent = error.code === 'functions/unavailable'
        ? error.message
        : 'No se pudo generar la propuesta. Comprueba que el servicio de IA esté habilitado e inténtalo de nuevo.';
    } finally {
      if (sequence === accountSequence) {
        suggesting = false;
        updateAccount();
      }
    }
  });

  byId('apply-suggestion').addEventListener('click', () => {
    if (!admin || !suggestion) return;
    for (const key of ['name', 'type', 'color', 'accent', 'intensity', 'speed', 'size', 'count']) {
      fields[key].value = suggestion[key];
    }
    fields.opacity.value = 100 - suggestion.opacity;
    updatePreview();
    notice('Propuesta aplicada. Revisa la vista previa y la programación antes de publicar.');
    byId('apply-suggestion').hidden = true;
    byId('ai-status').textContent = 'Propuesta cargada en el editor.';
    suggestion = null;
  });

  fields.type.addEventListener('change', () => {
    [fields.color.value, fields.accent.value] = colors[fields.type.value];
    updatePreview();
  });
  form.addEventListener('input', updatePreview);
  byId('preview-theme').addEventListener('change', event => { byId('preview').dataset.theme = event.target.value; });
  byId('new').addEventListener('click', newEffect);
  byId('save').addEventListener('click', () => store('preset', presets, presetsKey));
  byId('local').hidden = !api.isLocal;
  byId('local-panel').hidden = !api.isLocal;
  byId('local').addEventListener('click', () => store('local', local, api.localKey));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!admin || busy) return;
    const effect = readForm();
    if (!effect) return;
    busy = true;
    updateAccount();
    try {
      const ref = db.collection(api.collection).doc(editing?.source === 'published' ? editing.id : crypto.randomUUID());
      await ref.set(effect);
      populate({ ...effect, id: ref.id }, 'published');
      notice(effect.enabled ? 'Programación publicada.' : 'Programación desactivada.');
    } catch (error) {
      notice(error.code === 'permission-denied' ? 'Firebase denegó la publicación. Revisa el rol y las reglas del proyecto.' : 'No se pudo publicar. Inténtalo de nuevo.');
    } finally {
      busy = false;
      updateAccount();
    }
  });

  newEffect();
  updateLists();
  updateAccount();
  byId('sign-in').disabled = !window.firebase?.auth;
  if (!window.firebase?.auth || !firebase.firestore) {
    byId('account-state').textContent = 'Firebase no está disponible. El editor local sigue disponible.';
    byId('ai-status').textContent = 'El servicio de IA no está disponible.';
    return;
  }
  firebase.initializeApp(window.APP_CONFIG.firebase.app);
  auth = firebase.auth();
  db = firebase.firestore();
  byId('sign-in').addEventListener('click', async () => {
    try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
    catch (error) { notice('No se pudo iniciar sesión. ' + (error.code || '')); }
  });
  byId('sign-out').addEventListener('click', async () => {
    try { await auth.signOut(); }
    catch { notice('No se pudo cerrar la sesión.'); }
  });
  auth.onAuthStateChanged(async user => {
    const sequence = ++accountSequence;
    stopListening?.();
    admin = false;
    suggesting = false;
    suggestion = null;
    byId('apply-suggestion').hidden = true;
    byId('ai-status').textContent = 'Inicia sesión con acceso administrativo para usar la IA.';
    published = new Map();
    updateAccount();
    updateLists();
    let token;
    try { token = await user?.getIdTokenResult(true); }
    catch { notice('No se pudo verificar el acceso administrativo.'); }
    if (sequence !== accountSequence) return;
    admin = token?.claims.visualEffectsAdmin === true;
    if (admin) byId('ai-status').textContent = firebase.functions
      ? 'Puedes ajustar la propuesta en el editor y previsualizarla antes de publicar.'
      : 'El servicio de IA no está disponible.';
    byId('account-state').textContent = admin ? 'Sesión administrativa' : user ? 'Cuenta sin acceso administrativo' : 'Sin sesión administrativa';
    updateAccount();
    updateLists();
    if (admin) {
      stopListening = db.collection(api.collection).onSnapshot(snapshot => {
        published = new Map(api.programs(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }))).map(effect => [effect.id, effect]));
        updateLists();
      }, () => notice('No se pudieron consultar las programaciones publicadas.'));
    }
  });
})();
