/* ============================================================
   WeekMenuIA — aviso de las 16:00 en este celular.
   Muestra en la tarjeta «Mañana» un recuadro para activar, probar o
   apagar la notificación diaria con el menú de mañana.
   Necesita: wm.js (WM), sw.js registrado (instalar.js) y el SQL 09.
   ============================================================ */
(function(){
  // Llave pública del aviso (no es secreta; la privada vive en Supabase)
  const LLAVE_PUBLICA = 'BFrkuG6E-pN5uHImPHSG-kNAYLV_l7kVF2t1wEtPyaXKrkm6V0sTKGAI5Q5oZ88kbMaKAB98yWDc137seeU-qes';

  const soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalada = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

  let nodo = null, cuerpo = null, nota = null, ocupado = false;

  function llaveBytes(b64){
    const s = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s);
    return Uint8Array.from(bin, c => c.charCodeAt(0));
  }
  async function registro(){
    const reg = await navigator.serviceWorker.getRegistration();
    return reg || navigator.serviceWorker.register('sw.js');
  }
  async function suscripcionActual(){
    if(!soporta) return null;
    try{ return await (await registro()).pushManager.getSubscription(); }catch(e){ return null; }
  }
  async function guardar(sub){
    const j = sub.toJSON();
    const { error } = await WM.sb.rpc('guardar_aviso', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    if(error) throw error;
  }

  function boton(txt, cls, fn){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (cls ? ' ' + cls : '');
    b.textContent = txt;
    b.addEventListener('click', async () => {
      if(ocupado) return;
      ocupado = true; b.disabled = true;
      try{ await fn(); }
      catch(err){ decir(WM.esDeRed(err) ? 'No hay conexión. Inténtalo otra vez.' : 'No se pudo: ' + WM.traducir(err), true); }
      finally{ ocupado = false; b.disabled = false; }
    });
    return b;
  }
  function decir(t, error){
    nota.textContent = t || '';
    nota.hidden = !t;
    nota.classList.toggle('err', !!error);
  }

  async function pintar(){
    if(!nodo) return;
    cuerpo.innerHTML = '';
    const tx = document.createElement('div');
    tx.className = 'aviso-tx';
    const acciones = document.createElement('div');
    acciones.className = 'aviso-btns';
    cuerpo.append(tx, acciones);

    if(esIOS && !instalada){
      tx.innerHTML = '<b>Aviso de las 4:00 p. m.</b><span>En iPhone primero pon WeekMenuIA en tu inicio: Compartir → «Agregar a inicio». Luego ábrela desde el ícono y actívalo aquí.</span>';
      return;
    }
    if(!soporta){
      tx.innerHTML = '<b>Aviso de las 4:00 p. m.</b><span>Este navegador no permite avisos. Ábrela en Chrome o instala la app.</span>';
      return;
    }
    if(Notification.permission === 'denied'){
      tx.innerHTML = '<b>Los avisos están bloqueados</b><span>Toca el candado ⓘ junto a la dirección (o Ajustes → Apps → WeekMenuIA → Notificaciones) y permite las notificaciones.</span>';
      return;
    }
    const sub = await suscripcionActual();
    if(sub && Notification.permission === 'granted'){
      nodo.classList.add('on');
      tx.innerHTML = '<b>Aviso activado</b><span>Todos los días a las 4:00 p. m. te llega el menú de mañana en este celular.</span>';
      acciones.append(
        boton('Probar ahora', '', probar),
        boton('Apagar', 'quiet', apagar)
      );
    }else{
      nodo.classList.remove('on');
      tx.innerHTML = '<b>¿Te aviso a las 4:00 p. m.?</b><span>Te llega el menú de mañana y el recordatorio de tener los ingredientes listos.</span>';
      acciones.append(boton('Activar aviso', 'primary', activar));
    }
  }

  async function activar(){
    decir('');
    const permiso = await Notification.requestPermission();
    if(permiso !== 'granted'){ await pintar(); return; }
    const reg = await registro();
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llaveBytes(LLAVE_PUBLICA) });
    await guardar(sub);
    await pintar();
    decir('¡Listo! Toca «Probar ahora» para ver cómo llega.');
  }

  async function probar(){
    decir('Enviando…');
    const { data, error } = await WM.sb.functions.invoke('aviso-manana', { body: { prueba: true } });
    if(error) throw new Error('El aviso todavía no está listo en el servidor');
    if(!data || !data.enviados){
      decir('No llegó: vuelve a activar el aviso en este celular.', true);
      return;
    }
    decir('Enviado. Debería llegarte en unos segundos.');
  }

  async function apagar(){
    decir('');
    const sub = await suscripcionActual();
    if(sub){
      try{ await WM.sb.rpc('quitar_aviso', { p_endpoint: sub.endpoint }); }catch(e){}
      await sub.unsubscribe();
    }
    await pintar();
    decir('Aviso apagado en este celular.');
  }

  /* El recuadro (siempre el mismo, la tarjeta «Mañana» lo vuelve a poner) */
  function obtener(){
    if(!nodo){
      nodo = document.createElement('div');
      nodo.className = 'aviso';
      const ico = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ico.setAttribute('class', 'ico aviso-ico');
      ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = '<use href="#i-bell"/>';
      cuerpo = document.createElement('div');
      cuerpo.className = 'aviso-cuerpo';
      nota = document.createElement('p');
      nota.className = 'aviso-nota';
      nota.hidden = true;
      nota.setAttribute('role', 'status');
      const col = document.createElement('div');
      col.className = 'aviso-col';
      col.append(cuerpo, nota);
      nodo.append(ico, col);
      pintar();
      // Si ya estaba activo, renueva el registro (por si cambió de cuenta o de llaves)
      suscripcionActual().then(s => { if(s && Notification.permission === 'granted') guardar(s).catch(() => {}); });
    }
    return nodo;
  }

  window.WMAviso = { obtener, pintar };
})();
