// Página de control: cámara, cursor de Astra, zonas, luz y salida al proyector.
import * as G from './geometria.js';
import { Motor } from './motor.js';
import { Escena } from './escena.js';
import { medir, planos, MODELOS } from './profundidad.js';
import { paredDemo, guion, PEDIDO } from './demo.js';
import { Manos, reducir, reducirConMargen, dibujarMosaico, leerMosaico, toqueDePunta, FOTOS_COLOR } from './manos.js';
import { AstraWeb } from './astra-web.js';
import { traer, llevar } from './caja.js';

const $ = id => document.getElementById(id), vista = $('vista'), capa = $('capa'), xv = vista.getContext('2d'), xc = capa.getContext('2d');
const duerme = ms => new Promise(r => setTimeout(r, ms));
const COLORES = ['#ff8128', '#5aa7ff', '#ffd23f', '#ff5d8f', '#4fd1a5', '#b58cff', '#ff6b4a', '#7fd6ff'];
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const E = {
  modo: 'cargando', cam: { w: 1280, h: 720 }, foto: null, clara: null, gris: null, video: null, zonas: [], sel: new Set(), mapa: null, ver: 'foto', lineas: true,
  calce: null, retraso: 0, midiendo: false, falta: false, salida: 'luz', sal: null, brillo: 1, teclas: {}, raton: [.5, .5], abajo: false, hist: [], dibujo: null, cuatro: null, ocupada: false, remotos: 0, escena: null,
  quieto: matchMedia('(prefers-reduced-motion: reduce)').matches, movil: matchMedia('(pointer: coarse)').matches, fresco: false, motivo: '', urge: false
};
const cursor = { x: 640, y: 400, ve: false, clic: 0, texto: 'Astra' }; let traza = null;
let motor; try { motor = new Motor(); } catch (e) { progreso(e.message); }
const escena = new Escena(s => { if ($('hud').textContent !== s) $('hud').textContent = s; }, m => { E.escena = null; E.fallo = m; mando(); linea('error', 'La escena se detuvo: ' + m); });

// ---------- Foto y cámara ----------
function ponerFoto(fuente, w0, h0) {
  const w = 1280, h = Math.round(1280 * h0 / w0), c = lienzo(w, h); c.getContext('2d').drawImage(fuente, 0, 0, w, h);
  E.foto = c; E.gris = null; E.cam = { w, h };
  E.clara = lienzo(w, h); const x = E.clara.getContext('2d'); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'screen'; x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, w, h);
  for (const k of [vista, capa]) if (k.width !== w || k.height !== h) { k.width = w; k.height = h; }
  $('escenario').style.setProperty('--prop', `${w}/${h}`); $('escenario').style.setProperty('--razon', w / h);
  $('vacio').hidden = true;
}
const grises = () => E.gris ??= G.gris(E.foto.getContext('2d').getImageData(0, 0, E.cam.w, E.cam.h).data, E.cam.w, E.cam.h);

// En la web el cel se mueve de la mano a su base: hasta que hay zonas o calce se ve en vivo, y después manda la foto.
const web = () => E.modo === 'web', enVivo = () => !web() || !(E.zonas.length || E.calce);
function fijarFoto() { if (web() && E.video && enVivo() && !E.sal) { ponerFoto(E.video, E.video.videoWidth, E.video.videoHeight); E.mapa = null; luz('prof'); } }
async function encenderCamara() {
  try {
    E.video?.srcObject?.getTracks().forEach(t => t.stop());
    const id = $('camara').value, s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...(id ? { deviceId: { exact: id } } : E.movil ? { facingMode: { ideal: 'environment' } } : {}) } });
    const v = E.video ?? document.createElement('video'); Object.assign(v, { srcObject: s, muted: true, playsInline: true }); await v.play();
    if (!v.videoWidth) await new Promise(r => v.onloadedmetadata = r); E.video = v; luz('camara', 'si');
    const d = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), act = s.getVideoTracks()[0].getSettings().deviceId;
    $('camara').replaceChildren(...d.map((k, i) => new Option(k.label || 'Cámara ' + (i + 1), k.deviceId, false, k.deviceId === act)));
    await duerme(500); if (!web() || !E.foto || enVivo()) await tomarFoto(); botonCel(); return true;
  } catch (e) { luz('camara'); linea('error', e.name === 'NotAllowedError' ? 'El navegador no dio permiso para la cámara. Actívalo en el candado de la barra de dirección.' : 'No pude abrir la cámara: ' + e.message); }
}
// Si el proyector está encendido, lo usa un momento como luz pareja para que la foto salga limpia.
async function tomarFoto() {
  if (!E.video) return encenderCamara();
  if (web() && !E.sal && E.calce) { E.calce = null; E.fresco = false; }   // la foto nueva ya no corresponde al calce anterior
  const antes = E.salida; if (E.sal) { E.salida = 'blanco'; await duerme(Math.max(750, E.retraso + 450)); }
  ponerFoto(E.video, E.video.videoWidth, E.video.videoHeight); E.salida = antes; E.mapa = null; luz('prof'); guardar(); ajusteSolo();
}
async function fotoDeArchivo(f) { const b = await createImageBitmap(f); ponerFoto(b, b.width, b.height); E.mapa = null; luz('prof'); guardar(); }

// ---------- Profundidad ----------
let midiendo = null;
function medirProfundidad() {
  return midiendo ??= (async () => {
    if (!E.foto) throw new Error('Todavía no hay foto de la pared');
    if (E.modo === 'demo') { E.mapa = E.demo.mapa; motor?.ponerMapa(E.mapa.canvas); } else {
      luz('prof', 'va'); const cual = $('modelo-prof').value;
      try {
        E.mapa = await medir(E.foto, cual, (a, b) => progreso(`Descargando el modelo de profundidad: ${(a / 1e6).toFixed(0)} de ${(b / 1e6).toFixed(0)} MB`));
        $('prof-info').textContent = `${MODELOS[cual].nombre}, ${(E.mapa.ms / 1000).toFixed(1)} s en ${E.mapa.donde}.`; motor?.ponerMapa(E.mapa.canvas);
      } catch (e) { luz('prof'); throw new Error('No pude medir profundidad: ' + (e?.message || e)); } finally { progreso(''); }
    }
    luz('prof', 'si'); E.zonas.forEach(prof); return E.mapa;
  })().finally(() => midiendo = null);
}
function prof(z) { if (!E.mapa) return; const p = G.profundidadDe(z.puntos, E.mapa, E.mapa.w / E.cam.w); if (p) { z.z = +p.z.toFixed(2); z.salto = +p.salto.toFixed(2); z.cm = p.cm; } }

// ---------- El cursor de Astra ----------
const anim = (ms, fn) => new Promise(ok => {
  if (E.quieto || document.hidden || ms < 1) { fn(1); return ok(); }
  const t0 = performance.now(), paso = () => { const k = Math.min(1, (performance.now() - t0) / ms); fn(k); k < 1 ? requestAnimationFrame(paso) : ok(); }; paso();
});
const suave = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
async function moverA([x, y], ms) { const a = cursor.x, b = cursor.y, d = Math.min(40, Math.hypot(x - a, y - b) * .12); await anim(ms, k => { const s = suave(k); cursor.x = a + (x - a) * s; cursor.y = b + (y - b) * s - Math.sin(k * Math.PI) * d; }); }
let fila = Promise.resolve();
// Traza zonas una por una, vértice por vértice, como lo haría alguien con el mouse.
function trazar(lista, { ms, imantar = false } = {}) {
  const pase = fila.then(async () => {
    if (E.ver === 'luz' && E.modo !== 'demo') ver('foto');
    cursor.ve = true; cursor.apaga = 0; ms ??= Math.min(1500, Math.max(150, 12000 / lista.length)); const hechas = [];
    recordar();
    for (const o of lista) {
      const p = (imantar ? G.imantar(grises(), E.cam.w, E.cam.h, o.puntos, 8) : o.puntos).map(q => [+Math.min(E.cam.w, Math.max(0, q[0])).toFixed(1), +Math.min(E.cam.h, Math.max(0, q[1])).toFixed(1)]);
      await moverA(p[0], ms * .3); cursor.clic = performance.now(); traza = { hechos: [p[0]], c: colorDe(o.grupo) };
      for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; await anim(ms * .62 / p.length, k => { const s = suave(k); cursor.x = a[0] + (b[0] - a[0]) * s; cursor.y = a[1] + (b[1] - a[1]) * s; }); traza.hechos.push(b); cursor.clic = performance.now(); }
      const vieja = E.zonas.find(z => z.id === o.id), z = { id: o.id, etiqueta: o.etiqueta, grupo: o.grupo, puntos: p, contenido: vieja?.contenido ?? null, nace: performance.now() };
      vieja ? E.zonas.splice(E.zonas.indexOf(vieja), 1, z) : E.zonas.push(z); prof(z); hechas.push(z); traza = null; if (ms > 250 || hechas.length % 8 === 0) pintarGrupos();
    }
    cursor.apaga = performance.now() + 1500; cambio(); return hechas;
  });
  fila = pase.catch(() => { traza = null; }); return pase;
}
const grupos = () => [...new Set(E.zonas.map(z => z.grupo))];
const paleta = new Map(), colorDe = g => { if (!paleta.has(g)) paleta.set(g, COLORES[paleta.size % COLORES.length]); return paleta.get(g); };

