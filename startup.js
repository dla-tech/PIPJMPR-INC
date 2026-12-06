/* Promociones y presentación durante el arranque. */
const seasonalEffectsBlocked = /^(si|sí)$/i.test(String(window.APP_CONFIG?.bloquearEstaciones ?? '').trim());

const previewSeason = (() => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return null;
  const season = new URLSearchParams(location.search).get('temporada');
  if (season === 'verano') return 'summer';
  if (season === 'invierno') return 'winter';
  if (season === 'primavera') return 'spring';
  if (season === 'otono') return 'autumn';
  if (season === 'ano-nuevo') return 'new-year';
  return null;
})();

const puertoRicoCalendar = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Puerto_Rico',
    month: 'numeric',
    day: 'numeric'
});

function puertoRicoDate(date = new Date()) {
  const parts = puertoRicoCalendar.formatToParts(date);
  const month = Number(parts.find(part => part.type === 'month').value);
  const day = Number(parts.find(part => part.type === 'day').value);
  return { month, day };
}

function currentSeason(date) {
  if (!date && previewSeason) return previewSeason;
  const { month, day } = puertoRicoDate(date);
  if (month === 1 && day === 1) return 'new-year';
  if (month <= 2 || month === 12) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

// Calendar boundaries are always Puerto Rico time, independent of device timezone.
// Local-only clock controls for verifying the real app without changing the system clock.
const yearPreviewClock = (() => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return null;
  const dates = {
    despedida: '2026-12-31T18:42:30-04:00', medianoche: '2026-12-31T23:59:45-04:00',
    nuevo: '2027-01-01T00:00:00-04:00', futuro: '2028-01-01T00:00:00-04:00',
    fin: '2027-01-01T23:59:45-04:00', fuegos: '2027-01-01T23:49:45-04:00'
  };
  const params = new URLSearchParams(location.search);
  const value = dates[params.get('pruebaAno')];
  const instant = Number(params.get('pruebaInstante'));
  const start = Number.isFinite(instant) && instant > 0 && instant < 253402300800000 ? instant : Date.parse(value);
  return value ? { start, elapsed: performance.now() } : null;
})();
function yearNow() {
  return yearPreviewClock ? new Date(yearPreviewClock.start + performance.now() - yearPreviewClock.elapsed) : new Date();
}
function yearCelebration(now = yearNow()) {
  return YearContent.state(now);
}
function yearFireworksAllowed(year = yearCelebration().year) {
  return YearContent.fireworksAllowed(year, yearNow());
}

function promoImageUrl(imageUrl) {
  const source = String(imageUrl || '').trim();
  const githubImage = source.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^?#]+)\?raw=true$/);
  return githubImage ? `https://raw.githubusercontent.com/${githubImage[1]}/${githubImage[2]}` : source;
}

const promoRequests = new Map();

function promoExpiration(value) {
  if (value == null || value === '') return Infinity;
  const expiresAt = typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)
    ? Date.parse(value) : NaN;
  if (Number.isFinite(expiresAt)) return expiresAt;
  console.warn('Fecha de vencimiento inválida en Promos.json:', value);
  return Infinity;
}

function promoIsCurrent(promo, now = Date.now()) {
  return now < promo.expiresAt;
}

