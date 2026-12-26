// Manos frente a la pared, sin modelos ni descargas.
// La app sabe qué luz manda y cómo se ve la pared apagada y prendida, así que puede predecir lo que
// la cámara debería ver. Lo que no coincide es algo que se metió enfrente: una mano, un brazo o su sombra.
import { dentro, caja, aplicar } from './geometria.js';

export const PASO = 4;                                        // cada celda promedia 4 x 4 pixeles
const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), PESO = [.3, .59, .11];

// RGBA de 8 bits a celdas de luz lineal. voltear: WebGL entrega la imagen de cabeza.
export function reducir(rgba, w, h, { voltear = false, brillo = 1 } = {}) {
  const W = w / PASO | 0, H = h / PASO | 0, out = new Float32Array(W * H * 3), L = brillo === 1 ? LIN : LIN.map(v => v * brillo ** 2.2);
  for (let y = 0; y < H * PASO; y++) {
    const f = (voltear ? h - 1 - y : y) * w * 4, o = (y / PASO | 0) * W * 3;
    for (let x = 0; x < W * PASO; x++) { const i = f + x * 4, j = o + (x / PASO | 0) * 3; out[j] += L[rgba[i]]; out[j + 1] += L[rgba[i + 1]]; out[j + 2] += L[rgba[i + 2]]; }
  }
  for (let i = 0; i < out.length; i++) out[i] /= PASO * PASO;
  return out;
}

// La misma lectura corrida un pixel a cada lado (unos 3 de la foto): lo que puede errar el calce.
export function reducirConMargen(rgba, w, h, op) {
  const c = reducir(rgba, w, h, op), W = w / PASO | 0, H = h / PASO | 0, L = op?.brillo && op.brillo !== 1 ? LIN.map(v => v * op.brillo ** 2.2) : LIN, n = PASO * PASO, l = [c];
  const px = (x, y, k) => L[rgba[((op?.voltear ? h - 1 - y : y) * w + x) * 4 + k]];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const o = Float32Array.from(c); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sale = dx > 0 ? x * PASO : dx < 0 ? x * PASO + PASO - 1 : dy > 0 ? y * PASO : y * PASO + PASO - 1, entra = dx > 0 ? sale + PASO : dx < 0 ? sale - PASO : dy > 0 ? sale + PASO : sale - PASO;
      if (entra < 0 || entra >= (dx ? w : h)) continue; const i = (y * W + x) * 3;
      for (let q = 0; q < PASO; q++) for (let k = 0; k < 3; k++) o[i + k] += (dx ? px(entra, y * PASO + q, k) - px(sale, y * PASO + q, k) : px(x * PASO + q, entra, k) - px(x * PASO + q, sale, k)) / n;
    } l.push(o);
  }
  return l;
}

// ---------- Aprender los colores de la pared ----------
// Un mosaico de negro, rojo, verde y azul que rota: en 4 cuadros cada punto recibe los 4 colores y la luz total
// no cambia, así la cámara no mueve su exposición. El segundo juego va corrido medio cuadro, para las orillas.
const COLUMNAS = 8, FILAS = 5, NIVEL = 204, MOSAICO = ['#000', `rgb(${NIVEL},0,0)`, `rgb(0,${NIVEL},0)`, `rgb(0,0,${NIVEL})`];   // no a tope, para no quemar la cámara
export const FOTOS_COLOR = 8;
const QUEMA = .9;                                             // de aquí para arriba la cámara ya no distingue
const cual = (a, b, f) => (((a + 2 * b + f) % 4) + 4) % 4;
export function dibujarMosaico(x, W, H, n) {
  const f = n % 4, d = n < 4 ? 0 : .5, w = W / COLUMNAS, h = H / FILAS;
  for (let b = -1; b <= FILAS; b++) for (let a = -1; a <= COLUMNAS; a++) { x.fillStyle = MOSAICO[cual(a, b, f)]; x.fillRect(Math.round((a + d) * w), Math.round((b + d) * h), Math.ceil(w) + 1, Math.ceil(h) + 1); }
}
// fotos: 8 lecturas ya reducidas. aSalida lleva una celda de la cámara (0..1) a la salida del proyector (0..1).
export function leerMosaico(fotos, W, H, aSalida, nivel = LIN[NIVEL]) {
  const n = W * H, A = new Float32Array(n * 3), D = [0, 1, 2].map(() => new Float32Array(n * 3)), Q = new Uint8Array(n * 3), orilla = v => Math.min(v - Math.floor(v), Math.ceil(v) - v);
  for (let i = 0; i < n; i++) {
    const [u, v] = aSalida((i % W + .5) / W, ((i / W | 0) + .5) / H); let mejor = null;
    if (u >= 0 && v >= 0 && u <= 1 && v <= 1) for (const d of [0, .5]) { const a = u * COLUMNAS - d, b = v * FILAS - d, m = Math.min(orilla(a), orilla(b)); if (!mejor || m > mejor.m) mejor = { m, a: Math.floor(a), b: Math.floor(b), d }; }
    if (!mejor) { for (let k = 0; k < 3; k++) { let s = 1e9; for (const f of fotos) s = Math.min(s, f[i * 3 + k]); A[i * 3 + k] = s; } continue; }
    const c = [0, 0, 0, 0]; for (let f = 0; f < 4; f++) c[cual(mejor.a, mejor.b, f)] = fotos[f + (mejor.d ? 4 : 0)];
    for (let k = 0; k < 3; k++) { const j = i * 3 + k; A[j] = c[0][j]; for (let q = 0; q < 3; q++) { D[q][j] = Math.max(0, c[q + 1][j] - c[0][j]) / nivel; if (c[q + 1][j] > QUEMA) Q[j] = 1; } }
  }
  return { A, D, Q };   // Q: donde la cámara se quemó al aprender, la pared brilla más de lo que se midió
}

