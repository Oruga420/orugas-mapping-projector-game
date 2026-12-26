// Una pared, un proyector con retraso y una mano, todo simulado. La luz cambia todo el tiempo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Manos, leerMosaico, reducir, reducirConMargen, FOTOS_COLOR } from '../publico/js/manos.js';

const W = 96, H = 54, N = W * H;
const CRUCE = [[.86, .12, .02], [.1, .78, .12], [.02, .16, .82]];   // el rojo del proyector también enciende un poco el verde de la cámara
function mundo({ retraso, ruido = .03, tope = 1e9, exposicion = () => 1, ambiente = .02, lento = 1 }) {
  let s = 9; const azar = () => (s = s * 16807 % 2147483647) / 2147483647, tono = Float32Array.from({ length: 48 * 3 }, () => .12 + .6 * azar());
  // Libros de dos celdas de ancho, cada uno de su color, en repisas de 11 celdas.
  const albedo = Float32Array.from({ length: N * 3 }, (_, i) => { const c = i / 3 | 0, x = c % W, y = c / W | 0; return tono[((x >> 1) + (y / 11 | 0) * 7) % 48 * 3 + i % 3]; });
  const pega = (l, i, k) => CRUCE[k][0] * l[i * 3] + CRUCE[k][1] * l[i * 3 + 1] + CRUCE[k][2] * l[i * 3 + 2];
  const luz = t => { const l = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0, o = Math.sin(x * .22 + t * .003 * lento) * Math.cos(y * .3 - t * .002 * lento) * .5 + .5; l[i * 3] = .3 + .7 * o; l[i * 3 + 1] = .3 + .3 * o; l[i * 3 + 2] = 1 - .7 * o; } return l; };
  const PIEL = [.55, .36, .27], ve = (l, t, mano) => {
    const c = new Float32Array(N * 3), g = exposicion(t);
    for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0, en = mano?.(x, y), sombra = !en && mano?.(x - 5, y - 1); for (let k = 0; k < 3; k++) { const p = i * 3 + k; c[p] = Math.min(tope, g * (en ? PIEL[k] * (ambiente + pega(l, i, k) * 1.15) : albedo[p] * (ambiente + (sombra ? 0 : pega(l, i, k)))) * (1 + (azar() - .5) * 2 * ruido)); } }
    return c;
  };
  const camara = (t, mano) => ve(luz(t - retraso), t, mano);
  const mosaico = n => { const l = new Float32Array(N * 3), f = n % 4, d = n < 4 ? 0 : .5; for (let i = 0; i < N; i++) { const a = Math.floor((i % W + .5) / W * 8 - d), b = Math.floor(((i / W | 0) + .5) / H * 5 - d), c = (((a + 2 * b + f) % 4) + 4) % 4; if (c) l[i * 3 + c - 1] = 1; } return l; };
  const { A, D } = leerMosaico(Array.from({ length: FOTOS_COLOR }, (_, n) => ve(mosaico(n), 0)), W, H, (u, v) => [u, v], 1);
  return { A, D, luz, camara };
}
function correr(op, mano, segundos = 4, dicho = op.retraso) {
  const w = mundo(op), m = new Manos(W, H); m.aprender(w.A, w.D); const areas = [], puntas = [];
  for (let k = 0; k < segundos * 60; k++) { const t = 1000 + k * 1000 / 60; m.proyecta(t, [w.luz(t)]); if (k % 2 || t < 1000 + op.retraso + 400) continue; const v = m.mira(t, w.camara(t, mano && ((x, y) => mano(x, y, t))), dicho); if (v) { areas.push(v.area); puntas.push(v.vistas[0]); } }
  return { areas, puntas, m };
}
const brazo = (x, y) => (x > 40 && x < 52 && y > 22) || Math.hypot(x - 46, y - 20) < 8;

