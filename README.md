# PIPJMPR-INC

## Imágenes que solo aparecen al abrir

En `Media-privada/Promo/Promos.json`, agrega un objeto con `"soloAlAbrir": true` al listado de promociones.

```json
{
  "title": "Feliz Navidad",
  "imageUrl": "https://raw.githubusercontent.com/dla-tech/Media-privada/main/Promo/feliz-navidad.jpg",
  "active": true,
  "order": 1,
  "soloAlAbrir": true
}
```

Usa la URL real de la imagen. Los avisos de apertura activos tienen prioridad al cargar la app y se ordenan por `order`. Si ninguno carga, la app prueba las promociones normales. Las entradas marcadas con `soloAlAbrir` quedan fuera de la sección de promociones y de su descarga en conjunto. Para retirar un aviso, cambia `active` a `false`.

## Fecha y hora de vencimiento de una promo

En `Media-privada/Promo/Promos.json`, agrega el campo opcional `expiraEl` a cualquier promo. Por ejemplo, `"expiraEl": "2026-12-24T18:30:00-04:00"` la retira el 24 de diciembre de 2026 a las 6:30 p. m. en Puerto Rico. Usa el formato ISO 8601 con hora y zona horaria (`-04:00` para Puerto Rico).

Al llegar esa hora, la promo desaparece del calendario, queda fuera de las descargas y deja de mostrarse al abrir la app. El registro y su imagen se conservan en GitHub. Las promos sin el campo siguen activas según `active`. Si el navegador suspende la app, esta comprueba el vencimiento al volver a mostrarse.

## Efectos visuales

El panel está en `admin/efectos.html`. En una vista previa servida desde `localhost` o `127.0.0.1`, **Aplicar en este navegador** permite probar la programación en la app del mismo origen. **Guardar configuración** conserva plantillas reutilizables en el navegador. El selector de tema cambia el fondo de la vista previa para ajustar contraste.

La app y el panel comparten el renderizador Canvas 2D. Durante el inicio, el mismo efecto continúa de la pantalla de carga a la promoción y termina al entrar a la app. Las programaciones nuevas se aplican a ambas fases. Las programaciones anteriores de toda la app o de promociones también se muestran durante el inicio. Si coinciden varias programaciones, tiene prioridad la de inicio más reciente. Las horas del editor corresponden a Puerto Rico.

La app escucha las programaciones habilitadas en Cloud Firestore y guarda una copia en el navegador para cargar el efecto desde el inicio en visitas siguientes. La primera visita depende de que Firestore responda antes de que desaparezca la pantalla de carga. Las fechas se evalúan en el dispositivo. Una programación ya descargada puede empezar o terminar sin conexión.

## Diseñar con IA

En **Efectos visuales → Diseñar con IA**, un administrador describe el efecto y genera una propuesta de animación, colores y ajustes de partículas. **Aplicar al editor** actualiza la vista previa y permite ajustar la propuesta, revisar el horario y decidir cuándo publicar. El editor manual está disponible independientemente del servicio de IA.

La propuesta se genera con GPT-4.1 mini desde una función de Firebase. La función comprueba el mismo rol administrativo que usa el panel y lee la clave desde Secret Manager. Solo envía a OpenAI el texto de la descripción y las instrucciones de diseño. El código de la función vive en `functions/`.

Para habilitar la IA, el proyecto de Firebase debe tener Cloud Functions disponible y una clave de API de OpenAI con acceso al modelo. Ejecuta los siguientes comandos desde la raíz, usando el mismo proyecto de Firebase que indica `config/config.js`. Introduce la clave cuando la CLI solicite el valor del secreto.

```sh
firebase functions:secrets:set OPENAI_API_KEY --project miappiglesia-c703a
firebase deploy --only functions:visual-effects --project miappiglesia-c703a
```

[Funciones invocables de Firebase](https://firebase.google.com/docs/functions/callable) · [Secretos de Firebase](https://firebase.google.com/docs/functions/config-env) · [Respuestas estructuradas de OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs)

## Habilitar publicación en Firebase

1. En Firebase Authentication, habilita Google y autoriza el dominio de la app. Para probar el acceso administrativo en local, autoriza también el dominio local que uses.
2. Desde un entorno de confianza con Firebase Admin SDK, concede el claim `visualEffectsAdmin: true` a la cuenta autorizada por su UID. Conserva cualquier claim existente al actualizarlo. El editor verifica el claim al iniciar sesión.
3. Incorpora el bloque de [config/visual-effects.rules](config/visual-effects.rules) a las reglas vigentes de Cloud Firestore, dentro del bloque `match /databases/{database}/documents`. Conserva las reglas de notificaciones y revisa que las reglas generales del proyecto no permitan escrituras anónimas en `visualEffects`.
4. En el panel, entra con la cuenta autorizada y selecciona **Publicar programación**. Para apagar una programación publicada, cárgala, desmarca **Activado** y vuelve a publicar.

Con la app y las reglas desplegadas una vez, las programaciones posteriores se administran desde el panel y se distribuyen por Firestore.

Documentación de Firebase sobre [claims de acceso](https://firebase.google.com/docs/auth/admin/custom-claims), [inicio de sesión con Google](https://firebase.google.com/docs/auth/web/google-signin) y [actualizaciones en tiempo real](https://firebase.google.com/docs/firestore/query-data/listen).
