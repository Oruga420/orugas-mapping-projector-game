// Abrir: cada zona es una puertita. Al acercar la mano se abre, sale luz y alguien se asoma a verte. Al rato se cierra.
// p.toque(zona) dice cuánto la tapa la mano (0 a 1) y p.manos trae dónde anda cada una.
const ESPERA = 2.4;                                           // segundos abierta después de que quitas la mano
const mezcla = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const traza = (ctx, l) => { ctx.beginPath(); l.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };
const semilla = n => { const v = Math.sin(n * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };

// Las cuatro esquinas de una zona de cualquier forma, en orden: arriba izquierda, arriba derecha, abajo derecha, abajo izquierda.
function esquinas(l) { const de = f => l.reduce((a, b) => f(b) < f(a) ? b : a); return [de(p => p[0] + p[1]), de(p => p[1] - p[0]), de(p => -p[0] - p[1]), de(p => p[0] - p[1])]; }

function cuadro(ctx, p) {
  const m = p.m, { t, dt, w } = p; if (!p.zonas.length) return; m.z ??= {}; m.ultimo ??= t; const esc = w / 1280; let abiertas = 0;
  for (const z of p.zonas) {
    const s = m.z[z.id] ??= { k: 0, v: 0, hasta: -1, r: semilla(z.n ?? z.cx + z.cy), parpadea: t + 1 + Math.random() * 3 }, [x, y, a, b] = z.caja;
    if (p.toque(z) > .2) { if (s.hasta < t) { m.van = (m.van || 0) + 1; } s.hasta = t + ESPERA; m.ultimo = t; }
    // Resorte: abre con un rebotito y cierra suave.
    const meta = s.hasta > t ? 1 : 0; s.v += ((meta - s.k) * (meta ? 190 : 70) - s.v * (meta ? 15 : 14)) * dt; s.k = Math.max(0, Math.min(1.08, s.k + s.v * dt)); const k = s.k; if (k > .5) abiertas++;
    const tono = [16, 30, 200, 222, 338, 266, 172][Math.floor(s.r * 7)], [A, B, C, D] = esquinas(z.puntos), parada = b >= a * .8;

    ctx.save(); traza(ctx, z.puntos); ctx.clip();
    if (k > .01) {
      // Adentro: luz tibia, chispas que suben y un ojo, o dos si caben, que sigue tu mano.
      const R = Math.max(a, b) * .75, g = ctx.createRadialGradient(z.cx, z.cy + b * .2, 1, z.cx, z.cy, R); g.addColorStop(0, '#fff3c4'); g.addColorStop(.4, `hsl(${40 + 12 * Math.sin(t * 2 + s.r * 9)} 100% 62%)`); g.addColorStop(1, 'hsl(16 95% 36%)'); ctx.fillStyle = g; ctx.fillRect(x, y, a, b);
      for (let i = 0; i < 7; i++) { const u = (s.r * 13 + i * .37 + t * (.25 + i % 3 * .12)) % 1; ctx.globalAlpha = (1 - u) * .9; ctx.fillStyle = '#fffbe8'; const c = Math.max(1.2, 2.2 * esc) * (1 + i % 2); ctx.fillRect(x + a * ((s.r * 7 + i * .31) % 1), y + b * (1 - u), c, c); } ctx.globalAlpha = 1;
      const ve = p.manos[0] || { x: z.cx + Math.sin(t + s.r * 6) * 200, y: z.cy }, dos = a > b * .62, r = Math.min(a * (dos ? .2 : .36), b * .3), en = Math.min(1, Math.max(0, (k - .35) * 2)); if (t > s.parpadea + .16) s.parpadea = t + 1.2 + Math.random() * 3.2;
      const cierra = t > s.parpadea ? .12 : 1, dx = ve.x - z.cx, dy = ve.y - z.cy, d = Math.hypot(dx, dy) || 1, mira = Math.min(1, d / (60 * esc));
      for (const q of dos ? [-1, 1] : [0]) {
        const cx = z.cx + q * r * 1.25, cy = z.cy - b * .06 + (1 - en) * b * .35; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2a0f1c'; ctx.lineWidth = Math.max(1.4, r * .16); ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 1.12 * cierra, 0, 0, 7); ctx.fill(); ctx.stroke();
        if (cierra === 1) { ctx.fillStyle = '#1b0d16'; ctx.beginPath(); ctx.arc(cx + dx / d * r * .42 * mira, cy + dy / d * r * .42 * mira, r * .5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + dx / d * r * .42 * mira - r * .16, cy + dy / d * r * .42 * mira - r * .18, r * .15, 0, 7); ctx.fill(); }
      }
    }
    // Las dos hojas. En zonas paradas abren a los lados; en zonas acostadas, hacia arriba y abajo.
    const q = 1 - Math.min(1, k) * .93, pide = t - m.ultimo > 4 ? Math.max(0, Math.cos((t - m.ultimo) * 2.2 - z.cx * .01)) ** 10 : 0, luz = 46 + 9 * Math.sin(t * 1.1 + s.r * 20) - 16 * k + 26 * pide;
    const hojas = parada ? [[A, mezcla(A, B, .5 * q), mezcla(D, C, .5 * q), D, 1], [mezcla(B, A, .5 * q), B, C, mezcla(C, D, .5 * q), -1]] : [[A, B, mezcla(B, C, .5 * q), mezcla(A, D, .5 * q), 1], [mezcla(D, A, .5 * q), mezcla(C, B, .5 * q), C, D, -1]];
    hojas.forEach(([a1, b1, c1, d1, lado], i) => {
      traza(ctx, [a1, b1, c1, d1]); ctx.fillStyle = `hsl(${tono} 88% ${luz - i * 5}%)`; ctx.fill(); ctx.lineWidth = Math.max(1, 1.8 * esc); ctx.strokeStyle = `hsl(${tono} 95% ${Math.min(90, luz + 30)}%)`; ctx.stroke();
      const o = [(a1[0] + b1[0] + c1[0] + d1[0]) / 4, (a1[1] + b1[1] + c1[1] + d1[1]) / 4], f = u => mezcla(u, o, .3); traza(ctx, [f(a1), f(b1), f(c1), f(d1)]); ctx.strokeStyle = `hsl(${tono} 80% ${luz - 18}%)`; ctx.stroke();
      const c = parada ? mezcla(lado > 0 ? b1 : a1, lado > 0 ? c1 : d1, .5) : mezcla(lado > 0 ? d1 : a1, lado > 0 ? c1 : b1, .5), n = mezcla(c, o, .32); ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(n[0], n[1], Math.max(1.6, Math.min(a, b) * .05), 0, 7); ctx.fill();
    });
    // Rendija de luz entre las hojas cuando está cerrada: invita a tocarla.
    if (k < .5) { const l = parada ? [mezcla(A, B, .5), mezcla(D, C, .5)] : [mezcla(A, D, .5), mezcla(B, C, .5)]; ctx.globalAlpha = (.55 + .45 * Math.sin(t * 2.6 + s.r * 30)) * (1 - k * 2); ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = Math.max(1.4, 2.4 * esc); ctx.beginPath(); ctx.moveTo(...l[0]); ctx.lineTo(...l[1]); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.restore();
  }
  p.hud(abiertas ? `${abiertas} ${abiertas === 1 ? 'abierta' : 'abiertas'}` : 'Acerca la mano para abrir');
}

export { cuadro };
