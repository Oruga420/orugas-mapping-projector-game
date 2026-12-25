// Profundidad en la laptop con Depth Anything V2 (transformers.js, WebGPU con respaldo en CPU).
// La foto no sale de la compu: solo se descarga el modelo la primera vez.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
export const MODELOS = {
  relieve: { id: 'onnx-community/depth-anything-v2-small', nombre: 'Relieve', metros: false },
  cm: { id: 'Rishabh12j/depth-anything-v2-metric-indoor-small-ONNX', nombre: 'Centímetros aproximados', metros: true }
};
const listos = {};

async function cargar(cual, avance) {
  if (listos[cual]) return listos[cual];
  const { pipeline, RawImage } = await import(LIB);
  const partes = {}, progress_callback = e => { if (e.status !== 'progress' || !e.total) return; partes[e.file] = [e.loaded, e.total]; const v = Object.values(partes); avance?.(v.reduce((s, x) => s + x[0], 0), v.reduce((s, x) => s + x[1], 0)); };
  const gpu = await navigator.gpu?.requestAdapter().catch(() => null);
  const f16 = gpu?.features.has('shader-f16');
  let p, donde = 'GPU';
  try { if (!gpu) throw 0; p = await pipeline('depth-estimation', MODELOS[cual].id, { device: 'webgpu', dtype: f16 ? 'fp16' : 'fp32', progress_callback }); }
  catch { donde = 'CPU'; p = await pipeline('depth-estimation', MODELOS[cual].id, { device: 'wasm', dtype: 'q8', progress_callback }); }
  return listos[cual] = { p, RawImage, donde };
}

// Devuelve { datos: 0..1 con 1 = cerca, metros?, w, h, canvas, ms, donde }
export async function medir(foto, cual = 'relieve', avance) {
  const { p, RawImage, donde } = await cargar(cual, avance);
  const w = 640, h = Math.round(640 * foto.height / foto.width), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(foto, 0, 0, w, h);
  const t = performance.now();
  const { predicted_depth: d } = await p(new RawImage(x.getImageData(0, 0, w, h).data, w, h, 4).rgb());
  return { ...normalizar(Float32Array.from(d.data), w, h, MODELOS[cual].metros), ms: Math.round(performance.now() - t), donde };
}

// Recorta extremos (2 %) para que un reflejo no aplaste el resto del mapa.
export function normalizar(v, w, h, metros) {
  const o = Float32Array.from(v).sort(), a = o[o.length * .02 | 0], b = o[o.length * .98 | 0], k = 1 / ((b - a) || 1);
  const datos = v.map(x => { const n = Math.min(1, Math.max(0, (x - a) * k)); return metros ? 1 - n : n; });
  return { datos, metros: metros ? v : null, w, h, canvas: aCanvas(datos, w, h) };
}
export function aCanvas(datos, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
  for (let i = 0; i < datos.length; i++) { const g = datos[i] * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = g; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return c;
}

// Agrupa la escena en planos: busca los valles del histograma de profundidad.
export function planos(datos) {
  const N = 40, h = new Float32Array(N); for (const d of datos) h[Math.min(N - 1, d * N | 0)]++;
  const s = h.map((_, i) => ((h[i - 2] || 0) + 2 * (h[i - 1] || 0) + 3 * h[i] + 2 * (h[i + 1] || 0) + (h[i + 2] || 0)) / 9 / datos.length);
  const cortes = [0]; for (let i = 2; i < N - 2; i++) if (s[i] < s[i - 1] && s[i] <= s[i + 1] && i - cortes.at(-1) > 3) { const izq = Math.max(...s.slice(cortes.at(-1), i)), der = Math.max(...s.slice(i + 1)); if (s[i] < .6 * Math.min(izq, der)) cortes.push(i); }
  cortes.push(N);
  return cortes.slice(1).map((c, i) => ({ de: +(cortes[i] / N).toFixed(2), a: +(c / N).toFixed(2), parte: +(h.slice(cortes[i], c).reduce((x, y) => x + y, 0) / datos.length).toFixed(2) })).filter(p => p.parte > .02);
}