// ---------- Pintar y escenas ----------
const elegir = ({ ids, grupo }) => { const l = E.zonas.filter(z => ids?.length ? ids.includes(z.id) : grupo ? z.grupo === grupo : E.sel.size ? E.sel.has(z.id) : true); if (!l.length) throw new Error(`No hay zonas que coincidan. Grupos: ${grupos().join(', ') || 'ninguno'}`); return l; };
const MEDIOS = new Map();   // en la web, las imágenes que adjunta el usuario viven en la página
const urlDe = a => { if (!web()) return 'medios/' + a; if (!MEDIOS.has(a)) throw new Error('No existe ese archivo. Los que hay: ' + ([...MEDIOS.keys()].join(', ') || 'ninguno')); return MEDIOS.get(a); };
async function guardarMedio({ nombre, datos }) {
  const b = await (await fetch(datos)).blob(), raiz = nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'imagen', fin = b.type === 'image/png' ? '.png' : '.jpg';
  let a = raiz + fin, n = 2; while (MEDIOS.has(a)) a = `${raiz}-${n++}${fin}`; MEDIOS.set(a, URL.createObjectURL(b)); await llevar('medio:' + a, b); return a;
}
async function pintar(a) {
  const l = elegir(a); let c;
  if (a.tipo === 'apagar') c = null;
  else if (a.tipo === 'color') c = { tipo: 'color', color: a.color || '#ffffff' };
  else if (a.tipo === 'glsl') {
    const codigo = a.codigo || (a.ejemplo && await (await fetch(`ejemplos/${a.ejemplo}.glsl`)).text()); if (!codigo) throw new Error('Falta codigo o ejemplo');
    motor.programa(codigo); c = { tipo: 'glsl', codigo, controles: { ...a.controles } };
    if (a.archivo) { c.url = urlDe(a.archivo); c.archivo = a.archivo; await motor.medio(c.url, /\.(mp4|webm)$/.test(a.archivo) ? 'video' : 'imagen'); }
    if (/profundidad|relieve\s*\(|u_mapa/.test(codigo) && !E.mapa) await medirProfundidad();
  } else {
    if (!a.archivo) throw new Error('Falta archivo'); const url = urlDe(a.archivo); await motor.medio(url, a.tipo); c = { tipo: a.tipo, url, archivo: a.archivo, ajuste: a.ajuste || 'cubrir' };
    if (a.alcance === 'continuo') c.marco = G.caja(l.flatMap(z => z.puntos));
  }
  recordar(); for (const z of l) { z.contenido = c && { ...c, controles: { ...c.controles } }; z.brinca = performance.now(); }
  if (c) ver('luz'); cambio(); return l;
}
async function ponerEscena(a) {
  E.fallo = null; if (a.quitar) { escena.quitar(); E.escena = null; mando(); if (S.sola) sentir(false); guardar(); return; }
  const codigo = a.codigo || (a.ejemplo && (await (await fetch(`ejemplos/${a.ejemplo}.js`)).text()).replace(/^export .*$/m, '')); if (!codigo) throw new Error('Falta codigo o ejemplo');
  E.escena = { codigo, grupo: a.grupo || null, nombre: a.nombre || a.ejemplo || 'Escena', manos: /\bmanos\b|\btoque\s*\(/.test(codigo) }; const l = enEscena(); if (!l.length) { E.escena = null; throw new Error('No hay zonas para la escena'); }
  try { E.modo === 'demo' ? await escena.directa(a.ejemplo, E.cam.w, E.cam.h) : await escena.aislada(codigo, E.cam.w, E.cam.h, l); } catch (e) { E.escena = null; throw e; }
  ver('luz'); mando(); guardar(); S.dedos.clear();
  if (E.escena.manos ? !S.on : S.sola) { sentir(E.escena.manos); S.sola = E.escena.manos; }   // la escena usa las manos: se prenden solas
}
const enEscena = () => E.escena ? E.zonas.filter(z => !E.escena.grupo || z.grupo === E.escena.grupo) : [];
function mando() { $('mando').hidden = !E.escena || !/\bteclas\b/.test(E.escena.codigo); }

// ---------- Manos ----------
// S.dedos son las manos que no ve la cámara: el mouse, el dedo en esta pantalla o en el cel.
const S = { on: false, sola: false, m: null, aprende: false, corre: false, ultima: 0, vista: 0, lleno: 0, aprendio: 0, dedos: new Map() };
const medidasManos = () => [384, Math.round(96 * E.cam.h / E.cam.w) * 4];
function leerCamara() {
  const [w, h] = medidasManos(); if (S.c?.height !== h) { S.c = lienzo(w, h); S.x = S.c.getContext('2d', { willReadFrequently: true }); }
  S.x.drawImage(E.video, 0, 0, w, h); return reducir(S.x.getImageData(0, 0, w, h).data, w, h);
}
async function sentir(v) {
  if (E.modo === 'demo') return; S.on = v; S.sola = false; $('b-manos').setAttribute('aria-pressed', v); if (!v) { S.m = null; fijarCamara(false); return; }
  if (web() && E.movil && !E.sal) return;   // con el cel en la mano la cámara no ve la pared: aprende al proyectar
  if (!E.video) return linea('obra', 'Enciende la cámara para usar las manos. Mientras, el mouse o el dedo en el cel cuentan como mano.');
  await aprenderPared();
}
// Si la webcam lo permite, fija su exposición y la baja hasta que el proyector prendido ya no la queme.
async function fijarCamara(si) {
  const tr = E.video?.srcObject?.getVideoTracks?.()[0], c = tr?.getCapabilities?.() || {}; if (!c.exposureMode?.includes('manual') || !(c.exposureTime?.max > 0)) return;
  const pon = o => tr.applyConstraints({ advanced: [o] }).then(() => true, () => false); if (!si) { await pon({ exposureMode: 'continuous' }); return; }
  let t = tr.getSettings().exposureTime || c.exposureTime.max / 8; E.salida = 'blanco'; await duerme(Math.max(300, E.retraso + 200));
  for (let n = 0; n < 7; n++) { if (!await pon({ exposureMode: 'manual', exposureTime: t })) return; await duerme(E.retraso + 260); await cuadroCamara(E.video); const l = leerCamara(); let q = 0; for (const v of l) if (v > .85) q++; if (q < l.length * .01 || t <= c.exposureTime.min) break; t = Math.max(c.exposureTime.min, t / 1.6); }
}
// Mira cómo se ve la pared con cada color del proyector. Sin proyector le basta con cómo se ve ahora.
async function aprenderPared() {
  if (!E.video || S.aprende || E.midiendo) return; const con = viva(); if (con && !E.calce) return linea('obra', 'Para usar las manos primero hay que escanear la pared.');
  if (E.sal?.aqui && performance.now() - P.calzo > 6000 && await seMovio()) { if (!await calzarAqui()) return; }
  S.aprende = true; const [w, h] = medidasManos(), W = w / 4, H = h / 4, m = new Manos(W, H), v = E.video, antes = E.salida;
  try {
    progreso('Aprendiendo los colores de la pared. Quita las manos un momento');
    if (con) {
      // Espera a que la cámara termine de acomodar su brillo a la luz del mosaico.
      await fijarCamara(true); E.salida = { mosaico: 0 }; await duerme(E.retraso + 1400); const fotos = []; for (let n = 0; n < FOTOS_COLOR; n++) { E.salida = { mosaico: n }; await duerme(Math.max(170, E.retraso + 120)); await cuadroCamara(v); await cuadroCamara(v); fotos.push(leerCamara()); }
      const { A, D, Q } = leerMosaico(fotos, W, H, (a, b) => { const q = G.aplicar(E.calce.H, [a * E.cam.w, b * E.cam.h]); return [q[0] / E.calce.W, q[1] / E.calce.H_]; }); m.aprender(A, D, Q);
    } else { const s = new Float32Array(W * H * 3); for (let n = 0; n < 12; n++) { await cuadroCamara(v); leerCamara().forEach((q, i) => s[i] += q / 12); } m.aprender(s); }
    S.m = m; S.aprendio = performance.now(); S.lleno = 0;
  } finally { E.salida = con ? 'luz' : antes; S.aprende = false; progreso(''); }
  if (S.on && !S.corre) rondaManos();
}
function rondaManos() {
  S.corre = true; const paso = () => {
    if (!S.on || !S.m || !E.video) { S.corre = false; return; }
    const t = performance.now(); if (P.on && !($('hoja').hidden && $('recado').hidden && $('letrero').hidden)) P.tapa = t;   // un letrero también se proyecta: no es una mano
    if (!S.aprende && !E.midiendo && E.salida === 'luz' && !(viva() && cursor.ve && $('trazo-pared').checked) && t - Math.max(S.aprendio, P.tapa) > E.retraso + 250 && S.m.mira(t, leerCamara(), viva() ? E.retraso : 0)) {
      S.vista = t; if (S.m.area < .5) S.lleno = 0; else if (!S.lleno) S.lleno = t; else if (t - S.lleno > 4000 && t - S.aprendio > 20000) { linea('obra', 'Cambió la luz del cuarto o se movió la cámara. Aprendo la pared otra vez.'); aprenderPared(); }
    }
    cuadroCamara(E.video).then(paso);
  }; paso();
}
function recordarLuz(op) {
  const t = performance.now(); if (!S.on || !S.m || S.aprende || E.salida !== 'luz' || t - S.ultima < 30) return; S.ultima = t; const [w, h] = medidasManos();
  S.m.proyecta(t, viva() && motor ? reducirConMargen(motor.leer(E.zonas, { ...op, ancho: w, alto: h, calce: calceVista }), w, h, { voltear: true, brillo: E.brillo }) : null);
}
const verMano = () => S.on && S.m && performance.now() - S.vista < 500;
function dedo(id, p, r) { const t = performance.now(), d = S.dedos.get(id); if (!d) return S.dedos.set(id, { de: p, a: p, r, t, vx: 0, vy: 0 }); const dt = Math.max(.008, (t - d.t) / 1000), k = Math.min(1, dt * 14); d.vx += ((p[0] - d.a[0]) / dt - d.vx) * k; d.vy += ((p[1] - d.a[1]) / dt - d.vy) * k; d.a = p; d.t = t; }
function manosAhora(l) {
  const { w, h } = E.cam, ve = verMano(), D = [...S.dedos.values()], t = performance.now(); for (const d of D) if (t - d.t > 120) d.vx = d.vy = 0;
  const manos = [...(ve ? S.m.vistas.map(q => ({ x: q.x * w, y: q.y * h, r: q.r * w, vx: q.vx * w, vy: q.vy * h })) : []), ...D.map(d => ({ x: d.a[0], y: d.a[1], r: d.r, vx: d.vx, vy: d.vy }))];
  const toques = l.map(z => D.reduce((m, d) => Math.max(m, toqueDePunta(z, d.de, d.a, d.r)), ve ? S.m.toque(z, w, h) : 0)); for (const d of D) d.de = d.a; return [manos, toques];
}

// ---------- Dibujo de cada cuadro ----------
const t0 = performance.now(), fx = lienzo(1280, 720), xf = fx.getContext('2d'), halo = lienzo(96, 54), xh = halo.getContext('2d');
const calceVista = () => [1 / E.cam.w, 0, 0, 0, 1 / E.cam.h, 0, 0, 0, 1];
function calceSalida(z) {
  const { width: W, height: H } = E.sal.c; if (!E.calce) return calceVista();
  const k = z.puntos.flat().join(); if (z.kH !== k || z.kC !== E.calce) { z.kH = k; z.kC = E.calce; z.H = E.calce.pares ? G.calceDeZona(z.puntos, E.calce.pares, E.calce.H).H : E.calce.H; }
  return G.mul3([1 / E.calce.W, 0, 0, 0, 1 / E.calce.H_, 0, 0, 0, 1], z.H);
}
function cuadro() {
  requestAnimationFrame(cuadro); if (!E.foto) return;
  const { w, h } = E.cam, t = (performance.now() - t0) / 1000;
  const l = enEscena(), im = E.escena && escena.paso(l, E.teclas, { x: E.raton[0] * w, y: E.raton[1] * h, abajo: E.abajo }, ...(E.escena.manos ? manosAhora(l) : [])); motor?.ponerEscena(im || null);
  const op = { t, foto: E.cam, raton: E.raton, enEscena: z => !E.escena?.grupo || z.grupo === E.escena.grupo }; recordarLuz(op);

  if (E.sal?.aqui) { salidaCuadro(op); if (!E.urge) return; }   // la pantalla del cel ya es la salida: no hay vista previa que dibujar
  const base = E.video && E.modo !== 'demo' && E.video.readyState >= 2 && enVivo() ? E.video : E.foto;
  if (base === E.video && web() && Math.abs(base.videoWidth / base.videoHeight - w / h) > .02) return ponerFoto(base, base.videoWidth, base.videoHeight);
  xv.globalCompositeOperation = 'source-over'; xv.drawImage(base, 0, 0, w, h);
  if (E.ver === 'prof' && E.mapa) { xv.globalAlpha = .88; xv.drawImage(coloreada(), 0, 0, w, h); xv.globalAlpha = 1; }
  if (E.ver === 'luz' && motor) {
    const s = Math.min(1, 1280 / w); motor.dibujar(E.zonas, { ...op, ancho: w * s | 0, alto: h * s | 0, calce: calceVista });
    if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
    xf.globalCompositeOperation = 'copy'; xf.drawImage(motor.canvas, 0, 0, w * s | 0, h * s | 0, 0, 0, w, h);
    xf.globalCompositeOperation = 'multiply'; xf.drawImage(E.clara, 0, 0, w, h);
    xf.globalCompositeOperation = 'destination-in'; xf.drawImage(motor.canvas, 0, 0, w * s | 0, h * s | 0, 0, 0, w, h);
    xh.globalCompositeOperation = 'copy'; xh.drawImage(fx, 0, 0, 96, 54);
    xv.fillStyle = '#0d0612b8'; xv.fillRect(0, 0, w, h); xv.globalCompositeOperation = 'screen'; xv.drawImage(fx, 0, 0); xv.globalAlpha = .32; xv.drawImage(halo, 0, 0, w, h); xv.globalAlpha = 1; xv.globalCompositeOperation = 'source-over';
  }
  xc.clearRect(0, 0, w, h); dibujarCapa(xc, p => p, w / Math.max(320, capa.clientWidth), true);
  if (E.sal && !E.sal.aqui) salidaCuadro(op);
}
let colMapa; function coloreada() {
  if (colMapa?.de === E.mapa) return colMapa.c; const { w, h, datos } = E.mapa, c = lienzo(w, h), x = c.getContext('2d'), im = x.createImageData(w, h);
  const T = [[27, 12, 48], [44, 52, 140], [58, 134, 214], [255, 150, 70], [255, 240, 205]];
  datos.forEach((v, i) => { const k = Math.min(3.999, v * 4), a = T[k | 0], b = T[(k | 0) + 1], f = k % 1; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = a[j] + (b[j] - a[j]) * f; im.data[i * 4 + 3] = 255; });
  x.putImageData(im, 0, 0); colMapa = { de: E.mapa, c }; return c;
}
// Líneas, puntos y cursor. mapa(p, zona) lleva un punto de la foto a la superficie donde se dibuja.
function dibujarCapa(x, mapa, k, propia) {
  const ahora = performance.now(), via = (ps, z) => { x.beginPath(); ps.forEach((p, i) => { const q = mapa(p, z); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); };
  x.lineJoin = 'round'; const jugando = E.escena && E.ver === 'luz';
  for (const z of E.zonas) {
    const c = colorDe(z.grupo), edad = ahora - (z.nace || 0), s = propia && E.sel.has(z.id);
    if (edad < 700) { via(z.puntos, z); x.closePath(); x.globalAlpha = .75 * (1 - edad / 700); x.fillStyle = c; x.fill(); x.globalAlpha = 1; }
    const enLuz = E.ver === 'luz' && propia; if (!(s || edad < 900 || (E.lineas && !jugando && (propia ? !(enLuz && z.contenido) : cursor.ve)))) continue;
    via(z.puntos, z); x.closePath(); x.lineWidth = (s ? (E.sel.size > 1 && enLuz ? 1 : 3) : 1.6) * k; x.strokeStyle = s ? '#fff2e0' : c; x.globalAlpha = s && E.sel.size > 1 && enLuz ? .45 : 1; x.stroke(); x.globalAlpha = 1;
    if (s && E.sel.size === 1) for (const p of z.puntos) { const q = mapa(p, z); x.fillStyle = '#fff2e0'; x.fillRect(q[0] - 5 * k, q[1] - 5 * k, 10 * k, 10 * k); x.fillStyle = '#1a111f'; x.fillRect(q[0] - 2.5 * k, q[1] - 2.5 * k, 5 * k, 5 * k); }
  }
  if (propia && verMano()) for (const q of S.m.vistas) { x.beginPath(); x.arc(q.x * E.cam.w, q.y * E.cam.h, Math.max(14 * k, q.r * E.cam.w * .5), 0, 7); x.strokeStyle = '#4fd1a5'; x.lineWidth = 3 * k; x.stroke(); }
  if (E.dibujo && propia) { via([...E.dibujo, E.puntero || E.dibujo.at(-1)]); x.strokeStyle = '#5aa7ff'; x.lineWidth = 2.5 * k; x.stroke(); for (const p of E.dibujo) { x.fillStyle = '#5aa7ff'; x.fillRect(p[0] - 4 * k, p[1] - 4 * k, 8 * k, 8 * k); } }
  if (E.cuatro && propia) E.cuatro.cam.forEach((p, i) => { x.fillStyle = '#5aa7ff'; x.beginPath(); x.arc(p[0], p[1], 7 * k, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `700 ${16 * k}px sans-serif`; x.fillText(i + 1, p[0] + 10 * k, p[1] - 8 * k); });
  if (cursor.ve && cursor.apaga && ahora > cursor.apaga && !E.ocupada) cursor.ve = false;
  if (!cursor.ve) return;
  if (traza) { via([...traza.hechos, [cursor.x, cursor.y]]); x.strokeStyle = traza.c; x.lineWidth = 3 * k; x.stroke(); for (const p of traza.hechos) { const q = mapa(p); x.fillStyle = '#fff2e0'; x.fillRect(q[0] - 3.5 * k, q[1] - 3.5 * k, 7 * k, 7 * k); } }
  const [cx, cy] = mapa([cursor.x, cursor.y]), ec = ahora - cursor.clic;
  if (ec < 320) { x.beginPath(); x.arc(cx, cy, (6 + ec / 16) * k, 0, 7); x.strokeStyle = '#ff8128'; x.globalAlpha = 1 - ec / 320; x.lineWidth = 3 * k; x.stroke(); x.globalAlpha = 1; }
  x.save(); x.translate(cx, cy); x.scale(k * 1.25, k * 1.25); x.beginPath(); for (const p of [[0, 0], [0, 19], [4.6, 15], [8, 22.5], [11.4, 21], [8.1, 13.8], [14, 13.4]]) x.lineTo(...p); x.closePath(); x.fillStyle = '#ff8128'; x.strokeStyle = '#fff2e0'; x.lineWidth = 1.8; x.fill(); x.stroke();
  x.font = '700 12px "Schibsted Grotesk", sans-serif'; const an = x.measureText(cursor.texto).width + 14, iz = propia && cx > E.cam.w - 90 * k ? -an - 4 : 15; x.fillStyle = '#ff8128'; x.beginPath(); x.roundRect(iz, 21, an, 20, 5); x.fill(); x.fillStyle = '#241005'; x.fillText(cursor.texto, iz + 7, 35); x.restore();
}

// ---------- Proyector ----------
// La salida vive en otra ventana. Chrome solo da pantalla completa con un clic, y abrir una ventana gasta el suyo.
// Por eso se abre desde que tocas "Proyector", ya puesta en la segunda pantalla, y el clic en "Abrir salida" la llena.
const completa = win => { try { win.postMessage('completa', { targetOrigin: location.origin, delegate: 'fullscreen' }); } catch { } };
const viva = () => E.sal && !E.sal.win.closed, otraPantalla = d => d.screens.find(p => p !== d.currentScreen && !p.isPrimary) || d.screens.find(p => p !== d.currentScreen);
const pantallas = async () => { try { return screen.isExtended && window.getScreenDetails ? otraPantalla(await getScreenDetails()) : null; } catch { return null; } };
function abrirVentana(o) {
  const win = open('salida.html', 'pared-salida', o ? `popup,left=${o.availLeft},top=${o.availTop},width=${o.availWidth},height=${o.availHeight}` : 'popup,width=960,height=540'); if (!win) return null;
  const listo = () => {
    const c = win.document.getElementById('lienzo'); if (!c) return setTimeout(listo, 100);
    E.sal = { win, c, x: c.getContext('2d') }; luz('proy', E.calce ? 'si' : 'va'); win.addEventListener('resize', ajusteSolo);
    win.document.addEventListener('fullscreenchange', () => { if (win.document.fullscreenElement) { E.falta = false; $('b-salida').textContent = 'Poner en pantalla completa'; } ajusteSolo(); });
  };
  E.falta = !!o; setTimeout(listo, 100); return win;
}
async function prepararSalida() { if (viva() || E.modo === 'demo' || !screen.isExtended) return; const o = await pantallas(); if (o && !viva()) abrirVentana(o); }
async function abrirSalida() {
  if (!viva()) {
    const antes = navigator.userActivation?.isActive, o = await pantallas();
    if (!abrirVentana(o)) return linea('error', antes && !navigator.userActivation?.isActive ? 'Listo el permiso. Da clic otra vez en Abrir salida.' : 'El navegador bloqueó la ventana de salida. Permite ventanas emergentes para localhost.');
    return linea('obra', o ? 'La salida ya está en el proyector. Da un clic más, donde sea, para llenar la pantalla: ahí mide el retraso y se calza sola.' : screen.isExtended ? 'Lleva la ventana de salida al proyector y haz clic en ella.' : 'Solo veo una pantalla. En Windows: Windows+K para conectar el proyector y Windows+P, Extender. Luego vuelve a dar clic en este botón.');
  }
  const { win } = E.sal; if (win.document.fullscreenElement) return ajusteSolo();
  if (win.screenX === 0 || !E.falta) { const o = await pantallas(); if (o && (win.screenX < o.availLeft || win.screenX >= o.availLeft + o.availWidth)) { win.moveTo(o.availLeft, o.availTop); win.resizeTo(o.availWidth, o.availHeight); await duerme(350); } }
  if (!screen.isExtended) return linea('obra', 'Sigo viendo una sola pantalla. En Windows: Windows+K para conectar el proyector y Windows+P, Extender.');
  if (win.screen.availLeft === screen.availLeft && win.screen.availTop === screen.availTop) return linea('obra', 'La salida sigue en la pantalla de la laptop. Arrástrala al proyector y haz clic en ella, o dale permiso a Chrome para manejar ventanas en el candado de la barra de dirección.');
  completa(win); await duerme(900); if (!win.closed && !win.document.fullscreenElement) linea('obra', 'Haz clic en la ventana de salida para ponerla en pantalla completa.');
}
// En cuanto la salida queda en pantalla completa y hay cámara, mide y calza sin que se lo pidan. También si después cambia de tamaño.
let esperaAjuste; function ajusteSolo() {
  clearTimeout(esperaAjuste); esperaAjuste = setTimeout(() => {
    if (!E.sal || E.sal.aqui || E.sal.win.closed || E.midiendo || E.cuatro || E.modo === 'demo') return; const { win, c } = E.sal, igual = E.calce && E.calce.W === c.width && E.calce.H_ === c.height;
    if (igual) return luz('proy', 'si');
    if (E.calce) { luz('proy', 'va'); if (!win.document.fullscreenElement || !E.video || E.ocupada) return linea('obra', 'La salida cambió de tamaño y el calce ya no corresponde. Ponla en pantalla completa y dale a Escanear pared.'); }
    if (win.document.fullscreenElement && E.video && !E.ocupada) { linea('obra', 'Salida en pantalla completa. Mido el proyector y calzo la pared.'); escanear(); }
  }, 900);
}
// Un proyector inalámbrico llega tarde. Parpadea dos veces y mide cuánto tarda la cámara en verlo.
async function medirRetraso(leer) {
  let peor = 0;
  for (let i = 0; i < 2; i++) {
    E.salida = 'negro'; await duerme(i ? peor + 500 : 1700); await cuadroCamara(E.video); const base = leer(), m = []; E.salida = 'blanco'; const t = performance.now();
    while (performance.now() - t < 2000) { if (!viva()) throw new Error('Se cerró la salida'); await cuadroCamara(E.video); m.push([performance.now() - t, leer()]); }
    const tope = Math.max(...m.map(x => x[1])); if (tope - base < 4) throw new Error(enCel() ? 'La cámara no ve la luz del proyector. Revisa que el cel esté transmitiendo su pantalla, que su cámara de atrás apunte a donde cae la luz, y baja la luz del cuarto.' : 'La cámara no ve la luz del proyector. Revisa que la salida esté en el proyector, que apunte a lo que ve la cámara, y baja la luz del cuarto.');
    peor = Math.max(peor, m.find(x => x[1] > base + (tope - base) * .8)[0]);
  }
  return Math.round(peor);
}
const CRUCES = [[.14, .14], [.86, .14], [.86, .86], [.14, .86]];
function salidaCuadro(op) {
  const { win, c, x } = E.sal; if (win.closed) { E.sal = null; luz('proy'); return; }
  const W = c.width, H = c.height, m = E.salida; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.fillStyle = m === 'blanco' ? '#fff' : '#000'; x.fillRect(0, 0, W, H);
  if (m === 'luz') {
    if (motor) { const s = Math.min(1, 1920 / W, 1080 / H), a = W * s | 0, b = H * s | 0; motor.dibujar(E.zonas, { ...op, ancho: a, alto: b, calce: calceSalida }); x.globalAlpha = E.brillo; x.drawImage(motor.canvas, 0, 0, a, b, 0, 0, W, H); x.globalAlpha = 1; }
    if ($('trazo-pared').checked && cursor.ve) dibujarCapa(x, (p, z) => { const q = G.aplicar(z ? calceSalida(z) : E.calce ? G.mul3([1 / E.calce.W, 0, 0, 0, 1 / E.calce.H_, 0, 0, 0, 1], E.calce.H) : calceVista(), p); return [q[0] * W, q[1] * H]; }, W / 1000, false);
  } else if (m.eje) G.dibujarPatron(x, W, H, m);
  else if (m.mosaico !== undefined) dibujarMosaico(x, W, H, m.mosaico);
  else if (m === 'cruces' && E.cuatro) { const [u, v] = CRUCES[E.cuatro.cam.length] || [.5, .5], r = W * .03; x.strokeStyle = '#fff'; x.lineWidth = W / 300; x.beginPath(); x.moveTo(u * W - r, v * H); x.lineTo(u * W + r, v * H); x.moveTo(u * W, v * H - r); x.lineTo(u * W, v * H + r); x.stroke(); x.beginPath(); x.arc(u * W, v * H, r * .6, 0, 7); x.stroke(); }
}
const cuadroCamara = v => new Promise(r => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(r) : setTimeout(r, 50));
async function escanear() {
  if (!E.sal) return linea('error', 'Primero abre la salida y llévala al proyector.'); if (!E.video) return linea('error', 'Primero enciende la cámara.'); if (E.midiendo) return;
  document.querySelectorAll('.menu[open]').forEach(d => d.open = false); luz('proy', 'va'); E.midiendo = true;
  const v = E.video, W = E.sal.c.width, H = E.sal.c.height, lista = G.patrones(W, H, 8), aqui = E.sal.aqui, w = 640, h = Math.round(640 * v.videoHeight / v.videoWidth), c = lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true });
  const ver1 = () => { x.drawImage(v, 0, 0, w, h); return G.gris(x.getImageData(0, 0, w, h).data, w, h); }, brillo = () => { const g = ver1(); let s = 0, n = 0; for (let i = 0; i < g.length; i += 7, n++) s += g[i]; return s / n; };
  try {
    progreso('Midiendo el retraso del proyector'); E.retraso = await medirRetraso(brillo); let mejor = null;
    // Si la señal se atora a media lectura, el segundo intento espera más y se queda el mejor de los dos.
    for (let n = 0; n < 2; n++) {
      const espera = Math.min(2500, Math.max(120, E.retraso + 90) * (n ? 1.8 : 1) + n * 150), fotos = [];
      for (const [i, p] of lista.entries()) { if (!viva()) throw new Error('Se cerró la salida'); E.salida = p; progreso(`${n ? 'Segundo intento, más despacio' : 'Escaneando la pared'}: ${Math.round(i / lista.length * 100)} %`); await duerme(espera); await cuadroCamara(v); await cuadroCamara(v); fotos.push(ver1()); }
      const k = E.cam.w / w, pares = G.decodificar(fotos, lista, w, h, W, H, { umbral: 7, salto: web() ? 2 : 1 }).map(([a, b]) => [[(a[0] + .5) * k, (a[1] + .5) * k], b]), r = pares.length < (web() ? 220 : 800) ? null : G.homografiaRobusta(pares, { umbral: 24 });
      if (r && (!mejor || r.error < mejor.r.error)) mejor = { r, pares }; if (mejor && mejor.r.error < 12) break;
    }
    if (!mejor) throw new Error('La cámara no alcanzó a leer las franjas. Baja la luz del cuarto, revisa que el proyector apunte a lo que ve la cámara, o usa los 4 puntos.');
    const { r, pares } = mejor; E.calce = { H: r.H, W, H_: H, pares, error: r.error, retraso: E.retraso }; luz('proy', 'si'); $('proy-info').textContent = `Calce listo con ${pares.length} puntos. Error típico: ${r.error.toFixed(1)} pixeles del proyector. Retraso medido: unos ${E.retraso} ms.`; guardar(); if (!aqui && S.on) setTimeout(aprenderPared); return true;
  } catch (e) { luz('proy', E.calce ? 'si' : E.sal ? 'va' : ''); E.motivo = e.message; if (viva()) linea('error', e.message); return false; } finally { E.salida = 'luz'; E.midiendo = false; progreso(''); }
}
function calzarCuatro() {
  if (!E.sal) return linea('error', 'Primero abre la salida y llévala al proyector.');
  document.querySelectorAll('.menu[open]').forEach(d => d.open = false); E.cuatro = { cam: [] }; E.salida = 'cruces'; ver('foto'); progreso('Haz clic aquí sobre la cruz que ves en la pared (1 de 4)');
}
function clicCuatro(p) {
  const f = E.cuatro; f.cam.push(p); if (f.cam.length < 4) return progreso(`Haz clic aquí sobre la cruz que ves en la pared (${f.cam.length + 1} de 4)`);
  const W = E.sal.c.width, H = E.sal.c.height, M = G.homografia(f.cam, CRUCES.map(([u, v]) => [u * W, v * H])); E.cuatro = null; E.salida = 'luz'; progreso('');
  if (!M) return linea('error', 'Esos 4 puntos no forman un cuadro. Intenta otra vez.'); E.calce = { H: M, W, H_: H, pares: null }; luz('proy', 'si'); $('proy-info').textContent = 'Calce con 4 puntos. Es exacto en una pared plana; con volumen usa Escanear pared.'; guardar();
}

// ---------- Lo que Astra pide por MCP ----------
const aURL = (c, t = 'image/jpeg', q = .88) => c.toDataURL(t, q);
function conRegla(fuente, r) {
  const { w, h } = E.cam, R = r ? { x: Math.max(0, r.x), y: Math.max(0, r.y), ancho: Math.max(20, Math.min(r.ancho, w - Math.max(0, r.x))), alto: Math.max(20, Math.min(r.alto, h - Math.max(0, r.y))) } : { x: 0, y: 0, ancho: w, alto: h };
  const k = Math.min(1280 / R.ancho, 1280 / R.alto, 6), c = lienzo(Math.round(R.ancho * k), Math.round(R.alto * k)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(fuente, R.x * fuente.width / w, R.y * fuente.height / h, R.ancho * fuente.width / w, R.alto * fuente.height / h, 0, 0, c.width, c.height); return { c, x, k, R };
}
function regla(r) {
  const { c, x, k, R } = conRegla(E.foto, r), paso = [10, 20, 25, 50, 100].find(p => p * k >= 62) || 100; x.font = '600 13px sans-serif'; x.lineWidth = 1;
  const nota = (t, a, b) => { const w = x.measureText(t).width; x.fillStyle = '#000c'; x.fillRect(a, b, w + 6, 16); x.fillStyle = '#ffe14d'; x.fillText(t, a + 3, b + 12.5); };
  for (let v = Math.ceil(R.x / paso) * paso; v < R.x + R.ancho; v += paso) { const a = (v - R.x) * k; x.strokeStyle = v % (paso * 2) ? '#ffe14d30' : '#ffe14d70'; x.beginPath(); x.moveTo(a, 0); x.lineTo(a, c.height); x.stroke(); nota(v, a + 1, 0); }
  for (let v = Math.ceil(R.y / paso) * paso; v < R.y + R.alto; v += paso) { const a = (v - R.y) * k; x.strokeStyle = v % (paso * 2) ? '#ffe14d30' : '#ffe14d70'; x.beginPath(); x.moveTo(0, a); x.lineTo(c.width, a); x.stroke(); nota(v, 0, a + 1); }
  return c;
}
function fotoConZonas(r) {
  const { c, x, k, R } = conRegla(E.foto, r); x.font = '700 12px sans-serif';
  for (const z of E.zonas) { x.beginPath(); z.puntos.forEach(([a, b]) => x.lineTo((a - R.x) * k, (b - R.y) * k)); x.closePath(); x.strokeStyle = colorDe(z.grupo); x.lineWidth = 2; x.stroke(); const [a, b] = G.centro(z.puntos).map((v, i) => (v - (i ? R.y : R.x)) * k), t = z.id.replace(/^libro-/, ''), w = x.measureText(t).width; x.fillStyle = '#000b'; x.fillRect(a - w / 2 - 2, b - 8, w + 4, 15); x.fillStyle = '#fff'; x.fillText(t, a - w / 2, b + 4); }
  return c;
}
const ficha = z => ({ id: z.id, etiqueta: z.etiqueta, grupo: z.grupo, puntos: z.puntos, medidas: G.medidas(z.puntos).map(Math.round), z: z.z, ...(z.cm ? { cm_aprox: z.cm } : {}), ...(z.salto > .18 ? { cruza_planos: z.salto } : {}) });
const RAZONES = [[21, 9], [16, 9], [3, 2], [4, 3], [1, 1], [3, 4], [2, 3], [9, 16]];
const necesitaFoto = () => { if (!E.foto) throw new Error('Todavía no hay foto de la pared. Pide al usuario que encienda la cámara o suba una foto.'); };

const acciones = {
  async mirar_pared({ capas, recorte, nueva }) {
    let nota; if (nueva && web() && E.movil && !E.sal) nota = 'Sin foto nueva: el usuario tiene el cel en la mano. Trabaja con esta.'; else if (nueva && E.video) await tomarFoto(); fijarFoto(); necesitaFoto(); const imagenes = [];
    for (const c of capas) { if (c === 'profundidad' && !E.mapa) await medirProfundidad(); imagenes.push({ nombre: { foto: 'Foto', regla: 'Foto con coordenadas', profundidad: 'Profundidad (claro = cerca)', zonas: 'Zonas trazadas' }[c], datos: aURL(c === 'foto' ? conRegla(E.foto, recorte).c : c === 'regla' ? regla(recorte) : c === 'zonas' ? fotoConZonas(recorte) : conRegla(E.mapa.canvas, recorte).c) }); }
    return { texto: JSON.stringify({ foto: [E.cam.w, E.cam.h], zonas: E.zonas.length, grupos: grupos(), ...(nota ? { nota } : {}) }), imagenes };
  },
  async medir_profundidad({ puntos }) {
    necesitaFoto(); const m = E.mapa || await medirProfundidad(), k = m.w / E.cam.w;
    if (puntos?.length) return { texto: JSON.stringify(puntos.map(([x, y]) => { const i = Math.min(m.h - 1, Math.max(0, y * k | 0)) * m.w + Math.min(m.w - 1, Math.max(0, x * k | 0)); return { punto: [x, y], z: +m.datos[i].toFixed(2), ...(m.metros ? { cm_aprox: Math.round(m.metros[i] * 100) } : {}) }; })) };
    return { texto: JSON.stringify({ planos: planos(m.datos), zonas: E.zonas.map(z => ({ id: z.id, z: z.z, salto: z.salto, ...(z.cm ? { cm_aprox: z.cm } : {}) })) }) };
  },
  async trazar_zonas({ zonas, imantar = true }) { necesitaFoto(); const l = await trazar(zonas, { imantar }); return { texto: JSON.stringify({ trazadas: l.map(ficha), total: E.zonas.length }) }; },
  async leer_zonas({ grupo }) { return { texto: JSON.stringify(E.zonas.filter(z => !grupo || z.grupo === grupo).map(z => ({ ...ficha(z), contenido: z.contenido && { tipo: z.contenido.tipo, nombre: z.contenido.codigo?.match(/NAME:\s*(.+)/)?.[1], controles: z.contenido.controles } }))) }; },
  async borrar_zonas({ ids, grupo, todas }) { recordar(); const n = E.zonas.length; if (!todas && !ids?.length && !grupo) throw new Error('Di ids, grupo o todas'); E.zonas = todas ? [] : E.zonas.filter(z => ids?.length ? !ids.includes(z.id) : z.grupo !== grupo); E.sel.clear(); cambio(); return { texto: `Borradas: ${n - E.zonas.length}` }; },
  async pintar_zonas(a) { const l = await pintar(a); return { texto: `Listo en ${l.length} zonas` }; },
  async poner_escena(a) { await ponerEscena(a); return { texto: a.quitar ? 'Escena apagada' : `La escena corre en ${enEscena().length} zonas` }; },
  async ver_resultado({ esperar_s = 1 }) {
    necesitaFoto(); ver('luz'); E.urge = true; await duerme(esperar_s * 1000 + 120); const l = lienzo(E.cam.w, E.cam.h), x = l.getContext('2d'); x.fillRect(0, 0, l.width, l.height);
    await new Promise(r => requestAnimationFrame(() => { motor.dibujar(E.zonas, { t: (performance.now() - t0) / 1000, foto: E.cam, raton: E.raton, ancho: E.cam.w, alto: Math.min(1080, E.cam.h), calce: calceVista, enEscena: z => !E.escena?.grupo || z.grupo === E.escena.grupo }); x.drawImage(motor.canvas, 0, 0, E.cam.w, Math.min(1080, E.cam.h), 0, 0, l.width, l.height); r(); }));
    E.urge = false; return { texto: JSON.stringify({ calce: E.calce ? 'listo' : 'sin calzar', salida: E.sal ? 'abierta' : 'cerrada', escena: E.escena?.nombre || null, ...(E.fallo ? { escena_fallo: E.fallo } : {}), hud: $('hud').textContent }), imagenes: [{ nombre: 'La pared con la luz', datos: aURL(vista) }, { nombre: 'Solo la luz', datos: aURL(l) }] };
  },
  async exportar_zona({ id, grupo }) {
    necesitaFoto(); const l = id ? E.zonas.filter(z => z.id === id) : E.zonas.filter(z => z.grupo === grupo); if (!l.length) throw new Error('No existe esa zona o grupo');
    const b = G.caja(l.flatMap(z => z.puntos)), q = id ? G.esquinas(l[0].puntos) : [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1] + b[3]]], [mw, mh] = id ? G.medidas(l[0].puntos) : [b[2], b[3]];
    const k = 1024 / Math.max(mw, mh), w = Math.max(8, mw * k | 0), h = Math.max(8, mh * k | 0), M = G.homografia([[0, 0], [w, 0], [w, h], [0, h]], q), s = E.foto.getContext('2d').getImageData(0, 0, E.cam.w, E.cam.h), c = lienzo(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), S = new Uint32Array(s.data.buffer), D = new Uint32Array(im.data.buffer);
    for (let y = 0; y < h; y++) for (let a = 0; a < w; a++) { const [u, v] = G.aplicar(M, [a, y]); D[y * w + a] = S[Math.min(E.cam.h - 1, Math.max(0, v | 0)) * E.cam.w + Math.min(E.cam.w - 1, Math.max(0, u | 0))]; }
    x.putImageData(im, 0, 0); const r = mw / mh, p = RAZONES.reduce((m, q) => Math.abs(Math.log(q[0] / q[1] / r)) < Math.abs(Math.log(m[0] / m[1] / r)) ? q : m);
    return { texto: JSON.stringify({ medidas: [Math.round(mw), Math.round(mh)], proporcion: p.join(':'), exacta: +r.toFixed(3) }), datos: aURL(c, 'image/png') };
  }
};

// ---------- Charla ----------
function linea(clase, texto) { const p = document.createElement('p'); p.className = clase; p.textContent = texto; const c = $('charla'), abajo = c.scrollHeight - c.scrollTop - c.clientHeight < 80; c.append(p); if (P.on && (clase === 'error' || clase === 'ella')) recado(texto); while (c.children.length > 160) c.firstChild.remove(); if (abajo) c.scrollTop = c.scrollHeight; return p; }
const usuario = t => linea('yo', t), dice = t => linea('ella', t);
const obra = t => { const p = linea('obra corre', t); return ok => { p.classList.remove('corre'); if (ok === false) p.classList.add('falla'); }; };
const NOMBRES = { mirar_pared: 'Mirando la pared', medir_profundidad: 'Midiendo profundidad', trazar_zonas: 'Trazando zonas', leer_zonas: 'Revisando las zonas', borrar_zonas: 'Borrando zonas', pintar_zonas: 'Poniendo luz', poner_escena: 'Montando la escena', ver_resultado: 'Comprobando el resultado', exportar_zona: 'Recortando la forma de la zona', subir_medio: 'Subiendo la referencia', traer_medio: 'Trayendo el resultado', leer: 'Leyendo sus notas', generate_image: 'Generando imagen en Higgsfield', generate_video: 'Generando video en Higgsfield', jobs_wait: 'Esperando a Higgsfield', estimate_image_cost: 'Calculando créditos', estimate_video_cost: 'Calculando créditos' };
const abiertas = new Map();
function evento(e, vieja) {
  if (e.tipo === 'historia') { $('charla').replaceChildren(); abiertas.clear(); e.eventos.forEach(x => evento(x, true)); ocupar(e.ocupada); }
  else if (e.tipo === 'usuario') usuario(e.texto + (e.imagenes ? `\n(${e.imagenes} ${e.imagenes === 1 ? 'imagen' : 'imágenes'})` : ''));
  else if (e.tipo === 'inicio') { ocupar(true); if (!vieja) abiertas.set('inicio', obra('Astra está viendo la pared')); }
  else if (e.tipo === 'dice') { cerrar('inicio'); dice(e.texto); }
  else if (e.tipo === 'herramienta') { cerrar('inicio'); if (e.estado === 'corre') abiertas.set(e.id, obra(NOMBRES[e.nombre] || (e.servidor === 'higgsfield' ? 'Trabajando en Higgsfield' : 'Trabajando'))); else { if (!abiertas.has(e.id)) abiertas.set(e.id, obra(NOMBRES[e.nombre] || 'Trabajando')); cerrar(e.id, e.estado !== 'falla'); } }
  else if (e.tipo === 'aviso') linea('obra', e.texto);
  else if (e.tipo === 'fin') { for (const k of [...abiertas.keys()]) cerrar(k); ocupar(false); if (e.error) linea('error', e.error); else if (e.cortado) linea('obra', 'Detenido'); cursor.apaga = performance.now() + 800; }
  else if (vieja) return;
  else if (e.tipo === 'remotos') E.remotos = e.n;
  else if (e.tipo === 'tecla') { if (e.tecla !== 'toque') tecla(e.tecla, e.abajo); else if (!e.abajo) S.dedos.delete('cel'); else if (E.escena?.manos && e.x >= 0 && e.y >= 0 && e.x <= 1 && e.y <= 1) dedo('cel', [e.x * E.cam.w, e.y * E.cam.h], 30); }
  else if (e.tipo === 'prompt-remoto') { if (['codigo', 'imagen', 'video'].includes(e.modo)) $('modo').value = e.modo; enviar(e.texto, e.imagenes); }
  else if (e.tipo === 'pedido') (async () => { let r; try { if (!Object.hasOwn(acciones, e.accion)) throw new Error('Acción desconocida'); r = { id: e.id, valor: await acciones[e.accion](e.args || {}) }; } catch (x) { r = { id: e.id, error: x.message || String(x) }; } manda('/api/respuesta', r); })();
}
function cerrar(k, ok) { abiertas.get(k)?.(ok); abiertas.delete(k); }
function ocupar(v) { E.ocupada = !!v; $('enviar').textContent = v ? 'Detener' : 'Enviar'; $('enviar').classList.toggle('fuerte', !v); }
const manda = (ruta, v) => fetch(ruta, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v ?? {}) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'El servidor no respondió'); return j; });

