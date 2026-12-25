import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../publico/js/geometria.js';

const cerca = (a, b, e = 1e-3) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${a} no es ${b}`);

test('homografía ida y vuelta', () => {
  const a = [[0, 0], [100, 5], [96, 210], [-4, 190]], b = [[300, 80], [900, 120], [870, 700], [280, 640]];
  const H = G.homografia(a, b); a.forEach((p, i) => cerca(G.aplicar(H, p), b[i]));
  a.forEach((p, i) => cerca(G.aplicar(G.inv3(H), b[i]), p));
});

test('triangula un polígono cóncavo sin perder área', () => {
  const p = [[0, 0], [10, 0], [10, 10], [5, 3], [0, 10]], t = G.triangular(p); let s = 0;
  for (let i = 0; i < t.length; i += 3) s += Math.abs(G.area([p[t[i]], p[t[i + 1]], p[t[i + 2]]]));
  assert.ok(Math.abs(s - Math.abs(G.area(p))) < 1e-6);
});

test('uv de la zona: abajo a la izquierda es 0,0', () => {
  const M = G.aUV([[50, 20], [80, 22], [78, 200], [48, 198]]);
  cerca(G.aplicar(M, [48, 198]), [0, 0]); cerca(G.aplicar(M, [80, 22]), [1, 1]);
});

test('el imán lleva una zona imprecisa al borde real', () => {
  const w = 200, h = 200, g = new Float32Array(w * h).fill(40), r = G.azar(3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x >= 60 && x < 100 && y >= 30 && y < 170) g[y * w + x] = 150; g[y * w + x] += r() * 8; }
  const q = G.imantar(g, w, h, [[64, 35], [95, 26], [105, 166], [56, 174]], 9);
  [[60, 30], [100, 30], [100, 170], [60, 170]].forEach((b, i) => cerca(q[i], b, 2.2));
});

test('escaneo con franjas: recupera el calce con ruido y dos profundidades', () => {
  const W = 1280, H = 800, w = 320, h = 180, r = G.azar(11);
  const real = G.homografia([[20, 10], [300, 22], [290, 172], [28, 160]], [[0, 0], [W, 0], [W, H], [0, H]]);
  const caja = [[120, 50], [200, 50], [200, 130], [120, 130]], corr = [34, -6];
  const lista = G.patrones(W, H, 8);
  const cuadros = lista.map(p => {
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let [u, v] = G.aplicar(real, [x, y]); if (G.dentro(caja, [x, y])) { u += corr[0]; v += corr[1]; }
      const fuera = u < 0 || v < 0 || u >= W || v >= H, i = Math.floor((p.eje === 'x' ? u : v) / p.paso);
      g[y * w + x] = 30 + (!fuera && G.encendido(i, p.bit, p.inv) ? 60 : 0) + (r() - .5) * 10;
    }
    return g;
  });
  const pares = G.decodificar(cuadros, lista, w, h, W, H, { umbral: 14 });
  assert.ok(pares.length > w * h * .5);
  const res = G.homografiaRobusta(pares);
  cerca(G.aplicar(res.H, [60, 90]), G.aplicar(real, [60, 90]), 4);
  const z = G.calceDeZona([[130, 60], [150, 60], [150, 120], [130, 120]], pares, res.H);
  const e = G.aplicar(real, [140, 90]); cerca(G.aplicar(z.H, [140, 90]), [e[0] + corr[0], e[1] + corr[1]], 5);
  assert.equal(z.propio, true);
});

test('profundidad: detecta una zona que cruza dos planos', () => {
  const w = 100, h = 50, d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = i % w < 50 ? .8 : .3;
  const m = { datos: d, w, h };
  assert.ok(G.profundidadDe([[10, 5], [40, 5], [40, 45], [10, 45]], m, 1).salto < .05);
  assert.ok(G.profundidadDe([[30, 5], [70, 5], [70, 45], [30, 45]], m, 1).salto > .4);
});