function loadActivePromos(url) {
  if (!url) return Promise.resolve([]);
  if (!promoRequests.has(url)) {
    const request = fetch(url, { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const source = await response.text();
      const data = JSON.parse(source.replace(/^\s*\/\*[\s\S]*?\*\//, ''));
      return (data || [])
        .filter(promo => promo?.active)
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map((promo, index) => ({
          title: promo.title || '',
          img: promoImageUrl(promo.imageUrl),
          splashOnly: promo.soloAlAbrir === true,
          expiresAt: promoExpiration(promo.expiraEl),
          filename: promo.filename || `promo-${(promo.order || index) + 1}.jpg`
        }))
        .filter(promo => promo.img);
    });
    promoRequests.set(url, request);
  }
  return promoRequests.get(url).then(promos => promos.filter(promo => promoIsCurrent(promo)));
}

function addSeasonalLogo(logo) {
  const season = currentSeason();
  const scene = document.createElement('canvas');
  scene.className = 'season-logo-scene';
  scene.dataset.season = season;
  scene.width = scene.height = 250;
  scene.setAttribute('role', 'img');
  scene.setAttribute('aria-label', logo.alt || 'Logo PIPJM');
  const ink = scene.getContext('2d');
  if (!ink) return;

  const seal = new Image();
  scene.addEventListener('year-fireworks-ended', () => {
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, scene.width, scene.height);
    drawSeasonLogoScene(ink, seal, season);
  }, { once: true });
  seal.onload = () => {
    drawSeasonLogoScene(ink, seal, season);
    const position = window.APP_CONFIG?.floatingLogo?.position;
    scene.style.setProperty('--logo-left', position?.left || '20px');
    scene.style.setProperty('--logo-bottom', position?.bottom || '20px');
    logo.after(scene);
    logo.hidden = true;
  };
  seal.src = './icons/temporadas/logo.png';
}

function drawSeasonLogoScene(ink, seal, season) {
  ink.scale(2, 2);
  ink.lineJoin = 'round';
  ink.lineCap = 'round';

  function ellipse(x, y, rx, ry, color, outline) {
    ink.beginPath();
    ink.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ink.fillStyle = color;
    ink.fill();
    if (outline) {
      ink.strokeStyle = outline;
      ink.lineWidth = 2.5;
      ink.stroke();
    }
  }

  ellipse(63, 110, 52, 10, '#172a3440');

  if (season === 'summer') {
    ellipse(62, 103, 54, 14, '#f6cd83', '#ad713f');
    ellipse(63, 101, 39, 6, '#e3af61');
    ellipse(101, 30, 12, 12, '#ffd659', '#b8772f');
    ink.strokeStyle = '#825238';
    ink.lineWidth = 4;
    ink.beginPath();
    ink.moveTo(58, 36);
    ink.lineTo(70, 103);
    ink.stroke();
    ink.save();
    ink.translate(57, 75);
    ink.rotate(-.24);
    ellipse(0, 0, 32, 32, '#ffbe53', '#542e30');
    ink.drawImage(seal, -35, -35, 70, 70);
    ink.strokeStyle = '#fff9e0';
    ink.lineWidth = 3;
    ink.beginPath();
    ink.arc(0, 0, 28, 3.7, 4.65);
    ink.stroke();
    ink.restore();

    ink.beginPath();
    ink.moveTo(10, 42);
    ink.bezierCurveTo(21, 7, 74, 4, 103, 36);
    ink.quadraticCurveTo(90, 34, 83, 42);
    ink.quadraticCurveTo(71, 36, 65, 45);
    ink.quadraticCurveTo(51, 39, 46, 47);
    ink.quadraticCurveTo(26, 38, 10, 42);
    ink.fillStyle = '#ef6d57';
    ink.fill();
    ink.strokeStyle = '#7f3430';
    ink.lineWidth = 2.5;
    ink.stroke();
    ink.beginPath();
    ink.moveTo(46, 44);
    ink.quadraticCurveTo(50, 19, 62, 18);
    ink.quadraticCurveTo(73, 26, 83, 40);
    ink.quadraticCurveTo(71, 37, 65, 43);
    ink.quadraticCurveTo(54, 38, 46, 44);
    ink.fillStyle = '#fff1cd';
    ink.fill();
    for (const [x, y] of [[20, 104], [93, 105], [104, 100], [83, 110]]) ellipse(x, y, 2, 1, '#b27c49');
    return;
  }

  if (season === 'winter') {
    ellipse(63, 103, 51, 13, '#f4fbff', '#9fc8e2');
    ellipse(63, 69, 40, 40, '#c2e9fb', '#6ca5c3');
    ink.drawImage(seal, 22, 28, 82, 82);
    for (const [x, y, r] of [[34, 44, 8], [49, 34, 9], [64, 34, 8], [82, 37, 9], [94, 45, 6]]) {
      ellipse(x, y, r, r * .58, '#f6fcff');
    }
    drawWinterRibbon(ink, 62, 29, .63, 1);
  } else if (season === 'spring') {
    ellipse(63, 106, 48, 11, '#8fbd72', '#537c55');
    ink.strokeStyle = '#56844d';
    ink.lineWidth = 5;
    ink.beginPath();
    ink.moveTo(63, 71);
    ink.lineTo(65, 105);
    ink.stroke();
    ellipse(53, 91, 13, 6, '#7db466', '#537c55');
    ellipse(77, 94, 13, 6, '#7db466', '#537c55');
    for (let petal = 0; petal < 9; petal++) {
      const angle = petal * Math.PI * 2 / 9;
      ellipse(63 + Math.cos(angle) * 36, 57 + Math.sin(angle) * 36,
        14, 14, petal % 2 ? '#f08bb0' : '#ffc6d8', '#ae526b');
    }
    ink.drawImage(seal, 30, 24, 66, 66);
  } else if (season === 'autumn') {
    ellipse(64, 105, 52, 12, '#d99a57', '#94603d');
    ink.drawImage(seal, 19, 20, 88, 88);
    const leaves = [0, 1, 2].map(variant => seasonSprite('autumn', variant));
    for (const [index, x, y, size] of [[0, 19, 47, 28], [2, 37, 24, 24], [1, 91, 32, 30], [0, 106, 65, 25], [1, 28, 97, 28], [2, 91, 104, 29]]) {
      ink.drawImage(leaves[index], x - size / 2, y - size / 2, size, size);
    }
  } else {
    ellipse(63, 63, 48, 48, '#243e63', '#e7af56');
    ink.drawImage(seal, 27, 27, 72, 72);
    if (yearFireworksAllowed()) drawNewYearFireworks(ink, 125, 125, .9, true, [
      { x:.21, y:.24, delay:0, color:'#ffd478' },
      { x:.79, y:.29, delay:0, color:'#ff99ab' },
      { x:.76, y:.79, delay:0, color:'#9de4fa' }
    ]);
  }
}

function drawSeasonBadge(season) {
  if (season === 'autumn') return seasonSprite(season);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 72;
  const ink = canvas.getContext('2d');
  if (!ink) return canvas;
  if (season === 'winter') {
    drawWinterRibbon(ink, 36, 31, .56, 1);
  } else if (season === 'new-year' && (puertoRicoDate(yearNow()).month === 12 || yearFireworksAllowed())) {
    drawNewYearFireworks(ink, 72, 100, 1, true, [
      { x:.5, y:.35, delay:0, color:'#ffe497' }
    ]);
  } else if (season === 'spring') {
    ink.translate(36, 35);
    for (let petal = 0; petal < 5; petal++) {
      ink.rotate(Math.PI * 2 / 5);
      ink.fillStyle = petal % 2 ? '#ff98b8' : '#ffd1e1';
      ink.beginPath();
      ink.ellipse(0, -14, 10, 14, 0, 0, Math.PI * 2);
      ink.fill();
    }
    ink.fillStyle = '#f4ad43';
    ink.beginPath();
    ink.arc(0, 0, 7, 0, Math.PI * 2);
    ink.fill();
  } else {
    ink.fillStyle = '#ffdf68';
    ink.beginPath();
    ink.arc(53, 17, 9, 0, Math.PI * 2);
    ink.fill();
    ink.strokeStyle = '#ffe4b5';
    ink.lineWidth = 4;
    ink.beginPath();
    ink.moveTo(31, 33);
    ink.lineTo(27, 63);
    ink.stroke();
    ink.fillStyle = '#fe785b';
    ink.beginPath();
    ink.ellipse(31, 35, 23, 17, 0, Math.PI, Math.PI * 2);
    ink.fill();
    ink.fillStyle = '#fff0c4';
    ink.beginPath();
    ink.ellipse(31, 35, 8, 17, 0, Math.PI, Math.PI * 2);
    ink.fill();
    ink.fillStyle = '#fbc950';
    ink.beginPath();
    ink.arc(51, 53, 11, 0, Math.PI * 2);
    ink.fill();
    ink.fillStyle = '#f38180';
    ink.beginPath();
    ink.ellipse(51, 53, 5, 11, .65, 0, Math.PI * 2);
    ink.fill();
  }
  return canvas;
}

function burstBellEffect(bell) {
  if (seasonalEffectsBlocked) return;
  if (!previewSeason && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  document.querySelector('.bell-season-burst')?.remove();
  const season = currentSeason();
  if (season === 'new-year' && !yearFireworksAllowed()) return;
  const bounds = bell.getBoundingClientRect();
  const burst = document.createElement('div');
  burst.className = 'bell-season-burst';
  burst.dataset.season = season;
  burst.style.left = bounds.left + bounds.width / 2 + 'px';
  burst.style.top = bounds.top + bounds.height / 2 + 'px';
  burst.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 14; index++) {
    const spark = (season === 'new-year' || (season === 'winter' && index % 3 === 0)) &&
      (puertoRicoDate(yearNow()).month === 12 || yearFireworksAllowed());
    const particle = spark ? drawSeasonBadge('new-year') :
      season === 'spring' ? drawSeasonBadge('spring') : seasonSprite(season, index % 3);
    const angle = Math.PI * (1.02 + index / 15 * .78);
    const reach = 50 + (index * 19 % 52);
    particle.style.setProperty('--burst-x', Math.cos(angle) * reach + 'px');
    particle.style.setProperty('--burst-y', Math.sin(angle) * reach + 'px');
    particle.style.setProperty('--burst-turn', (index * 47 % 310 - 155) + 'deg');
    particle.style.setProperty('--burst-delay', (index % 4) * 26 + 'ms');
    burst.appendChild(particle);
  }
  document.body.appendChild(burst);
  setTimeout(() => burst.remove(), 950);
}

function seasonSprite(season, variant = 0) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ink = sprite.getContext('2d');
  if (!ink) return sprite;
  ink.translate(32, 32);
  if (season === 'winter') {
    const crystal = ink.createRadialGradient(-2, -4, 1, 0, 0, 24);
    crystal.addColorStop(0, '#ffffff');
    crystal.addColorStop(0.62, '#f1faff');
    crystal.addColorStop(1, '#789db9');
    ink.strokeStyle = crystal;
    ink.lineWidth = 2;
    ink.shadowColor = '#5b85a9';
    ink.shadowBlur = 3;
    for (let arm = 0; arm < 6; arm++) {
      ink.rotate(Math.PI / 3);
      ink.beginPath();
      ink.moveTo(0, 0);
      ink.lineTo(0, -23);
      ink.moveTo(-7, -18);
      ink.lineTo(0, -12);
      ink.lineTo(7, -18);
      ink.moveTo(-5, -10);
      ink.lineTo(0, -6);
      ink.lineTo(5, -10);
      ink.stroke();
    }
    return sprite;
  }

  const color = ink.createLinearGradient(-18, -18, 17, 19);
  const palettes = {
    summer: ['rgba(248,253,255,.9)', 'rgba(29,149,190,.31)', 'rgba(26,92,137,.78)'],
    spring: ['#ffe8ee', ['#efa5bb', '#f7c0d2', '#db819e'][variant], '#a84264'],
    autumn: ['#ffe19a', ['#ce6b25', '#b34d29', '#dba441'][variant], '#653018']
  };
  palettes[season].forEach((shade, index) => color.addColorStop(index / 2, shade));
  ink.fillStyle = color;
  ink.beginPath();
  if (season === 'summer') {
    ink.moveTo(0, -25);
    ink.bezierCurveTo(4, -12, 19, 3, 12, 15);
    ink.bezierCurveTo(6, 26, -14, 22, -14, 9);
    ink.bezierCurveTo(-14, -1, -4, -14, 0, -25);
  } else if (season === 'autumn') {
    ink.moveTo(-13, 21);
    ink.quadraticCurveTo(-27, 7, -18, -11);
    ink.lineTo(-13, -8);
    ink.quadraticCurveTo(-14, -17, 3, -22);
    ink.lineTo(2, -17);
    ink.quadraticCurveTo(12, -24, 24, -22);
    ink.quadraticCurveTo(23, -7, 16, -1);
    ink.lineTo(21, -2);
    ink.quadraticCurveTo(10, 22, -13, 21);
  } else {
    ink.moveTo(-13, 22);
    ink.bezierCurveTo(-30, 4, -14, -26, 0, -19);
    ink.bezierCurveTo(5, -30, 26, -17, 21, -3);
    ink.bezierCurveTo(17, 10, -1, 20, -13, 22);
  }
  ink.closePath();
  ink.fill();

  ink.strokeStyle = season === 'summer' ? '#ffffffcc' : '#fff0bf88';
  ink.lineWidth = season === 'autumn' ? 1.4 : 2.2;
  ink.beginPath();
  if (season === 'summer') {
    ink.moveTo(-4, -9);
    ink.quadraticCurveTo(-13, 5, -8, 11);
    ink.moveTo(4, 15);
    ink.quadraticCurveTo(9, 14, 10, 10);
  } else {
    ink.moveTo(-17, 26);
    ink.quadraticCurveTo(-4, 4, 15, -15);
    ink.moveTo(-9, 15);
    ink.quadraticCurveTo(-15, 7, -14, -5);
    ink.moveTo(-6, 10);
    ink.quadraticCurveTo(4, 12, 11, 6);
    ink.moveTo(0, 3);
    ink.quadraticCurveTo(-3, -5, 0, -13);
  }
  ink.stroke();
  return sprite;
}