let adjuntas = [];
function verAdjuntas() { $('adjuntos').replaceChildren(...adjuntas.map((a, i) => { const f = document.createElement('figure'), m = new Image(), b = document.createElement('button'); m.src = a.datos; m.alt = a.nombre; b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', 'Quitar ' + a.nombre); b.onclick = () => { adjuntas.splice(i, 1); verAdjuntas(); }; f.append(m, b); return f; })); }
async function adjuntar(files) {
  for (const f of files) { if (!f.type.startsWith('image/') || adjuntas.length >= 8) continue; try { const b = await createImageBitmap(f), k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = lienzo(b.width * k | 0, b.height * k | 0); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); adjuntas.push({ nombre: f.name.replace(/\.\w+$/, '') || 'imagen', datos: aURL(c, f.type === 'image/png' ? 'image/png' : 'image/jpeg', .9) }); } catch { linea('error', `No pude leer ${f.name}`); } }
  verAdjuntas();
}
async function enviar(texto, imagenes) {
  if (E.modo === 'demo') return demoPide(texto);
  if (web() && !clave()) { pedirClave('Escribe tu clave para que Astra trabaje.'); return false; }
  try {
    fijarFoto(); if (!E.foto) { if (E.video) await tomarFoto(); else throw new Error('Astra necesita ver la pared: enciende la cámara o suelta una foto.'); }
    if (!E.mapa && !(web() && E.movil)) await medirProfundidad().catch(e => linea('obra', e.message + '. Sigo sin ella.'));
    const g = grupos().map(k => `${k} (${E.zonas.filter(z => z.grupo === k).length})`).join(', ');
    if (web()) {
      const fotos = [aURL(E.foto, 'image/jpeg', .85), aURL(regla(), 'image/jpeg', .8)], l = ['Imagen 1: la pared vista por la cámara.', 'Imagen 2: la misma foto con coordenadas en pixeles.'];
      if (E.mapa) { fotos.push(aURL(E.mapa.canvas, 'image/jpeg', .8)); l.push('Imagen 3: mapa de profundidad (claro = cerca).'); }
      for (const i of imagenes || []) { const a = await guardarMedio(i); fotos.push(i.datos); l.push(`Imagen ${fotos.length}: adjunta por el usuario, archivo "${a}" (sirve en pintar_zonas).`); }
      l.push(`Foto: ${E.cam.w}x${E.cam.h} pixeles.`, `Zonas trazadas: ${g || 'ninguna'}.`); if (E.sel.size) l.push(`El usuario tiene seleccionadas: ${[...E.sel].join(', ')}. El pedido se refiere a esas zonas.`); l.push('Higgsfield no está en esta versión: resuelve todo con código o con lo que adjunte el usuario.');
      usuario(texto + (imagenes?.length ? `\n(${imagenes.length} ${imagenes.length === 1 ? 'imagen' : 'imágenes'})` : '')); despierto(true);
      ASTRA.pedir({ texto, imagenes: fotos, estado: l.join('\n'), esfuerzo: $('esfuerzo').value }).finally(() => { if (!P.on) despierto(false); }); return true;
    }
    await manda('/api/prompt', { texto, imagenes, modo: $('modo').value, esfuerzo: $('esfuerzo').value, foto: aURL(E.foto, 'image/jpeg', .92), regla: aURL(regla()), profundidad: E.mapa && aURL(E.mapa.canvas), ancho: E.cam.w, alto: E.cam.h, zonas: g, seleccion: [...E.sel] });
    return true;
  } catch (e) { linea('error', e.message); return false; }
}

// ---------- Solo con el cel ----------
// El cel transmite su pantalla, así que su pantalla completa es la salida y la cámara de atrás ve la pared.
const P = { on: false, n: 0, lleno: false, vela: null, calzo: 0, toque: null, toques: new Map(), hoja: 0, aviso: 0, tapa: 0 }, LLENA = !!document.documentElement.requestFullscreen;
const enCel = () => web() && E.movil;
function medirSalida() { const c = $('salida-cel'), k = Math.min(devicePixelRatio || 1, 1600 / Math.max(innerWidth, innerHeight)), W = Math.round(innerWidth * k), H = Math.round(innerHeight * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return c; }
async function llenar() {
  if (!LLENA) return true; if (!document.fullscreenElement) try { await $('aqui').requestFullscreen({ navigationUI: 'hide' }); } catch { return false; }
  P.lleno = true; try { await screen.orientation.lock('landscape'); } catch { } return true;
}
// Mientras proyecta o Astra trabaja, el cel no se bloquea solo.
async function despierto(si) { try { if (!si) { const v = P.vela; P.vela = null; await v?.release(); } else if (!P.vela || P.vela.released) P.vela = await navigator.wakeLock.request('screen'); } catch { } }
function letrero(t, botones = []) {
  $('letrero').hidden = !t; if (!t) return; recado(''); if (P.on) E.salida = 'negro'; $('letrero').firstElementChild.textContent = t;
  $('letrero').lastElementChild.replaceChildren(...botones.map(([n, f], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; if (!i) b.className = 'fuerte'; b.onclick = f; return b; }));
}
function recado(t, ms = 5000) { const r = $('recado'); clearTimeout(P.aviso); r.hidden = !t; if (!t) return; r.textContent = t.length > 150 ? t.slice(0, 147) + '...' : t; P.aviso = setTimeout(() => r.hidden = true, ms); }
function hoja(v) { clearTimeout(P.hoja); $('hoja').hidden = !v; if (v) { recado(''); if (E.escena || E.zonas.some(z => z.contenido)) P.hoja = setTimeout(() => hoja(false), 7000); } }

async function proyectar() {
  if (P.on) return; modoDibujo(false); E.cuatro = null; if (!E.video?.srcObject?.active && !await encenderCamara()) return;
  P.on = true; P.lleno = false; $('aqui').hidden = false; hoja(false); recado(''); letrero('Un momento'); const c = medirSalida(); E.salida = 'negro';
  E.sal = { aqui: true, c, x: c.getContext('2d'), win: { closed: false, document: { fullscreenElement: c } } }; luz('proy', 'va');
  if (!await llenar()) { letrero('Toca para llenar la pantalla'); await new Promise(r => P.toque = r); await llenar(); }
  despierto(true); await preparar();
}
function salirAqui() {
  if (!P.on) return; P.on = false; P.n++; P.toque?.(); P.toque = null; P.toques.clear(); S.dedos.clear(); E.teclas = {}; letrero(''); hoja(false); recado(''); $('aqui').hidden = true;
  if (E.sal?.aqui) { E.sal.win.closed = true; E.sal = null; } E.salida = 'luz'; luz('proy', E.calce ? 'si' : ''); if (E.movil) S.m = null; fijarCamara(false).catch(() => { }); if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); try { screen.orientation.unlock(); } catch { } if (!E.ocupada) despierto(false); botonCel();
}
async function preparar(otra) {
  const n = ++P.n, sigue = () => P.on && P.n === n, t = performance.now(); hoja(false);
  await duerme(500); while (sigue() && innerWidth < innerHeight && performance.now() - t < 20000) { if (performance.now() - t > 1100) letrero('Acuesta el cel para llenar la pared'); await duerme(200); }
  // Al girar el cel, la cámara también gira su imagen, un poco después.
  for (let i = 0; sigue() && i < 12 && E.video.videoWidth > E.video.videoHeight !== innerWidth > innerHeight; i++) await duerme(200);
  if (!sigue()) return; const c = medirSalida();
  if (otra || !E.fresco || E.calce?.W !== c.width || E.calce.H_ !== c.height) {
    letrero('Deja el cel quieto, con la cámara de atrás viendo la pared'); await quieto(sigue); if (!sigue()) return; letrero('');
    const bien = await calzarAqui(); if (!sigue()) return; if (!bien) return letrero(E.motivo || 'No pude calzar la pared', [['Intentar otra vez', () => preparar(true)], ['Salir', salirAqui]]);
  }
  letrero(''); E.salida = 'luz'; if (E.escena?.manos || S.on) await sentir(true); if (!sigue()) return;
  if (E.escena || E.zonas.some(z => z.contenido)) avisarToques(); else if (!E.ocupada) hoja(true);
}
async function quieto(sigue) {
  const c = lienzo(48, 27), x = c.getContext('2d', { willReadFrequently: true }), t = performance.now(); let a, bien = 0;
  while (sigue() && performance.now() - t < 15000 && bien < 8) { await duerme(180); x.drawImage(E.video, 0, 0, 48, 27); const g = G.gris(x.getImageData(0, 0, 48, 27).data, 48, 27); if (a) bien = g.reduce((s, v, i) => s + Math.abs(v - a[i]), 0) / g.length < 2.4 ? bien + 1 : 0; a = g; }
}
// Escanea y toma la foto desde el mismo lugar. Si el cel se movió desde la vez pasada, lleva las zonas a donde quedaron.
async function calzarAqui() {
  const antes = E.calce, vieja = E.foto; if (!await escanear() || !E.sal) return false;
  E.salida = 'blanco'; await duerme(Math.max(750, E.retraso + 450)); if (!E.sal) return false;
  ponerFoto(E.video, E.video.videoWidth, E.video.videoHeight); E.mapa = null; luz('prof'); E.salida = 'luz'; if (E.zonas.length && vieja) acomodar(vieja, antes); E.fresco = true; P.calzo = performance.now(); guardar(); return true;
}
function chica(f) { const w = 320, h = Math.round(320 * (f.videoHeight || f.height) / (f.videoWidth || f.width)), c = lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(f, 0, 0, w, h); return { g: G.sinFondo(G.gris(x.getImageData(0, 0, w, h).data, w, h), w, h), w, h }; }
function acomodar(vieja, antes) {
  const A = chica(vieja), B = chica(E.foto), N = c => G.mul3([1 / c.W, 0, 0, 0, 1 / c.H_, 0, 0, 0, 1], c.H), k = [4, 0, 0, 0, 4, 0, 0, 0, 1], q = [.25, 0, 0, 0, .25, 0, 0, 0, 1];
  const M = antes && G.mul3(G.inv3(N(E.calce)), N(antes)), igual = G.parecido(A, B), movida = M ? G.parecido(A, B, G.mul3(q, G.mul3(M, k))) : -1; P.dice = { igual, movida };
  if (igual > .3 && igual >= movida - .02) return;
  if (movida < .3) return linea('obra', 'El cel quedó en otro lugar desde que trazaste. Revisa las zonas: quizá haya que trazarlas otra vez.');
  for (const z of E.zonas) {
    const H1 = antes.pares ? G.calceDeZona(z.puntos, antes.pares, antes.H).H : antes.H, p = z.puntos.map(v => { const [a, b] = G.aplicar(H1, v); return [a * E.calce.W / antes.W, b * E.calce.H_ / antes.H_]; }), va = H => p.map(v => G.aplicar(G.inv3(H), v));
    z.puntos = va(G.calceDeZona(va(E.calce.H), E.calce.pares, E.calce.H).H).map(v => v.map(n => +n.toFixed(1)));
  }
  E.hist = []; $('b-deshacer').disabled = true; E.sel.clear(); cambio();
}
async function seMovio() { E.salida = 'blanco'; await duerme(E.retraso + 500); await cuadroCamara(E.video); const A = chica(E.foto), B = chica(E.video); E.salida = 'luz'; if (A.h !== B.h) return true; const d = G.desfase(A, B); return d.p < .3 || Math.max(Math.abs(d.x), Math.abs(d.y)) > 1; }

// El dedo sobre la pantalla del cel toca la pared en ese mismo lugar. En los juegos, los lados mueven y el centro es A.
const conTeclas = () => !!E.escena && /\bteclas\b/.test(E.escena.codigo);
const aPared = e => { const { W, H_, H } = E.calce; return G.aplicar(G.inv3(H), [e.clientX / innerWidth * W, e.clientY / innerHeight * H_]); };
const avisarToques = () => conTeclas() ? recado('Toca los lados para mover y el centro para disparar. Arriba cambias de efecto.', 6000) : E.escena?.manos ? recado('Pasa la mano por la pared, o el dedo por aquí. Arriba cambias de efecto.', 6000) : 0;
$('salida-cel').onpointerdown = e => {
  if (P.toque) { P.toque(); P.toque = null; return; } if (LLENA && !document.fullscreenElement) llenar(); if (!$('hoja').hidden) return hoja(false); if (E.midiendo || !E.calce || !$('letrero').hidden) return;
  if (e.clientY < innerHeight * .2 || !(conTeclas() || E.escena?.manos)) return hoja(true);
  if (conTeclas()) { const x = e.clientX / innerWidth, k = x < .34 ? 'izq' : x > .66 ? 'der' : 'a'; P.toques.set(e.pointerId, k); tecla(k, true); } else { P.toques.set(e.pointerId, ''); dedo(e.pointerId, aPared(e), 42); }
};
$('salida-cel').onpointermove = e => { if (P.toques.get(e.pointerId) === '' && E.calce) dedo(e.pointerId, aPared(e), 42); };
$('salida-cel').onpointerup = $('salida-cel').onpointercancel = e => { const id = e.pointerId, k = P.toques.get(id); P.toques.delete(id); setTimeout(() => { if (k && ![...P.toques.values()].includes(k)) tecla(k, false); if (!P.toques.has(id)) S.dedos.delete(id); }, 130); };   // un toque rápido también cuenta
$('letrero').onclick = e => { if (P.toque && !e.target.closest('button')) { P.toque(); P.toque = null; } };
document.addEventListener('fullscreenchange', () => { if (P.on && P.lleno && !document.fullscreenElement) salirAqui(); });
let giro; addEventListener('resize', () => { if (!P.on || !P.lleno && LLENA) return; clearTimeout(giro); giro = setTimeout(() => { const c = $('salida-cel'), [a, b] = [c.width, c.height]; if (!P.on || E.midiendo) return; medirSalida(); if (E.fresco && (a !== c.width || b !== c.height)) preparar(); }, 900); });
document.addEventListener('visibilitychange', async () => { if (document.hidden || !web()) return; if (P.on || E.ocupada) despierto(true); if (E.video && E.movil) { if (E.video.srcObject?.active) E.video.play().catch(() => { }); else await encenderCamara(); } });

// Una cuadrícula sirve en cualquier pared, sin librero y sin Astra. Con la pared calzada, queda derecha en la luz.
const MALLAS = [[10, 6], [16, 9], [6, 4]];
async function cuadricula() {
  fijarFoto(); if (!E.foto) return linea('error', 'Primero enciende la cámara o usa una foto.'); modoDibujo(false); if (E.escena) await ponerEscena({ quitar: true });
  const mias = E.zonas.length && E.zonas.every(z => z.grupo === 'cuadros'), [c, r] = MALLAS[mias ? (MALLAS.findIndex(m => m[0] * m[1] >= E.zonas.length && E.zonas[0].malla === m[0]) + 1) % MALLAS.length : 0], I = E.calce && G.inv3(E.calce.H), { w, h } = E.cam, hechas = [];
  const p = (u, v) => I ? G.aplicar(I, [u * E.calce.W, v * E.calce.H_]) : [(.04 + .92 * u) * w, (.04 + .92 * v) * h];
  for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) { const a = (i + .05) / c, b = (i + .95) / c, d = (j + .05) / r, f = (j + .95) / r, q = [p(a, d), p(b, d), p(b, f), p(a, f)]; if (q.every(([x, y]) => x > -4 && y > -4 && x < w + 4 && y < h + 4)) hechas.push({ id: `cuadro-${j + 1}-${i + 1}`, etiqueta: `Cuadro ${j + 1}, ${i + 1}`, grupo: 'cuadros', malla: c, puntos: q.map(v => v.map(n => +n.toFixed(1))), contenido: null, i }); }
  if (hechas.length < 6) return linea('error', 'La cámara ve muy poco de lo que alumbra el proyector. Aléjala un poco y vuelve a ajustar.');
  recordar(); E.zonas = []; E.sel.clear(); if (E.ver === 'prof') ver('foto'); for (let i = 0; i < c; i++) { for (const { i: k, ...z } of hechas) if (k === i) { z.nace = performance.now(); E.zonas.push(z); } if (!E.quieto) await duerme(28); } E.zonas.forEach(prof); cambio();
}
// Los efectos ya hechos corren sin Astra. Si no hay zonas, se arma una cuadrícula primero.
async function efecto(nombre) {
  const [, , tipo, ejemplo] = RAPIDOS.find(r => r[0] === nombre); hoja(false);
  try {
    if (!E.zonas.length) await cuadricula(); if (!E.zonas.length) return;
    if (tipo === 'escena') { E.sel.clear(); pintarGrupos(); detalle(); const n = grupos().map(g => [E.zonas.filter(z => z.grupo === g).length, g]).sort((a, b) => b[0] - a[0])[0]; await ponerEscena({ ejemplo, grupo: n[0] > 3 ? n[1] : undefined }); if (P.on) avisarToques(); else alaPared(); }
    else { if (!E.sel.size) await ponerEscena({ quitar: true }); await pintar({ tipo, ejemplo }); if (!P.on) alaPared(); }
  } catch (e) { linea('error', e.message); }
}
function empezarDeCero() { salirAqui(); escena.quitar(); E.escena = null; mando(); sentir(false); Object.assign(E, { zonas: [], hist: [], calce: null, fresco: false, foto: null, mapa: null }); E.sel.clear(); ASTRA.charla = []; $('charla').replaceChildren(); for (const k of ['prof', 'proy']) luz(k); xv.clearRect(0, 0, vista.width, vista.height); xc.clearRect(0, 0, capa.width, capa.height); ver('foto'); cambio(); llevar('sesion', null); if (E.video) ponerFoto(E.video, E.video.videoWidth, E.video.videoHeight); else $('vacio').hidden = false; botonCel(); }
function botonCel() { $('b-aqui').hidden = !enCel() || !E.foto; $('b-aqui').textContent = E.fresco ? 'Volver a proyectar' : 'Proyectar en la pared'; }

// Astra en la web pide una clave: la guarda este navegador y el servidor la compara con la suya.
const clave = () => { try { return localStorage.getItem('pared-clave') || ''; } catch { return P.clave || ''; } };
function ponerClave(v) { P.clave = v; try { v ? localStorage.setItem('pared-clave', v) : localStorage.removeItem('pared-clave'); } catch { } }
function pedirClave(t) { $('aviso-clave').hidden = false; if (t) $('aviso-clave').firstElementChild.textContent = t; $('clave').focus(); }
async function revisarClave() {
  const r = await fetch('/api/estado', { headers: { 'x-pared-clave': encodeURIComponent(clave()) } }).then(r => r.json()).catch(() => null); if (!r) return linea('error', 'No pude hablar con el servidor.');
  if (r.falta.length) { $('aviso-clave').hidden = false; $('aviso-clave').replaceChildren(`Astra está apagada: falta ${r.falta.join(' y ')} en Vercel. Los efectos de abajo funcionan sin ella.`); return; }
  if (!r.listo) { if (clave()) { ponerClave(''); pedirClave('Esa clave no es la correcta.'); } else $('aviso-clave').hidden = false; return; }
  $('aviso-clave').hidden = true; linea('obra', 'Astra está lista. Cada pedido se cobra a tu cuenta de OpenAI y aquí te digo cuánto costó.');
}
const ASTRA = new AstraWeb({ evento, acciones, clave, sinClave: () => { ponerClave(''); pedirClave('Esa clave no es la correcta.'); } });

// ---------- Edición a mano ----------
const copia = () => JSON.stringify(E.zonas.map(({ id, etiqueta, grupo, puntos, contenido, z, salto, cm, malla }) => ({ id, etiqueta, grupo, puntos, contenido, z, salto, cm, malla })));
function recordar() { E.hist.push(copia()); if (E.hist.length > 40) E.hist.shift(); $('b-deshacer').disabled = false; }
function deshacer() { const h = E.hist.pop(); if (!h) return; E.zonas = JSON.parse(h); E.sel.clear(); $('b-deshacer').disabled = !E.hist.length; cambio(); }
function cambio() { E.sel = new Set([...E.sel].filter(i => E.zonas.some(z => z.id === i))); if (E.escena) escena.cambiarZonas(enEscena()); pintarGrupos(); detalle(); guardar(); }
const lugar = e => { const r = capa.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * E.cam.w, (e.clientY - r.top) / r.height * E.cam.h]; };
let arrastre = null;
capa.addEventListener('pointerdown', e => {
  if (!E.foto) return; const p = lugar(e), k = E.cam.w / capa.clientWidth; E.abajo = true; if (tocaEscena()) { S.dedos.delete(e.pointerId); dedo(e.pointerId, p, e.pointerType === 'touch' ? 34 : 22); }
  if (E.cuatro) return clicCuatro(p);
  if (E.dibujo) { if (E.dibujo.length > 2 && Math.hypot(p[0] - E.dibujo[0][0], p[1] - E.dibujo[0][1]) < 14 * k) return cerrarDibujo(); E.dibujo.push(p); return; }
  const una = E.sel.size === 1 && E.zonas.find(z => E.sel.has(z.id)), i = una ? una.puntos.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < (e.pointerType === 'touch' ? 22 : 12) * k) : -1;
  if (i >= 0) { recordar(); arrastre = { z: una, i }; capa.setPointerCapture(e.pointerId); return; }
  if (E.escena && E.ver === 'luz' && !E.sel.size) return;
  const z = [...E.zonas].reverse().find(z => G.dentro(z.puntos, p));
  if (!z) { if (!e.shiftKey) E.sel.clear(); } else if (e.shiftKey) E.sel.has(z.id) ? E.sel.delete(z.id) : E.sel.add(z.id); else { if (E.sel.has(z.id) && E.sel.size === 1) { arrastre = { z, de: p, puntos: z.puntos.map(q => [...q]) }; capa.setPointerCapture(e.pointerId); } E.sel = new Set([z.id]); }
  pintarGrupos(); detalle();
});
capa.addEventListener('pointermove', e => {
  if (!E.foto) return; const p = lugar(e); E.raton = [p[0] / E.cam.w, p[1] / E.cam.h]; E.puntero = p; if (tocaEscena() && (E.abajo || (E.modo === 'demo' && e.pointerType === 'mouse'))) dedo(e.pointerId, p, e.pointerType === 'touch' ? 34 : 22); if (!arrastre) return;
  const q = [+Math.min(E.cam.w, Math.max(0, p[0])).toFixed(1), +Math.min(E.cam.h, Math.max(0, p[1])).toFixed(1)];
  if (arrastre.i >= 0) arrastre.z.puntos = arrastre.z.puntos.map((v, i) => i === arrastre.i ? q : v);
  else { const dx = p[0] - arrastre.de[0], dy = p[1] - arrastre.de[1]; if (!arrastre.va && Math.hypot(dx, dy) < 4) return; if (!arrastre.va) { recordar(); arrastre.va = true; } arrastre.z.puntos = arrastre.puntos.map(([a, b]) => [a + dx, b + dy]); }
});
const tocaEscena = () => E.escena?.manos && E.ver === 'luz' && !E.sel.size;
for (const ev of ['pointerleave', 'pointercancel']) capa.addEventListener(ev, e => S.dedos.delete(e.pointerId));
addEventListener('pointerup', e => { E.abajo = false; if (P.on) return; if (e.pointerType !== 'mouse' || E.modo !== 'demo') S.dedos.delete(e.pointerId); if (arrastre) { if (arrastre.i >= 0 || arrastre.va) { prof(arrastre.z); cambio(); } arrastre = null; } });
capa.addEventListener('dblclick', () => { if (E.dibujo?.length > 3) { E.dibujo.pop(); cerrarDibujo(); } });
function modoDibujo(v) { if (v) fijarFoto(); E.dibujo = v ? [] : null; $('b-dibujar').setAttribute('aria-pressed', !!v); capa.style.cursor = v ? 'crosshair' : ''; progreso(v ? 'Marca las esquinas. Cierra en el primer punto o con Enter.' : ''); if (v) { E.sel.clear(); ver('foto'); detalle(); } }
function cerrarDibujo() { if (!E.dibujo || E.dibujo.length < 3) return; recordar(); let n = 1; while (E.zonas.some(z => z.id === 'mia-' + n)) n++; const z = { id: 'mia-' + n, etiqueta: 'Zona ' + n, grupo: 'mias', puntos: E.dibujo.map(p => p.map(v => +v.toFixed(1))), contenido: null, nace: performance.now() }; prof(z); E.zonas.push(z); E.sel = new Set([z.id]); modoDibujo(false); cambio(); }
function borrarSel() { if (!E.sel.size) return; recordar(); E.zonas = E.zonas.filter(z => !E.sel.has(z.id)); E.sel.clear(); cambio(); }