export class Manos {
  constructor(W, H) { this.W = W; this.H = H; this.cola = []; this.antes = new Uint8Array(W * H); this.vistas = []; }

  // A: la pared con el proyector apagado. D: lo que le suma cada color del proyector. Sin proyector, solo A.
  aprender(A, D = null, Q = null) {
    this.A = A; this.D = D; this.Q = Q; const t = D ? A.map((v, i) => v + D[0][i] + D[1][i] + D[2][i]) : A, o = [...this.#luma(t)].sort((a, b) => a - b);
    this.escala = Math.max(.004, o[o.length * .95 | 0]); this.cola = []; this.antes.fill(0); this.vistas = []; this.dp = this.dc = 30; this.tc = 0;
  }
  #luma(c) { const o = new Float32Array(this.W * this.H); for (let i = 0, j = 0; i < o.length; i++, j += 3) o[i] = c[j] * PESO[0] + c[j + 1] * PESO[1] + c[j + 2] * PESO[2]; return o; }

  // La luz que salió hacia la pared en el momento t, vista desde la cámara. luces trae varias lecturas de lo mismo,
  // corridas un poco entre sí: el calce no es perfecto y cualquiera de ellas puede ser la buena.
  proyecta(t, luces) {
    if (!this.A) return; const { A, D } = this; let min = A, max = A;
    if (D) {
      min = new Float32Array(A.length).fill(1e9); max = new Float32Array(A.length);
      for (const l of luces) for (let j = 0; j < A.length; j += 3) { const a = l[j], b = l[j + 1], c = l[j + 2]; for (let k = j; k < j + 3; k++) { const v = A[k] + D[0][k] * a + D[1][k] * b + D[2][k] * c; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; } }
    }
    const u = this.cola.at(-1); if (u) this.dp += (Math.min(500, t - u.t) - this.dp) * .15;
    this.cola.push({ t, min, max }); while (this.cola.length > 2 && this.cola[1].t < t - 2600) this.cola.shift();
  }

  // Un cuadro de la cámara leído en el momento t. retraso: lo que tarda la luz en salir y volver.
  mira(t, camara, retraso = 0) {
    if (!this.A || !this.cola.length) return null;
    if (this.tc) this.dc += (Math.min(500, t - this.tc) - this.dc) * .15; this.tc = t;
    const { W, H, cola, escala } = this, n = W * H, J = 25 + retraso * .15 + this.dp + this.dc * .6, de = t - retraso - J, a = t - retraso + J;   // una máquina lenta necesita más margen
    let i0 = 0; while (i0 + 1 < cola.length && cola[i0 + 1].t <= de) i0++;
    // Entre estos cuadros pudo estar la pared: se acepta todo lo que caiga entre el más oscuro y el más claro.
    const N = n * 3, lo = new Float32Array(N).fill(1e9), hi = new Float32Array(N);
    for (let k = i0; k < cola.length && (k === i0 || cola[k].t <= a); k++) { const { min, max } = cola[k]; for (let i = 0; i < N; i++) { if (min[i] < lo[i]) lo[i] = min[i]; if (max[i] > hi[i]) hi[i] = max[i]; } }
    // La cámara sube y baja sola su exposición y su balance de blancos. Se le quita con la mediana de cada color, que una mano no alcanza a mover.
    const piso = .05 * escala, g = [0, 1, 2].map(k => { const r = []; for (let i = k; i < N; i += 6) { const m = (lo[i] + hi[i]) / 2; if (m > piso && camara[i] < QUEMA) r.push(camara[i] / m); } r.sort((p, q) => p - q); return r.length > 40 ? Math.min(6, Math.max(.15, r[r.length >> 1])) : 0; }), gm = Math.max(...g) || 1;
    const cruda = new Uint8Array(n), b = .015 * escala; let ven = 0;
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      let l = 0, p = 0, q = 0, fuera = 0;
      for (let k = 0; k < 3; k++) {
        // Lo esperado se recorta donde la cámara se quema: ahí brillar de más no es noticia, y brillar menos sí.
        const f = g[k] || gm, tope = QUEMA / f, a = Math.min(lo[j + k], tope), z = hi[j + k], v = this.Q?.[j + k] ? Math.min(z, camara[j + k] / f) : camara[j + k] / f; l += Math.min(v, tope) * PESO[k]; p += a * PESO[k]; q += Math.min(z, tope) * PESO[k];
        if (z > piso && (v < a * .66 - b * 1.2 || (v > z * 1.42 + b * 1.2 && z < tope * .7))) fuera++;
      }
      const se = q > piso; ven += se; cruda[i] = se ? (l < p * .74 - b || l > q * 1.3 + b || fuera > 0 ? 1 : 0) : l > q * 1.3 + b * 4 ? 1 : 0;
    }
    // Fuera lo suelto, y solo cuenta lo que ya estaba (o casi) en el cuadro anterior.
    const m = new Uint8Array(n); let area = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let s = 0, p = 0; for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { s += cruda[v * W + u]; p |= this.antes[v * W + u]; }
      if (s >= 5 && p) m[i] = 1;
    }
    // Rellena los huecos de adentro sin engordar la orilla: crece una celda y luego la quita.
    const pasa = (de, todos) => { const o = new Uint8Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, t = 0; for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { s += de[v * W + u]; t++; } o[y * W + x] = todos ? s === t ? 1 : 0 : s ? 1 : 0; } return o; };
    const llena = pasa(pasa(m, false), true); for (let i = 0; i < n; i++) area += llena[i];
    this.antes = cruda; this.mascara = llena; this.area = area / n; this.ciega = ven < n * .02; this.#seguir(t); return this;
  }

  // Manchas de la máscara. La punta es lo más lejano a la orilla por donde entra el brazo.
  #seguir(t) {
    const { W, H, mascara: m } = this, visto = new Uint8Array(W * H), min = Math.max(8, W * H * .0035), l = [];
    for (let i = 0; i < m.length; i++) if (m[i] && !visto[i]) {
      const pila = [i], cel = []; visto[i] = 1; while (pila.length) { const k = pila.pop(), x = k % W, y = k / W | 0; cel.push([x, y]); for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { const j = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && m[j] && !visto[j]) { visto[j] = 1; pila.push(j); } } }
      if (cel.length < min) { for (const [x, y] of cel) m[y * W + x] = 0; this.area -= cel.length / m.length; continue; } const o = cel.filter(([x, y]) => !x || !y || x === W - 1 || y === H - 1); let x, y;
      if (o.length) { const ox = o.reduce((s, q) => s + q[0], 0) / o.length, oy = o.reduce((s, q) => s + q[1], 0) / o.length, d = cel.map(q => [Math.hypot(q[0] - ox, q[1] - oy), q]).sort((p, q) => q[0] - p[0]).slice(0, Math.max(3, cel.length * .12 | 0)); x = d.reduce((s, q) => s + q[1][0], 0) / d.length; y = d.reduce((s, q) => s + q[1][1], 0) / d.length; }
      else { x = cel.reduce((s, q) => s + q[0], 0) / cel.length; y = cel.reduce((s, q) => s + q[1], 0) / cel.length; }
      l.push({ x: (x + .5) / W, y: (y + .5) / H, r: Math.min(.09, Math.sqrt(cel.length / Math.PI) / W), t, n: cel.length });
    }
    l.sort((a, b) => b.n - a.n).length = Math.min(l.length, 6);
    for (const q of l) { const p = this.vistas.reduce((s, v) => { const d = Math.hypot(v.x - q.x, v.y - q.y); return d < .3 && (!s || d < s[0]) ? [d, v] : s; }, null)?.[1], dt = p ? Math.max(.016, (t - p.t) / 1000) : 1; q.vx = p ? (q.x - p.x) / dt : 0; q.vy = p ? (q.y - p.y) / dt : 0; }
    this.vistas = l;
  }

  // Cuánto de una zona está tapado, de 0 a 1. w y h son las medidas de la foto.
  toque(z, w, h) {
    if (!this.mascara) return 0; const k = z.puntos.flat().join();
    if (z.kM !== k) { const [x, y, a, b] = caja(z.puntos), l = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const p = [x + a * (i + .5) / 4, y + b * (j + .5) / 6]; if (dentro(z.puntos, p)) l.push(Math.min(this.H - 1, p[1] / h * this.H | 0) * this.W + Math.min(this.W - 1, p[0] / w * this.W | 0)); } z.kM = k; z.celdas = l; }
    if (!z.celdas.length) return 0; let s = 0; for (const i of z.celdas) s += this.mascara[i]; return s / z.celdas.length;
  }
}

// El dedo o el mouse también cuentan como mano. Mira todo el tramo recorrido, para no saltarse zonas al pasar rápido.
export function toqueDePunta(z, de, a, r) {
  const [x, y, w, h] = z.caja ?? caja(z.puntos), n = Math.max(1, Math.ceil(Math.hypot(a[0] - de[0], a[1] - de[1]) / Math.max(6, r * .6)));
  for (let i = 0; i <= n; i++) { const p = [de[0] + (a[0] - de[0]) * i / n, de[1] + (a[1] - de[1]) * i / n]; if (dentro(z.puntos, p)) return 1; if (Math.hypot(Math.max(x - p[0], 0, p[0] - x - w), Math.max(y - p[1], 0, p[1] - y - h)) < r * .55) return .6; }
  return 0;
}
