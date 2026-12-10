/* Invitation shown only in the installed app, after all startup screens close. */
(function(root){
  const KEY = 'pipjm_notification_remind_after';
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  function eligible({installed, supported, permission, remindAfter, now}) {
    return installed && supported && permission !== 'granted' && now >= remindAfter;
  }
  function mount({activate, installed}) {
    const supported = typeof Notification !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator;
    let remindAfter = 0;
    try { remindAfter = Number(localStorage.getItem(KEY)) || 0; } catch (_) {}
    if (!eligible({installed, supported, permission: supported ? Notification.permission : '', remindAfter, now: Date.now()})) return;
    let shown = false;
    const observer = new MutationObserver(showWhenReady);
    observer.observe(document.body, {childList:true, subtree:true});
    document.addEventListener('visibilitychange', showWhenReady);
    function showWhenReady() {
      if (shown || document.hidden || document.querySelector('#loader, #loader2, #preload-style') || document.documentElement.classList.contains('loading')) return;
      shown = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', showWhenReady);
      if (Notification.permission === 'granted') return;
      const previousFocus = document.activeElement;
      const dialog = document.createElement('dialog');
      dialog.className = 'notification-prompt';
      dialog.setAttribute('aria-labelledby', 'notification-prompt-title');
      dialog.setAttribute('aria-describedby', 'notification-prompt-description');
      dialog.innerHTML = `<img src="./icons/temporadas/logo.png" alt="PIPJM" width="88" height="88">
        <h2 id="notification-prompt-title">Activa las notificaciones 🔔</h2>
        <p id="notification-prompt-description">Recibe avisos de cultos, actividades y mensajes especiales de nuestra iglesia.</p>
        <p class="notification-prompt-status" role="status" aria-live="polite"></p>
        <button type="button" class="notification-prompt-activate">Activar notificaciones</button>
        <button type="button" class="notification-prompt-later">Ahora no</button>`;
      const action = dialog.querySelector('.notification-prompt-activate');
      const later = dialog.querySelector('.notification-prompt-later');
      const status = dialog.querySelector('[role="status"]');
      function close(snooze) {
        if (snooze) { try { localStorage.setItem(KEY, String(Date.now() + WEEK)); } catch (_) {} }
        dialog.close(); dialog.remove(); previousFocus?.focus?.();
      }
      function blocked() {
        action.hidden = true;
        later.textContent = 'Entendido';
        status.textContent = /iPad|iPhone|iPod/.test(navigator.userAgent)
          ? 'Las notificaciones están bloqueadas. Abre Ajustes del iPhone → Notificaciones → esta app y activa «Permitir notificaciones». Después regresa a la app.'
          : 'Las notificaciones están bloqueadas. Abre los ajustes de notificaciones de esta app o los permisos del sitio en tu navegador y permite las notificaciones.';
      }
      later.addEventListener('click', () => close(true));
      dialog.addEventListener('cancel', event => { event.preventDefault(); close(true); });
      action.addEventListener('click', async () => {
        action.disabled = true;
        status.textContent = 'Activando notificaciones…';
        try {
          // Invoke immediately in the user's tap; iOS requires this gesture.
          const token = await activate();
          if (!dialog.isConnected) return;
          if (Notification.permission === 'denied') blocked();
          else if (Notification.permission === 'granted' && token) {
            status.textContent = '¡Listo! Las notificaciones están activadas.';
            action.hidden = true; later.textContent = 'Continuar';
          } else {
            status.textContent = Notification.permission === 'granted'
              ? 'No pudimos completar la activación. Comprueba tu conexión y vuelve a intentarlo.'
              : 'No se activaron las notificaciones. Puedes intentarlo de nuevo o elegir «Ahora no».';
          }
        } catch (_) { status.textContent = 'No pudimos activar las notificaciones. Inténtalo de nuevo.'; }
        finally { action.disabled = false; }
      });
      document.body.append(dialog);
      if (Notification.permission === 'denied') blocked();
      dialog.showModal();
    }
    showWhenReady();
  }
  if (typeof module === 'object' && module.exports) module.exports = {eligible};
  else root.NotificationPrompt = {mount};
})(typeof window === 'undefined' ? globalThis : window);
