// Pared dibujada para la demo: un librero de noche, con sus zonas y su profundidad exactas.
import { homografia, aplicar, azar, dentro, caja } from './geometria.js';
import { normalizar } from './profundidad.js';

const W = 1280, H = 720;
const TELAS = ['#8c2f2b', '#b5523a', '#c98a3c', '#d9b877', '#5d6b3a', '#2f5d56', '#2c4a6e', '#4c3a6b', '#7a3a5c', '#a8a090', '#3a3436', '#c4683f', '#64748a', '#8a6a4b', '#e0d2b4', '#355070'];
const mezclar = (c, k) => { const n = parseInt(c.slice(1), 16), f = v => Math.max(0, Math.min(255, k < 0 ? v * (1 + k) : v + (255 - v) * k)) | 0; return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };

export function paredDemo() {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), r = azar(41), zonas = [], prof = [];
  const M = homografia([[0, 0], [1, 0], [1, 1], [0, 1]], [[92, 44], [846, 92], [838, 642], [80, 694]]);
  const P = (u, v) => aplicar(M, [u, v]), Q = (a, b, d, e) => [P(a, b), P(d, b), P(d, e), P(a, e)];
  const poli = (p, color) => { x.fillStyle = color; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); x.fill(); };
  const luz = (p, a, b, izq = true) => { const g = x.createLinearGradient(...p[0], ...(izq ? p[1] : p[3])); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

  // Muro y piso
  let g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#5b4656'); g.addColorStop(.62, '#7d6167'); g.addColorStop(1, '#8a6a66'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(1080, 250, 20, 1080, 250, 520); g.addColorStop(0, '#ffcf95b0'); g.addColorStop(1, '#ffcf9500'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createLinearGradient(0, 640, 0, H); g.addColorStop(0, '#4d322b'); g.addColorStop(1, '#2d1c1c'); poli([[0, 700], [838, 646], [W, 672], [W, H], [0, H]], g);
  poli([[838, 636], [W, 662], [W, 672], [838, 646]], '#3c2a2c');
  // Sombra del librero sobre el muro
  poli([[846, 92], [884, 118], [872, 640], [838, 642]], '#2a1a2466');

  // Librero
  poli([[80, 34], [860, 82], [850, 654], [66, 706]], '#2e1b18'); poli([[92, 44], [846, 92], [838, 642], [80, 694]], '#170e12');
  prof.push([[[66, 34], [860, 82], [850, 654], [66, 706]], .5]);
  const R = 5, alto = 1 / R, borde = .022;
  for (let f = 0; f < R; f++) {
    const v0 = f * alto, piso = v0 + alto - borde;
    poli(Q(0, v0, 1, v0 + .05), luz(Q(0, v0, 1, v0 + .05), '#0a0609', '#170e12', false));
    let u = .016, k = 1;
    const mete = (p, color, et, tipo) => {
      const n = String(k++).padStart(2, '0');
      poli(p, color); poli(p, luz(p, '#ffffff2e', '#00000059', tipo !== 'acostado'));
      zonas.push({ id: `libro-r${f + 1}-${n}`, etiqueta: et, grupo: 'libros', puntos: p.map(q => q.map(v => +v.toFixed(1))) });
      prof.push([p, .62 + r() * .12]);
    };
    while (u < .965) {
      const a = r();
      if (a < .09 && u < .8 && u > .1) { // pila acostada
        const an = .085 + r() * .03; let v = piso; const n = 3 + (r() * 2 | 0);
        for (let i = 0; i < n; i++) { const h = .021 + r() * .01, s = r() * .012, col = TELAS[r() * TELAS.length | 0], p = Q(u + s, v - h, u + an - r() * .01, v - .0015); mete(p, col, 'Libro acostado', 'acostado'); poli(Q(u + s + .012, v - h * .62, u + s + .05, v - h * .38), mezclar(col, .5)); v -= h; }
        u += an + .008; continue;
      }
      if (a < .13 && u < .9 && u > .2) { // hueco con un frasco
        const p = Q(u + .012, piso - .075, u + .05, piso); poli(p, '#3e6f6a'); poli(p, luz(p, '#ffffff40', '#0000004d')); poli(Q(u + .02, piso - .088, u + .042, piso - .073), '#b98a4e'); prof.push([p, .68]); u += .064; continue;
      }
      const an = .021 + r() * .021, al = alto * (.6 + r() * .27), col = TELAS[r() * TELAS.length | 0]; if (u + an > .987) break;
      const t = piso - al, p = Q(u, t, u + an - .0014, piso); mete(p, col, 'Lomo', 'parado');
      const cl = mezclar(col, r() < .5 ? .55 : -.5), e = r();
      if (e < .4) { poli(Q(u + .003, t + al * .1, u + an - .005, t + al * .125), cl); poli(Q(u + .003, t + al * .86, u + an - .005, t + al * .885), cl); }
      if (e > .25 && e < .8) poli(Q(u + an * .34, t + al * .26, u + an * .6, t + al * .7), cl);
      if (e > .8) { poli(Q(u + an * .2, t + al * .16, u + an * .76, t + al * .34), mezclar(col, .7)); poli(Q(u + an * .36, t + al * .46, u + an * .6, t + al * .54), cl); }
      u += an + (r() < .06 ? .012 : 0);
    }
    const b = Q(-.004, piso, 1.004, v0 + alto); poli(b, luz(b, '#6b4030', '#8d5a3e')); poli(Q(-.004, piso, 1.004, piso + .0045), '#b98058');
  }

  // Cuadro: colinas de formas planas
  const M2 = homografia([[0, 0], [1, 0], [1, 1], [0, 1]], [[934, 150], [1066, 156], [1066, 330], [934, 328]]), P2 = (u, v) => aplicar(M2, [u, v]);
  poli([[940, 158], [1080, 166], [1078, 346], [940, 342]], '#2a1a2455'); poli([P2(0, 0), P2(1, 0), P2(1, 1), P2(0, 1)], '#22151b');
  const lienzo = [P2(.07, .055), P2(.93, .055), P2(.93, .945), P2(.07, .945)]; poli(lienzo, '#e8b487');
  x.save(); x.beginPath(); lienzo.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.clip();
  x.fillStyle = '#d2573a'; x.beginPath(); x.arc(1024, 214, 23, 0, 7); x.fill();
  for (const [y, col] of [[252, '#a34f45'], [276, '#6e3b4c'], [302, '#38283f']]) { x.fillStyle = col; x.beginPath(); x.moveTo(930, 340); x.lineTo(930, y); x.bezierCurveTo(970, y - 26, 1000, y + 18, 1070, y - 12); x.lineTo(1070, 340); x.fill(); }
  x.restore(); zonas.push({ id: 'cuadro', etiqueta: 'Cuadro', grupo: 'cuadro', puntos: lienzo.map(q => q.map(v => +v.toFixed(1))) }); prof.push([lienzo, .34]);

  // Lámpara
  x.fillStyle = '#1f1419'; x.fillRect(1163, 268, 7, 392); x.beginPath(); x.ellipse(1166, 664, 46, 10, 0, 0, 7); x.fill();
  const pant = [[1124, 180], [1208, 180], [1240, 276], [1092, 276]]; g = x.createLinearGradient(0, 180, 0, 276); g.addColorStop(0, '#ffdca4'); g.addColorStop(1, '#ffb765'); poli(pant, g);
  zonas.push({ id: 'pantalla-lampara', etiqueta: 'Pantalla de lámpara', grupo: 'lampara', puntos: pant }); prof.push([pant, .6]);
  // Sillón en primer plano
  x.fillStyle = '#3f2740'; x.beginPath(); x.moveTo(900, 720); x.lineTo(906, 560); x.quadraticCurveTo(914, 500, 962, 500); x.lineTo(1100, 506); x.quadraticCurveTo(1142, 510, 1146, 566); x.lineTo(1156, 720); x.fill();
  x.fillStyle = '#5a3857'; x.beginPath(); x.moveTo(934, 640); x.lineTo(940, 560); x.quadraticCurveTo(944, 524, 974, 524); x.lineTo(1088, 529); x.quadraticCurveTo(1114, 532, 1116, 566); x.lineTo(1120, 644); x.fill();
  x.fillStyle = '#6d4666'; x.beginPath(); x.moveTo(934, 634); x.quadraticCurveTo(1026, 618, 1120, 638); x.lineTo(1122, 676); x.quadraticCurveTo(1026, 664, 932, 672); x.fill();
  prof.push([[[900, 720], [906, 540], [940, 500], [1110, 506], [1146, 560], [1156, 720]], .93]);

  // Viñeta de noche y grano leve de cámara
  g = x.createRadialGradient(560, 340, 260, 640, 380, 860); g.addColorStop(0, '#150a1e00'); g.addColorStop(1, '#150a1eb8'); x.fillStyle = g; x.fillRect(0, 0, W, H);

  const w = 640, h = 360, z = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let a = 0; a < w; a++) z[y * w + a] = .3 + (y > 325 ? (y - 325) / 35 * .5 : 0) - a / w * .06;
  for (const [p, v] of prof) { const [bx, by, bw, bh] = caja(p); for (let y = Math.max(0, by / 2 | 0); y < Math.min(h, (by + bh) / 2 + 1); y++) for (let a = Math.max(0, bx / 2 | 0); a < Math.min(w, (bx + bw) / 2 + 1); a++) if (dentro(p, [a * 2, y * 2])) z[y * w + a] = v + .05 * Math.sin((a * 2 - bx) / Math.max(bw, 4) * Math.PI); }
  return { canvas: c, zonas, mapa: normalizar(z, w, h, false) };
}