// Los nombres internos van sin acentos; aquí se escriben como se leen.
const ACENTOS = { calido: 'cálido', frio: 'frío', lampara: 'lámpara', tamano: 'tamaño', angulo: 'ángulo', vibracion: 'vibración', rotacion: 'rotación', tension: 'tensión', numero: 'número' }, bonito = s => s.replace(/[-_]/g, ' ').replace(/[a-z]+/g, p => ACENTOS[p] || p);
function pintarGrupos() {
  $('grupos').replaceChildren(...grupos().map(g => { const l = E.zonas.filter(z => z.grupo === g), b = document.createElement('button'), i = document.createElement('i'), n = document.createElement('b'); b.style.setProperty('--c', colorDe(g)); n.textContent = l.length; b.append(i, bonito(g), n); b.setAttribute('aria-pressed', E.sel.size > 0 && l.every(z => E.sel.has(z.id))); b.onclick = () => { const todo = l.every(z => E.sel.has(z.id)) && E.sel.size === l.length; E.sel = new Set(todo ? [] : l.map(z => z.id)); pintarGrupos(); detalle(); if (!todo && innerWidth > 940) $('detalle').scrollIntoView({ block: 'nearest' }); }; return b; }));
  $('b-borrar').disabled = !E.sel.size;
}
function detalle() {
  const d = $('detalle'), l = E.zonas.filter(z => E.sel.has(z.id)); d.hidden = !l.length; $('b-borrar').disabled = !l.length; if (!l.length) return;
  const z = l[0], t = document.createElement('div'), n = document.createElement('strong'), s = document.createElement('small'); n.textContent = l.length > 1 ? `${l.length} zonas` : z.etiqueta;
  s.textContent = [l.length === 1 && z.z !== undefined && `cercanía ${Math.round(z.z * 100)} %`, l.length === 1 && z.cm && `a unos ${z.cm} cm`, 'Tu próximo pedido será solo para esto'].filter(Boolean).join('. '); t.append(n, s); d.replaceChildren(t);
  const c = z.contenido; if (c?.tipo !== 'glsl' || !l.every(q => q.contenido?.codigo === c.codigo)) return;
  let P; try { P = motor.programa(c.codigo).controles; } catch { return; }
  for (const k of P) {
    const w = document.createElement('div'), lb = document.createElement('label'), i = document.createElement('input'), v = c.controles[k.nombre] ?? k.valor; i.id = lb.htmlFor = 'u-' + k.nombre; lb.textContent = bonito(k.nombre);
    if (k.tipo === 'vec3') { i.type = 'color'; i.value = '#' + v.map(q => Math.round(Math.min(1, q) * 255).toString(16).padStart(2, '0')).join(''); } else if (k.tipo === 'bool') { i.type = 'checkbox'; i.checked = v; } else { i.type = 'range'; i.min = k.min; i.max = k.max; i.step = k.tipo === 'int' ? 1 : (k.max - k.min) / 200; i.value = v; }
    i.oninput = () => { const q = k.tipo === 'vec3' ? [1, 3, 5].map(a => parseInt(i.value.slice(a, a + 2), 16) / 255) : k.tipo === 'bool' ? i.checked : +i.value; for (const o of l) o.contenido.controles[k.nombre] = q; guardar(); }; w.append(lb, i); d.append(w);
  }
}

