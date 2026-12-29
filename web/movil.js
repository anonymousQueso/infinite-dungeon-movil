'use strict';
/* =====================================================================
   INFINITE DUNGEON · CAPA MÓVIL
   Reglas, daño, enemigos y guardado son los del original. Aquí sólo está lo
   que rodea a la partida: controles táctiles, menús, vibración, botón Atrás,
   copia de seguridad y enlaces de sala.
   Se carga después del juego y justo antes de que arranque.
   ===================================================================== */
const Movil = {
  VERSION: '1.0.0',
  /** NUM lo pone compilar-apk-prueba.ps1 en cada compilación: el número mayor es la versión más nueva. NATIVA sube sólo si el juego necesita algo nuevo de la aplicación (Java o Swift): entonces hay que instalarla a mano. */
  NUM: 202612291545, NATIVA: 2,
  /** Dirección pública de la carpeta «enlace» (https://...). Vacía: se copia un enlace que sólo entiende la aplicación. */
  ENLACE: '',
  g: null, cache: {}, copiaT: 0, sala: '', salaT: 0,

  /* ----- Puente con la aplicación nativa (Android o iOS). En un navegador no hay puente y no pasa nada. ----- */
  nativo: {
    get android() { return window.AppNativa || null; },
    get ios() { const w = window.webkit; return w && w.messageHandlers && w.messageHandlers.app || null; },
    vibrar(ms, f) { try { if (this.android) this.android.vibrar(ms, f); else if (this.ios) this.ios.postMessage({ t: 'vibrar', ms, f }); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } },
    guardar(s) { try { if (this.android) this.android.guardar(s); else if (this.ios) this.ios.postMessage({ t: 'guardar', s }); } catch (e) { } },
    leer() { try { return this.android ? this.android.leer() : window.__copia || ''; } catch (e) { return ''; } },
    pegar(s) { if (this.android) this.android.portapapeles(s); else if (this.ios) this.ios.postMessage({ t: 'portapapeles', s }); else return navigator.clipboard.writeText(s); return Promise.resolve(); },
    pedirSala() { try { return this.android ? this.android.sala() : ''; } catch (e) { return ''; } },
    /* Actualizaciones. Las aplicaciones anteriores a la 2 no saben instalarlas. En un navegador, 0. */
    get nativa() { try { return this.android ? this.android.nativa ? this.android.nativa() : 1 : this.ios ? window.__nativa || 1 : 0; } catch (e) { return 1; } },
    instalar(o) { if (this.android) this.android.instalar(JSON.stringify(o)); else this.ios.postMessage({ t: 'instalar', archivos: o }); },
    arrancado() { try { if (this.nativa < 2) return; if (this.android) this.android.arrancado(); else this.ios.postMessage({ t: 'arrancado' }); } catch (e) { } },
    descargar() { try { if (this.android) this.android.descargar(); else this.ios.postMessage({ t: 'descargar' }); } catch (e) { } }
  },

  /* ----- Ajustes propios del móvil: se guardan junto a los demás ----- */
  AJ: { vib: true, flot: true, tam: .5, opa: .75 },
  aj(k) { const s = this.g && this.g.meta.set; return s && s[k] !== undefined ? s[k] : this.AJ[k]; },
  aplicar() {
    const r = document.documentElement.style, h = Math.min(innerHeight, innerWidth); // el tamaño se adapta a la altura de la pantalla
    r.setProperty('--k', (Math.max(.8, Math.min(1.5, h / 375)) * (.8 + this.aj('tam') * .4)).toFixed(3)); r.setProperty('--op', (.25 + this.aj('opa') * .75).toFixed(2));
    document.body.classList.toggle('fija', !this.aj('flot'));
  },

  /* ----- Copia de seguridad: el sistema puede vaciar los datos web, los de la aplicación no ----- */
  restaurar() {
    const P = SaveSystem.K; try { if (localStorage.getItem(P + 'meta')) return; const s = this.nativo.leer(), o = s && JSON.parse(s); if (o) for (const k of Object.keys(o)) if (k.startsWith(P) && typeof o[k] === 'string') localStorage.setItem(k, o[k]); } catch (e) { console.warn('Copia', e); }
  },
  copiar(ya) {
    clearTimeout(this.copiaT); if (!ya) { this.copiaT = setTimeout(() => this.copiar(true), 1500); return; }
    try { const o = {}, P = SaveSystem.K; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(P)) o[k] = localStorage.getItem(k); } this.nativo.guardar(JSON.stringify(o)); } catch (e) { }
  },

  /* ----- Vibración: acompaña a los sonidos importantes ----- */
  VIB: { hurt: [35, 200], crit: [12, 90], boom: [28, 140], boss: [140, 220], bossdie: [260, 255], level: [40, 140], ach: [30, 120], dodge: [8, 60], block: [14, 110], over: [220, 230], door: [22, 110], no: [18, 70] }, vibT: 0,
  sonido(id) { const v = this.VIB[id], t = performance.now(); if (!v || !this.g || !this.aj('vib') || document.hidden || t - this.vibT < 70 && v[0] < 100) return; this.vibT = t; this.nativo.vibrar(v[0], v[1]); },

  /* ----- Botón Atrás de Android. Devuelve «salir» sólo en el menú principal. ----- */
  atras() {
    const g = this.g; if (!g) return 'salir'; const u = g.ui, s = u.screen; if (u.fading) return 'nada';
    if (!s) { if (g.state === 'play' && (!g.player.dead || g.co)) u.open('pause'); return 'nada'; }
    if (s === 'menu') return 'salir'; if (s === 'gameover') { u.act('tomenu'); return 'nada'; } if (s === 'levelup' || s === 'relic') return 'nada';
    g.audio.play('ui'); u.act('back'); return 'nada';
  },

  /** Márgenes seguros (muesca y esquinas) que mide Android, en píxeles de página. */
  margenes(i, a, d, b) { const r = document.documentElement.style; r.setProperty('--ni', i + 'px'); r.setProperty('--na', a + 'px'); r.setProperty('--nd', d + 'px'); r.setProperty('--nb', b + 'px'); },

  /* ----- Arranque: la primera vez que se abre una pantalla el juego ya existe ----- */
  iniciar(g) {
    this.g = g; document.body.classList.add('movil'); g.input.enableTouch(); this.aplicar(); this.controles(); addEventListener('resize', () => this.aplicar());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.soltar(); this.copiar(true); } });
    // iOS deja el audio «interrumpido» tras una llamada: el siguiente toque lo recupera.
    addEventListener('pointerdown', () => { const c = g.audio.ctx; if (c && c.state === 'interrupted') c.resume(); }, true);
    this.pedirSala(); Actualiza.iniciar();
  },

  /* ----- Invitaciones: un enlace lleva directamente a la sala ----- */
  enlace(id) { return this.ENLACE ? this.ENLACE.replace(/#.*$/, '') + '#' + id : 'infinitedungeon://sala/' + id; },
  /** Saca el código de un enlace pegado entero; si ya era un código, lo deja igual. */
  codigo(t) { t = String(t || '').trim(); const m = t.match(/(?:sala\/|#)([A-Za-z0-9_-]+)/); return m ? m[1] : t; },
  pedirSala() { const id = this.nativo.pedirSala(); if (id) this.invitar(id); },
  /** Llega una invitación: se espera a que el juego esté listo y se entra. */
  invitar(id) {
    if (!/^[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)*$/.test(id) || id.length > 80) return; this.sala = id; clearInterval(this.salaT);
    this.salaT = setInterval(() => { const g = this.g; if (!g || !g.ui.screen && g.state !== 'play' || g.ui.fading) return; clearInterval(this.salaT); const s = this.sala; this.sala = ''; this.entrar(s); }, 150);
  },
  entrar(id) {
    const g = this.g, ui = g.ui, N = g.net; if (N && !N.over && (N.host ? N.id : N.to) === id) return;
    const ir = () => { if (g.co || g.net) Coop.act(ui, 'leave'); else if (g.state === 'play') ui.act(g.player && g.player.dead ? 'tomenu' : 'saveexit'); Coop.act(ui, 'open'); Coop.form.id = id; Coop.act(ui, 'join'); };
    if (g.co && !g.co.done) return ui.confirm(N && N.host ? 'Te han invitado a otra sala. Si aceptas, esta partida se guarda y se cierra para todos.' : 'Te han invitado a otra sala. Si aceptas, los demás seguirán sin ti y tu personaje se queda guardado en esta partida.', 'Aceptar', ir); ir();
  },
  soltar() { const I = this.g.input; I.stick.id = I.atk.id = null; I.stick.x = I.stick.y = 0; $('#sknob').style.transform = ''; this.base(null); },

  /* ----- Controles ----- */
  controles() {
    const g = this.g, T = $('#touch'), ic = (id, c) => '<img alt="" src="' + iconURL(id, 0, 0, c) + '">', cont = '<i class="cd"></i><u></u><s></s>';
    $('#tatk').innerHTML = '<img alt=""><i class="pt"></i>'; $('#tatk').setAttribute('aria-label', 'Atacar');
    $('#tdod').innerHTML = ic('wing') + cont; $('#tdod').setAttribute('aria-label', 'Esquivar');
    for (const id of ['tq', 'tr', 'tf', 'tv']) $('#' + id).innerHTML = '<img alt="">' + cont;
    $('#tp1').innerHTML = ic('pocion', CONS.vida.ic[1]) + cont; $('#tp2').innerHTML = ic('pocion', CONS.mana.ic[1]) + cont; $('#tp3').innerHTML = '<img alt="">' + cont;
    $('#tuse').innerHTML = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M6 1h2v6h1V4h2v3h1V5h2v6h-1v2h-1v2H6v-2H5v-2H4v-1H3V9H2V7h2v1h1v1h1z"/></svg>'; $('#tuse').setAttribute('aria-label', 'Interactuar');
    $('#tinv').innerHTML = ic('chest'); $('#tinv').setAttribute('aria-label', 'Inventario'); $('#tpau').innerHTML = '<b class="pz"></b>'; $('#tpau').setAttribute('aria-label', 'Pausa');
    const a = document.createElement('button'); a.className = 'tb'; a.id = 'tsp'; a.setAttribute('aria-label', 'Repartir puntos de habilidad'); a.innerHTML = ic('star') + '<s></s>'; T.append(a);
    const toca = (el, fn) => el.addEventListener('pointerdown', e => { e.preventDefault(); if (g.state === 'play' && !g.ui.screen) fn(); });
    toca(a, () => g.ui.toggle('tree')); toca($('#mini'), () => g.ui.toggle('map')); toca($('#face'), () => g.ui.toggle('stats')); toca($('#prompt'), () => g.interact());
    // La palanca nace donde apoyas el pulgar. Se coloca antes de que el juego calcule la dirección.
    $('#stick').addEventListener('pointerdown', e => { if (this.aj('flot')) this.base(e); }, true); for (const n of ['pointerup', 'pointercancel']) $('#stick').addEventListener(n, () => this.base(null));
  },
  base(e) { const b = $('#sbase'); if (!e) { b.style.left = b.style.top = b.style.bottom = ''; b.classList.remove('on'); return; } const p = $('#stick').getBoundingClientRect(), r = b.offsetWidth / 2, m = r * .8; b.style.left = Math.max(m, e.clientX - p.left) - r + 'px'; b.style.top = Math.min(p.height - m, e.clientY - p.top) - r + 'px'; b.style.bottom = 'auto'; b.classList.add('on'); },
  /** Sólo toca la página cuando el valor cambia. */
  pon(k, v, fn) { if (this.cache[k] !== v) { this.cache[k] = v; fn(v); } },
  boton(id, d) {
    let E = this.cache['$' + id]; if (!E) { const e = $('#' + id); E = this.cache['$' + id] = { e, i: e.querySelector('img'), c: e.querySelector('.cd'), u: e.querySelector('u'), s: e.querySelector('s') }; }
    if (d.img !== undefined) this.pon(id + 'i', d.img, v => { E.i.src = v; }); this.pon(id + 'c', Math.round(Math.max(0, Math.min(1, d.cd || 0)) * 50) * 2, v => E.c.style.setProperty('--p', v + '%'));
    this.pon(id + 'u', d.t > 0 ? d.t < 1 ? dec(d.t) : String(Math.ceil(d.t)) : '', v => E.u.textContent = v); if (d.n !== undefined) this.pon(id + 's', d.n, v => E.s.textContent = v); this.pon(id + 'x', d.off ? 'off' : d.cd > 0 ? 'espera' : 'listo', v => { E.e.classList.remove('off', 'espera', 'listo'); E.e.classList.add(v); });
  },
  hud() {
    const g = this.g, p = g.player, S = p.skills, I = g.input; ['tq', 'tr', 'tf', 'tv'].forEach((id, i) => { const m = S.cost(i); this.boton(id, { img: iconURL(SKILLS[S.ids[i]].ic), cd: S.cd[i] / S.max(i), t: S.cd[i], n: m, off: p.mp < m }); });
    this.boton('tdod', { cd: p.dodgeCd / (p.rel('reloj') ? 1.2 : .85) }); const v = p.bag.count('vida'), m = p.bag.count('mana'), k = g.quickKind(), n = k ? p.bag.count(k) : 0;
    this.boton('tp1', { cd: p.potT / 14, t: p.potT, n: v, off: !v }); this.boton('tp2', { cd: p.manT / 15, t: p.manT, n: m, off: !m }); this.boton('tp3', { img: k ? urlOf(Item.icon({ c: 'co', kind: k })) : iconURL('bomba'), n, off: !k });
    const w = p.eq.slots.arma, a = w ? urlOf(Item.icon(w)) : iconURL('fist'); this.pon('arma', a, v => $('#tatk img').src = v); this.pon('cerca', !!g.near && !g.ui.screen, v => $('#tuse').classList.toggle('ver', v));
    this.pon('sp', p.sp && S.can() ? p.sp : 0, v => { $('#tsp').classList.toggle('ver', !!v); $('#tsp s').textContent = v || ''; });
    const on = I.atk.id !== null, d = Math.hypot(I.atk.x, I.atk.y), q = on && d > 14 ? Math.min(1, 36 / d) : 0; this.pon('punto', q ? Math.round(I.atk.x * q) + 'px,' + Math.round(I.atk.y * q) + 'px' : '', v => { const e = $('#tatk .pt'); e.style.transform = v ? 'translate(' + v + ')' : ''; e.style.opacity = v ? 1 : 0; });
  },

  /* ----- Textos pensados para teclado y ratón ----- */
  texto(h) {
    return h.replace(/Continuar en la planta (\d+)<\/button>/, 'Continuar · P. $1</button>').replace(/<kbd>tecla \d<\/kbd>/g, '').replace(/ · tecla \d/g, '').replace(/<span class="gold">[QRFV]<\/span> /g, '').replace('<span class="gold">Espacio</span> Esquivar', '<span class="gold">Esquivar</span>')
      .replace('Todo queda en este navegador: si borras sus datos, se pierde.', 'Todo queda en este dispositivo: si borras los datos de la aplicación, se pierde.').replace('Pasa por encima de un objeto para compararlo con lo que llevas. Haz clic para dejarlo fijo.', 'Toca un objeto para ver sus detalles y compararlo con lo que llevas.')
      .replace('Tu ordenador hará de anfitrión.', 'Tu dispositivo hará de anfitrión.').replace('Os conectáis directamente de un navegador a otro', 'Os conectáis directamente de un dispositivo a otro')
      .replace('contenido en un único archivo', 'ahora también en tu bolsillo').replace('cada vez que abres el juego. Jugando en solitario no se descarga nada; el multijugador conecta los navegadores entre sí con PeerJS.', 'cada vez que abres el juego. En solitario se juega sin conexión; el multijugador conecta los dispositivos entre sí con PeerJS (licencia MIT).')
      .replace('<label for="cm">Identificador de invitación</label><p class="dim">Cópialo y envíaselo a tus amigos por el medio que queráis.</p>', '<label for="cm">Invita a tus amigos</label><p class="dim">Envíales el enlace: al abrirlo entran directamente en esta sala. El código sirve para unirse a mano.</p>')
      .replace('<button class="btn pri" data-a="co-copy" data-af>Copiar</button>', '<button class="btn pri" data-a="co-link" data-af>Copiar enlace</button><button class="btn" data-a="co-copy">Copiar código</button>')
      .replace('Recibirás un identificador para pasárselo a los demás.', 'Recibirás un enlace para pasárselo a los demás.').replace('Identificador de invitación</label>', 'Enlace o código de invitación</label>').replace('placeholder="Pega aquí el identificador"', 'placeholder="Pega aquí el enlace o el código"').replace('id="ci" type="text" maxlength="80"', 'id="ci" type="text" maxlength="300"')
      .replace('Al continuar aparece el identificador para tus amigos', 'Al continuar aparece el enlace para tus amigos');
  }
};

/* ---------------------------------------------------------------------
   Actualizaciones. Al abrir se baja el APK publicado (si no ha cambiado, el
   teléfono reutiliza el que ya tiene) y se compara su número con el nuestro.
   Los archivos nuevos del juego salen de ese mismo APK, también en iPhone.
   La aplicación guarda la versión anterior y vuelve a ella si la nueva no arranca.
   --------------------------------------------------------------------- */
const Actualiza = {
  URL: 'https://raw.githubusercontent.com/anonymousQueso/infinite-dungeon-movil/main/InfiniteDungeon-Android.apk',
  K: 'id-actualiza', estado: '', zip: null, num: 0, ultima: 0, luego: 0, espera: 0, roto: false,

  iniciar() {
    if (Movil.nativo.nativa < 2) return;
    setTimeout(() => { if (!this.roto && document.body.dataset.p !== undefined) Movil.nativo.arrancado(); }, 1500);
    // Si se acaba de instalar una versión, se dice cómo ha ido.
    try {
      const n = +localStorage.getItem(this.K); localStorage.removeItem(this.K);
      if (n) { const bien = Movil.NUM >= n; if (!bien) localStorage.setItem(this.K + '-mal', n); setTimeout(() => Movil.g.ui.toast(bien ? '<span class="gold">Juego actualizado</span>' : 'La actualización no ha funcionado: sigues con la versión anterior', 'star', 'aviso'), 900); }
    } catch (e) { }
    this.buscar(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - this.ultima > 6e5) this.buscar(); });
  },
  /** «mano»: lo ha pedido el jugador desde Ajustes, así que siempre recibe respuesta. */
  async buscar(mano) {
    const g = Movil.g, di = t => { if (mano) g.ui.toast(t, 'star'); }; if (this.estado === 'buscando' || this.estado === 'instalando') return;
    this.estado = 'buscando'; this.ultima = Date.now(); let pide = 0; const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    try {
      const r = await fetch(this.URL, { cache: 'no-cache', signal: c.signal }); if (!r.ok) throw Error('HTTP ' + r.status);
      this.zip = this.abrir(new Uint8Array(await r.arrayBuffer())); const m = /NUM: (\d+), NATIVA: (\d+)/.exec(new TextDecoder().decode(this.sacar('movil.js'))); if (!m) throw Error('sin número'); this.num = +m[1]; pide = +m[2];
    } catch (e) { this.estado = ''; this.zip = null; return di('No se ha podido comprobar. Mira tu conexión'); } finally { clearTimeout(t); }
    this.estado = ''; if (this.num <= Movil.NUM) { this.zip = null; return di('Ya tienes la última versión'); }
    if (!mano) { let mal = 0; try { mal = +localStorage.getItem(this.K + '-mal'); } catch (e) { } if (mal === this.num || Date.now() < this.luego) return; }
    this.estado = pide > Movil.nativo.nativa ? 'mano' : 'hay'; if (mano && g.state === 'play') di('Hay una actualización: te la ofreceremos al volver al menú'); this.ofrecer();
  },
  /** La ventana sale en cuanto se está en el menú, nunca encima de una partida o de una sala. */
  ofrecer() {
    clearInterval(this.espera); const ver = () => { const g = Movil.g, u = g.ui; if (g.state === 'play' || g.net || g.co || u.fading || Movil.sala || !['menu', 'settings'].includes(u.screen)) return; clearInterval(this.espera); u.open('actualiza'); };
    this.espera = setInterval(ver, 250); ver();
  },
  posponer() { this.estado = ''; this.luego = Date.now() + 144e5; Movil.g.ui.open('menu'); },
  instalar() {
    if (this.estado === 'instalando') return; this.estado = 'instalando'; Movil.g.ui.draw();
    setTimeout(() => {
      try {
        const o = {}; for (const n of Object.keys(this.zip)) if (/\.(html|js|css|json|txt|png)$/.test(n)) o[n] = this.base64(this.sacar(n));
        for (const n of ['index.html', 'movil.js', 'movil.css']) if (!o[n]) throw Error('falta ' + n);
        Movil.copiar(true); localStorage.setItem(this.K, this.num); Movil.nativo.instalar(o); // la aplicación guarda los archivos y vuelve a abrir el juego
      } catch (e) { console.warn('Actualización', e); this.fallo(); }
    }, 80);
  },
  /** También la llama la aplicación si no puede guardar los archivos. */
  fallo() { try { localStorage.removeItem(this.K); } catch (e) { } this.estado = 'error'; if (Movil.g.ui.screen === 'actualiza') Movil.g.ui.draw(); },

  /* ----- Lo justo del formato ZIP: la lista de archivos de «assets/», descomprimir y comprobar la suma ----- */
  abrir(b) {
    const v = new DataView(b.buffer); let i = b.length - 22; while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--; if (i < 0) throw Error('zip'); const L = Object.create(null); let p = v.getUint32(i + 16, true);
    for (let n = v.getUint16(i + 10, true); n--;) {
      if (v.getUint32(p, true) !== 0x02014b50) throw Error('zip'); const l = v.getUint16(p + 28, true), s = new TextDecoder().decode(b.subarray(p + 46, p + 46 + l));
      if (/^assets\/[a-z0-9_-]+(\/[a-z0-9_-]+)*(\.[a-z0-9]+)+$/.test(s)) L[s.slice(7)] = { b, m: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), c: v.getUint32(p + 20, true), t: v.getUint32(p + 24, true), en: v.getUint32(p + 42, true) };
      p += 46 + l + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return L;
  },
  sacar(n) {
    const e = this.zip[n]; if (!e || e.t > 3e7) throw Error('zip ' + n); const v = new DataView(e.b.buffer), d = e.en + 30 + v.getUint16(e.en + 26, true) + v.getUint16(e.en + 28, true), z = e.b.subarray(d, d + e.c), r = e.m === 0 ? z : e.m === 8 ? this.inflar(z, e.t) : null;
    if (!r || r.length !== e.t || this.crc(r) !== e.crc) throw Error('dañado ' + n); return r;
  },
  crc(b) { const T = this.T || (this.T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 8; k--;) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n >>> 0; })); let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; },
  base64(b) { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); },
  /** DEFLATE (RFC 1951). Propio porque los teléfonos con un WebView antiguo no traen DecompressionStream. */
  inflar(z, largo) {
    const o = new Uint8Array(largo); let p = 0, q = 0, a = 0, k = 0;
    const bits = n => { while (k < n) { if (p >= z.length) throw Error('deflate'); a |= z[p++] << k; k += 8; } const r = a & (1 << n) - 1; a >>>= n; k -= n; return r; };
    const tabla = L => { const c = new Uint16Array(16), d = new Uint16Array(16), s = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) d[i] = d[i - 1] + c[i - 1]; for (let i = 0; i < L.length; i++) if (L[i]) s[d[L[i]]++] = i; return { c, s }; };
    const lee = ({ c, s }) => { let x = 0, f = 0, i = 0; for (let l = 1; l < 16; l++) { x |= bits(1); const n = c[l]; if (x - n < f) return s[i + x - f]; i += n; f = f + n << 1; x <<= 1; } throw Error('deflate'); };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    for (let fin = 0; !fin;) {
      fin = bits(1); const t = bits(2); let L, D;
      if (t === 0) { a = k = 0; const n = z[p] | z[p + 1] << 8; p += 4; if (p + n > z.length || q + n > largo) throw Error('deflate'); o.set(z.subarray(p, p + n), q); p += n; q += n; continue; }
      if (t === 1) { const l = new Uint8Array(288).fill(8); l.fill(9, 144, 256); l.fill(7, 256, 280); L = tabla(l); D = tabla(new Uint8Array(30).fill(5)); }
      else if (t === 2) {
        const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Uint8Array(19), l = new Uint8Array(nl + nd); for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const C = tabla(cl);
        for (let i = 0; i < nl + nd;) { const s = lee(C); if (s < 16) { l[i++] = s; continue; } const v = s === 16 ? l[i - 1] : 0, n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); if (i + n > nl + nd) throw Error('deflate'); l.fill(v, i, i + n); i += n; }
        L = tabla(l.subarray(0, nl)); D = tabla(l.subarray(nl));
      } else throw Error('deflate');
      for (let s; (s = lee(L)) !== 256;) {
        if (s < 256) { if (q >= largo) throw Error('deflate'); o[q++] = s; continue; } s -= 257; if (s > 28) throw Error('deflate');
        const n = LB[s] + bits(LX[s]), y = lee(D), d = DB[y] + bits(y < 2 ? 0 : (y >> 1) - 1); if (!(d <= q) || q + n > largo) throw Error('deflate'); for (let i = 0; i < n; i++, q++) o[q] = o[q - d];
      }
    }
    return o.subarray(0, q);
  }
};
Movil.actualiza = Actualiza;
addEventListener('error', () => { Actualiza.roto = true; });

