/* Shared by the browser and the scheduled sender. No generated Bible quotations. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YearContent = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const verses = [
    { text: 'Jehová te bendiga, y te guarde;', reference: 'Números 6:24' },
    { text: 'Jehová es mi pastor; nada me faltará.', reference: 'Salmos 23:1' },
    { text: 'Encomienda a Jehová tus obras,\nY tus pensamientos serán afirmados.', reference: 'Proverbios 16:3' }
  ];
  const calendar = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Puerto_Rico', year: 'numeric', month: 'numeric', day: 'numeric'
  });
  function state(now = new Date()) {
    const parts = Object.fromEntries(calendar.formatToParts(now).map(part => [part.type, part.value]));
    const year = Number(parts.year);
    const phase = Number(parts.month) === 12 && Number(parts.day) === 31 ? 'eve' :
      Number(parts.month) === 1 && Number(parts.day) === 1 ? 'day' : null;
    const targetYear = phase === 'eve' ? year + 1 : year;
    return {
      phase, year: targetYear,
      seconds: phase === 'eve' ? Math.max(0, Math.ceil(
        (Date.parse(`${targetYear}-01-01T00:00:00-04:00`) - now.getTime()) / 1000)) : 0
    };
  }
  function verseForYear(year) {
    if (!Number.isInteger(year)) throw new TypeError('El año debe ser entero');
    return { ...verses[((year - 2027) % verses.length + verses.length) % verses.length], version: 'RVR1960' };
  }
  function fireworksAllowed(year, now = new Date()) {
    return now.getTime() < Date.parse(`${year}-01-01T23:50:00-04:00`);
  }
  return { state, verseForYear, fireworksAllowed };
});
