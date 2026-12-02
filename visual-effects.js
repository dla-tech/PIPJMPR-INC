/* Settings, persistence and rendering shared by the app and the editor. */
const VisualEffects = (() => {
  const types = {
    snow: 'Nieve cayendo',
    confetti: 'Confeti',
    gold: 'Partículas doradas',
    sparkles: 'Destellos brillantes',
    rays: 'Rayos de luz',
    stars: 'Estrellas flotantes',
    leaves: 'Hojas cayendo',
    bubbles: 'Burbujas flotantes'
  };
  const screens = {
    app: 'Toda la app',
    loader: 'Pantalla de carga',
    calendarios: 'Calendario',
    promos: 'Promociones',
    redes: 'Redes sociales',
    'ubicacion-templo': 'Ubicación del templo',
    'ubicacion-cultos': 'Ubicación de cultos',
    necesidades: 'Peticiones',
    proposito: 'Propósito'
  };
  const defaults = {
    type: 'snow', color: '#eaf7ff', accent: '#76a8cb', intensity: 70, speed: 100,
    size: 100, count: 36, opacity: 80, enabled: true, screens: ['loader']
  };
  const limits = { intensity: [1, 100], speed: [10, 250], size: [25, 250], count: [1, 80], opacity: [5, 100] };
  const collection = 'visualEffects';
  const cacheKey = 'pipjm:published-effects';
  const localKey = 'pipjm:local-effects';
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; }
    catch { return []; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  function clean(input) {
    if (!input || !Object.hasOwn(types, input.type)) return null;
    const start = Number(input.start);
    const end = Number(input.end);
    const targets = [...new Set(Array.isArray(input.screens) ? input.screens.filter(id => Object.hasOwn(screens, id)) : [])];
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start <= 0 ||
        end <= start || end > 253402300799999 || !targets.length) return null;
    const effect = {
      name: String(input.name || '').trim().slice(0, 80),
      type: input.type, start, end, screens: targets, enabled: input.enabled === true
    };
    for (const key of ['color', 'accent']) {
      effect[key] = /^#[0-9a-f]{6}$/i.test(input[key]) ? input[key] : defaults[key];
    }
    for (const [key, [min, max]] of Object.entries(limits)) {
      const value = Number(input[key]);
      effect[key] = Number.isFinite(value) ? Math.round(Math.max(min, Math.min(max, value))) : defaults[key];
    }
    return effect;
  }

  function programs(records) {
    return (Array.isArray(records) ? records : []).map(record => {
      const effect = clean(record);
      return effect && { ...effect, id: String(record.id || '') };
    }).filter(Boolean);
  }

  function active(records, now) {
    return records.filter(record => record.enabled && record.start <= now && now < record.end)
      .sort((a, b) => b.start - a.start || a.id.localeCompare(b.id));
  }

  function nextBoundary(records, now) {
    return records.reduce((next, record) => {
      if (!record.enabled) return next;
      if (record.start > now) return Math.min(next, record.start);
      if (record.end > now) return Math.min(next, record.end);
      return next;
    }, Infinity);
  }

  function sprite(type, color, accent) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.translate(48, 48);
    ctx.fillStyle = color;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';

    if (type === 'gold' || type === 'rays' || type === 'bubbles') {
      const glow = ctx.createRadialGradient(-8, -12, 1, 0, 0, 43);
      glow.addColorStop(0, color);
      glow.addColorStop(.35, accent + 'bc');
      glow.addColorStop(1, accent + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(-48, -48, 96, 96);
      if (type === 'bubbles') {
        ctx.beginPath();
        ctx.arc(0, 0, 33, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, 27, -2.8, -1.5);
        ctx.stroke();
      }
    } else if (type === 'confetti') {
      ctx.fillRect(-15, -28, 30, 56);
      ctx.fillStyle = accent;
      ctx.fillRect(-15, 1, 30, 27);
    } else if (type === 'snow') {
      ctx.strokeStyle = color;
      for (let arm = 0; arm < 6; arm++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -36);
        ctx.moveTo(-8, -29);
        ctx.lineTo(0, -22);
        ctx.lineTo(8, -29);
        ctx.stroke();
      }
    } else if (type === 'leaves') {
      const gradient = ctx.createLinearGradient(-30, -30, 30, 30);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, accent);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(-25, 30);
      ctx.bezierCurveTo(-48, -23, -12, -10, 32, -38);
      ctx.bezierCurveTo(28, 20, 11, 33, -25, 30);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(-30, 36);
      ctx.quadraticCurveTo(-8, 3, 22, -25);
      ctx.stroke();
    } else {
      const points = type === 'stars' ? 5 : 4;
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const angle = i * Math.PI / points - Math.PI / 2;
        const radius = i % 2 ? 12 : 42;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return canvas;
  }

  function render(surface, settings) {
    let current = settings;
    const canvas = document.createElement('canvas');
    canvas.className = 'scheduled-effect';
    canvas.setAttribute('aria-hidden', 'true');
    surface.append(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { update() {}, stop: () => canvas.remove() };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new ResizeObserver(() => refresh());
    observer.observe(surface);
    const particles = Array.from({ length: limits.count[1] }, () => ({
      x: Math.random(), y: Math.random(), depth: .25 + Math.random() * .75,
      phase: Math.random() * Math.PI * 2
    }));

    let textures, signature, frame, last, elapsed = 0;
    let previewMotion = false;
    const shouldAnimate = () => !reduced.matches || previewMotion;
    function refresh() {
      if (frame !== undefined || document.hidden) return;
      last = undefined;
      frame = requestAnimationFrame(draw);
    }

    function pause() {
      cancelAnimationFrame(frame);
      frame = undefined;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function draw(now) {
      frame = undefined;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height || document.hidden) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(950000 / (width * height)));
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const { type, color, accent, speed, size, count, opacity, intensity } = current;
      const nextSignature = [type, color, accent].join(':');
      if (nextSignature !== signature) {
        textures = [sprite(type, color, accent), sprite(type, accent, color)];
        signature = nextSignature;
      }
      elapsed += last === undefined ? 0 : Math.min(.05, (now - last) / 1000) * speed / 100;
      last = now;
      const time = elapsed;
      const energy = intensity / 100;
      const rise = ['gold', 'sparkles', 'stars', 'bubbles'].includes(type);
      const distance = type === 'leaves' || type === 'confetti' ? 80 : 24;
      const amount = type === 'rays' ? Math.min(count, 10) : count;

      for (let index = 0; index < amount; index++) {
        const p = particles[index];
        const wave = Math.sin(time * (1 + energy) + p.phase);
        const drift = time * (.045 + p.depth * .11) * (rise ? -1 : 1);
        const y = ((p.y + drift) % 1 + 1) % 1 * (height + 100) - 50;
        const x = p.x * width + wave * distance * energy;
        const dimension = size / 100 * (10 + p.depth * 23);
        const pulse = (type === 'sparkles' || type === 'rays') ? (wave + 1) / 2 : 1;
        ctx.save();
        ctx.globalAlpha = opacity / 100 * (.28 + .72 * energy) * p.depth * pulse;
        if (type === 'rays') {
          ctx.translate(x, height * -.08);
          ctx.rotate(.2 + wave * .4);
          ctx.drawImage(textures[index % 2], -dimension, 0, dimension * 2, height * 1.3);
        } else {
          ctx.translate(x, y);
          if (!rise) ctx.rotate(p.phase + time * p.depth);
          if (type === 'confetti' || type === 'leaves') ctx.scale(.22 + Math.abs(wave) * .78, 1);
          ctx.drawImage(textures[index % 2], -dimension / 2, -dimension / 2, dimension, dimension);
        }
        ctx.restore();
      }
      if (shouldAnimate()) frame = requestAnimationFrame(draw);
    }

    function preferenceChanged() {
      pause();
      if (!document.hidden) refresh();
    }

    document.addEventListener('visibilitychange', preferenceChanged);
    reduced.addEventListener('change', preferenceChanged);
    refresh();
    return {
      update(value) { current = value; refresh(); },
      playPreview(value) {
        previewMotion = value;
        preferenceChanged();
      },
      stop() {
        pause();
        observer.disconnect();
        document.removeEventListener('visibilitychange', preferenceChanged);
        reduced.removeEventListener('change', preferenceChanged);
        canvas.remove();
      }
    };
  }

  return { types, screens, defaults, limits, collection, cacheKey, localKey, isLocal, read, write, clean, programs, active, nextBoundary, render };
})();