// ---------- Varios ----------
function progreso(t) { const p = $('progreso'); if (p) { p.hidden = !t; p.textContent = t; } }
function luz(k, v = '') { const l = $('luz-' + k); if (l) l.className = 'luz ' + v; }
function ver(k) { if (k === 'prof' && !E.mapa) return medirProfundidad().then(() => ver('prof'), e => linea('error', e.message)); E.ver = k; document.querySelectorAll('[data-ver]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ver === k)); }
const MAPA = { ArrowLeft: 'izq', ArrowRight: 'der', ArrowUp: 'arr', ArrowDown: 'aba', ' ': 'a', a: 'a', A: 'a', z: 'a', x: 'b' };
const tecla = (k, v) => { if (['izq', 'der', 'arr', 'aba', 'a', 'b'].includes(k)) E.teclas[k] = !!v; };
let pendiente; function guardar() { if (E.modo !== 'local' && !web()) return; clearTimeout(pendiente); pendiente = setTimeout(() => {
  const s = { foto: E.foto && aURL(E.foto, 'image/jpeg', .92), zonas: JSON.parse(copia()), escena: E.escena, calce: E.calce && { ...E.calce, pares: E.calce.pares?.filter((_, i) => !(i % 4)) } };
  web() ? llevar('sesion', s) : fetch('/api/sesion', { method: 'PUT', body: JSON.stringify(s) }).catch(() => { });
}, 700); }
async function recuperar() {
  const s = web() ? await traer('sesion') : await fetch('/api/sesion').then(r => r.json()).catch(() => null); if (!s?.foto) return;
  const i = new Image(); i.src = s.foto; await i.decode(); ponerFoto(i, i.naturalWidth, i.naturalHeight); E.zonas = s.zonas || []; E.calce = s.calce || null; E.retraso = s.calce?.retraso || 0;
  if (web()) for (const c of E.zonas.map(z => z.contenido)) if (c?.archivo) { if (!MEDIOS.has(c.archivo)) { const b = await traer('medio:' + c.archivo); if (b) MEDIOS.set(c.archivo, URL.createObjectURL(b)); } c.url = MEDIOS.get(c.archivo); }
  for (const c of E.zonas.map(z => z.contenido)) if (c?.url) await motor.medio(c.url, /\.(mp4|webm)$/.test(c.url) ? 'video' : 'imagen').catch(() => { });
  if (s.escena) await ponerEscena(s.escena).catch(() => { }); if (E.zonas.some(z => z.contenido)) ver('luz'); pintarGrupos();
}

document.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => ver(b.dataset.ver));
document.querySelector('#m-proy summary').addEventListener('click', prepararSalida);
// Si la ventana ya está en el proyector y le falta la pantalla completa, el siguiente clic o tecla en la app se la da.
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, e => { if (E.falta && viva() && e.key !== 'Escape') { E.falta = false; completa(E.sal.win); } }, true);
for (const [id, f] of Object.entries({ 'b-camara': encenderCamara, 'v-camara': encenderCamara, 'c-camara': encenderCamara, 'b-foto': tomarFoto, 'b-salida': abrirSalida, 'b-escanear': escanear, 'b-cuatro': calzarCuatro, 'b-aqui': () => proyectar(), 'b-cuadricula': cuadricula, 'b-dibujar': () => modoDibujo(!E.dibujo), 'b-deshacer': deshacer, 'b-borrar': borrarSel, 'b-medir': () => { E.mapa = null; ver('prof'); }, 'b-lineas': () => { E.lineas = !E.lineas; $('b-lineas').setAttribute('aria-pressed', E.lineas); }, 'b-manos': () => sentir(!S.on), 'b-oscura': () => { $('negro').hidden = false; $('negro').focus(); document.documentElement.requestFullscreen?.().catch(() => { }); } })) $(id).onclick = f;
$('b-cero').onclick = empezarDeCero; $('f-clave').onsubmit = e => { e.preventDefault(); ponerClave($('clave').value.trim()); $('clave').value = ''; revisarClave(); };
$('camara').onchange = encenderCamara; $('modelo-prof').onchange = () => { E.mapa = null; luz('prof'); }; $('brillo').oninput = e => E.brillo = +e.target.value;
$('v-foto').onchange = e => e.target.files[0] && fotoDeArchivo(e.target.files[0]); $('imagenes').onchange = e => { adjuntar(e.target.files); e.target.value = ''; };
$('modo').onchange = () => $('gasto').hidden = $('modo').value === 'codigo' || E.modo === 'demo';
const volver = () => { $('negro').hidden = true; if (document.fullscreenElement) document.exitFullscreen(); }; $('negro').onclick = volver; $('negro').onkeydown = e => { e.preventDefault(); volver(); };
document.addEventListener('click', e => document.querySelectorAll('.menu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
$('texto').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('pedido').requestSubmit(); } };
$('texto').onpaste = e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); adjuntar(f); } };
$('pedido').onsubmit = async e => { e.preventDefault(); if (E.ocupada) return E.modo === 'demo' ? pararDemo() : web() ? ASTRA.detener() : manda('/api/detener'); const t = $('texto').value.trim(); if (!t && !adjuntas.length) return $('texto').focus(); const im = adjuntas; $('texto').value = ''; adjuntas = []; verAdjuntas(); if (await enviar(t || 'Usa la imagen adjunta en la pared.', im) === false) { $('texto').value = t; adjuntas = im; verAdjuntas(); } };
for (const [el, f] of [[$('pedido'), l => adjuntar(l)], [$('escenario'), l => l[0] && fotoDeArchivo(l[0])]]) { el.ondragover = e => { e.preventDefault(); el.classList.add('suelta'); }; el.ondragleave = () => el.classList.remove('suelta'); el.ondrop = e => { e.preventDefault(); el.classList.remove('suelta'); f(e.dataTransfer.files); }; }
document.querySelectorAll('[data-tecla]').forEach(b => { const s = v => e => { e.preventDefault(); tecla(b.dataset.tecla, v); }; b.onpointerdown = s(true); b.onpointerup = b.onpointercancel = b.onpointerleave = s(false); b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') s(true)(e); }; b.onkeyup = s(false); });
addEventListener('keydown', e => {
  if (/^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName) || e.target.closest?.('button,summary')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); return deshacer(); }
  if (e.key === 'Escape') { if (E.cuatro) { E.cuatro = null; E.salida = 'luz'; progreso(''); } else if (E.dibujo) modoDibujo(false); else { E.sel.clear(); pintarGrupos(); detalle(); } }
  if (e.key === 'Enter' && E.dibujo) cerrarDibujo(); if ((e.key === 'Delete' || e.key === 'Backspace') && E.sel.size) borrarSel();
  if (E.escena && MAPA[e.key]) { e.preventDefault(); tecla(MAPA[e.key], true); }
});
addEventListener('keyup', e => MAPA[e.key] && tecla(MAPA[e.key], false)); addEventListener('blur', () => E.teclas = {});

