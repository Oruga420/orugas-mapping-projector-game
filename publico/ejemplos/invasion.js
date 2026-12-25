// Invasión de lomos: un juego de 8 bits donde cada zona es un pixel.
// p.filas agrupa las zonas por repisa, de arriba a abajo y de izquierda a derecha.
// Flechas izquierda y derecha mueven la nave, A (espacio) dispara.
const NARANJA = '#ff7a1f', AZUL = '#1f6bff', CIAN = '#28d9ff', BLANCO = '#fff6e6', ROJO = '#ff2d3f';
const INVASORES = ['#ff2d6b', '#ffb400', '#8a4dff', '#22d37a'];

function nuevo(m, p) {
  // Solo repisas completas: una pila acostada no cuenta como fila aparte.
  const largo = Math.max(...p.filas.map(f => f.length)), filas = p.filas.filter(f => f.length > Math.max(2, largo * .35));
  m.filas = filas; m.ultima = filas.length - 1;
  m.x = p.w / 2; m.tiros = []; m.bichos = []; m.caidas = []; m.chispas = []; m.listo = 0; m.sentido = 1; m.paso = 0; m.nivel ??= 1; m.fase = 'juega'; m.golpe = 0;
  const caja = f => [f[0].cx, f.at(-1).cx];
  for (let r = 0; r < Math.min(2, m.ultima - 1); r++) {
    const [a, b] = caja(filas[r]), n = Math.min(6, Math.max(3, Math.floor(filas[r].length / 3)));
    for (let i = 0; i < n; i++) m.bichos.push({ f: r, x: a + (b - a) * (.2 + .6 * (i + .5) / n), c: INVASORES[(i + r) % 4], v: 1 });
  }
}
const cerca = (fila, x) => fila.reduce((m, z) => Math.abs(z.cx - x) < Math.abs(m.cx - x) ? z : m, fila[0]);