/* ---------------------------------------------------------------------
   Pantallas propias del móvil
   --------------------------------------------------------------------- */
Object.assign(UIManager.prototype, {
  v_menu() {
    const S = SaveSystem.runs(), s = S[0], m = this.g.meta, n = S.length + SaveSystem.coops().length, pend = this.g.ach.pend(), T = (a, v, ic, t, q) => '<button class="tile" data-a="' + a + '"' + (v ? ' data-v="' + v + '"' : '') + '><img alt="" src="' + ic + '"><span>' + t + '</span>' + (q ? '<em>' + q + '</em>' : '') + '</button>';
    return '<div id="mmenu"><div class="izq"><canvas class="logo" width="260" height="96" role="img" aria-label="INFINITE DUNGEON"></canvas>'
      + (s ? '<button class="seguir" data-a="continue" data-v="' + s.p.cls + '"><img alt="" src="' + urlOf(Sprites.hero(s.p.cls)[0]) + '"><span><b>Continuar</b><small>' + CLASSES[s.p.cls].n + ' · nivel ' + s.p.lvl + ' · planta ' + s.floor + '</small></span></button>' : '')
      + '<div class="fila"><button class="btn' + (s ? '' : ' pri') + '" data-a="new">Nueva partida</button>' + (n ? '<button class="btn" data-a="go" data-v="runs">Partidas <span class="gold">' + n + '</span></button>' : '') + '</div>'
      + '<p class="rec">Récord: planta ' + m.stats.maxFloor + ' <span>· Arca: ' + this.coin(m.vault) + '</span></p></div><nav class="der" aria-label="Menú">'
      + T('go', 'chars', urlOf(Sprites.hero(m.last)[0]), 'Personajes') + T('co-open', '', iconURL('heartup'), 'Multijugador') + T('go', 'sanct', iconURL('totem'), 'Santuario') + T('go', 'ach', iconURL('crown'), 'Logros', pend) + T('go', 'best', iconURL('skull'), 'Bestiario') + T('go', 'manual', iconURL('pergamino'), 'Manual') + T('go', 'settings', iconURL('hammer'), 'Ajustes') + T('go', 'credits', iconURL('star'), 'Créditos') + '</nav></div>';
  },
  v_settings() {
    const s = this.g.meta.set, val = k => s[k] !== undefined ? s[k] : Movil.AJ[k], R = (k, n) => '<label for="s' + k + '">' + n + '</label><input id="s' + k + '" type="range" min="0" max="1" step="0.05" value="' + val(k) + '" data-set="' + k + '">', B = (k, n) => '<span id="l' + k + '">' + n + '</span><button class="sw' + (val(k) ? ' on' : '') + '" role="switch" aria-checked="' + !!val(k) + '" aria-labelledby="l' + k + '" data-a="set" data-v="' + k + '"><i></i></button>';
    return this.win(this.head('Ajustes') + '<div class="body scroll ajustes"><section><h3>Sonido</h3><div class="set">' + R('master', 'Volumen general') + R('sfx', 'Efectos') + R('music', 'Música') + B('mute', 'Silenciar todo') + '</div></section><section><h3>Controles</h3><div class="set">' + R('tam', 'Tamaño de los botones') + R('opa', 'Opacidad de los botones') + B('flot', 'Palanca flotante') + B('vib', 'Vibración') + '</div></section><section><h3>Pantalla</h3><div class="set">' + B('shake', 'Temblor de cámara') + B('dmg', 'Números de daño') + B('fps', 'Mostrar FPS') + '</div></section><section><h3>Datos</h3><div class="set"><span>Privacidad</span><button class="btn" data-a="go" data-v="privacidad">Leer</button><span>Datos guardados</span><button class="btn dan" data-a="wipe">Borrar todo</button>' + (Movil.nativo.nativa > 1 ? '<span>Actualizaciones</span><button class="btn" data-a="act-busca">Buscar</button>' : '') + '</div><p class="dim" style="margin-top:12px">Versión ' + Movil.VERSION + (Movil.NUM > 1 ? ' · ' + Movil.NUM : '') + '</p></section></div>', 960, 640);
  },
  v_actualiza() {
    const e = Actualiza.estado, A = (t, p, no, si, a) => this.win('<h2>' + t + '</h2><p>' + p + '</p><div class="foot">' + (no ? '<button class="btn" data-a="back">' + no + '</button>' : '') + (si ? '<button class="btn pri" data-a="' + a + '" data-af>' + si + '</button>' : '') + '</div>', 540, 200, 'aviso');
    return e === 'instalando' ? A('Actualizando…', 'El juego se abrirá de nuevo en un momento.') : e === 'error' ? A('No se ha podido actualizar', 'Tu versión y tu progreso siguen igual.', 'Ahora no', 'Reintentar', 'act-si')
      : e === 'mano' ? A('Tienes una actualización pendiente', 'Esta vez hay que descargar la aplicación e instalarla encima de la que tienes, sin borrarla. Conservas tu progreso.', 'Ahora no', 'Ir a la descarga', 'act-web') : A('Tienes una actualización pendiente', 'Tarda unos segundos y conservas tu progreso.', 'Ahora no', 'Actualizar', 'act-si');
  },
  v_privacidad() {
    return this.win(this.head('Privacidad') + '<div class="body scroll"><p>INFINITE DUNGEON no tiene anuncios, no pide cuenta y no recoge estadísticas de uso.</p><h3 style="margin-top:16px">Tu progreso</h3><p class="dim">Se guarda sólo en este dispositivo y, si la tienes activada, en la copia de seguridad de tu teléfono. Puedes eliminarlo desde Ajustes, con Borrar todo.</p><h3 style="margin-top:16px">Multijugador</h3><p class="dim">Es opcional. Al usarlo, tu dispositivo contacta con el servicio público de PeerJS y con servidores STUN de Google y Cloudflare para encontrar a tus amigos. Tu dirección IP es visible para esos servicios y para los demás jugadores de la sala, que también ven el nombre que escribas. No guardamos esos datos.</p><h3 style="margin-top:16px">Actualizaciones</h3><p class="dim">Al abrirse, la aplicación mira en GitHub si hay una versión nueva. GitHub ve tu dirección IP, como cualquier página que visites.</p></div>', 760, 560);
  },
  v_help() {
    const w = this.g.player && this.g.player.eq.slots.arma, F = (src, n, d) => '<div><img alt="" src="' + src + '"><div><span class="gold">' + n + '</span><br><span class="dim">' + d + '</span></div></div>';
    return this.win(this.head('Cómo sobrevivir', '', 'Entendido') + '<div class="body scroll"><div class="mods dos">' + F(iconURL('wing'), 'Moverte', 'Apoya el pulgar izquierdo en cualquier punto de su mitad y arrástralo.') + F(w ? urlOf(Item.icon(w)) : iconURL('espada'), 'Atacar', 'Mantén el botón grande. Apunta solo al enemigo más cercano; arrástralo para apuntar tú.') + F(iconURL('wing'), 'Esquivar', 'El botón del ala. Eres invulnerable un instante.') + F(iconURL('star'), 'Habilidades', 'Los cuatro botones en arco. Abajo ves el maná que gastan.') + F(iconURL('pocion', 0, 0, CONS.vida.ic[1]), 'Pociones', 'Vida, maná y ranura rápida. El número es lo que te queda.') + F(iconURL('stairs'), 'Interactuar', 'Al acercarte a algo aparece un botón dorado: también vale tocar su nombre.') + F(iconURL('eye'), 'Accesos rápidos', 'Toca el minimapa para ver el mapa y tu retrato para ver tu ficha.') + F(iconURL('chest'), 'Inventario y pausa', 'Arriba a la derecha. En la pausa está el resto.') + '</div>'
      + '<p class="dim" style="margin-top:16px">Las marcas rojas del suelo avisan de los ataques: sal de ellas o esquiva a través. Encuentra al jefe de la planta para abrir la escalera. Cada 12 plantas espera el Arquitecto. Todo lo demás está en el <span class="gold">Manual</span>.</p><h3 style="margin-top:16px">Jefes</h3><p class="dim">Cada uno sigue un orden de ataques que se puede aprender. Apenas notan los golpes hasta que quedan <span class="gold">expuestos</span>: su barra se vuelve dorada. Guarda el maná para ese momento.</p><h3 style="margin-top:16px">Maná y habilidades</h3><p class="dim">El maná vuelve despacio; golpear con el arma y derrotar enemigos lo recupera antes. Cada nivel da un punto para el árbol de habilidades: la estrella dorada te avisa.</p><h3 style="margin-top:16px">Reacciones</h3><p class="dim"><span style="color:#9fe0ff">Fractura</span>: golpea fuerte a un enemigo congelado. <span class="green">Detonación tóxica</span>: junta veneno y fuego. <span style="color:#ffe14a">Conductor</span>: rayo sobre un enemigo helado o lento. <span style="color:#d8f0f4">Vapor</span>: hielo sobre fuego. <span style="color:#ff9a4a">Magma</span>: tierra sobre fuego.</p></div>', 900, 700);
  }
});

