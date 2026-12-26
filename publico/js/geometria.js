// Geometría pura (sin DOM): la usan el navegador y las pruebas de Node.
// Convención: puntos [x, y] en pixeles de la foto, con y hacia abajo. Matrices 3x3 por filas.

export const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function mul3(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}

export function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-18) return null;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / det);
}

export function aplicar(H, [x, y]) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

function resolver(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

function normalizador(ps) {
  let mx = 0, my = 0;
  for (const p of ps) { mx += p[0]; my += p[1]; }
  mx /= ps.length; my /= ps.length;
  let d = 0;
  for (const p of ps) d += Math.hypot(p[0] - mx, p[1] - my);
  const s = Math.SQRT2 / ((d / ps.length) || 1);
  return [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1];
}

// Homografía que lleva src a dst. Con más de 4 pares resuelve por mínimos cuadrados.
export function homografia(src, dst) {
  if (src.length < 4) return null;
  const T1 = normalizador(src), T2 = normalizador(dst);
  const A = Array.from({ length: 8 }, () => new Array(8).fill(0)), B = new Array(8).fill(0);
  const suma = (fila, v) => {
    for (let i = 0; i < 8; i++) {
      if (!fila[i]) continue;
      for (let j = 0; j < 8; j++) A[i][j] += fila[i] * fila[j];
      B[i] += fila[i] * v;
    }
  };
  for (let i = 0; i < src.length; i++) {
    const [x, y] = aplicar(T1, src[i]), [u, v] = aplicar(T2, dst[i]);
    suma([x, y, 1, 0, 0, 0, -u * x, -u * y], u);
    suma([0, 0, 0, x, y, 1, -v * x, -v * y], v);
  }
  const h = resolver(A, B), iT2 = inv3(T2);
  if (!h || !iT2) return null;
  const H = mul3(iT2, mul3([...h, 1], T1));
  return H.every(Number.isFinite) ? H.map(v => v / (H[8] || 1)) : null;
}

function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export { azar };

// RANSAC: ignora los pares malos (reflejos, bordes) y reajusta con los buenos.
export function homografiaRobusta(pares, { umbral = 7, vueltas = 400, semilla = 7 } = {}) {
  if (pares.length < 8) return null;
  const r = azar(semilla);
  let mejor = null, mejorN = 0;
  const muestra = pares.length > 3000 ? Array.from({ length: 3000 }, () => pares[(r() * pares.length) | 0]) : pares;
  for (let k = 0; k < vueltas; k++) {
    const q = Array.from({ length: 4 }, () => pares[(r() * pares.length) | 0]);
    const H = homografia(q.map(p => p[0]), q.map(p => p[1]));
    if (!H) continue;
    let n = 0;
    for (const [a, b] of muestra) { const c = aplicar(H, a); if (Math.hypot(c[0] - b[0], c[1] - b[1]) < umbral) n++; }
    if (n > mejorN) { mejorN = n; mejor = H; }
  }
  if (!mejor) return null;
  let H = mejor, buenos = [];
  for (let k = 0; k < 3; k++) {
    buenos = pares.filter(([a, b]) => { const c = aplicar(H, a); return Math.hypot(c[0] - b[0], c[1] - b[1]) < umbral; });
    if (buenos.length < 8) break;
    H = homografia(buenos.map(p => p[0]), buenos.map(p => p[1])) || H;
  }
  const errores = buenos.map(([a, b]) => { const c = aplicar(H, a); return Math.hypot(c[0] - b[0], c[1] - b[1]); }).sort((x, y) => x - y);
  return { H, buenos: buenos.length, total: pares.length, error: errores[errores.length >> 1] ?? Infinity };
}

export const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

export function centro(p) {
  const A = area(p);
  if (Math.abs(A) < 1e-6) return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  let x = 0, y = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = a[0] * b[1] - b[0] * a[1]; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; }
  return [x / (6 * A), y / (6 * A)];
}

export function caja(p) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of p) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return [a, b, c - a, d - b];
}

