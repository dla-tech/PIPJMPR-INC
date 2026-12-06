/* Annual cover and clock. Recalculate from wall time after sleep or resume. */
(() => {
  const loader = document.getElementById('loader');
  const dedicated = document.documentElement.dataset.page === 'year-celebration';
  const params = new URLSearchParams(location.search);
  const live = dedicated && params.get('modo') === 'live';
  const requestedYear = params.get('ano');
  const greetingYear = requestedYear && /^[2-9]\d{3}$/.test(requestedYear)
    ? Number(requestedYear) : yearCelebration().year;
  if (dedicated) document.title = `¡Feliz año ${greetingYear}! · PIPJM`;
  let previousPhase;
  let timer;
  let activeDialog;
  let returnFocus;

  function closeDialog() {
    if (!activeDialog) return;
    activeDialog.close();
    activeDialog.remove();
    activeDialog = null;
    returnFocus?.focus({ preventScroll: true });
  }
  function openDialog(trigger) {
    if (dedicated || activeDialog || !yearCelebration().phase) return;
    returnFocus = trigger;
    const dialog = document.createElement('dialog');
    dialog.className = 'year-dialog';
    dialog.setAttribute('aria-label', 'Celebración de Año Nuevo');
    const frame = document.createElement('iframe');
    frame.title = 'Conteo y felicitación de Año Nuevo. Toca para volver.';
    const url = new URL('./celebracion.html', location.href);
    url.searchParams.set('modo', 'live');
    if (yearPreviewClock) {
      url.searchParams.set('pruebaAno', params.get('pruebaAno'));
      url.searchParams.set('pruebaInstante', String(yearPreviewClock.start + performance.now() - yearPreviewClock.elapsed));
    }
    frame.src = url.href;
    dialog.append(frame);
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
    document.body.append(dialog);
    activeDialog = dialog;
    dialog.showModal();
    frame.addEventListener('load', () => frame.focus(), { once: true });
  }
  function updateLogo(state) {
    if (dedicated) return;
    document.querySelectorAll('#floating-logo, .season-logo-scene').forEach(logo => {
      logo.style.pointerEvents = state.phase ? 'auto' : 'none';
      logo.classList.toggle('year-logo-trigger', Boolean(state.phase));
      logo.tabIndex = state.phase ? 0 : -1;
      if (state.phase) {
        logo.setAttribute('role', 'button');
        logo.setAttribute('aria-label', state.phase === 'eve' ? 'Ver conteo de Año Nuevo' : 'Ver felicitación de Año Nuevo');
        logo.setAttribute('aria-haspopup', 'dialog');
      } else {
        logo.setAttribute('role', 'img');
        logo.setAttribute('aria-label', logo.alt || 'Logo PIPJM');
        logo.removeAttribute('aria-haspopup');
      }
    });
    if (!state.phase) closeDialog();
  }
  if (!dedicated) {
    document.addEventListener('click', event => {
      const logo = event.target.closest('#floating-logo, .season-logo-scene');
      if (logo) openDialog(logo);
    });
    document.addEventListener('keydown', event => {
      const logo = event.target.closest('#floating-logo, .season-logo-scene');
      if (logo && yearCelebration().phase && ['Enter', ' '].includes(event.key)) {
        event.preventDefault(); openDialog(logo);
      }
    });
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.source !== activeDialog?.querySelector('iframe')?.contentWindow) return;
      if (event.data?.type === 'year-celebration:close') closeDialog();
    });
  } else if (live) {
    const close = () => {
      if (window.parent !== window) window.parent.postMessage({ type: 'year-celebration:close' }, location.origin);
      else location.href = './index.html';
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', event => {
      if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); close(); }
    });
    const hint = document.createElement('p');
    hint.className = 'year-close-hint';
    hint.textContent = 'Toca la pantalla para volver';
    loader.append(hint);
  }

  function celebrateYear(panel, year) {
    if (!yearFireworksAllowed(year)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    loader.querySelector('.year-grand-burst')?.remove();
    const canvas = document.createElement('canvas');
    canvas.className = 'year-grand-burst';
    canvas.setAttribute('aria-hidden', 'true');
    loader.append(canvas);
    const ink = canvas.getContext('2d');
    if (!ink) { canvas.remove(); return; }
    panel.classList.remove('year-ignition');
    panel.classList.add('year-ignition');
    const hue = year * 137.508 % 360;
    // Three expanding shells: long comet tails followed by smaller golden sparks.
    const rays = Array.from({ length: 280 }, (_, index) => {
      const shell = index % 3;
      return {
        angle: index * 2.399963 + (Math.random() - .5) * .08,
        speed: .34 + Math.random() * .56,
        delay: shell * .18,
        life: 2.3 + Math.random() * 1.3,
        width: shell === 0 ? 2.2 : 1.1,
        color: index % 4 === 0 ? '#fff4bf' : `hsl(${hue + index % 5 * 18} 95% 78%)`
      };
    });
    let started;
    let width = 0;
    let height = 0;
    let density = 0;
    function draw(now) {
      if (!canvas.isConnected || loader.classList.contains('hide') || document.hidden ||
          loader.dataset.celebration !== 'day' || !yearFireworksAllowed(year)) {
        canvas.remove();
        panel.classList.remove('year-ignition');
        return;
      }
      started ??= now;
      const age = (now - started) / 1000;
      if (age > 4.2) {
        canvas.remove();
        panel.classList.remove('year-ignition');
        return;
      }
      const bounds = loader.getBoundingClientRect();
      const nextDensity = Math.min(window.devicePixelRatio || 1, 2);
      if (bounds.width !== width || bounds.height !== height || density !== nextDensity) {
        width = bounds.width; height = bounds.height; density = nextDensity;
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        ink.setTransform(density, 0, 0, density, 0, 0);
      }
      const origin = panel.getBoundingClientRect();
      const x = origin.left - bounds.left + origin.width / 2;
      const y = origin.top - bounds.top + origin.height / 2;
      const reach = Math.max(width, height) * .94;
      ink.clearRect(0, 0, width, height);
      ink.globalCompositeOperation = 'lighter';
      ink.lineCap = 'round';
      const point = (ray, t) => {
        const distance = reach * ray.speed * (1 - Math.exp(-t * 1.45));
        return [x + Math.cos(ray.angle) * distance,
          y + Math.sin(ray.angle) * distance + height * .055 * t * t];
      };
      rays.forEach(ray => {
        const t = age - ray.delay;
        if (t <= 0 || t >= ray.life) return;
        const fade = Math.pow(1 - t / ray.life, .75);
        // Segmented tails fade towards the center, like burning aerial fireworks.
        for (let segment = 0; segment < 7; segment++) {
          const head = point(ray, Math.max(0, t - segment * .045));
          const tail = point(ray, Math.max(0, t - (segment + 1) * .045));
          ink.globalAlpha = fade * (1 - segment / 7) * .85;
          ink.strokeStyle = ray.color;
          ink.lineWidth = ray.width * (1 - segment / 10);
          ink.beginPath(); ink.moveTo(...tail); ink.lineTo(...head); ink.stroke();
        }
        const head = point(ray, t);
        ink.globalAlpha = fade;
        ink.fillStyle = '#fffbe8';
        ink.beginPath(); ink.arc(...head, ray.width, 0, Math.PI * 2); ink.fill();
      });
      // A single soft ignition halo, without repeated flashes.
      if (age < .65) {
        const radius = 35 + age * reach * .45;
        const glow = ink.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, '#fff9dc'); glow.addColorStop(.25, '#ffdf8866');
        glow.addColorStop(1, '#ffdf8800');
        ink.globalAlpha = (1 - age / .65) * .65;
        ink.fillStyle = glow; ink.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  function banner(surface, state) {
    let panel = surface.querySelector(':scope > .year-banner');
    if (!state.phase) {
      panel?.remove();
      return;
    }
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'year-banner';
      surface.prepend(panel);
    }
    const key = `${state.phase}:${state.year}:${state.seconds}`;
    if (panel.dataset.state === key) return;
    panel.dataset.state = key;
    const verse = YearContent.verseForYear(state.year);
    const hours = String(Math.floor(state.seconds / 3600)).padStart(2, '0');
    const minutes = String(Math.floor(state.seconds % 3600 / 60)).padStart(2, '0');
    const seconds = String(state.seconds % 60).padStart(2, '0');
    panel.innerHTML = state.phase === 'eve'
      ? `<p>DESPEDIMOS EL ${state.year - 1}</p><div class="year-clock" role="timer" aria-label="Faltan ${hours} horas, ${minutes} minutos y ${seconds} segundos"><span>${hours}<small>HORAS</small></span><b>:</b><span>${minutes}<small>MINUTOS</small></span><b>:</b><span>${seconds}<small>SEGUNDOS</small></span></div><p>Para recibir el ${state.year}</p>`
      : `<p>¡FELIZ AÑO!</p><strong class="year-number">${state.year}</strong><p class="year-blessing">${verse.text}</p><p class="year-reference">${verse.reference} · ${verse.version}</p>${dedicated
        ? '<p class="year-family">Con amor para ti y tu familia,<br>tu iglesia PIPJM.</p>' : ''}`;
  }

  function refresh() {
    clearTimeout(timer);
    const state = dedicated && !live ? { phase: 'day', year: greetingYear, seconds: 0 } : yearCelebration();
    if (dedicated) document.title = state.phase === 'eve' ? `Conteo hacia ${state.year} · PIPJM` : `¡Feliz año ${state.year}! · PIPJM`;
    if (live && !state.phase) {
      if (window.parent !== window) window.parent.postMessage({ type: 'year-celebration:close' }, location.origin);
      else location.replace('./index.html');
      return;
    }
    updateLogo(state);
    const fireworksOn = yearFireworksAllowed(state.year);
    // Remove even static reduced-motion canvases and effects left open in the app.
    document.querySelectorAll('.season-effects[data-fireworks-year]').forEach(effect => {
      if (!yearFireworksAllowed(Number(effect.dataset.fireworksYear))) effect.remove();
    });
    if (!fireworksOn) {
      loader?.querySelector('.year-grand-burst')?.remove();
      loader?.querySelector('.year-banner')?.classList.remove('year-ignition');
      document.querySelectorAll('.season-logo-scene[data-season="new-year"]:not([data-fireworks-ended])').forEach(logo => {
        logo.dataset.fireworksEnded = '';
        logo.dispatchEvent(new Event('year-fireworks-ended'));
      });
      document.querySelector('.bell-season-burst[data-season="new-year"]')?.remove();
    }
    // A deterministic new palette and geometry each year; no image downloads.
    const hue = (state.year * 137.508) % 360;
    document.documentElement.style.setProperty('--year-hue', hue.toFixed(2));
    document.documentElement.style.setProperty('--year-angle', `${state.year * 47 % 360}deg`);
    if (loader?.isConnected && !loader.classList.contains('hide')) {
      loader.dataset.celebration = state.phase || '';
      banner(loader, state);
      if (state.phase && previousPhase !== state.phase) {
        loader.dataset.season = 'new-year';
        loader.querySelectorAll('.season-effects').forEach(effect => effect.remove());
        if (fireworksOn) addSeasonEffects(loader, 'new-year', { celebrationYear: state.year });
        if (fireworksOn && state.phase === 'day') celebrateYear(loader.querySelector('.year-banner'), state.year);
      } else if (!state.phase && previousPhase) {
        loader.querySelectorAll('.season-effects').forEach(effect => effect.remove());
        loader.querySelector('.loader-static')?.replaceChildren();
        const season = seasonalEffectsBlocked ? 'normal' : currentSeason();
        loader.dataset.season = season;
        loadSeasonBackdrop(loader, season);
        if (!seasonalEffectsBlocked) addSeasonEffects(loader, season);
      }
    }
    const promos = document.getElementById('promos');
    if (promos) banner(promos, state.phase === 'eve' ? state : { phase: null });
    previousPhase = state.phase;
    if (!document.hidden) timer = setTimeout(refresh, 1000 - Date.now() % 1000);
  }
  refresh();
  document.addEventListener('DOMContentLoaded', refresh, { once: true });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
})();