function drawWinterRibbon(ink, x, y, scale, time) {
  ink.save();
  ink.translate(x, y);
  ink.scale(scale, Math.abs(scale));
  ink.rotate(Math.sin(time * 2.2) * .09 - .18);
  const reveal = Math.min(1, Math.max(0, time * 1.5));
  ink.scale(reveal || .01, reveal || .01);
  const satin = ink.createLinearGradient(0, -34, 0, 22);
  satin.addColorStop(0, '#641326');
  satin.addColorStop(.32, '#f57788');
  satin.addColorStop(.56, '#c32746');
  satin.addColorStop(1, '#541124');
  ink.fillStyle = satin;
  ink.strokeStyle = '#ffd0bc';
  ink.lineWidth = .7;

  for (const side of [-1, 1]) {
    ink.save();
    ink.scale(side, 1);
    const sway = Math.sin(time * 2.7 + side) * 8;
    ink.beginPath();
    ink.moveTo(-2, 2);
    ink.bezierCurveTo(16, -29, 49, -36, 54, -21);
    ink.bezierCurveTo(61, 1, 37, 17, -2, 7);
    ink.bezierCurveTo(12, 21, 31, 25, 37 + sway, 59);
    ink.lineTo(25 + sway, 49);
    ink.lineTo(16 + sway, 61);
    ink.bezierCurveTo(22, 37, 0, 28, -5, 9);
    ink.closePath();
    ink.fill();
    ink.stroke();
    ink.strokeStyle = '#ffadba99';
    ink.beginPath();
    ink.moveTo(5, 2);
    ink.bezierCurveTo(25, -4, 43, -17, 50, -19);
    ink.stroke();
    ink.restore();
  }
  ink.fillStyle = '#b51d39';
  ink.beginPath();
  ink.ellipse(0, 3, 10, 8, -.35, 0, Math.PI * 2);
  ink.fill();
  ink.stroke();
  ink.restore();
}

