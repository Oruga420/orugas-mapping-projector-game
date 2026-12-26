// Motor de luz: un solo contexto WebGL2 dibuja cada zona dos veces,
// una sobre la cámara (vista previa) y otra deformada para el proyector.
import { triangular, aUV, medidas, centro } from './geometria.js';

const VERT = `#version 300 es
in vec2 a_cam; uniform mat3 u_H; out vec2 v_cam;
void main(){ v_cam=a_cam; vec3 p=u_H*vec3(a_cam,1.); gl_Position=vec4(2.*p.x-p.z, p.z-2.*p.y, 0., p.z); }`;

// Lo que un shader de zona puede usar además de processColor.
const CABEZA = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v_cam; out vec4 o_color;
uniform sampler2D u_tex, u_mapa; uniform mat3 u_M; uniform vec2 u_foto, u_res, u_centro, u_raton;
uniform float u_t, u_indice, u_total, u_z;
#define PI 3.14159265
vec2 pared;                                             // posición en la pared completa, 0..1, y hacia arriba
float azar(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y); }
float profundidad(vec2 q){ return texture(u_mapa,vec2(q.x,1.-q.y)).r; }   // 0 lejos, 1 cerca
vec3 relieve(vec2 q, float fuerza){ vec2 e=3./u_foto; return normalize(vec3((profundidad(q-vec2(e.x,0))-profundidad(q+vec2(e.x,0)))*fuerza,(profundidad(q-vec2(0,e.y))-profundidad(q+vec2(0,e.y)))*fuerza,1.)); }
vec3 tono(float h){ return clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); }
`;
const PIE = `
void main(){ pared=vec2(v_cam.x/u_foto.x,1.-v_cam.y/u_foto.y); vec3 q=u_M*vec3(v_cam,1.); vec2 uv=clamp(q.xy/q.z,0.,1.);
  vec4 c=processColor(u_tex,uv,u_t,u_res); o_color=vec4(clamp(c.rgb,0.,1.)*clamp(c.a,0.,1.),clamp(c.a,0.,1.)); }`;

export const BASE = {
  textura: `uniform float u_aspecto; uniform int u_ajuste;
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution){
  float z=resolution.x/resolution.y; vec2 p=uv-.5;
  if(u_ajuste==0){ if(z>u_aspecto) p.y*=u_aspecto/z; else p.x*=z/u_aspecto; }
  if(u_ajuste==1){ if(z>u_aspecto) p.x*=z/u_aspecto; else p.y*=u_aspecto/z; }
  p+=.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return vec4(0.);
  return texture(tex,p); }`,
  continuo: `uniform vec4 u_marco;
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution){
  vec2 p=(vec2(pared.x,1.-pared.y)*u_foto-u_marco.xy)/u_marco.zw; return texture(tex,vec2(p.x,1.-p.y)); }`,
  color: `uniform vec3 u_color; vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution){ return vec4(u_color,1.); }`,
  escena: `vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution){ vec4 c=texture(tex,vec2(pared.x,1.-pared.y)); return vec4(c.a>0.?c.rgb/c.a:c.rgb,c.a); }`
};

// Lee "uniform float velocidad; // @min 0 @max 4 @default 1" (mismo formato que Mapshroom).
export function leerControles(codigo) {
  const out = [];
  for (const m of codigo.matchAll(/^\s*uniform\s+(float|int|vec3|bool)\s+(\w+)\s*;\s*\/\/(.*)$/gm)) {
    const [, tipo, nombre, nota] = m, saca = k => nota.match(new RegExp('@' + k + '\\s+([^@]+)'))?.[1].trim();
    const d = saca('default');
    out.push({ tipo, nombre, min: +(saca('min') ?? 0), max: +(saca('max') ?? 1), valor: tipo === 'vec3' ? (d || '1,1,1').split(',').map(Number) : tipo === 'bool' ? d === 'true' : +(d ?? 0) });
  }
  return out;
}

export class Motor {
  constructor(w = 1920, h = 1080) {
    this.canvas = document.createElement('canvas'); this.canvas.width = w; this.canvas.height = h;
    const gl = this.gl = this.canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2');
    this.programas = new Map(); this.medios = new Map(); this.geos = new Map();
    this.buf = gl.createBuffer();
    this.negro = this.#textura(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.mapa = this.#textura(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    this.escena = this.#textura();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  #textura() {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  #subir(t, fuente, voltear) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, voltear); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fuente); }

  // Compila un shader de zona. Si falla, lanza el error con la línea del código del autor.
  programa(codigo) {
    if (this.programas.has(codigo)) return this.programas.get(codigo);
    const gl = this.gl, hacer = (tipo, src) => {
      const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const n = CABEZA.split('\n').length - 1;
        throw new Error((gl.getShaderInfoLog(s) || 'No compila').replace(/ERROR: 0:(\d+)/g, (_, l) => 'línea ' + (l - n)));
      }
      return s;
    };
    if (!/vec4\s+processColor\s*\(/.test(codigo)) throw new Error('Falta la función vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution)');
    const p = gl.createProgram();
    gl.attachShader(p, hacer(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, hacer(gl.FRAGMENT_SHADER, CABEZA + codigo + PIE));
    gl.bindAttribLocation(p, 0, 'a_cam'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'No enlaza');
    const loc = {}, u = n => n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n));
    const r = { p, u, controles: leerControles(codigo) };
    this.programas.set(codigo, r); return r;
  }

  // Imagen o video como textura. Los videos corren en silencio y en bucle.
  async medio(url, tipo) {
    if (this.medios.has(url)) return this.medios.get(url);
    const t = this.#textura(); let m;
    if (tipo === 'video') {
      const v = document.createElement('video'); Object.assign(v, { src: url, loop: true, muted: true, playsInline: true, crossOrigin: 'anonymous' });
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('No pude abrir el video ' + url)); });
      await v.play().catch(() => { });
      m = { t, v, aspecto: v.videoWidth / v.videoHeight };
    } else {
      const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url;
      await i.decode().catch(() => { throw new Error('No pude abrir la imagen ' + url); });
      this.#subir(t, i, true); m = { t, aspecto: i.naturalWidth / i.naturalHeight };
    }
    this.medios.set(url, m); return m;
  }

  // La luz de las zonas vista desde la cámara, en chico y de cabeza. La usa la detección de manos.
  leer(zonas, op) {
    const { gl } = this, { ancho: w, alto: h } = op; if (this.lectura?.length !== w * h * 4) this.lectura = new Uint8Array(w * h * 4);
    this.dibujar(zonas, op); gl.readPixels(0, this.canvas.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this.lectura); return this.lectura;
  }
  ponerMapa(canvas) { this.#subir(this.mapa, canvas, false); }
  ponerEscena(fuente) { this.hayEscena = !!fuente; if (fuente) this.#subir(this.escena, fuente, false); }

  #geo(z) {
    const k = z.puntos.flat().map(v => v.toFixed(1)).join();
    const g = this.geos.get(z.id); if (g?.k === k) return g;
    const n = { k, v: new Float32Array(triangular(z.puntos).flatMap(i => z.puntos[i])), M: aUV(z.puntos), res: medidas(z.puntos), c: centro(z.puntos) };
    this.geos.set(z.id, n); return n;
  }

  // calce(zona) devuelve la matriz foto -> salida normalizada 0..1 (y hacia abajo)
  dibujar(zonas, { t, ancho, alto, foto, calce, raton = [.5, .5], enEscena }) {
    const gl = this.gl;
    for (const m of this.medios.values()) if (m.v && m.v.readyState >= 2 && m.ult !== m.v.currentTime) { this.#subir(m.t, m.v, true); m.ult = m.v.currentTime; }
    gl.viewport(0, this.canvas.height - alto, ancho, alto); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, this.canvas.height - alto, ancho, alto);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.enableVertexAttribArray(0);
    zonas.forEach((z, i) => {
      const g = this.#geo(z), c = z.contenido; let H = calce(z);
      const w = H[6] * g.c[0] + H[7] * g.c[1] + H[8]; if (w < 0) H = H.map(v => -v);
      gl.bufferData(gl.ARRAY_BUFFER, g.v, gl.STREAM_DRAW);
      const pasa = (codigo, tex, extra) => {
        let P; try { P = this.programa(codigo); } catch { return; }
        gl.useProgram(P.p); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix3fv(P.u('u_H'), true, H); gl.uniformMatrix3fv(P.u('u_M'), true, g.M);
        gl.uniform2f(P.u('u_foto'), foto.w, foto.h); gl.uniform2f(P.u('u_res'), g.res[0], g.res[1]); gl.uniform1f(P.u('u_t'), t);
        gl.uniform2f(P.u('u_centro'), g.c[0] / foto.w, 1 - g.c[1] / foto.h); gl.uniform2f(P.u('u_raton'), raton[0], 1 - raton[1]);
        gl.uniform1f(P.u('u_indice'), i); gl.uniform1f(P.u('u_total'), zonas.length); gl.uniform1f(P.u('u_z'), z.z ?? .5);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P.u('u_tex'), 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.mapa); gl.uniform1i(P.u('u_mapa'), 1); gl.activeTexture(gl.TEXTURE0);
        for (const k of P.controles) {
          const v = z.contenido?.controles?.[k.nombre] ?? k.valor, l = P.u(k.nombre);
          k.tipo === 'vec3' ? gl.uniform3fv(l, v) : k.tipo === 'float' ? gl.uniform1f(l, v) : gl.uniform1i(l, +v);
        }
        extra?.(P); gl.drawArrays(gl.TRIANGLES, 0, g.v.length / 2);
      };
      if (c?.tipo === 'glsl') pasa(c.codigo, c.url && this.medios.get(c.url)?.t || this.negro);
      else if (c?.tipo === 'color') { const n = parseInt(c.color.slice(1), 16); pasa(BASE.color, this.negro, P => gl.uniform3f(P.u('u_color'), (n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255)); }
      else if (c?.tipo === 'imagen' || c?.tipo === 'video') {
        const m = this.medios.get(c.url); if (m) c.marco
          ? pasa(BASE.continuo, m.t, P => gl.uniform4fv(P.u('u_marco'), c.marco))
          : pasa(BASE.textura, m.t, P => { gl.uniform1f(P.u('u_aspecto'), m.aspecto); gl.uniform1i(P.u('u_ajuste'), { cubrir: 0, contener: 1, estirar: 2 }[c.ajuste] ?? 0); });
      }
      if (this.hayEscena && (!enEscena || enEscena(z))) pasa(BASE.escena, this.escena);
    });
    gl.disable(gl.SCISSOR_TEST);
  }
}
