// Pared Viva: servidor local sin dependencias. Une la página (cámara, cursor, GPU) con Astra (codex exec + MCP).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat, rename } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, extname, normalize, resolve, sep, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { randomInt, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { HERRAMIENTAS } from './lib/herramientas.mjs';
import { Astra, revisarCodex, MODELO } from './lib/astra.mjs';

const RAIZ = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PUBLICO = join(RAIZ, 'publico'), DATOS = process.env.PARED_DATOS || join(RAIZ, 'datos'), MEDIOS = join(DATOS, 'medios'), TALLER = join(RAIZ, 'taller');
const PUERTO = +(process.env.PUERTO || 4173), REMOTO = process.argv.includes('--remoto');
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789', CLAVE = Array.from({ length: 8 }, () => ABC[randomInt(ABC.length)]).join('');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glsl': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
await mkdir(MEDIOS, { recursive: true });

// ---------- Eventos hacia las páginas ----------
const oyentes = new Set(); let historia = [];
const mandar = (o, e) => o.res.write(`data: ${JSON.stringify(e)}\n\n`);
function emitir(e) { historia.push(e); historia = historia.slice(-120); for (const o of oyentes) mandar(o, e); }
const estacion = () => [...oyentes].filter(o => o.rol === 'estacion').at(-1);

// ---------- Puente: pide algo a la página y espera la respuesta ----------
const pendientes = new Map();
function pedirAPagina(accion, args, ms = 230000) {
  const o = estacion();
  if (!o) return Promise.reject(new Error(`La página no está abierta. Pide al usuario que abra http://localhost:${PUERTO}`));
  return new Promise((ok, no) => {
    const id = randomUUID(), t = setTimeout(() => { pendientes.delete(id); no(new Error('La página no respondió a tiempo')); }, ms);
    pendientes.set(id, { ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(new Error(e)); } });
    mandar(o, { tipo: 'pedido', id, accion, args });
  });
}

// ---------- Medios ----------
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/webm': '.webm' };
const limpio = s => (s || 'medio').normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'medio';
async function guardarDatos(nombre, url) {
  const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(url); if (!m || !EXT[m[1]]) throw new Error('Formato de imagen no soportado');
  const archivo = `${limpio(nombre)}-${Date.now().toString(36)}${randomInt(36 ** 2).toString(36)}${EXT[m[1]]}`;
  await writeFile(join(MEDIOS, archivo), Buffer.from(m[2], 'base64')); return archivo;
}
const rutaMedio = a => { const r = resolve(MEDIOS, basename(String(a))); if (!r.startsWith(MEDIOS + sep)) throw new Error('Archivo fuera de lugar'); return r; };
const urlPublica = u => { const x = new URL(u); if (x.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(x.hostname)) throw new Error('Solo se aceptan direcciones https públicas'); return x; };

const enServidor = {
  async traer_medio({ url, nombre }) {
    const r = await fetch(urlPublica(url), { signal: AbortSignal.timeout(180000) });
    if (!r.ok) throw new Error(`La descarga respondió ${r.status}`);
    const tipo = (r.headers.get('content-type') || '').split(';')[0].trim();
    const ext = EXT[tipo] || Object.values(EXT).find(e => new URL(url).pathname.toLowerCase().endsWith(e));
    if (!ext) throw new Error(`No es imagen ni video compatible (${tipo})`);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > 300e6) throw new Error('El archivo pasa de 300 MB');
    const archivo = `${limpio(nombre)}-${Date.now().toString(36)}${ext}`; await writeFile(join(MEDIOS, archivo), b);
    return { texto: JSON.stringify({ archivo, tipo: /mp4|webm/.test(ext) ? 'video' : 'imagen', kb: Math.round(b.length / 1024) }) };
  },
  async subir_medio({ archivo, upload_url, content_type }) {
    const ruta = rutaMedio(archivo), r = await fetch(urlPublica(upload_url), { method: 'PUT', body: await readFile(ruta), headers: { 'content-type': content_type || TIPOS[extname(ruta)] }, signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`La subida respondió ${r.status}`);
    return { texto: 'Subido. Ahora llama media_confirm.' };
  }
};