function drawSummerSun(ink, width, time) {
  const scale = Math.min(1.1, width / 380);
  ink.save();
  ink.translate(width - 55 * scale, (57 + Math.sin(time * 2.1) * 4) * scale);
  ink.scale(scale, scale);
  ink.rotate(Math.sin(time * 1.8) * .12 - .12);
  ink.strokeStyle = '#f6a32b';
  ink.lineWidth = 3.5;
  ink.lineCap = 'round';
  for (let ray = 0; ray < 12; ray++) {
    ink.rotate(Math.PI / 6);
    ink.beginPath();
    ink.moveTo(0, -29);
    ink.lineTo(0, -36);
    ink.stroke();
  }
  const gold = ink.createRadialGradient(-9, -11, 2, 0, 0, 28);
  gold.addColorStop(0, '#fff4a5');
  gold.addColorStop(.65, '#ffce4e');
  gold.addColorStop(1, '#f98b24');
  ink.fillStyle = gold;
  ink.beginPath();
  ink.arc(0, 0, 24, 0, Math.PI * 2);
  ink.fill();
  ink.fillStyle = '#172939';
  ink.strokeStyle = '#172939';
  ink.fillRect(-7, -6, 14, 3);
  for (const x of [-11, 11]) {
    ink.beginPath();
    ink.ellipse(x, -3, 8, 6, 0, 0, Math.PI * 2);
    ink.fill();
    ink.fillStyle = '#aee6ed';
    ink.fillRect(x - 4, -6, 4, 1.5);
    ink.fillStyle = '#172939';
  }
  ink.lineWidth = 2.4;
  ink.beginPath();
  ink.moveTo(-7, 9);
  ink.quadraticCurveTo(0, 17, 7, 9);
  ink.stroke();
  ink.restore();
}

