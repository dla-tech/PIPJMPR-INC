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

## Despedida de año y Año Nuevo automáticos

Cada 31 de diciembre, de 00:00 a medianoche (hora de Puerto Rico), la portada de carga y la promoción de apertura muestran arriba las horas, minutos y segundos que faltan para el nuevo año. La sección de promociones también muestra el conteo. Se calcula con el reloj del dispositivo cada segundo y se recalcula al volver a la app.

El 1 de enero completo, hasta las 23:59:59, la portada muestra «¡Feliz año!» con el año actual. Los fuegos artificiales se apagan a las 23:50:00 de Puerto Rico. El 2 de enero vuelve la temporada normal. Esta portada especial tiene prioridad sobre el bloqueo de estaciones y los efectos programados de inicio. Respeta la preferencia de movimiento reducido con fuegos estáticos.

El año, los colores, la orientación de los destellos del fondo y el tono de los fuegos cambian automáticamente cada año, sin imágenes nuevas ni servicios de IA. Por ejemplo, el 31 de diciembre de 2026 cuenta hacia 2027 y el 1 de enero muestra 2027. La precisión depende de que el reloj del dispositivo sea correcto.

## Pantalla de felicitación desde una notificación

La URL `celebracion.html?ano=2027` abre únicamente la felicitación, con el logo delante de los fuegos, explosión inicial y un versículo anual Reina-Valera 1960 con su cita. Permanece abierta sin avanzar al calendario ni mostrar promociones. El parámetro `ano` conserva el año del mensaje incluso si se abre después del 1 de enero; sin parámetro se calcula el año actual (o el entrante el 31 de diciembre).

La función `sendAnnualNewYear` incluye en `data.url` la URL HTTPS de esta página con el año correspondiente. El service worker abre esta ruta también cuando ya hay una ventana de la app abierta. La pantalla no envía notificaciones por sí misma: la función programada requiere un despliegue inicial de Firebase.

## Logo interactivo el 31 y el 1

El 31 de diciembre, tocar el logo flotante (también su versión de temporada) abre el conteo en una pantalla completa sobre la app. Al tocar cualquier parte de esa pantalla, o pulsar Escape, se cierra y vuelve a la misma app sin recargarla. Si llega medianoche mientras está abierta, cambia a la felicitación, el versículo del nuevo año y la gran explosión de estelas. El 1 de enero el logo abre directamente la felicitación. El 2 deja de abrirla y cualquier pantalla del logo que siga abierta se cierra. Todas las fechas se evalúan en Puerto Rico.

El enlace de notificación conserva su pantalla de felicitación independiente; no pasa automáticamente al calendario. `celebracion.html?modo=live` es el modo usado por el logo, ligado a la fecha real. Para probar en localhost, abre `index.html?pruebaAno=despedida`, `?pruebaAno=medianoche` (últimos 15 segundos), `?pruebaAno=nuevo`, `?pruebaAno=futuro` o `?pruebaAno=fin` (últimos 15 segundos del 1). Este reloj de prueba se ignora en el dominio publicado.

## Versículos anuales: Reina-Valera 1960

`functions/year-content.js` comparte calendario y selección de versículos entre la app y Firebase. La selección rota en un ciclo de tres años, sin repetir el versículo del año anterior: Números 6:24 en 2027, Salmos 23:1 en 2028 y Proverbios 16:3 en 2029. En 2030 vuelve a comenzar el ciclo. Los textos son fijos y verificados, no generados ni parafraseados; el saludo de la iglesia se presenta separado de la cita.

Fuentes: [Números 6:24](https://www.biblegateway.com/passage/?search=Numeros+6%3A24&version=RVR1960), [Salmos 23:1](https://www.biblegateway.com/passage/?search=Salmos+23%3A1&version=RVR1960), [Proverbios 16:3](https://www.biblegateway.com/passage/?search=Proverbios+16%3A3&version=RVR1960). Reina-Valera 1960 © Sociedades Bíblicas en América Latina, 1960; renovado © Sociedades Bíblicas Unidas, 1988.

## Activar el aviso anual de Firebase (un despliegue inicial)

`functions/new-year-schedule.js` programa `sendAnnualNewYear` para el 1 de enero a las 00:00, zona `America/Puerto_Rico`. El año y la cita se calculan automáticamente. Usa los tokens existentes de `fcmTokens` del dominio configurado; omite tokens desactivados y registros de localhost. En iPhone requiere la app instalada en la pantalla de inicio y permiso de notificaciones. La llegada depende de la red y del sistema operativo.

Primero publica los archivos web, incluida `celebracion.html` y `functions/year-content.js`, para que el destino exista. Con Firebase CLI autenticada y el proyecto habilitado para Cloud Functions/Cloud Scheduler (plan Blaze):

```sh
firebase deploy --only functions:visual-effects:sendAnnualNewYear --project miappiglesia-c703a
```

`NEW_YEAR_APP_URL` tiene como valor predeterminado `https://dla-tech.github.io/PIPJMPR-INC/`; si cambia el alojamiento, configura la nueva URL base con su ruta y barra final. Los recibos por token y año se guardan en `newYearDeliveries/{year}/tokens/{hash}`. Mantén esa colección sin acceso de clientes en las reglas de Firestore (solo Admin SDK); el fragmento `config/new-year.rules` debe incorporarse a las reglas existentes, sin reglas generales que concedan acceso a esa ruta.

El envío procesa páginas de 100 tokens y registra los aceptados para evitar repetirlos en reintentos normales. Los tokens inválidos se omiten en intentos posteriores; los errores temporales pueden reintentarse hasta cinco veces durante seis horas. El tag estable agrupa repeticiones. Una caída entre la aceptación de FCM y el registro del recibo puede producir una entrega repetida: no se promete entrega exactamente una vez. Los mensajes pendientes caducan al finalizar el 1 de enero. Las pruebas locales no envían notificaciones reales.

```sh
node --test functions/new-year.test.js tests/year-notification.test.js
```

Documentación: [funciones programadas de Firebase](https://firebase.google.com/docs/functions/schedule-functions).

Los fuegos artificiales, incluida la explosión inicial, se apagan el 1 de enero a las **23:50:00 de Puerto Rico**. La felicitación y el acceso desde el logo permanecen hasta medianoche. El corte se comprueba también en pantallas abiertas, al volver del segundo plano y en enlaces de notificaciones antiguas. En localhost, `?pruebaAno=fuegos` permite verificar los últimos 15 segundos antes del corte.