// ---------- MCP (streamable HTTP, sin estado) ----------
async function llamar(nombre, args) {
  const h = HERRAMIENTAS.find(x => x.name === nombre); if (!h) throw new Error('No existe la herramienta ' + nombre);
  const r = h.servidor ? await enServidor[nombre](args) : await pedirAPagina(nombre, args);
  if (nombre === 'exportar_zona' && r.datos) { const archivo = await guardarDatos(args.id || args.grupo, r.datos); r.texto = JSON.stringify({ ...JSON.parse(r.texto), archivo }); }
  const content = []; if (r.texto) content.push({ type: 'text', text: r.texto });
  for (const i of r.imagenes || []) {
    const m = /^data:([\w/]+);base64,(.+)$/s.exec(i.datos); if (!m) continue;
    content.push({ type: 'text', text: i.nombre }, { type: 'image', data: m[2], mimeType: m[1] });
  }
  return { content };
}
async function mcp(m) {
  if (m.method === 'initialize') return { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'pared', version: '1.0.0' }, instructions: 'Ve la pared del usuario por la cámara, traza zonas y ponles luz.' };
  if (m.method === 'ping') return {};
  if (m.method === 'tools/list') return { tools: HERRAMIENTAS.map(({ name, description, inputSchema, lee }) => ({ name, description, inputSchema, annotations: { readOnlyHint: !!lee, destructiveHint: false, openWorldHint: false } })) };
  if (m.method === 'tools/call') { try { return await llamar(m.params.name, m.params.arguments || {}); } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; } }
  throw Object.assign(new Error('Método desconocido: ' + m.method), { code: -32601 });
}

// ---------- Astra ----------
const astra = new Astra({ taller: TALLER, puerto: PUERTO, emitir });
const NOTA = { codigo: 'Higgsfield está apagado: resuelve todo con código (GLSL o escena).', imagen: 'Higgsfield está encendido solo para imágenes. Código primero; genera imagen solo donde el código no alcance.', video: 'Higgsfield está encendido para imágenes y video a 480p. Código primero; genera solo lo que el código no pueda dar.' };
async function prompt(b) {
  if (astra.ocupada) throw new Error('Astra todavía está trabajando');
  const imagenes = [], lineas = [];
  for (const [k, n] of [['foto', 'la pared vista por la cámara'], ['regla', 'la misma foto con coordenadas en pixeles'], ['profundidad', 'mapa de profundidad (claro = cerca)']]) {
    if (!b[k]) continue; const m = /^data:image\/(\w+);base64,(.+)$/s.exec(b[k]); if (!m) continue;
    const r = join(DATOS, `${k}.${m[1] === 'png' ? 'png' : 'jpg'}`); await writeFile(r, Buffer.from(m[2], 'base64'));
    imagenes.push(r); lineas.push(`Imagen ${imagenes.length}: ${n}.`);
  }
  for (const i of b.imagenes || []) { const a = await guardarDatos(i.nombre, i.datos); imagenes.push(join(MEDIOS, a)); lineas.push(`Imagen ${imagenes.length}: adjunta por el usuario, archivo "${a}" (sirve en pintar_zonas).`); }
  const modo = NOTA[b.modo] ? b.modo : 'codigo';
  const texto = `${String(b.texto).slice(0, 8000)}\n\n<estado>\n${lineas.join('\n')}\nFoto: ${b.ancho}x${b.alto} pixeles.\nZonas trazadas: ${b.zonas || 'ninguna'}.\n${b.seleccion?.length ? `El usuario tiene seleccionadas: ${b.seleccion.join(', ')}. El pedido se refiere a esas zonas.\n` : ''}${NOTA[modo]}\n</estado>\n`;
  emitir({ tipo: 'usuario', texto: String(b.texto), imagenes: (b.imagenes || []).length });
  astra.pedir({ texto, imagenes, modo, esfuerzo: ['low', 'medium', 'high', 'xhigh'].includes(b.esfuerzo) ? b.esfuerzo : 'high' });
}