const winterBursts = [
    { x:.26, y:.27, delay:0, color:'#ffd478' },
    { x:.74, y:.38, delay:.52, color:'#ff7b9d' },
    { x:.61, y:.17, delay:1.1, color:'#8bdeff' }
];
const newYearBursts = [
  ...winterBursts,
  { x:.18, y:.53, delay:.22, color:'#a7f6d7' },
  { x:.82, y:.59, delay:.32, color:'#d6a5ff' },
  { x:.35, y:.69, delay:.62, color:'#ffb983' },
  { x:.68, y:.73, delay:.75, color:'#fff0a8' }
];

function drawNewYearFireworks(ink, width, height, time, still, displays) {
  const radius = Math.min(width * .36, height * .46);
  for (const [index, burst] of displays.entries()) {
    const age = still ? 1 : time - burst.delay;
    if (age < 0) continue;
    const cycle = age % 2.1;
    const x = burst.x * width;
    const y = burst.y * height;
    ink.save();
    ink.strokeStyle = burst.color;
    ink.lineWidth = 2.2;
    ink.lineCap = 'round';
    if (cycle < .38) {
      const rocketY = y + (height - y) * (1 - cycle / .38) * .8;
      ink.globalAlpha = .8;
      ink.beginPath();
      ink.moveTo(x, rocketY);
      ink.lineTo(x + 2, rocketY + 19);
      ink.stroke();
    } else {
      const phase = (cycle - .38) / 1.72;
      const reach = radius * (1 - Math.exp(-4.2 * phase));
      const flashSize = radius * (.075 + phase * .37);
      const flash = ink.createRadialGradient(x, y, 0, x, y, flashSize);
      flash.addColorStop(0, '#ffffff');
      flash.addColorStop(.24, burst.color);
      flash.addColorStop(1, burst.color + '00');
      ink.globalAlpha = .95 * (1 - phase) ** 5;
      ink.fillStyle = flash;
      ink.fillRect(x - flashSize, y - flashSize, flashSize * 2, flashSize * 2);
      for (let ray = 0; ray < 40; ray++) {
        const angle = ray * Math.PI * 2 / 40 + index;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const distance = reach * (.65 + (ray % 7) * .11);
        const gravity = phase ** 2 * radius * .48;
        const tail = distance * (.41 + phase * .33);
        const tipX = x + dx * distance;
        const tipY = y + dy * distance + gravity;
        const brightness = (1 - phase) ** 1.25 * (.68 + (ray % 3) * .16);
        ink.beginPath();
        ink.moveTo(x + dx * tail, y + dy * tail + gravity * .72);
        ink.lineTo(tipX, tipY);
        ink.globalAlpha = brightness * .34;
        ink.lineWidth = 6;
        ink.strokeStyle = burst.color;
        ink.stroke();
        ink.globalAlpha = brightness;
        ink.lineWidth = 1.8;
        ink.strokeStyle = ray % 5 === 0 ? '#fff8eb' : burst.color;
        ink.stroke();
        if (ray % 3 === 0) {
          ink.fillStyle = '#ffffff';
          ink.globalAlpha = brightness * (.52 + .48 * Math.abs(Math.sin(phase * 30 + ray)));
          ink.beginPath();
          ink.arc(tipX, tipY, 1.5 + (1 - phase) * 1.3, 0, Math.PI * 2);
          ink.fill();
        }
      }
    }
    ink.restore();
  }
}