function cuadro(ctx, p) {
  const m = p.m, { t, dt, teclas } = p;
  if (!p.zonas.length) return;
  if (!m.fase) { m.fase = 'espera'; m.t0 = t; m.record = 0; m.puntos = 0; m.vidas = 3; }

  // Antes de jugar: la espiral naranja y azul crece desde el centro y se vuelve arcoíris.
  if (m.fase === 'espera' || m.fase === 'fin') {
    const s = t - m.t0;
    for (const z of p.zonas) {
      const x = z.cx / p.w - .5, y = (z.cy / p.h - .5) * p.h / p.w, r = Math.hypot(x, y), a = Math.atan2(y, x);
      if (r > s * .24) continue;
      const o = Math.sin(a * 3 - r * 26 + s * 2.6), mezcla = Math.min(1, Math.max(0, (s - 4) / 3)) * (.5 + .5 * Math.sin(s * .5));
      p.pintar(z, m.fase === 'fin' && s < 1.2 ? (Math.floor(s * 10) % 2 ? ROJO : '#200008') : mezcla > .55 && o < .2 ? `hsl(${(r * 900 - s * 60 + a * 57) % 360} 95% 55%)` : o > 0 ? NARANJA : AZUL, .55 + .45 * Math.abs(o));
    }
    p.hud(m.fase === 'fin' ? `${m.puntos} puntos. Presiona A para otra partida` : 'Presiona A para jugar');
    if (teclas.a && s > (m.fase === 'fin' ? 1.3 : .4)) { m.puntos = 0; m.vidas = 3; m.nivel = 1; nuevo(m, p); m.listo = .35; }
    return;
  }

  const F = m.filas, base = F[m.ultima], izq = base[0].cx, der = base.at(-1).cx, paso = p.w / 1280;
  m.x = Math.min(der, Math.max(izq, m.x + ((teclas.der ? 1 : 0) - (teclas.izq ? 1 : 0)) * 620 * paso * dt));
  m.listo -= dt; m.golpe -= dt;
  if (teclas.a && m.listo <= 0 && m.tiros.length < 4) { m.tiros.push({ x: m.x, y: base[0].cy }); m.listo = .24; }

  // Los invasores caminan y bajan una repisa al tocar la orilla.
  m.paso += dt * (.8 + m.nivel * .2 + (12 - Math.min(12, m.bichos.length)) * .04);
  if (m.paso > .5) {
    m.paso = 0; let orilla = false;
    for (const b of m.bichos) { b.x += m.sentido * 38 * paso; const f = F[b.f]; if (b.x < f[0].cx || b.x > f.at(-1).cx) orilla = true; }
    if (orilla) { m.sentido *= -1; for (const b of m.bichos) { b.x += m.sentido * 46 * paso; b.f++; } }
    if (m.bichos.length && Math.random() < .16 + m.nivel * .05) { const b = m.bichos[Math.random() * m.bichos.length | 0]; m.caidas.push({ x: b.x, y: F[Math.min(b.f, m.ultima)][0].cy }); }
  }
  const filaDe = y => F.reduce((k, f, i) => Math.abs(f[0].cy - y) < Math.abs(F[k][0].cy - y) ? i : k, 0);
  for (const s of m.tiros) s.y -= 760 * paso * dt;
  for (const s of m.caidas) s.y += 230 * paso * dt;

  const nave = cerca(base, m.x);
  for (const s of m.tiros) {
    const f = filaDe(s.y), z = cerca(F[f], s.x);
    const b = m.bichos.find(b => b.f === f && Math.abs(b.x - s.x) < Math.max(34 * paso, z.caja[2]));
    if (b) { s.muerto = true; b.v = 0; m.puntos += 10 * m.nivel; m.chispas.push({ x: z.cx, y: z.cy, t: 0, c: b.c }); }
  }
  for (const s of m.caidas) if (filaDe(s.y) === m.ultima && Math.abs(s.x - m.x) < 30 * paso && m.golpe <= 0) { s.muerto = true; m.vidas--; m.golpe = 1.2; m.chispas.push({ x: nave.cx, y: nave.cy, t: 0, c: ROJO }); }
  m.tiros = m.tiros.filter(s => !s.muerto && s.y > F[0][0].cy - 60 * paso); m.caidas = m.caidas.filter(s => !s.muerto && s.y < base[0].cy + 50 * paso);
  m.bichos = m.bichos.filter(b => b.v); m.record = Math.max(m.record, m.puntos);
  if (m.vidas <= 0 || m.bichos.some(b => b.f >= m.ultima)) { m.fase = 'fin'; m.t0 = t; return; }
  if (!m.bichos.length) { m.nivel++; nuevo(m, p); m.listo = .4; }

  // Fondo tenue y, encima, cada pixel del juego.
  for (const z of p.zonas) p.pintar(z, `hsl(${232 + 18 * Math.sin(z.cx * .01 + t)} 80% ${7 + 3 * Math.sin(t * 1.5 + z.cy * .02 + z.cx * .013)}%)`);
  for (const b of m.bichos) p.pintar(cerca(F[Math.min(b.f, m.ultima)], b.x), b.c, .8 + .2 * Math.sin(t * 8 + b.x));
  for (const s of m.tiros) p.pintar(cerca(F[filaDe(s.y)], s.x), BLANCO);
  for (const s of m.caidas) p.pintar(cerca(F[filaDe(s.y)], s.x), ROJO);
  const i = base.indexOf(nave), parpadea = m.golpe > 0 && Math.floor(t * 12) % 2;
  if (!parpadea) { if (base[i - 1]) p.pintar(base[i - 1], NARANJA, .55); if (base[i + 1]) p.pintar(base[i + 1], NARANJA, .55); p.pintar(nave, CIAN); }
  for (const c of m.chispas) {
    c.t += dt; const R = c.t * 420 * paso;
    for (const z of p.zonas) { const d = Math.hypot(z.cx - c.x, z.cy - c.y); if (Math.abs(d - R) < 34 * paso) p.pintar(z, c.c, Math.max(0, 1 - c.t * 2.2)); }
  }
  m.chispas = m.chispas.filter(c => c.t < .45);
  p.hud(`${m.puntos} puntos   nivel ${m.nivel}   vidas ${m.vidas}`);
}

export { cuadro };
