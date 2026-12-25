// El juego se puede ganar y también perder: lo juega un piloto simple y uno que no hace nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { datosDeZonas } from '../publico/js/escena.js';

const codigo = readFileSync(new URL('../publico/ejemplos/invasion.js', import.meta.url), 'utf8').replace(/^export .*$/m, '');
const cuadro = new Function(codigo + ';return cuadro')();
function jugar(piloto, segundos) {
  let s = 5; const azar = Math.random; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
  const z = []; for (let r = 0; r < 5; r++) for (let i = 0; i < 22; i++) { const x = 100 + i * 33, y = 60 + r * 120; z.push({ id: `${r}-${i}`, etiqueta: '', grupo: 'g', puntos: [[x, y], [x + 30, y], [x + 30, y + 90], [x, y + 90]] }); }
  const d = datosDeZonas(z), filas = d.filas.map(f => f.map(i => d.zonas[i])), m = {}; let nivel = 0, puntos = 0, fin = 0;
  for (let k = 0; k < segundos * 60 && !fin; k++) { const t = k / 60, teclas = k < 60 ? { a: k === 40 } : piloto(m, k); cuadro(null, { m, t, dt: 1 / 60, w: 1280, h: 720, zonas: d.zonas, filas, teclas, pintar() { }, hud() { } }); if (m.fase === 'fin') fin = t; nivel = Math.max(nivel, m.nivel || 0); puntos = Math.max(puntos, m.puntos || 0); }
  Math.random = azar; return { nivel, puntos, fin, filas: filas.length };
}
test('un jugador que apunta pasa del nivel 1', () => {
  const r = jugar((m, k) => { const b = m.bichos?.reduce((p, q) => !p || q.f > p.f || (q.f === p.f && Math.abs(q.x - m.x) < Math.abs(p.x - m.x)) ? q : p, null); return b ? { izq: m.x > b.x + 14, der: m.x < b.x - 14, a: Math.abs(m.x - b.x) < 40 && k % 14 < 4 } : {}; }, 60);
  assert.equal(r.filas, 5); assert.ok(r.nivel >= 2, JSON.stringify(r));
});
test('si no haces nada, dura más de 8 segundos y luego pierdes', () => { const r = jugar(() => ({}), 120); assert.ok(r.fin > 8, JSON.stringify(r)); });
