// Astra en la versión web. La página lleva la conversación y corre las herramientas aquí mismo, junto a la cámara;
// el servidor solo pasa cada paso al modelo.
export const PASOS = 45, TOPE = 1.5, CUERPO = 3.4e6;   // pasos y dólares por pedido, y bytes por paso (Vercel acepta 4.5 MB)
const QUITADA = '(imagen anterior, ya no se incluye)', imagen = datos => ({ type: 'input_image', image_url: datos });
const conImagen = m => m.role === 'user' && Array.isArray(m.content) && m.content.some(p => p.type === 'input_image');
const sinImagenes = m => ({ ...m, content: m.content.map(p => p.type === 'input_image' ? { type: 'input_text', text: QUITADA } : p) });

// Entre un pedido y otro solo se queda lo que se dijo. Astra vuelve a leer las zonas si las necesita.
export const resumir = l => l.filter(x => x.role === 'user' || x.role === 'assistant').map(x => conImagen(x) ? sinImagenes(x) : x).slice(-12);
// Quita las imágenes más viejas hasta que el paso quepa. La primera foto con su regla se queda.
export function recortar(l, tope = CUERPO) {
  const r = [...l], tam = () => JSON.stringify(r).length; let n = r.findLastIndex(x => x.pedido) + 1;
  while (tam() > tope) { const i = r.findIndex((x, j) => j >= n && conImagen(x)); if (i < 0) break; r[i] = sinImagenes(r[i]); n = i + 1; }
  return r.map(({ pedido, ...x }) => x);
}

export class AstraWeb {
  constructor({ evento, acciones, clave, sinClave }) { Object.assign(this, { evento, acciones, clave, sinClave }); this.charla = []; this.corte = null; }
  detener() { this.corte?.abort(); }
  async pedir({ texto, estado, imagenes = [], esfuerzo }) {
    if (this.corte) throw new Error('Astra todavía está trabajando');
    const corte = this.corte = new AbortController(), { evento } = this; let gasto = 0, dijo = '';
    this.charla = resumir(this.charla); this.charla.push({ pedido: true, role: 'user', content: [{ type: 'input_text', text: `${texto.slice(0, 8000)}\n\n<estado>\n${estado}\n</estado>` }, ...imagenes.map(imagen)] });
    evento({ tipo: 'inicio' });
    const fin = { tipo: 'fin' };
    try {
      for (let n = 0; ; n++) {
        if (n >= PASOS) { evento({ tipo: 'aviso', texto: `Me detuve en ${PASOS} pasos. Escribe "sigue" si falta algo.` }); break; }
        if (gasto >= TOPE) { evento({ tipo: 'aviso', texto: `Me detuve al llegar a ${TOPE.toFixed(2)} USD. Escribe "sigue" para continuar.` }); break; }
        const r = await this.paso(esfuerzo, corte.signal); gasto += r.costo || 0; this.charla.push(...r.salida.map(({ status, ...x }) => x));
        for (const m of r.salida) if (m.type === 'message') { const t = (m.content || []).map(p => p.text || '').join('').trim(); if (t) { dijo = t; evento({ tipo: 'dice', texto: t }); } }
        const pide = r.salida.filter(x => x.type === 'function_call'), fotos = [];
        if (!pide.length) { if (r.incompleto) evento({ tipo: 'aviso', texto: 'La respuesta quedó cortada. Escribe "sigue".' }); break; }
        for (const c of pide) {
          let sale; const id = c.call_id; evento({ tipo: 'herramienta', id, nombre: c.name, estado: 'corre' });
          try {
            if (corte.signal.aborted) throw new Error('El usuario detuvo el pedido'); if (!Object.hasOwn(this.acciones, c.name)) throw new Error('Esa herramienta no existe aquí');
            const v = await this.acciones[c.name](JSON.parse(c.arguments || '{}')); sale = v.texto; for (const i of v.imagenes || []) fotos.push({ type: 'input_text', text: i.nombre }, imagen(i.datos)); evento({ tipo: 'herramienta', id, nombre: c.name, estado: 'lista' });
          } catch (e) { sale = 'Error: ' + (e?.message || e); evento({ tipo: 'herramienta', id, nombre: c.name, estado: 'falla' }); }
          this.charla.push({ type: 'function_call_output', call_id: id, output: String(sale) });
        }
        if (fotos.length) this.charla.push({ role: 'user', content: fotos });
        if (corte.signal.aborted) { fin.cortado = true; break; }
      }
    } catch (e) { if (corte.signal.aborted) fin.cortado = true; else fin.error = e.message; } finally {
      this.corte = null; if (gasto >= .005) evento({ tipo: 'aviso', texto: `Este pedido costó cerca de ${gasto.toFixed(2)} USD.` }); evento(fin);
    }
    return dijo;
  }
  async paso(esfuerzo, signal, otra = true) {
    let r; const body = JSON.stringify({ input: recortar(this.charla), esfuerzo });
    try { r = await fetch('/api/astra', { method: 'POST', headers: { 'content-type': 'application/json', 'x-pared-clave': encodeURIComponent(this.clave()) }, body, signal }); }
    catch (e) { if (signal.aborted || !otra) throw signal.aborted ? e : new Error('Se cortó la conexión con Astra. Revisa tu internet.'); await new Promise(k => setTimeout(k, 2000)); return this.paso(esfuerzo, signal, false); }
    if (r.status === 401) { this.sinClave(); throw new Error('Esa clave de Astra no es la correcta.'); } if (r.status === 413) throw new Error('El pedido pesa demasiado. Quita alguna imagen.');
    let j; try { j = JSON.parse(await r.text()); } catch (e) { if (signal.aborted) throw e; throw new Error('La conexión con Astra se cortó a media respuesta. Intenta otra vez.'); }
    if (j.error) throw new Error(j.error); return j;
  }
}