// ---------- HTTP ----------
let cuadro = null, fallos = 0;
const json = (res, v, c = 200) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); };
async function cuerpo(req, max = 60e6) { const p = []; let n = 0; for await (const c of req) { n += c.length; if (n > max) throw Object.assign(new Error('Demasiado grande'), { http: 413 }); p.push(c); } return Buffer.concat(p); }
async function archivo(req, res, base, ruta) {
  const r = resolve(base, '.' + normalize('/' + ruta)); if (r !== base && !r.startsWith(base + sep)) return json(res, { error: 'No' }, 403);
  const s = await stat(r).catch(() => null); if (!s?.isFile()) return json(res, { error: 'No existe' }, 404);
  const h = { 'content-type': TIPOS[extname(r)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) { const a = m[1] ? +m[1] : s.size - +m[2], b = m[1] && m[2] ? Math.min(+m[2], s.size - 1) : s.size - 1; if (a > b || a < 0) return res.writeHead(416).end(); res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${s.size}`, 'content-length': b - a + 1 }); return createReadStream(r, { start: a, end: b }).pipe(res); }
  res.writeHead(200, { ...h, 'content-length': s.size }); createReadStream(r).pipe(res);
}
function escuchar(req, res, rol) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  const o = { res, rol }; oyentes.add(o); mandar(o, { tipo: 'historia', eventos: historia, ocupada: astra.ocupada });
  const t = setInterval(() => res.write(': vivo\n\n'), 20000);
  const n = () => { const e = estacion(); if (e) mandar(e, { tipo: 'remotos', n: [...oyentes].filter(x => x.rol === 'remoto').length }); };
  n(); req.on('close', () => { clearInterval(t); oyentes.delete(o); n(); });
}

const servidor = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), ruta = decodeURIComponent(u.pathname), local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const hostLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');

    // Cel u otra compu en la misma red: solo con la clave, y solo estas rutas.
    const r = /^\/r\/([a-z0-9]+)(\/.*)?$/.exec(ruta);
    if (r) {
      if (!REMOTO || fallos > 30) return json(res, { error: 'Control remoto apagado' }, 403);
      if (r[1] !== CLAVE) { fallos++; return json(res, { error: 'Clave incorrecta' }, 403); }
      if (req.method === 'POST' && req.headers['content-type'] !== 'application/json') return json(res, { error: 'Tipo no permitido' }, 415);
      if (!r[2]) return res.writeHead(302, { location: `/r/${CLAVE}/` }).end();
      if (r[2] === '/') return archivo(req, res, PUBLICO, 'remoto.html');
      if (r[2] === '/eventos') return escuchar(req, res, 'remoto');
      if (r[2] === '/cuadro.jpg') { if (!cuadro) return res.writeHead(204).end(); res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); return res.end(cuadro); }
      if (req.method === 'POST' && r[2] === '/prompt') { const b = JSON.parse(await cuerpo(req)); const e = estacion(); if (!e) return json(res, { error: 'Abre la página en la laptop' }, 409); if (astra.ocupada) return json(res, { error: 'Astra todavía está trabajando' }, 409); mandar(e, { tipo: 'prompt-remoto', texto: String(b.texto || ''), imagenes: b.imagenes || [], modo: b.modo }); return json(res, { ok: true }); }
      if (req.method === 'POST' && r[2] === '/tecla') { const e = estacion(); if (e) mandar(e, { ...JSON.parse(await cuerpo(req, 1000)), tipo: 'tecla' }); return json(res, { ok: true }); }
      if (req.method === 'POST' && r[2] === '/detener') { astra.parar(); return json(res, { ok: true }); }
      return json(res, { error: 'No existe' }, 404);
    }
    // Todo lo demás es solo para esta compu. Revisar Host y Origin evita que una web ajena use el servidor.
    if (!local || !hostLocal) return json(res, { error: 'Solo desde esta compu' }, 403);
    const o = req.headers.origin; if (o && o !== `http://${req.headers.host}`) return json(res, { error: 'Origen no permitido' }, 403);

    if (ruta === '/mcp') {
      if (req.method !== 'POST') return res.writeHead(405, { allow: 'POST' }).end();
      const m = JSON.parse(await cuerpo(req)), lote = Array.isArray(m) ? m : [m], sal = [];
      for (const x of lote) { if (x.id === undefined) continue; try { sal.push({ jsonrpc: '2.0', id: x.id, result: await mcp(x) }); } catch (e) { sal.push({ jsonrpc: '2.0', id: x.id, error: { code: e.code || -32603, message: e.message } }); } }
      if (!sal.length) return res.writeHead(202).end();
      return json(res, Array.isArray(m) ? sal : sal[0]);
    }
    if (ruta === '/api/eventos') return escuchar(req, res, 'estacion');
    if (ruta === '/api/estado') return json(res, { ...revisarCodex(), modelo: MODELO, remoto: REMOTO ? direcciones() : [] });
    if (ruta === '/api/sesion') {
      const f = join(DATOS, 'sesion.json');
      if (req.method === 'PUT') { const b = await cuerpo(req); JSON.parse(b); await writeFile(f + '.tmp', b); await rename(f + '.tmp', f); return json(res, { ok: true }); }
      return json(res, JSON.parse(await readFile(f, 'utf8').catch(() => 'null')));
    }
    if (req.method === 'POST') {
      if (ruta === '/api/cuadro') { cuadro = await cuerpo(req, 4e6); return json(res, { ok: true }); }
      if (ruta === '/api/detener') { astra.parar(); return json(res, { ok: true }); }
      if (ruta === '/api/nueva') { if (!astra.ocupada) { astra.olvidar(); historia = []; } return json(res, { ok: true }); }
      if (ruta === '/api/prompt') { await prompt(JSON.parse(await cuerpo(req, 90e6))); return json(res, { ok: true }); }
      if (ruta === '/api/respuesta') { const b = JSON.parse(await cuerpo(req, 90e6)), p = pendientes.get(b.id); if (p) { pendientes.delete(b.id); b.error ? p.no(b.error) : p.ok(b.valor); } return json(res, { ok: true }); }
      return json(res, { error: 'No existe' }, 404);
    }
    if (ruta === '/guia') return archivo(req, res, RAIZ, 'guia.html');
    if (ruta.startsWith('/medios/')) return archivo(req, res, MEDIOS, ruta.slice(8));
    return archivo(req, res, PUBLICO, ruta === '/' ? 'index.html' : ruta);
  } catch (e) { if (!res.headersSent) json(res, { error: e.message }, e.http || 500); else res.end(); }
});

function direcciones() { return Object.values(networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PUERTO}/r/${CLAVE}/`); }
servidor.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `El puerto ${PUERTO} está ocupado. Prueba con otro: PUERTO=4180 npm start` : e.message); process.exit(1); });
servidor.listen(PUERTO, REMOTO ? '0.0.0.0' : '127.0.0.1', () => {
  const c = revisarCodex();
  console.log(`\n  Pared Viva\n\n  Abre en Chrome:  http://localhost:${PUERTO}`);
  if (REMOTO) direcciones().forEach(d => console.log(`  Desde el cel:    ${d}`));
  console.log(`  Astra:           ${c.listo ? `${MODELO} con Codex ${c.version}` : c.motivo}\n`);
  if (process.argv.includes('--abrir')) { const [cmd, ...a] = process.platform === 'win32' ? ['cmd', '/c', 'start', '', `http://localhost:${PUERTO}`] : [process.platform === 'darwin' ? 'open' : 'xdg-open', `http://localhost:${PUERTO}`]; spawn(cmd, a, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => { }).unref(); }
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { astra.parar(); process.exit(0); });