// Imagen en vivo para el cel, solo cuando hay uno conectado.
const chico = lienzo(720, 405); let subiendo = false;
setInterval(() => { if (!E.remotos || !E.foto || subiendo) return; const h = Math.round(720 * E.cam.h / E.cam.w); if (chico.height !== h) chico.height = h; const x = chico.getContext('2d'); x.drawImage(vista, 0, 0, 720, h); x.drawImage(capa, 0, 0, 720, h); subiendo = true; chico.toBlob(b => fetch('/api/cuadro', { method: 'POST', body: b }).catch(() => { }).finally(() => subiendo = false), 'image/jpeg', .6); }, 160);

// ---------- Demo ----------
let pase = 0;
const app = { get demo() { return E.demo; }, get quieto() { return E.quieto; }, usuario, dice, obra, ver, trazar, pintar, escena: ponerEscena };
async function correrDemo() {
  const n = ++pase; $('charla').replaceChildren(); escena.quitar(); E.escena = null; mando(); E.zonas = []; E.sel.clear(); E.hist = []; $('b-deshacer').disabled = true; pintarGrupos(); detalle(); ver('foto'); ocupar(true); cursor.x = 900; cursor.y = 560;
  // Si el usuario pide otra cosa a medio guion, lo que quede pendiente ya no toca la pared.
  const suyo = new Proxy(app, { get: (o, k) => typeof o[k] === 'function' ? (...a) => n === pase ? o[k](...a) : k === 'obra' ? () => { } : undefined : o[k] });
  try { await guion(suyo, () => n === pase); } catch (e) { linea('error', e.message); } if (n === pase) { ocupar(false); cursor.apaga = performance.now() + 900; }
}
function pararDemo() { pase++; ocupar(false); linea('obra', 'Detenido'); }
const RAPIDOS = [['Romper', 'romp|quiebr|estall|vidrio|mano', 'escena', 'romper'], ['Abrir', 'abr[ei]|puert|asom', 'escena', 'abrir'], ['Arcade', 'arcade|juego|jugar|game|pixel', 'escena', 'invasion'], ['Espiral', 'espiral|spiral|psico', 'glsl', 'espiral'], ['Luz sobre relieve', 'relieve|luz|profund|3d|volumen', 'glsl', 'relieve'], ['Lluvia', 'lluvia|rain|agua|matrix', 'glsl', 'lluvia'], ['Contornos', 'contorno|borde|linea|línea|neon|neón', 'glsl', 'contorno']];
const AL_PONER = { invasion: 'El juego está en los libros. Presiona A para empezar.', romper: 'Pasa el dedo o el mouse por los libros: se rompen, caen y luego se arman solos. En tu pared lo haces con la mano.', abrir: 'Pasa el dedo o el mouse por los libros: cada uno es una puertita y alguien se asoma a verte. En tu pared lo haces con la mano.' };
const alaPared = () => { if (innerWidth <= 940) $('obra').scrollIntoView({ block: 'start', behavior: E.quieto ? 'auto' : 'smooth' }); };
async function demoPide(t) {
  usuario(t); if (!E.zonas.length) { E.zonas = E.demo.zonas.map(z => ({ ...z, puntos: z.puntos.map(p => [...p]), contenido: null })); E.zonas.forEach(prof); cambio(); }
  const k = RAPIDOS.findIndex(([, r]) => new RegExp(r, 'i').test(t)); if (k < 0) return dice('En esta demo solo sé romper y abrir con la mano, el arcade, la espiral, la luz sobre relieve, la lluvia y los contornos. En tu laptop, Astra escribe el código para lo que le pidas.');
  const [, , tipo, ejemplo] = RAPIDOS[k], g = E.sel.size ? { ids: [...E.sel] } : {}; if (tipo === 'escena') { E.sel.clear(); pintarGrupos(); detalle(); await ponerEscena({ ejemplo, grupo: 'libros' }); alaPared(); return dice(AL_PONER[ejemplo]); }
  if (!E.sel.size) await ponerEscena({ quitar: true }); await pintar({ ...g, tipo, ejemplo }); dice('Listo. Toca un grupo de zonas para mover sus controles.');
}

