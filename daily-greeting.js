/* Calendar dates and greetings always use Puerto Rico time. */
(function(root){
  const zone = 'America/Puerto_Rico';
  function dayKey(now) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
    return `${p.year}-${p.month}-${p.day}`;
  }
  function details(now) {
    const key = dayKey(now);
    const [year,month,day] = key.split('-').map(Number);
    const first = new Date(Date.UTC(year,10,1)).getUTCDay();
    const thanksgiving = 1 + (4-first+7)%7 + 21;
    const special = month===12 && day===31 || month===1 && day===1;
    const title = month===11 && day===thanksgiving ? 'Dad gracias a Dios en todo tiempo' : month===12 ? '¡Feliz Navidad!' : 'Dios te bendiga';
    const start = new Date(`${key}T00:00:00-04:00`);
    start.setTime(start.getTime()+86400000);
    return {special,title,start,end:new Date(start.getTime()+86400000),key:dayKey(start)};
  }
  function services(items, key) {
    return items.filter(event => event.status!=='cancelled' &&
      (event.start?.date || (event.start?.dateTime && dayKey(new Date(event.start.dateTime))))===key &&
      /culto|escuela\s+b[ií]blica|altar\s+familiar/i.test(event.summary || '') && !/no\s+hay\s+culto/i.test(event.summary || ''));
  }
  let active;
  function open(trigger) {
    if(active) return;
    const info = details(typeof yearNow==='function' ? yearNow() : new Date());
    if(info.special) return;
    const dialog = document.createElement('dialog');
    dialog.className='daily-greeting';
    dialog.setAttribute('aria-labelledby','daily-greeting-title');
    dialog.innerHTML='<div class="daily-greeting-card"><img src="./icons/temporadas/logo.png" alt="PIPJM" width="120" height="120"><h2 id="daily-greeting-title"></h2><p class="daily-greeting-date"></p><div class="daily-greeting-events" role="status" aria-live="polite">Consultando los cultos de mañana…</div><p>Con amor, tu iglesia PIPJM.</p><button type="button">Toca para volver a la app</button></div>';
    dialog.querySelector('h2').textContent=info.title;
    dialog.querySelector('.daily-greeting-date').textContent='Mañana, '+new Intl.DateTimeFormat('es-PR',{timeZone:zone,weekday:'long',day:'numeric',month:'long'}).format(info.start);
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    function close(){clearTimeout(timeout);controller.abort();dialog.close();dialog.remove();active=null;trigger?.focus({preventScroll:true});}
    dialog.addEventListener('click',close);
    dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
    document.body.append(dialog);active=dialog;dialog.showModal();
    (async()=>{
      const output=dialog.querySelector('.daily-greeting-events');
      try{
        const cfg=window.APP_CONFIG?.calendars?.google;
        if(!cfg?.calendarId || !cfg.apiKey) throw new Error('Calendar unavailable');
        const url=new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(cfg.calendarId)+'/events');
        const query={singleEvents:'true',orderBy:'startTime',timeMin:info.start.toISOString(),timeMax:info.end.toISOString(),key:cfg.apiKey,maxResults:'250'};
        Object.entries(query).forEach(([key,value])=>url.searchParams.set(key,value));
        let items=[];
        do {
          const response=await fetch(url,{cache:'no-store',signal:controller.signal});
          if(!response.ok) throw new Error('Calendar unavailable');
          const data=await response.json();items.push(...(data.items || []));
          if(!data.nextPageToken) break;
          url.searchParams.set('pageToken',data.nextPageToken);
        } while(true);
        if(!dialog.isConnected) return;
        const list=services(items,info.key);
        output.replaceChildren();
        if(!list.length) output.textContent='No hay cultos programados para mañana en el calendario.';
        list.forEach(event=>{
          const row=document.createElement('section');
          const title=document.createElement('h3');title.textContent=event.summary;
          const time=document.createElement('p');time.textContent=event.start.dateTime
            ? new Intl.DateTimeFormat('es-PR',{timeZone:zone,hour:'numeric',minute:'2-digit'}).format(new Date(event.start.dateTime)) : event.start.date ? 'Todo el día' : 'Horario por confirmar';
          row.append(title,time);
          if(event.location){const location=document.createElement('p');location.textContent=event.location;row.append(location);}
          output.append(row);
        });
      }catch(_){if(dialog.isConnected) output.textContent='No pudimos consultar el calendario. Revisa tu conexión y vuelve a tocar el logo.';}
      finally{clearTimeout(timeout);}
    })();
  }
  if(typeof module==='object' && module.exports) module.exports={details,services};
  else root.DailyGreeting={open};
})(typeof window==='undefined'?globalThis:window);