/* ---------------------------------------------------------------------
   Enganches: se añade algo alrededor de la función original, nunca dentro
   --------------------------------------------------------------------- */
{
  const U = UIManager.prototype, envolver = (o, k, fn) => { const f = o[k]; o[k] = function (...a) { return fn.call(this, f, a); }; };
  for (const k of Object.getOwnPropertyNames(U)) if (k.startsWith('v_')) envolver(U, k, function (f, a) { return Movil.texto(f.apply(this, a)); });
  envolver(U, 'itemHTML', function (f, a) { return f.apply(this, a).map(h => Movil.texto(h)); });
  /* Toques fantasma. El botón de interactuar abre la ventana al apoyar el dedo, y al levantarlo el teléfono da por tocado lo que haya aparecido debajo: elegía solo.
     Un toque vale si el dedo se apoyó con la ventana ya abierta. Si se abre en plena partida, además hay que dejar de tocar un instante: así tampoco elige quien está aporreando el botón de ataque. */
  const dedos = new Set(); let calma = 0;
  addEventListener('pointerdown', e => { const t = performance.now(), pronto = calma && t - calma < 350; if (calma) calma = pronto ? t : 0; if (!pronto) dedos.add(e.pointerId); }, true);
  addEventListener('click', e => {
    // Teclado y mando pulsan sin puntero ni posición. «detail» no sirve para saberlo: Android también lo deja a 0 en los toques fantasma.
    if (!e.target.closest || !e.target.closest('#screen') || !e.pointerType && !e.detail && !e.clientX && !e.clientY) return;
    const id = e.pointerId > 0 ? e.pointerId : 0, vale = id && dedos.has(id) || !id && dedos.size > 0; if (id) dedos.delete(id); else dedos.clear(); if (!vale) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  envolver(U, 'open', function (f, a) { if (this.screen !== a[0]) { dedos.clear(); calma = this.screen || this.g.state !== 'play' ? 0 : performance.now(); } return f.apply(this, a); });
  envolver(U, 'open', function (f, a) { if (!Movil.g) Movil.iniciar(this.g); const r = f.apply(this, a); document.body.dataset.p = this.screen || ''; return r; });
  envolver(U, 'close', function (f, a) { const r = f.apply(this, a); document.body.dataset.p = this.screen || ''; return r; });
  envolver(U, 'detail', function (f, a) { const r = f.apply(this, a), d = $('#det'); if (d) d.innerHTML = Movil.texto(d.innerHTML); return r; });
  envolver(U, 'hud', function (f, a) { const r = f.apply(this, a); Movil.hud(); return r; });
  // Privacidad se abre desde Ajustes, y su botón Volver regresa allí.
  envolver(U, 'act', function (f, a) {
    if (a[0] === 'back' && this.screen === 'privacidad') return this.open('settings');
    if (a[0] === 'back' && this.screen === 'actualiza') return Actualiza.estado === 'instalando' ? undefined : Actualiza.posponer();
    if (a[0] === 'act-si') return Actualiza.instalar(); if (a[0] === 'act-web') return Movil.nativo.descargar(); if (a[0] === 'act-busca') { this.toast('Buscando…', 'star'); return void Actualiza.buscar(true); }
    if (a[0] === 'set' && a[1] in Movil.AJ) { const s = this.g.meta.set; s[a[1]] = !Movil.aj(a[1]); SaveSystem.meta(this.g.meta); Movil.aplicar(); if (a[1] === 'vib' && s.vib) Movil.nativo.vibrar(40, 160); return this.draw(); }
    return f.apply(this, a);
  });
  // El rótulo se pone justo debajo de los avisos que haya. Mientras se ve sólo puede bajar, para que no salte.
  const coloca = () => { const b = $('#banner'), y = $('#toasts').offsetHeight; b.style.setProperty('--alto', (b.classList.contains('on') ? Math.max(y, parseInt(b.style.getPropertyValue('--alto')) || 0) : y) + 'px'); };
  /* Avisos. Durante la partida caben en una línea: como mucho dos a la vez, y los logros seguidos se juntan en uno. Fuera de ella salen completos. */
  envolver(U, 'toast', function (f, a) {
    const jugando = !this.screen && this.g.state === 'play', box = $('#toasts'), quita = (t, ms) => setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
    if (a[2] === 'mut') return; // el rótulo de la planta ya nombra los mutadores; lo que hacen se lee en la pausa y en el mapa
    if (typeof a[0] === 'string') a[0] = a[0].replace('Tienes un punto de habilidad: ábrelo con la pausa', 'Punto de habilidad: toca la estrella').replace(' (K)', '').replace('en la ranura 3', 'en la ranura rápida').replace('cópialo con Ctrl+C', 'cópialo');
    if (!jugando) return f.apply(this, a);
    const logro = /^<b[^>]*>Logro: /.test(a[0]), corto = logro || / quiere unirse<\/span>/.test(a[0]); if (corto) a[0] = a[0].replace(/<br>[^]*$/, '');
    if (logro) { const L = this.logros; if (L && L.t.isConnected && !L.t.classList.contains('out')) { L.n++; L.t.lastChild.innerHTML = '<span class="gold">' + L.n + ' logros nuevos</span>'; clearTimeout(L.r); L.r = quita(L.t, 2400); return; } }
    for (const t of [...box.children]) if (t.lastChild.innerHTML === a[0]) t.remove();
    f.apply(this, a); const t = box.lastChild; while (box.children.length > 2) box.firstChild.remove();
    // Los textos con información (sucesos, avisos de la sala) conservan su tiempo; los demás se van antes.
    coloca(); if (logro) this.logros = { t, n: 1, r: quita(t, 2400) }; else if (corto) quita(t, 2400); else if (!a[2]) quita(t, 1700);
  });
  envolver(U, 'banner', function (f, a) { $('#banner').classList.remove('on'); coloca(); f.apply(this, a); if (!a[1]) { clearTimeout(this.bT); this.bT = setTimeout(() => $('#banner').classList.remove('on'), 1300); } });
  addEventListener('input', e => { if (['tam', 'opa'].includes(e.target.dataset && e.target.dataset.set)) setTimeout(() => Movil.aplicar()); });
  envolver(AudioSystem.prototype, 'play', function (f, a) { Movil.sonido(a[0]); return f.apply(this, a); });
  for (const k of ['write', 'drop', 'dropRun']) envolver(SaveSystem, k, function (f, a) { const r = f.apply(this, a); Movil.copiar(); return r; });
  envolver(SaveSystem, 'wipe', function (f, a) { const r = f.apply(this, a); Movil.copiar(true); return r; });
  // Salas: copiar el enlace, y unirse pegando el enlace entero o sólo el código.
  envolver(Coop, 'act', function (f, a) {
    const [ui, que] = a, N = ui.g.net; if (que === 'join') this.form.id = Movil.codigo(this.form.id);
    if (que !== 'link' && que !== 'copy' || !N) return f.apply(this, a);
    const t = que === 'link' ? Movil.enlace(N.id) : N.id, mal = () => { const i = ui.el.querySelector('[data-net=mine]'); if (!i) return; i.value = t; i.focus(); i.select(); ui.toast('Mantén pulsado el texto y cópialo'); };
    try { Movil.nativo.pegar(t).then(() => ui.toast(que === 'link' ? '<span class="gold">Enlace copiado</span><br>Envíaselo a tus amigos: al abrirlo entran en esta sala' : 'Código copiado', 'lock'), mal); } catch (e) { mal(); }
  });
  // PeerJS incluido en la aplicación: las tiendas no permiten descargar código. Si falta el archivo, se usa el enlace original.
  PEERJS.src.unshift('vendor/peerjs.min.js');
  Movil.restaurar();
}
window.Movil = Movil;
