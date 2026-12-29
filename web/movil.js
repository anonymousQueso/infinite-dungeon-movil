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
    pedirSala() { try { return this.android ? this.android.sala() : ''; } catch (e) { return ''; } }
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
    this.pedirSala();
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
    return this.win(this.head('Ajustes') + '<div class="body scroll ajustes"><section><h3>Sonido</h3><div class="set">' + R('master', 'Volumen general') + R('sfx', 'Efectos') + R('music', 'Música') + B('mute', 'Silenciar todo') + '</div></section><section><h3>Controles</h3><div class="set">' + R('tam', 'Tamaño de los botones') + R('opa', 'Opacidad de los botones') + B('flot', 'Palanca flotante') + B('vib', 'Vibración') + '</div></section><section><h3>Pantalla</h3><div class="set">' + B('shake', 'Temblor de cámara') + B('dmg', 'Números de daño') + B('fps', 'Mostrar FPS') + '</div></section><section><h3>Datos</h3><div class="set"><span>Privacidad</span><button class="btn" data-a="go" data-v="privacidad">Leer</button><span>Datos guardados</span><button class="btn dan" data-a="wipe">Borrar todo</button></div><p class="dim" style="margin-top:12px">Versión ' + Movil.VERSION + '</p></section></div>', 960, 640);
  },
  v_privacidad() {
    return this.win(this.head('Privacidad') + '<div class="body scroll"><p>INFINITE DUNGEON no tiene anuncios, no pide cuenta y no recoge estadísticas de uso.</p><h3 style="margin-top:16px">Tu progreso</h3><p class="dim">Se guarda sólo en este dispositivo y, si la tienes activada, en la copia de seguridad de tu teléfono. Puedes eliminarlo desde Ajustes, con Borrar todo.</p><h3 style="margin-top:16px">Multijugador</h3><p class="dim">Es opcional. Al usarlo, tu dispositivo contacta con el servicio público de PeerJS y con servidores STUN de Google y Cloudflare para encontrar a tus amigos. Tu dirección IP es visible para esos servicios y para los demás jugadores de la sala, que también ven el nombre que escribas. No guardamos esos datos.</p></div>', 760, 560);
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
  envolver(U, 'open', function (f, a) { if (!Movil.g) Movil.iniciar(this.g); const r = f.apply(this, a); document.body.dataset.p = this.screen || ''; return r; });
  envolver(U, 'close', function (f, a) { const r = f.apply(this, a); document.body.dataset.p = this.screen || ''; return r; });
  envolver(U, 'detail', function (f, a) { const r = f.apply(this, a), d = $('#det'); if (d) d.innerHTML = Movil.texto(d.innerHTML); return r; });
  envolver(U, 'hud', function (f, a) { const r = f.apply(this, a); Movil.hud(); return r; });
  // Privacidad se abre desde Ajustes, y su botón Volver regresa allí.
  envolver(U, 'act', function (f, a) {
    if (a[0] === 'back' && this.screen === 'privacidad') return this.open('settings');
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