export function dentro(p, [x, y]) {
  let s = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [c, d] = p[j];
    if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) s = !s;
  }
  return s;
}

// Triangula por recorte de orejas. Devuelve índices.
export function triangular(p) {
  const n = p.length, idx = [...Array(n).keys()], out = [];
  if (area(p) < 0) idx.reverse();
  const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guarda = 0;
  while (idx.length > 3 && guarda++ < n * n) {
    let corto = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cruz(p[a], p[b], p[c]) <= 0) continue;
      if (idx.some(k => k !== a && k !== b && k !== c && cruz(p[a], p[b], p[k]) >= 0 && cruz(p[b], p[c], p[k]) >= 0 && cruz(p[c], p[a], p[k]) >= 0)) continue;
      out.push(a, b, c); idx.splice(i, 1); corto = true; break;
    }
    if (!corto) break;
  }
  for (let i = 1; i + 1 < idx.length; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}

// Las 4 esquinas de la zona en orden: arriba-izq, arriba-der, abajo-der, abajo-izq.
// Con 4 puntos usa los puntos reales (respeta la perspectiva); con más, un rectángulo que la envuelve.
export function esquinas(p) {
  if (p.length === 4) {
    const q = area(p) < 0 ? [...p].reverse() : [...p], [bx, by, bw, bh] = caja(q);
    let k = 0, m = Infinity;
    q.forEach(([x, y], i) => { const s = (x - bx) / (bw || 1) + (y - by) / (bh || 1); if (s < m) { m = s; k = i; } });
    return [0, 1, 2, 3].map(i => q[(k + i) % 4]);
  }
  const [x, y, w, h] = caja(p);
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

export function medidas(p) {
  const [a, b, c, d] = esquinas(p), L = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  return [Math.max(1, (L(a, b) + L(d, c)) / 2), Math.max(1, (L(a, d) + L(b, c)) / 2)];
}

// Foto -> uv de la zona, con uv (0,0) abajo a la izquierda (como en GLSL).
export const aUV = p => homografia(esquinas(p), [[0, 1], [1, 1], [1, 0], [0, 0]]) || IDENT;

// ---------- Imán: mueve cada lado de la zona al borde visible más fuerte ----------
export function gris(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = rgba[j] * .299 + rgba[j + 1] * .587 + rgba[j + 2] * .114;
  return g;
}

export function imantar(g, w, h, p, radio = 8) { return pasada(g, w, h, pasada(g, w, h, p, radio), Math.max(3, radio / 2 | 0)); }

function pasada(g, w, h, p, radio) {
  const n = p.length, C = centro(p);
  const lee = (x, y) => { x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y)); const a = x | 0, b = y | 0, u = x - a, v = y - b, i = b * w + a; return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v; };
  const lados = p.map((a, i) => {
    const b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    if ((a[0] + b[0]) / 2 * nx + (a[1] + b[1]) / 2 * ny < C[0] * nx + C[1] * ny) { nx = -nx; ny = -ny; }
    const R = Math.min(radio, Math.max(2, L * .35));
    const m = Math.max(8, Math.min(40, L / 4 | 0));
    const nota = (d0, d1) => {
      let s = 0;
      for (let k = 1; k < m; k++) {
        const t = k / m, d = d0 + (d1 - d0) * t, x = a[0] + (b[0] - a[0]) * t + nx * d, y = a[1] + (b[1] - a[1]) * t + ny * d;
        s += .5 * Math.min(80, Math.abs(lee(x + nx * 1.5, y + ny * 1.5) - lee(x - nx * 1.5, y - ny * 1.5))) + Math.min(80, Math.abs(lee(x + nx * .5, y + ny * .5) - lee(x - nx * .5, y - ny * .5)));
      }
      return s / (m - 1) - (Math.abs(d0) + Math.abs(d1)) * .12;
    };
    const base = nota(0, 0);
    let M = base, e = [0, 0];
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const s = nota(i, j) - Math.abs(i - j) * .15; if (s > M) { M = s; e = [i, j]; } }
    if (M < 5 || M < base + 1) e = [0, 0];
    return [[a[0] + nx * e[0], a[1] + ny * e[0]], [b[0] + nx * e[1], b[1] + ny * e[1]]];
  });
  const cruce = ([a, b], [c, d]) => {
    const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = d[0] - c[0], y2 = d[1] - c[1], k = x1 * y2 - y1 * x2;
    if (Math.abs(k) < .05 * Math.hypot(x1, y1) * Math.hypot(x2, y2)) return [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / k;
    return [a[0] + t * x1, a[1] + t * y1];
  };
  const q = p.map((v, i) => { const c = cruce(lados[(i + n - 1) % n], lados[i]); return Math.hypot(c[0] - v[0], c[1] - v[1]) > radio * 2.2 ? v : [Math.min(w, Math.max(0, c[0])), Math.min(h, Math.max(0, c[1]))]; });
  const k = Math.abs(area(q)) / (Math.abs(area(p)) || 1);
  return k > .5 && k < 1.8 ? q : p;
}

