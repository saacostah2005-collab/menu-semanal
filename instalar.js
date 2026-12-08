/* ============================================================
   WeekMenuIA — instalar la app en el celular.
   • Registra el service worker (sw.js).
   • Muestra una barra «Instala WeekMenuIA» abajo:
       Android/Chrome: botón «Instalar» que abre el aviso del celular.
       iPhone/iPad: explica «Compartir → Agregar a inicio».
   • No aparece si ya se abrió desde el ícono, ni por 15 días después
     de tocar «Ahora no».
   • Cualquier elemento con data-instalar="1" también abre la instalación.
   ============================================================ */
(function(){
  if('serviceWorker' in navigator){
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }

  const LLAVE = 'wmInstalarNoHasta';
  const instalada = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esCelular = esIOS || /android|mobile/i.test(navigator.userAgent);
  // Navegador dentro de WhatsApp, Facebook, Instagram, etc.: ahí no se puede instalar
  const enOtraApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|; wv\)|TikTok|Messenger/i.test(navigator.userAgent);
  let aviso = null;   // evento beforeinstallprompt guardado
  let barra = null;

  function pospuesta(){
    try{ return Date.now() < Number(localStorage.getItem(LLAVE) || 0); }catch(e){ return false; }
  }
  function posponer(){
    try{ localStorage.setItem(LLAVE, String(Date.now() + 15 * 864e5)); }catch(e){}
  }

  function estilos(){
    if(document.getElementById('wm-inst-css')) return;
    const s = document.createElement('style');
    s.id = 'wm-inst-css';
    s.textContent = `
      .wm-inst{position:fixed; left:12px; right:12px; bottom:calc(12px + env(safe-area-inset-bottom,0px)); z-index:9999;
        max-width:520px; margin:0 auto; display:flex; align-items:center; gap:12px; padding:12px 12px 12px 14px;
        background:var(--surface,#fff); color:var(--ink,#17251C); border:1px solid var(--line,#E3E7E3); border-radius:18px;
        box-shadow:0 12px 32px -8px rgba(18,61,39,.35); font-family:var(--font,system-ui,sans-serif);
        transform:translateY(calc(100% + 30px)); opacity:0; transition:transform .45s cubic-bezier(.22,1,.36,1), opacity .3s;}
      .wm-inst.ver{transform:none; opacity:1;}
      .wm-inst img{width:44px; height:44px; border-radius:11px; flex:none;}
      .wm-inst .tx{flex:1; min-width:0; font-size:14px; line-height:1.35;}
      .wm-inst .tx b{display:block; font-size:15px; font-weight:700;}
      .wm-inst .tx span{color:var(--ink-2,#4B5650);}
      .wm-inst .bt{display:flex; flex-direction:column; gap:4px; flex:none;}
      .wm-inst button{font:inherit; cursor:pointer; border:0; border-radius:12px; padding:9px 14px; font-size:14px; font-weight:700;}
      .wm-inst .si{background:var(--brand,#1E5B3A); color:#fff;}
      .wm-inst .no{background:transparent; color:var(--ink-2,#4B5650); font-weight:600; padding:4px 8px; font-size:13px;}
      .wm-inst .ios{display:inline-block; vertical-align:-3px; width:16px; height:16px;}
      @media (prefers-reduced-motion:reduce){ .wm-inst{transition:opacity .2s; transform:none;} }
    `;
    document.head.appendChild(s);
  }

  const ICONO_COMPARTIR = '<svg class="ios" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="Compartir"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';

  function cerrar(){
    if(!barra) return;
    const b = barra; barra = null;
    b.classList.remove('ver');
    setTimeout(() => b.remove(), 450);
  }

  function mostrar(forzar){
    if(instalada() || barra) return;
    if(!forzar && (pospuesta() || !esCelular)) return;
    if(!aviso && !esIOS && !esCelular && !forzar) return;
    estilos();
    barra = document.createElement('div');
    barra.className = 'wm-inst';
    barra.setAttribute('role', 'dialog');
    barra.setAttribute('aria-label', 'Instalar WeekMenuIA');
    let texto, botones;
    if(enOtraApp){
      texto = '<b>Ábrela en tu navegador</b><span>Para instalarla, toca los tres puntos ⋮ de arriba y elige «Abrir en Chrome»' + (esIOS ? ' (o en Safari)' : '') + '.</span>';
      botones = '<button class="no" type="button">Entendido</button>';
    }else if(aviso){
      texto = '<b>Instala WeekMenuIA</b><span>Entra con un toque desde el ícono de tu celular.</span>';
      botones = '<button class="si" type="button">Instalar</button><button class="no" type="button">Ahora no</button>';
    }else if(esIOS){
      texto = '<b>Ponla en tu inicio</b><span>Toca ' + ICONO_COMPARTIR + ' <b style="display:inline;font-size:inherit">Compartir</b> y luego «Agregar a inicio».</span>';
      botones = '<button class="no" type="button">Entendido</button>';
    }else{
      texto = '<b>Instala WeekMenuIA</b><span>Abre el menú ⋮ del navegador y toca «Instalar app» o «Agregar a la pantalla principal».</span>';
      botones = '<button class="no" type="button">Entendido</button>';
    }
    barra.innerHTML = '<img src="icons/icon-192.png" alt=""><div class="tx">' + texto + '</div><div class="bt">' + botones + '</div>';
    document.body.appendChild(barra);
    requestAnimationFrame(() => requestAnimationFrame(() => barra && barra.classList.add('ver')));

    const si = barra.querySelector('.si');
    if(si) si.addEventListener('click', instalar);
    barra.querySelector('.no').addEventListener('click', () => { posponer(); cerrar(); });
  }

  async function instalar(){
    if(!aviso){ mostrar(true); return; }
    const a = aviso; aviso = null;
    cerrar();
    a.prompt();
    try{
      const r = await a.userChoice;
      if(r && r.outcome !== 'accepted') posponer();
    }catch(e){}
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    aviso = e;
    document.querySelectorAll('[data-instalar]').forEach(el => { el.hidden = false; });
    setTimeout(() => mostrar(false), 2500);
  });
  window.addEventListener('appinstalled', () => {
    aviso = null; cerrar();
    document.querySelectorAll('[data-instalar]').forEach(el => { el.hidden = true; });
  });

  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-instalar]');
    if(el){ e.preventDefault(); instalar(); }
  });

  if(esCelular && !instalada()){
    document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-instalar]').forEach(el => { el.hidden = false; }));
    // iPhone: explica enseguida. Android: espera el aviso del celular y, si no llega, explica cómo hacerlo a mano.
    window.addEventListener('load', () => setTimeout(() => mostrar(false), esIOS ? 2500 : 5000));
  }

  window.WMInstalar = { instalar, instalada, mostrar };
})();