function addSeasonEffects(surface, season = currentSeason(), { holiday = false, manual = false, celebrationYear = yearCelebration().year } = {}) {
  const effects = document.createElement('canvas');
  effects.className = 'season-effects';
  effects.dataset.season = season;
  effects.setAttribute('aria-hidden', 'true');
  const ink = effects.getContext('2d');
  surface.appendChild(effects);
  if (!ink) return effects;

  const still = !manual && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const fireworks = season === 'new-year';
  if (fireworks) effects.dataset.fireworksYear = String(celebrationYear);
  const decemberFireworks = season === 'winter' &&
    (previewSeason === 'winter' || puertoRicoDate().month === 12);
  const sprites = fireworks ? [] : [0, 1, 2].map(variant => seasonSprite(season, variant));
  const motion = {
    winter: { wind: 35, gravity: .75 },
    spring: { wind: 70, gravity: .85 },
    summer: { wind: 16, gravity: 1.25 },
    autumn: { wind: 145, gravity: .84 }
  }[season];
  const particles = Array.from({ length: still ? 9 : holiday ? 64 : 44 }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: 5 + Math.random() ** 1.6 * (season === 'winter' ? 21 : 34),
    speed: 0.022 + Math.random() * (season === 'summer' ? 0.44 : 0.15),
    angle: Math.random() * 6.28,
    spin: (Math.random() - .5) * (season === 'summer' ? .25 : 2),
    drift: Math.random(),
    push: 0
  }));

  let pointer = null;
  let firstFrame;
  let lastFrame;
  let width = 0;
  let height = 0;
  let density = 0;
  const trackPointer = event => {
    const bounds = effects.getBoundingClientRect();
    pointer = {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
      expires: performance.now() + 750
    };
  };

  function render(now) {
    if (fireworks && !yearFireworksAllowed(celebrationYear)) effects.remove();
    if (!effects.isConnected) {
      window.removeEventListener('pointermove', trackPointer);
      window.removeEventListener('pointerdown', trackPointer);
      return;
    }
    const nextDensity = Math.min(window.devicePixelRatio || 1, 2);
    if (width !== effects.clientWidth || height !== effects.clientHeight || density !== nextDensity) {
      width = effects.clientWidth;
      height = effects.clientHeight;
      density = nextDensity;
      effects.width = Math.round(width * density);
      effects.height = Math.round(height * density);
      ink.setTransform(density, 0, 0, density, 0, 0);
    }
    const delta = lastFrame === undefined ? 0 : Math.min(0.05, (now - lastFrame) / 1000);
    firstFrame ??= now;
    lastFrame = now;
    ink.clearRect(0, 0, width, height);
    if (fireworks || decemberFireworks) {
      drawNewYearFireworks(ink, width, height, (now - firstFrame) / 1000, still,
        fireworks ? newYearBursts : winterBursts);
    }
    if (fireworks) {
      if (!still) requestAnimationFrame(render);
      return;
    }
    const elapsed = now / 1000;

    particles.forEach((particle, index) => {
      const depth = index / particles.length;
      const gust = Math.sin(elapsed * 1.7 - particle.y * 2.2) * motion.wind * depth;
      const x = particle.x * width + gust + Math.sin(now / 1050 + particle.drift * 12) * particle.size + particle.push;
      const y = particle.y * (height + 56) - 28;
      if (pointer && now < pointer.expires && Math.hypot(x - pointer.x, y - pointer.y) < 105) {
        particle.push += (x < pointer.x ? -1 : 1) * 160 * delta;
      }
      particle.push *= Math.exp(-2 * delta);
      particle.y = (particle.y + particle.speed * motion.gravity * delta) % 1;
      particle.angle += particle.spin * delta;
      ink.save();
      ink.translate(x, y);
      ink.rotate(particle.angle);
      ink.globalAlpha = Math.min(.96, .43 + depth * .38);
      ink.scale(.62 + .38 * Math.abs(Math.cos(particle.angle + particle.drift)), 1);
      const size = particle.size;
      if (holiday && index % 3 !== 0) {
        const radius = .75 + size / (depth > .7 ? 5 : 10);
        ink.fillStyle = '#f3fbff';
        ink.shadowColor = depth > .7 ? '#e4f5ffcc' : '#49617cbb';
        ink.shadowBlur = depth > .7 ? 5 : 2;
        ink.beginPath();
        ink.arc(0, 0, radius, 0, Math.PI * 2);
        ink.fill();
      } else {
        ink.drawImage(sprites[index % sprites.length], -size / 2, -size / 2, size, size);
      }
      ink.restore();
    });
    if (holiday && width && height) {
      const age = still ? 1 : (now - firstFrame) / 1000;
      const scale = Math.min(1.28, width / 460);
      drawWinterRibbon(ink, 56 * scale, 61 * scale, scale, age);
      drawWinterRibbon(ink, width - 56 * scale, 63 * scale, -scale, age - .18);
    }
    if (season === 'summer' && width && height) drawSummerSun(ink, width, still ? 0 : (now - firstFrame) / 1000);
    if (!still) requestAnimationFrame(render);
  }

  if (!still) {
    window.addEventListener('pointermove', trackPointer, { passive: true });
    window.addEventListener('pointerdown', trackPointer, { passive: true });
  }
  requestAnimationFrame(render);
  return effects;
}