// ---------- Escaneo con franjas (código Gray): dice qué pixel del proyector cae en cada pixel de la cámara ----------
export function patrones(W, H, paso = 8) {
  const bits = n => Math.ceil(Math.log2(Math.ceil(n / paso)));
  const out = [];
  for (const eje of ['x', 'y']) for (let b = bits(eje === 'x' ? W : H) - 1; b >= 0; b--) for (const inv of [0, 1]) out.push({ eje, bit: b, inv, paso });
  return out;
}

export const encendido = (i, bit, inv) => (((i ^ (i >> 1)) >> bit) & 1) ^ inv;

export function dibujarPatron(ctx, W, H, p) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff';
  const n = Math.ceil((p.eje === 'x' ? W : H) / p.paso);
  for (let i = 0; i < n; i++) if (encendido(i, p.bit, p.inv)) p.eje === 'x' ? ctx.fillRect(i * p.paso, 0, p.paso, H) : ctx.fillRect(0, i * p.paso, W, p.paso);
}

// cuadros: Float32Array en gris, en el mismo orden que patrones(). Devuelve pares [[camX, camY], [proyX, proyY]].
export function decodificar(cuadros, lista, w, h, W, H, { umbral = 6, salto = 1 } = {}) {
  const pares = [];
  for (let y = 0; y < h; y += salto) for (let x = 0; x < w; x += salto) {
    const i = y * w + x;
    const g = { x: 0, y: 0 };
    let bien = true;
    for (let k = 0; k < lista.length; k += 2) {
      const d = cuadros[k][i] - cuadros[k + 1][i];
      if (Math.abs(d) < umbral) { bien = false; break; }
      if (d > 0) g[lista[k].eje] |= 1 << lista[k].bit;
    }
    if (!bien) continue;
    const bin = v => { for (let s = v >> 1; s; s >>= 1) v ^= s; return v; };
    const px = (bin(g.x) + .5) * lista[0].paso, py = (bin(g.y) + .5) * lista[0].paso;
    if (px <= W && py <= H) pares.push([[x, y], [px, py]]);
  }
  return pares;
}

// Homografía de una zona: la global más el desplazamiento propio de su profundidad.
// Si la zona es grande y tiene muchos puntos, usa su propia homografía.
export function calceDeZona(puntos, pares, Hg) {
  const [bx, by, bw, bh] = caja(puntos);
  const mios = pares.filter(([c]) => c[0] >= bx && c[0] <= bx + bw && c[1] >= by && c[1] <= by + bh && dentro(puntos, c));
  if (mios.length < 25) return { H: Hg, propio: false, n: mios.length };
  if (mios.length > 2500 && Math.min(bw, bh) > 60) {
    const r = homografiaRobusta(mios, { umbral: 8, vueltas: 150 });
    if (r && r.buenos > mios.length * .7) return { H: r.H, propio: true, n: mios.length };
  }
  const med = v => v.sort((a, b) => a - b)[v.length >> 1];
  const dx = [], dy = [];
  for (const [c, p] of mios) { const q = aplicar(Hg, c); dx.push(p[0] - q[0]); dy.push(p[1] - q[1]); }
  const tx = med(dx), ty = med(dy);
  if (Math.hypot(tx, ty) > 160) return { H: Hg, propio: false, n: mios.length };
  return { H: mul3([1, 0, tx, 0, 1, ty, 0, 0, 1], Hg), propio: true, n: mios.length };
}

