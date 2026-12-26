// Romper: cada zona es un vidrio encendido. Donde pasa la mano estalla, los pedazos caen por la pared y luego se arma otra vez.
// p.toque(zona) dice cuánto la tapa la mano (0 a 1) y p.manos trae cada mano con su posición y velocidad.
const VUELVE = 4.2;                                           // segundos rota antes de armarse
const azar = (a, b) => a + Math.random() * (b - a);

// Corta un polígono con la recta que pasa por (x, y) con ángulo g.
function cortar(pts, x, y, g) {
  const nx = -Math.sin(g), ny = Math.cos(g), A = [], B = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], d = (p[0] - x) * nx + (p[1] - y) * ny, e = (q[0] - x) * nx + (q[1] - y) * ny;
    (d >= 0 ? A : B).push(p);
    if (d * e < 0) { const k = d / (d - e), c = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; A.push(c); B.push(c); }
  });
  return [A, B].filter(l => l.length > 2);
}
const area = l => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const medio = l => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length];

function trozos(z) {
  let l = [z.puntos]; const n = Math.min(12, Math.max(6, Math.round(Math.sqrt(area(z.puntos)) / 7)));
  for (let i = 0; l.length < n && i < 30; i++) { l.sort((a, b) => area(b) - area(a)); const [cx, cy] = medio(l[0]), [, , w, h] = z.caja, r = Math.min(w, h) * .15; l = [...cortar(l[0], cx + azar(-r, r), cy + azar(-r, r), (h > w * 1.6 ? 0 : w > h * 1.6 ? Math.PI / 2 : azar(0, 3.1)) + azar(-.7, .7)), ...l.slice(1)]; }
  return l;
}
const traza = (ctx, l) => { ctx.beginPath(); l.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };

function cuadro(ctx, p) {
  const m = p.m, { t, dt, w, h } = p; if (!p.zonas.length) return;
  m.z ??= {}; m.ondas ??= []; m.van ??= 0; m.t0 ??= t; m.ultimo ??= t; const esc = w / 1280; let rotas = 0;

  const romper = (z, s, mano) => {
    s.e = 'rota'; s.t = 0; s.dura = VUELVE + azar(0, 1.4); m.van++; m.ultimo = t;
    const mx = mano ? mano.x : z.cx, my = mano ? mano.y : z.cy, vx = mano ? Math.max(-900, Math.min(900, mano.vx)) : 0, vy = mano ? Math.max(-700, Math.min(700, mano.vy)) : 0;
    s.p = trozos(z).map(l => { const [x, y] = medio(l), d = Math.hypot(x - mx, y - my) || 1; return { l: l.map(q => [q[0] - x, q[1] - y]), x0: x, y0: y, x, y, vx: (x - mx) / d * azar(60, 260) * esc + vx * azar(.15, .5), vy: (y - my) / d * azar(40, 180) * esc + vy * azar(.1, .35) - azar(60, 240) * esc, g: 0, vg: azar(-7, 7), c: azar(.75, 1.25) }; });
    // Un manotazo rápido también truena lo de junto.
    if (mano && Math.hypot(mano.vx, mano.vy) > 1100 * esc) for (const q of p.zonas) { const d = Math.hypot(q.cx - z.cx, q.cy - z.cy); if (q !== z && d < 95 * esc && Math.random() < .5) m.ondas.push({ id: q.id, t: t + d / 900 }); }
  };

  // Lo que está detrás del vidrio y el vidrio entero.
  for (const z of p.zonas) {
    const s = m.z[z.id] ??= { e: 'entera', t: 9, arma: 1 }, tono = (z.cx / w * 210 + 185 + Math.sin(z.cy * .013) * 30) % 360, [x, y, a, b] = z.caja; s.t += dt; s.tono = tono;
    const cerca = p.manos.reduce((q, n) => { const d = Math.hypot(n.x - z.cx, n.y - z.cy); return !q || d < q.d ? { d, n } : q; }, null)?.n, tocada = p.toque(z) > .2, onda = m.ondas.some(o => o.id === z.id && o.t <= t);
    if (s.e === 'entera' && (tocada || onda)) romper(z, s, tocada ? cerca : null);
    if (s.e === 'rota') {
      rotas++; const v = Math.max(0, 1 - s.t * 5), brasa = Math.max(0, 1 - s.t / 2.2);
      traza(ctx, z.puntos); const g = ctx.createRadialGradient(z.cx, z.cy, 1, z.cx, z.cy, Math.max(a, b) * .7); g.addColorStop(0, `hsl(${22 + 14 * Math.sin(t * 9 + z.cx)} 100% ${12 + 42 * brasa}%)`); g.addColorStop(1, `hsl(8 90% ${5 + 9 * brasa}%)`); ctx.fillStyle = g; ctx.fill();
      if (v) { ctx.globalAlpha = v; ctx.fillStyle = '#fff8e8'; ctx.fill(); ctx.globalAlpha = 1; }
      if (s.t > s.dura && !tocada) { s.e = 'armando'; s.t = 0; }
    } else {
      const k = s.e === 'armando' ? Math.min(1, s.t / .75) : 1; if (k === 1 && s.e === 'armando') { s.e = 'entera'; s.p = null; s.brillo = 1; }
      s.brillo = Math.max(0, (s.brillo || 0) - dt * 2); const late = .5 + .5 * Math.sin(t * 1.4 - z.cx * .008 + z.cy * .01), pide = t - m.ultimo > 5 ? Math.max(0, Math.cos((t - m.ultimo) * 2.4 - z.cx * .011)) ** 8 : 0;
      if (s.e === 'entera') { traza(ctx, z.puntos); const g = ctx.createLinearGradient(x, y, x + a, y + b); g.addColorStop(0, `hsl(${tono} 92% ${62 + 10 * late + 26 * Math.max(pide, s.brillo)}%)`); g.addColorStop(.5, `hsl(${tono + 14} 95% ${48 + 6 * late + 34 * Math.max(pide, s.brillo)}%)`); g.addColorStop(1, `hsl(${tono + 34} 95% ${40 + 6 * late + 34 * Math.max(pide, s.brillo)}%)`); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2 * esc; ctx.strokeStyle = `hsl(${tono} 100% 88%)`; ctx.stroke(); }
      else { traza(ctx, z.puntos); ctx.fillStyle = `hsl(${tono} 80% ${8 + 26 * k}%)`; ctx.fill(); }
    }
  }
  m.ondas = m.ondas.filter(o => o.t > t);

  // Los pedazos van encima de todo: se ven caer sobre las zonas de abajo.
  for (const z of p.zonas) {
    const s = m.z[z.id]; if (!s.p) continue; const arma = s.e === 'armando' ? 1 - (1 - Math.min(1, s.t / .75)) ** 3 : 0;
    if (s.e === 'rota' && s.t > 2.1) { for (const q of s.p) if (!q.lista) { q.lista = true; q.x = q.x0 + azar(-90, 90) * esc; q.y = q.y0 - azar(40, 170) * esc; q.g = azar(-3, 3); } continue; }
    for (const q of s.p) {
      let x, y, g, al = 1; if (s.e === 'rota') { q.vy += 980 * esc * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.g += q.vg * dt; ({ x, y, g } = q); al = Math.min(1, (2.1 - s.t) * 1.6); } else { x = q.x + (q.x0 - q.x) * arma; y = q.y + (q.y0 - q.y) * arma; g = q.g * (1 - arma); al = arma; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(g); ctx.globalAlpha = Math.max(0, al); traza(ctx, q.l); ctx.fillStyle = `hsl(${s.tono + 10} 95% ${Math.min(92, 58 * q.c + 14 * Math.sin(g * 3 + q.x0))}%)`; ctx.fill(); ctx.lineWidth = 1.6 * esc; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
    }
  }
  ctx.globalAlpha = 1; if (rotas === p.zonas.length && !m.fin) m.fin = t; if (m.fin && !rotas) m.fin = 0;
  p.hud(m.fin ? 'Rompiste todo. Ahorita se arma' : m.van ? `${m.van} rotos` : 'Pasa la mano para romper');
}

export { cuadro };
