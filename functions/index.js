const { defineSecret } = require('firebase-functions/params');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
exports.sendAnnualNewYear = require('./new-year-schedule').sendAnnualNewYear;

const apiKey = defineSecret('OPENAI_API_KEY');
const types = ['snow', 'confetti', 'gold', 'sparkles', 'rays', 'stars', 'leaves', 'bubbles'];
const limits = { intensity: [1, 100], speed: [10, 250], size: [25, 250], count: [1, 80], opacity: [5, 100] };
const hexColor = /^#[0-9a-f]{6}$/i;
const properties = {
  name: { type: 'string' },
  type: { type: 'string', enum: types },
  color: { type: 'string' },
  accent: { type: 'string' },
  ...Object.fromEntries(Object.keys(limits).map(key => [key, { type: 'integer' }]))
};

exports.suggestVisualEffect = onCall(
  { secrets: [apiKey], timeoutSeconds: 30, maxInstances: 2, concurrency: 4 },
  async request => {
    if (request.auth?.token.visualEffectsAdmin !== true) {
      throw new HttpsError('permission-denied', 'Se requiere acceso administrativo.');
    }

    const prompt = typeof request.data?.prompt === 'string' ? request.data.prompt.trim() : '';
    if (!prompt || prompt.length > 500) {
      throw new HttpsError('invalid-argument', 'Escribe una descripción de hasta 500 caracteres.');
    }

    let draft;
    try {
      const response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey.value(), 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          model: 'gpt-4.1-mini',
          store: false,
          max_output_tokens: 350,
          instructions: [
            'Diseña un efecto visual para la app de una iglesia según la descripción del administrador.',
            'Devuelve un nombre breve en español y elige una de las ocho animaciones disponibles.',
            'Usa colores hexadecimales #RRGGBB y conserva la legibilidad. 100 de opacidad es totalmente opaco.',
            'Velocidad y tamaño se expresan como porcentajes de su valor normal. Cantidad es el número de partículas.',
            'Respeta estos rangos: ' + JSON.stringify(limits) + '.'
          ].join(' '),
          input: prompt,
          text: {
            format: {
              type: 'json_schema',
              name: 'visual_effect',
              strict: true,
              schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
            }
          }
        })
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const result = await response.json();
      const output = result.output?.find(item => item.type === 'message')?.content
        ?.find(item => item.type === 'output_text');
      if (result.status !== 'completed' || !output) throw new Error('Sin propuesta completa');
      draft = JSON.parse(output.text);
    } catch {
      throw new HttpsError('unavailable', 'No se pudo generar una propuesta. Inténtalo de nuevo.');
    }

    if (!draft || typeof draft.name !== 'string' || !draft.name.trim() || !types.includes(draft.type)
      || !hexColor.test(draft.color) || !hexColor.test(draft.accent)
      || Object.keys(limits).some(key => !Number.isInteger(draft[key]))) {
      throw new HttpsError('unavailable', 'La IA devolvió una propuesta incompleta. Inténtalo de nuevo.');
    }
    draft.name = draft.name.trim().slice(0, 80);
    for (const [key, [min, max]] of Object.entries(limits)) {
      draft[key] = Math.max(min, Math.min(max, draft[key]));
    }
    return draft;
  }
);