// ---------- Profundidad por zona ----------
// mapa: { datos: Float32Array 0..1 (1 = cerca), w, h, metros?: Float32Array }, esc = ancho del mapa / ancho de la foto
export function profundidadDe(p, mapa, esc) {
  const [x, y, w, h] = caja(p), v = [], m = [], paso = Math.max(1, Math.sqrt(w * h) / 24);
  for (let b = y + paso / 2; b < y + h; b += paso) for (let a = x + paso / 2; a < x + w; a += paso) {
    if (!dentro(p, [a, b])) continue;
    const i = Math.min(mapa.h - 1, Math.max(0, b * esc | 0)) * mapa.w + Math.min(mapa.w - 1, Math.max(0, a * esc | 0));
    v.push(mapa.datos[i]); if (mapa.metros) m.push(mapa.metros[i]);
  }
  if (!v.length) return null;
  v.sort((a, b) => a - b); m.sort((a, b) => a - b);
  const q = k => v[Math.min(v.length - 1, k * v.length | 0)];
  return { z: q(.5), salto: q(.9) - q(.1), cm: m.length ? Math.round(m[m.length >> 1] * 100) : null };
}

// ---------- ¿Se movió la cámara? ----------
// Compara dos fotos en gris por sus bordes, sin que importe si una salió más clara.
// M lleva un punto de A a su lugar en B. Devuelve de -1 a 1; -1 también si casi no se enciman.
export function sinFondo(g, w, h, r = 5) {
  const S = new Float64Array((w + 1) * (h + 1)), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { s += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.max(0, x - r), b = Math.min(w, x + r + 1), c = Math.max(0, y - r), d = Math.min(h, y + r + 1);
    o[y * w + x] = g[y * w + x] - (S[d * (w + 1) + b] - S[c * (w + 1) + b] - S[d * (w + 1) + a] + S[c * (w + 1) + a]) / ((b - a) * (d - c));
  }
  return o;
}
export function parecido(A, B, M = IDENT) {
  const I = inv3(M); let n = 0, a1 = 0, b1 = 0, aa = 0, bb = 0, ab = 0; if (!I) return -1;
  for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) {
    const [u, v] = aplicar(I, [x, y]), i = u | 0, j = v | 0; if (!(u >= 0 && v >= 0) || i >= A.w - 1 || j >= A.h - 1) continue;
    const f = u - i, g = v - j, k = j * A.w + i, a = (A.g[k] * (1 - f) + A.g[k + 1] * f) * (1 - g) + (A.g[k + A.w] * (1 - f) + A.g[k + A.w + 1] * f) * g, b = B.g[y * B.w + x];
    n++; a1 += a; b1 += b; aa += a * a; bb += b * b; ab += a * b;
  }
  if (n < B.w * B.h * .3) return -1; const c = ab / n - a1 * b1 / n / n, d = Math.sqrt(Math.max(1e-9, (aa / n - (a1 / n) ** 2) * (bb / n - (b1 / n) ** 2))); return c / d;
}
// Corrimiento que mejor encima A sobre B, en pixeles de las fotos comparadas.
export function desfase(A, B, max = 4) {
  let m = { x: 0, y: 0, p: parecido(A, B) };
  for (let y = -max; y <= max; y++) for (let x = -max; x <= max; x++) { const p = parecido(A, B, [1, 0, x, 0, 1, y, 0, 0, 1]); if (p > m.p + .004) m = { x, y, p }; }
  return m;
}
