// Corre escenas y juegos. El código de Astra vive en un iframe aislado con un Worker adentro:
// sin red, sin acceso a la app, y con reloj que lo corta si se cuelga.
import { centro, caja } from './geometria.js';

export function datosDeZonas(zonas) {
  const l = zonas.map((z, n) => { const [cx, cy] = centro(z.puntos); return { n, id: z.id, etiqueta: z.etiqueta, grupo: z.grupo, puntos: z.puntos, cx, cy, caja: caja(z.puntos), z: z.z ?? .5 }; });
  // Repisas: junta zonas cuyo centro cae dentro de la altura de la fila.
  const filas = [];
  for (const z of [...l].sort((a, b) => a.cy - b.cy)) {
    const f = filas.find(f => Math.abs(f.cy - z.cy) < Math.max(f.alto, z.caja[3]) * .5);
    if (f) { f.z.push(z); f.cy = f.z.reduce((s, q) => s + q.cy, 0) / f.z.length; f.alto = Math.max(f.alto, z.caja[3]); } else filas.push({ cy: z.cy, alto: z.caja[3], z: [z] });
  }
  return { zonas: l, filas: filas.sort((a, b) => a.cy - b.cy).map(f => f.z.sort((a, b) => a.cx - b.cx).map(z => l.indexOf(z))) };
}

export function pintor(ctx) {
  return (z, color, alfa = 1) => {
    if (!z) return; ctx.globalAlpha = Math.max(0, Math.min(1, alfa)); ctx.fillStyle = color; ctx.beginPath();
    z.puntos.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  };
}

export class Escena {
  constructor(alHud, alError) { this.alHud = alHud; this.alError = alError; this.imagen = null; }

  // Ejemplo propio de la app (en la demo): corre directo, sin aislar.
  async directa(nombre, w, h) {
    this.quitar(); const { cuadro } = await import(`../ejemplos/${nombre}.js`);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    this.local = { cuadro, c, ctx: c.getContext('2d'), m: {} }; this.t0 = this.ult = performance.now();
  }

  // Código escrito por Astra: aislado. Resuelve cuando pintó su primer cuadro.
  aislada(codigo, w, h, zonas) {
    this.quitar();
    return new Promise((ok, no) => {
      const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.src = 'escena.html'; f.title = 'Escena'; f.className = 'oculto'; f.tabIndex = -1;
      const falla = msg => { const primera = !this.lista; this.quitar(); primera ? no(new Error(msg)) : this.alError?.(msg); };
      this.oye = e => {
        if (e.source !== f.contentWindow) return; const d = e.data;
        if (d.tipo === 'cargo') f.contentWindow.postMessage({ tipo: 'codigo', codigo, w, h, ...datosDeZonas(zonas) }, '*');
        else if (d.tipo === 'cuadro') { this.imagen?.close?.(); this.imagen = d.bitmap; this.nueva = true; this.espera = 0; if (d.hud !== undefined) this.alHud?.(d.hud); if (!this.lista) { this.lista = true; ok(); } }
        else if (d.tipo === 'error') falla(d.msg);
      };
      addEventListener('message', this.oye); document.body.append(f);
      this.f = f; this.lista = false; this.espera = performance.now(); this.t0 = this.ult = performance.now(); this.falla = falla;
    });
  }

  cambiarZonas(zonas) { this.d = datosDeZonas(zonas); this.f?.contentWindow?.postMessage({ tipo: 'zonas', ...this.d }, '*'); }

  // Un paso por cuadro. Devuelve la imagen a poner sobre las zonas, o null.
  // manos: dónde anda cada mano. toques: cuánto tapa la mano cada zona, en el mismo orden que zonas.
  paso(zonas, teclas, raton, manos = [], toques = []) {
    const ahora = performance.now(), t = (ahora - this.t0) / 1000, dt = Math.min(.05, (ahora - this.ult) / 1000);
    if (this.local) {
      const { cuadro, c, ctx, m } = this.local; this.d ??= datosDeZonas(zonas); this.ult = ahora;
      ctx.clearRect(0, 0, c.width, c.height);
      try { cuadro(ctx, { t, dt, w: c.width, h: c.height, m, zonas: this.d.zonas, filas: this.d.filas.map(f => f.map(i => this.d.zonas[i])), teclas, raton, manos, toque: z => toques[z?.n] || 0, pintar: pintor(ctx), hud: s => this.alHud?.(s) }); }
      catch (e) { this.quitar(); this.alError?.(e.message); return null; }
      return c;
    }
    if (!this.f) return null;
    if (this.espera && ahora - this.espera > (this.lista ? 2000 : 6000)) { this.falla('La escena tardó más de 2 segundos en un cuadro y se detuvo. Revisa si hay un bucle sin fin.'); return null; }
    if (this.lista && !this.espera) { this.espera = ahora; this.ult = ahora; this.f.contentWindow.postMessage({ tipo: 'paso', t, dt, teclas, raton, manos, toques }, '*'); }
    return this.imagen;
  }

  get activa() { return !!(this.local || this.f); }
  quitar() {
    if (this.oye) removeEventListener('message', this.oye); this.f?.remove(); this.imagen?.close?.();
    this.oye = this.f = this.local = this.imagen = this.d = null; this.lista = false; this.espera = 0; this.alHud?.('');
  }
}