for (const retraso of [40, 350, 900]) {
  test(`sin mano no hay toques, con ${retraso} ms de retraso`, () => { const { areas } = correr({ retraso }); assert.ok(areas.length > 20); assert.ok(Math.max(...areas) < .004, 'área falsa ' + Math.max(...areas)); });
  test(`una mano se nota y la punta queda en su lugar, con ${retraso} ms`, () => {
    const { areas, puntas } = correr({ retraso }, brazo), p = puntas.at(-1); assert.ok(Math.min(...areas.slice(3)) > .04, 'área ' + Math.min(...areas.slice(3)));
    assert.ok(p && Math.abs(p.x * W - 47) < 9 && p.y * H < 30, JSON.stringify(p));
  });
}
test('la exposición automática de la cámara no se confunde con una mano', () => { const { areas } = correr({ retraso: 120, exposicion: t => 1 + .6 * Math.sin(t / 400) }); assert.ok(Math.max(...areas) < .004, String(Math.max(...areas))); });
test('si la cámara se quema con la luz, no lo confunde con una mano y sigue viéndola', () => {
  const op = { retraso: 120, tope: 1, exposicion: t => t ? 2.6 + .8 * Math.sin(t / 500) : 1 }, a = correr(op).areas, b = correr(op, brazo).areas;
  assert.ok(Math.max(...a) < .004, 'falsa ' + Math.max(...a)); assert.ok(Math.min(...b.slice(3)) > .03, 'con mano ' + Math.min(...b.slice(3)));
});
test('aguanta que el retraso medido esté 60 ms equivocado', () => { const { areas } = correr({ retraso: 260 }, null, 4, 200); assert.ok(Math.max(...areas) < .01, String(Math.max(...areas))); });
test('una luz más rápida y un retraso 30 ms equivocado no se confunden con una mano', () => { const { areas } = correr({ retraso: 300, lento: 1.6 }, null, 4, 330); assert.ok(Math.max(...areas) < .01, String(Math.max(...areas))); });
test('con el cuarto a media luz también ve la mano', () => { const { areas } = correr({ retraso: 120, ambiente: .35 }, brazo); assert.ok(Math.min(...areas.slice(3)) > .03, String(Math.min(...areas.slice(3)))); });
test('toque dice qué zona está tapada y cuál no', () => {
  const { m } = correr({ retraso: 120 }, brazo), z = (x, y) => ({ puntos: [[x, y], [x + 24, y], [x + 24, y + 80], [x, y + 80]] }), k = 1280 / W;
  assert.ok(m.toque(z(46 * k - 12, 28 * k), 1280, 720) > .5); assert.equal(m.toque(z(15 * k, 28 * k), 1280, 720), 0); assert.equal(m.toque(z(80 * k, 10 * k), 1280, 720), 0);
});
test('sin proyector basta con conocer la pared', () => {
  const w = mundo({ retraso: 0 }), m = new Manos(W, H), nada = new Float32Array(N * 3); const pared = w.A.map((v, i) => v + w.D[0][i] + w.D[1][i] + w.D[2][i]); m.aprender(pared); let a = 0, b = 0;
  for (let k = 0; k < 40; k++) { const t = k * 33; m.proyecta(t, [nada]); const c = pared.map((v, i) => { const x = (i / 3 | 0) % W, y = (i / 3 | 0) / W | 0; return k > 20 && brazo(x, y) ? .3 : v; }); const v = m.mira(t, c, 0); if (k < 20) a = Math.max(a, v.area); else if (k > 23) b = v.area; }
  assert.equal(a, 0); assert.ok(b > .02, String(b));
});
test('la lectura corrida es la misma imagen movida un pixel', () => {
  const w = 32, h = 16, im = new Uint8Array(w * h * 4), v = (x, y, k) => (x * 7 + y * 13 + k * 40) % 256; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) im[(y * w + x) * 4 + k] = v(x, y, k);
  const movida = new Uint8Array(im.length); for (let y = 0; y < h; y++) for (let x = 0; x < w - 1; x++) for (let k = 0; k < 3; k++) movida[(y * w + x) * 4 + k] = v(x + 1, y, k);
  const a = reducirConMargen(im, w, h)[1], b = reducir(movida, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) for (let k = 0; k < 3; k++) assert.ok(Math.abs(a[(y * 8 + x) * 3 + k] - b[(y * 8 + x) * 3 + k]) < 1e-5);
});
// Las dos escenas que se tocan, corridas con zonas de mentira y un ctx que no dibuja.
const { readFileSync } = await import('node:fs'); const { datosDeZonas } = await import('../publico/js/escena.js');
const nada = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() { } }) : () => { }, set: (o, k, v) => (o[k] = v, true) });
function escena(nombre) {
  const cuadro = new Function(readFileSync(new URL(`../publico/ejemplos/${nombre}.js`, import.meta.url), 'utf8').replace(/^export .*$/m, '') + ';return cuadro')(), l = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) l.push({ id: `${r}-${i}`, etiqueta: '', grupo: 'g', puntos: [[100 + i * 60, 60 + r * 160], [150 + i * 60, 60 + r * 160], [150 + i * 60, 190 + r * 160], [100 + i * 60, 190 + r * 160]] });
  const d = datosDeZonas(l), m = {}; let t = 0, hud = ''; return { m, get hud() { return hud; }, corre(s, tocadas = [], manos = []) { for (let k = 0; k < s * 60; k++) { t += 1 / 60; cuadro(nada(), { t, dt: 1 / 60, w: 1280, h: 720, m, zonas: d.zonas, filas: [], teclas: {}, raton: {}, manos, toque: z => tocadas.includes(z.n) ? 1 : 0, pintar() { }, hud: s => hud = s }); } } };
}
test('romper: solo truena lo tocado y se arma solo', () => {
  const e = escena('romper'), mano = [{ x: 125, y: 120, r: 30, vx: 100, vy: 0 }]; e.corre(1); assert.equal(e.hud, 'Pasa la mano para romper'); e.corre(.1, [0, 1], mano); assert.equal(e.hud, '2 rotos'); assert.equal(e.m.z['0-0'].e, 'rota'); assert.equal(e.m.z['0-2'].e, 'entera');
  e.corre(9, [0], mano); assert.equal(e.m.z['0-0'].e, 'rota', 'espera a que quites la mano'); assert.equal(e.m.z['0-1'].e, 'entera'); e.corre(2); assert.equal(e.m.z['0-0'].e, 'entera');
});
test('abrir: abre con la mano y luego se cierra', () => { const e = escena('abrir'); e.corre(1); assert.ok(e.m.z['0-0'].k < .01); e.corre(.6, [0], [{ x: 125, y: 120, r: 30, vx: 0, vy: 0 }]); assert.ok(e.m.z['0-0'].k > .8); assert.ok(e.m.z['0-1'].k < .01); e.corre(5); assert.ok(e.m.z['0-0'].k < .05); });
