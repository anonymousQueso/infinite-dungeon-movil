/* =====================================================================
   ALQUIMISTA: disponible desde el principio, sin requisitos ni monedas.
   Reglas, números y dibujos son los de parapublicar1001/index.html.
   actualizar-juego.ps1 mete este bloque en la copia móvil del juego.
   ===================================================================== */
Object.assign(CLASSES, {
  alquimista: { n: 'Alquimista', w: 'frasco', libre: true, base: { hp: 84, mp: 115, dmg: 7.8, def: 2, spd: 90, crit: .05, critD: .5, regen: .25, mpr: 1.9 }, up: 'Mezcla veneno y fuego: provoca reacciones él solo.', down: 'Poca vida y débil si se le echan encima.', sk: ['acido', 'igneo', 'tonico', 'reaccion'], req: [], cost: 0 }
});
CLASS_ORDER.splice(1, 0, 'alquimista');
Object.assign(WEAPONS, {
  frasco: { n: 'Frasco', cls: ['alquimista'], d: 'Estalla en zona al caer. Uno de cada tres envenena.', cd: .6, mul: .76, ranged: 'flask', spd: 255, snd: 'swing', life: .72, splash: 27, brew: 3, esc: .07 }
});
HERO_ROBE.alquimista = 1;
Object.assign(HERO_COL, {
  alquimista: { m: '#3d6a52', d: '#2c4f3d', cape: '#d8c9a0', leg: '#2c4f3d', boot: '#33261a', skin: '#e4b890', trim: '#c98f3a' }
});
Object.assign(HERO_HEAD, {
  alquimista(P, C, y, back) {
    P.poly([[6, 6 + y], [4, 2 + y], [8, 3 + y], [10, 0 + y], [12, 2 + y], [15, -1 + y], [16, 3 + y], [20, 2 + y], [18, 7 + y]], '#e8e2d4').r(7, 3 + y, 10, 3, '#e8e2d4');
    if (back) P.r(7, 5 + y, 10, 6, '#e8e2d4').r(7, 13 + y, 10, 1, C.trim).e(12, 16 + y, 2.6, 2.6, '#8fe05a');
    else P.r(7, 7 + y, 10, 1, '#4a3020').r(8, 6 + y, 4, 4, '#c98f3a').r(13, 6 + y, 4, 4, '#c98f3a').r(9, 7 + y, 2, 2, '!#8fffd0').r(14, 7 + y, 2, 2, '!#8fffd0').r(9, 11 + y, 7, 1, '#e8e2d4').l(8, 13 + y, 16, 19 + y, '#6b4326', 2).p(9, 14 + y, '!#8fe05a').p(11, 16 + y, '!#ff7a2a').p(14, 18 + y, '!#8fe05a');
  }
});
Object.assign(IconArt, {
  frasco(P, t) { P.r(6, 0, 4, 2, '#8a5a30').r(6, 2, 4, 4, '#cfe4ee').r(5, 5, 6, 1, t[1]).e(8, 10.5, 5.4, 5, '#cfe4ee').e(8, 11.4, 4.4, 3.6, '!' + t[0]).p(6, 11, '!' + t[2]).p(9, 12, '!' + t[2]).p(5, 9, '!#ffffff'); },
  acido(P) { P.e(8, 12, 7.5, 3.6, '#5fae3a').e(8, 11.5, 5.4, 2.2, '!#a8f06a').e(5, 5, 2.2, 2.2, '!#8fe05a').e(11, 3, 1.6, 1.6, '!#8fe05a').e(9, 7, 1.4, 1.4, '!#d8ffb0').p(6, 11, '!#f0ffd8'); },
  igneo(P) { P.r(6, 1, 4, 2, '#8a5a30').r(6, 3, 4, 3, '#cfe4ee').e(8, 10.5, 5.4, 5, '#cfe4ee').poly([[8, 5], [12, 11], [10, 15], [6, 15], [4, 11]], '!#ff7a2a').poly([[8, 9], [10, 12], [9, 15], [7, 15], [6, 12]], '!#ffe28a'); },
  tonico(P) { P.r(5, 0, 6, 2, '#8a5a30').r(6, 2, 4, 3, '#cfe4ee').poly([[4, 5], [12, 5], [13, 15], [3, 15]], '#cfe4ee').r(4, 8, 8, 6, '!#5fd8c8').r(7, 8, 2, 6, '!#ffffff').r(5, 10, 6, 2, '!#ffffff'); },
  reaccion(P) { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; P.l(8, 8, 8 + Math.cos(a) * 7.5, 8 + Math.sin(a) * 7.5, i % 2 ? '#ff7a2a' : '#8fe05a', 2); } P.e(8, 8, 3.6, 3.6, '!#fff0b0').e(8, 8, 1.8, 1.8, '!#ffffff'); }
});
/** Lanza un frasco que se rompe donde apuntas o en lo primero que toque. */
function lob(g, p, a, reach, kind, end) { const d = Math.max(34, Math.min(reach, hyp(p.tx - p.x, p.ty - p.y))); g.shoot({ x: p.x + Math.cos(a) * 9, y: p.y + Math.sin(a) * 9, a, spd: 270, r: 5, dmg: 1, team: 1, kind, life: d / 270, big: 1, end }); g.audio.play('swing'); }
const ACID = '#8fe05a';
function acid(g, p, k = 1, o = {}) { const [x, y] = cursorAt(p, 140), r = 46 * k * p.s.areaM; pool(g, x, y, r, 4 * (p.sctx ? p.sctx.dur : 1), ACID, p.power(.14), Object.assign({ st: { poison: 4 } }, o)); g.fxRing(x, y, r, ACID); g.parts.burst(x, y, 26, [ACID, '#d8ffb0', '#5fae3a'], 110, .6, { glow: true }); g.audio.play('ice'); return [x, y, r]; }
function firebomb(g, p, a, m, life, reach = 150) { const M = p.power(m), F = p.power(.2), r = 42 * p.s.areaM; lob(g, p, a, reach, 'flaskf', q => { g.aoe(q.x, q.y, r, M, { kb: 90, st: { burn: 4 }, el: 'fuego', src: { x: q.x, y: q.y } }); g.boomFx(q.x, q.y, r, 1); pool(g, q.x, q.y, r * .75, life, '#ff7a2a', F, { st: { burn: 2 } }); g.audio.play('fire'); }); }
/** Detona el veneno y el fuego de todos los que tengas cerca. Cada uno recibe como mucho una salpicadura. */
function bigReaction(g, p, o = {}) {
  const R = 185 * p.s.areaM, L = g.enemies.filter(e => !e.dead && e.spawnT <= 0 && hyp(e.x - p.x, e.y - p.y) < R + e.r), hot = L.filter(e => e.dots.poison || e.dots.burn), pts = hot.map(e => [e.x, e.y]), near = new Set();
  g.fxRing(p.x, p.y, R * .9, ACID); g.shake(hot.length ? 7 : 3); g.audio.play('boom');
  for (const e of L) if (!hot.includes(e) && pts.some(q => hyp(q[0] - e.x, q[1] - e.y) < 48 + e.r)) near.add(e);
  for (const e of hot) { const n = e.dots.poison ? e.dots.poison.n : 1, x = e.x, y = e.y; delete e.dots.poison; delete e.dots.burn; if (hot.indexOf(e) < 8) g.fxRing(x, y, 34, '#ffb03a'); g.parts.burst(x, y - 8, 20, [ACID, '#ff7a2a', '#ffe28a'], 170, .6, { glow: true }); g.combat.hit(e, p.power(1.7 + .15 * n), { src: p, kb: 120, chain: 1 }); if (o.mud && hot.indexOf(e) < 5) pool(g, x, y, 28 * p.s.areaM, 3.5, ACID, p.power(.12), { st: { poison: 3 } }); }
  for (const e of L) if (!e.dead && !hot.includes(e)) g.combat.hit(e, p.power(near.has(e) ? 1.1 : .7), { src: p, kb: 60, chain: 1, st: o.seed ? { poison: 5 } : undefined }); g.breakAt(p.x, p.y, R * .5);
}
Object.assign(SKILLS, {
  acido: { n: 'Ácido', ic: 'acido', cd: 9, mp: 26, d: 'Un charco de 4 s que corroe (14% por pulso) y envenena.', cast(g, p) { acid(g, p); } },
  igneo: { n: 'Frasco ígneo', ic: 'igneo', cd: 8, mp: 29, d: 'Se rompe donde apuntas: 150% en área, quema y deja el suelo ardiendo 2 s.', cast(g, p, a) { firebomb(g, p, a, 1.5, 2); } },
  tonico: { n: 'Tónico', ic: 'tonico', cd: 21, mp: 32, d: 'Recuperas un 10% de vida y haces un 15% más de daño durante 6 s.', cast(g, p) { p.heal(p.s.hp * .1); p.addBuff('tonico', 'Tónico', 6, { dmgP: .15 }); if (p.cp('q_res')) p.guard(.07 * p.cp('q_res'), 6); g.fxRing(p.x, p.y, 28, '#5fd8c8'); g.parts.burst(p.x, p.y - 8, 20, ['#5fd8c8', '#fff'], 50, .8, { up: 30, glow: true }); g.audio.play('potion'); } },
  reaccion: { n: 'Gran reacción', ic: 'reaccion', cd: 23, mp: 50, d: 'Estallan todos los envenenados o en llamas que tengas cerca: del 185% al 245%. Los demás reciben un 70%, o un 110% si están al lado.', cast(g, p) { bigReaction(g, p); } }
});
Object.assign(EVOS, {
  acido: [{ n: 'Corrosión', d: 'El charco también quiebra la defensa: reciben un 15% más de daño (jefes, 8%).', cast(g, p) { acid(g, p, 1, { brk: 1.5 }); } }, { n: 'Vapores densos', d: 'El charco es un 30% mayor y frena a quien lo pisa.', mp: 1.2, cast(g, p) { acid(g, p, 1.3, { slow: .9 }); } }],
  igneo: [{ n: 'Tres frascos', d: 'Lanzas tres en abanico, cada uno al 80%.', mp: 1.25, cast(g, p, a) { for (const k of [-.3, 0, .3]) firebomb(g, p, a + k, .8, 1.2); } }, { n: 'Fuego griego', d: 'El suelo arde 5 s.', cd: 1.1, cast(g, p, a) { firebomb(g, p, a, 1.5, 5); } }],
  tonico: [{ n: 'Receta de la abuela', d: 'Recuperas un 16% de vida, pero tarda un 20% más.', cd: 1.2, cast(g, p, a, base) { base(); p.heal(p.s.hp * .06); } }, { n: 'Fórmula inestable', d: 'Añade +15% de velocidad de ataque y +10% de movimiento.', cast(g, p, a, base) { base(); p.addBuff('formula', 'Fórmula', 6, { atk: .15, spd: .1 }); } }],
  reaccion: [{ n: 'Efecto dominó', d: 'Los que no estaban afectados quedan envenenados.', cast(g, p) { bigReaction(g, p, { seed: 1 }); } }, { n: 'Residuos', d: 'Cada estallido deja un charco tóxico 3,5 s (hasta cinco).', mp: 1.2, cast(g, p) { bigReaction(g, p, { mud: 1 }); } }]
});
{
  const X = (cls, L) => { for (const [id, n, d, ic, max = 3, s, lv = 1] of L) { const k = { id, cls, n, d, ic, max, s, lv, q: lv > 5 ? 1 : 0 }; PERKS.push(k); PERK[id] = k; } };
  X('alquimista', [['q_conc', 'Concentrado', 'Tu veneno hace un 25% más de daño', 'venom', 2], ['q_mezcla', 'Mezcla estable', 'Cada reacción adelanta 0,5 s tus habilidades', 'reaccion', 2], ['q_vapor', 'Punto débil', '+7% de daño a enemigos envenenados o en llamas', 'acido', 3], ['q_res', 'Dosis de reserva', 'El tónico te da además un escudo del 7%', 'tonico', 2, null, 6]]);
}