function playSeasonWelcome(surface, season = currentSeason(), manual = false) {
  if (seasonalEffectsBlocked) return;
  if (surface === document.body) {
    manual ||= Boolean(previewSeason);
    if (!manual && (!['winter', 'summer', 'new-year'].includes(season) || document.querySelector('.scheduled-effect') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)) return;
  }
  const effect = addSeasonEffects(surface, season, { holiday: season === 'winter', manual });
  effect.classList.add('season-welcome');
  if (surface === document.body) effect.classList.add('season-welcome-fixed');
  setTimeout(() => effect.remove(), 5900);
}

async function loadSeasonBackdrop(loader, season) {
  const stage = loader.querySelector('.loader-static');
  if (!stage) return;
  const names = { winter: 'invierno', spring: 'primavera', summer: 'verano', autumn: 'otono' };
  function loadImage(file, className, alt) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.className = className;
      image.alt = alt;
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.fetchPriority = 'high';
      image.src = file;
    });
  }
  let images;
  try {
    if (season === 'normal') {
      images = [await loadImage('./icons/pantalla-carga.jpg', 'season-backdrop', 'Logo PIPJM')];
    } else {
      const seal = loadImage('./icons/temporadas/logo.png', 'season-seal', 'Logo PIPJM');
      images = season === 'new-year' ? [await seal] : await Promise.all([
        loadImage('./icons/temporadas/' + names[season] + '.jpg' + (season === 'summer' ? '?v=5' : ''),
          'season-backdrop', ''), seal
      ]);
    }
  } catch {
    if (season === 'normal') return;
    try { images = [await loadImage('./icons/pantalla-carga.jpg', 'season-backdrop', 'Logo PIPJM')]; }
    catch { return; }
  }
  if (!stage.isConnected || window.__LOADER_DONE__ || loader.classList.contains('has-loader-promo')) return;
  stage.append(...images);
  window.__LOADER_LOGO_UNTIL__ = performance.now() + 1700;
}