async function arrancarWeb() {
  Object.assign(document.documentElement.dataset, { modo: 'web', ...(E.movil ? { cel: '' } : {}) }); $('modo').hidden = true; $('esfuerzo').value = 'medium'; $('texto').rows = 2; $('texto').placeholder = 'Pídele algo a Astra. Puedes adjuntar imágenes.';
  const m = /[#&]clave=([^&]+)/.exec(location.hash); if (m) { ponerClave(decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname + location.search); }
  if (E.movil) { $('prof-info').textContent = 'Corre en tu cel y es opcional. La primera vez descarga el modelo: mejor con wifi.'; $('proy-info').textContent = 'Transmite la pantalla de tu cel al proyector y toca Proyectar en la pared. Mide el retraso y se calza sola.'; }
  const chip = (n, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = f; return b; }, pon = t => () => { $('texto').value = t; $('texto').focus(); }, rubro = t => { const s = document.createElement('small'); s.textContent = t; return s; };
  $('ideas').replaceChildren(rubro('Listos para usar'), ...RAPIDOS.map(([n]) => chip(n, () => efecto(n))), rubro('Pídele a Astra'), chip('Trazar lo que hay', pon('Traza por separado todo lo que veas en la pared.')), chip('Librero arcade', pon(PEDIDO)), chip('Vestir un cuadro', pon('Traza el cuadro y pon ahí la imagen que adjunto, animada con código.')));
  $('hoja').replaceChildren(...RAPIDOS.filter(r => r[3] !== 'relieve').map(([n]) => chip(n, () => efecto(n))), chip('Cuadrícula', () => { hoja(false); cuadricula(); }), chip('Ajustar otra vez', () => preparar(true)), chip('Salir', salirAqui));
  $('vacio').hidden = false; await recuperar(); botonCel(); revisarClave(); cuadro();
}
async function arrancar() {
  const est = await fetch('/api/estado').then(r => r.ok && /json/.test(r.headers.get('content-type')) ? r.json() : null).catch(() => null);
  E.modo = new URLSearchParams(location.search).has('demo') ? 'demo' : est?.web ? 'web' : est ? 'local' : 'demo'; if (E.modo === 'web') return arrancarWeb(); document.documentElement.dataset.modo = E.modo;
  if (E.modo === 'local') {
    $('vacio').hidden = false; await recuperar(); new EventSource('/api/eventos').onmessage = e => evento(JSON.parse(e.data));
    const pon = t => { $('texto').value = t; $('texto').focus(); };
    // Romper y abrir ya vienen hechas: si hay zonas, corren sin gastar un turno de Astra.
    const directo = (ejemplo, t) => async () => { if (!E.zonas.length) return pon(t); E.sel.clear(); pintarGrupos(); detalle(); const n = grupos().map(g => [E.zonas.filter(z => z.grupo === g).length, g]).sort((a, b) => b[0] - a[0])[0]; await ponerEscena({ ejemplo, grupo: n[0] > 3 ? n[1] : undefined }).catch(e => linea('error', e.message)); };
    $('ideas').replaceChildren(...[['Romper con la mano', directo('romper', 'Traza por separado todo lo que veas en la pared y ponle la escena de romper con la mano.')], ['Abrir con la mano', directo('abrir', 'Traza por separado todo lo que veas en la pared y ponle la escena de abrir con la mano.')], ['Librero arcade', PEDIDO], ['Luz sobre relieve', 'Traza los volúmenes de la pared y haz que una luz cálida los recorra siguiendo la profundidad.'], ['Vestir un cuadro', 'Traza el cuadro y pon ahí la imagen que adjunto, animada con código.']].map(([n, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = typeof t === 'function' ? t : () => pon(t); return b; }));
    if (!est.listo) linea('error', est.motivo); if (est.remoto.length) linea('obra', 'Control desde el cel: ' + est.remoto.join('  o  '));
    $('camara').onfocus = async () => { const d = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); if (d.length && d[0].label && $('camara').length !== d.length) $('camara').replaceChildren(...d.map(k => new Option(k.label, k.deviceId))); };
  } else {
    E.demo = paredDemo(); ponerFoto(E.demo.canvas, 1280, 720); E.mapa = E.demo.mapa; motor?.ponerMapa(E.mapa.canvas); $('aviso-demo').hidden = false; $('b-repetir').onclick = correrDemo; $('b-manos').hidden = true; $('modo').hidden = $('esfuerzo').hidden = true; document.querySelector('.pie .icono').hidden = true; $('texto').rows = 2; $('texto').placeholder = 'Pide otro efecto para la pared';
    $('ideas').replaceChildren(...RAPIDOS.map(([n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { pase++; ocupar(false); demoPide(n); }; return b; })); correrDemo();
  }
  cuadro();
}
// Para pruebas automáticas.
window.pared = { E, S, sentir, acciones, trazar, pintar, ponerEscena, ponerFoto, tecla, medirProfundidad };
arrancar();