// Guion de la demo: los mismos pasos que hace Astra, con las mismas funciones de la app.
export const PEDIDO = 'Convierte el librero en un arcade de pixeles. Traza cada libro por separado, usa los libros como pixeles y hazme un juego de 8 bits que sí pueda jugar. Empieza con una espiral naranja y azul que se vuelva psicodélica.';
export async function guion(app, sigue) {
  const espera = ms => new Promise(r => setTimeout(r, app.quieto ? 0 : ms));
  const pasos = [
    async () => { app.usuario(PEDIDO); await espera(700); app.dice('Veo un librero de cinco repisas con libros parados y algunas pilas, un cuadro y una lámpara. Voy por los libros.'); },
    async () => { const f = app.obra('Midiendo profundidad'); app.ver('prof'); await espera(1700); f(); app.dice('El librero está más cerca que el muro y las pilas sobresalen. Trazo cada lomo aparte.'); app.ver('foto'); await espera(500); },
    async () => {
      const l = app.demo.zonas.filter(z => z.grupo === 'libros'), f = app.obra(`Trazando ${l.length} libros`);
      await app.trazar(l.slice(0, 5), { ms: 620 });
      for (let i = 5; i < l.length && sigue(); i += 12) await app.trazar(l.slice(i, i + 12), { ms: 105 }); f();
    },
    async () => { const f = app.obra('Trazando cuadro y lámpara'); await app.trazar(app.demo.zonas.filter(z => z.grupo !== 'libros'), { ms: 700 }); f(); },
    async () => { app.ver('luz'); const f = app.obra('Poniendo la espiral y el juego'); await app.pintar({ grupo: 'cuadro', tipo: 'glsl', ejemplo: 'relieve' }); await app.pintar({ grupo: 'lampara', tipo: 'glsl', ejemplo: 'contorno' }); await app.escena({ ejemplo: 'invasion', grupo: 'libros' }); f(); app.dice('Listo. La espiral corre mientras nadie juega. Presiona A: cada libro es un pixel y tú eres el azul claro de la repisa de abajo.'); }
  ];
  for (const p of pasos) { if (!sigue()) return; await p(); }
}