function decorateLoader(loader, manifestUrl) {
  const celebration = yearCelebration();
  const season = celebration.phase ? 'new-year' : seasonalEffectsBlocked ? 'normal' : currentSeason();
  loader.dataset.season = season;
  const backdropReady = loadSeasonBackdrop(loader, season);
  const seasonalEffects = seasonalEffectsBlocked && !celebration.phase ? null :
    addSeasonEffects(loader, season, { holiday: season === 'winter', manual: Boolean(previewSeason) });
  const config = window.APP_CONFIG;

  loadActivePromos(manifestUrl).then(catalog => {
    const promos = [...catalog.filter(promo => promo.splashOnly), ...catalog.filter(promo => !promo.splashOnly)];
    function showPromo(index) {
      if (!loader.isConnected || loader.classList.contains('hide') || index >= promos.length) return;
      const promo = promos[index];
      if (!promoIsCurrent(promo)) return showPromo(index + 1);
      const image = new Image();
      image.className = 'loader-promo';
      image.alt = promo.title || 'Promoción';
      image.fetchPriority = 'high';
      image.onload = async () => {
        await backdropReady;
        const started = window.__LOADER_STARTED_AT__ ?? performance.now();
        const show = () => {
          if (!loader.isConnected || window.__LOADER_DONE__ || loader.classList.contains('hide')) return;
          const remaining = promo.expiresAt - Date.now();
          if (remaining <= 0) return showPromo(index + 1);
          const now = performance.now();
          const deadline = started + (config?.loader?.hardFallbackMs ?? 5000);
          if (deadline - now < 1700) return;
          window.__LOADER_PROMO_UNTIL__ = now + Math.min(4000, remaining);
          const surround = image.cloneNode();
          surround.className = 'loader-promo-surround';
          surround.alt = '';
          surround.setAttribute('aria-hidden', 'true');
          loader.append(surround, image);
          loader.classList.add('has-loader-promo');
          if (!yearCelebration().phase) seasonalEffects?.remove();
          if (remaining <= 4000) {
            setTimeout(() => {
              image.remove();
              surround.remove();
              loader.classList.remove('has-loader-promo');
            }, remaining);
          }
        };
        const logoUntil = Math.max(started + 900, window.__LOADER_LOGO_UNTIL__ || 0);
        setTimeout(show, Math.max(0, logoUntil - performance.now()));
      };
      image.onerror = () => showPromo(index + 1);
      image.src = promo.img;
    }
    showPromo(0);
  }).catch(() => {
    // Si el catálogo falla, se mantiene el efecto de temporada.
  });
}

(function(){
  const config = window.APP_CONFIG;
  const security = config?.security;
  const host = location.hostname;
  const allowed = security && (!security.enforceHostCheck ||
    (security.allowedHosts || []).some(domain => host === domain || host.endsWith('.' + domain)));
  const loader = document.getElementById('loader');
  if (allowed && loader && config.loader?.enabled !== false &&
      document.documentElement.dataset.page !== 'year-celebration') {
    decorateLoader(loader, config.promos?.manifestUrl);
  }
})();
