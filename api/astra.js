// Un paso de Astra: recibe la conversación, llama al modelo y regresa lo que dijo y las herramientas que quiere usar.
// Las herramientas corren en el navegador, que es donde están la cámara y la pared.
import { conClave, llave, falta, manda, costo, MODELO, PUERTA } from '../lib/acceso.mjs';
import { pedido } from '../lib/turno.mjs';

function queja(estado, e) {
  if (estado === 401) return 'OpenAI no aceptó tu API key. Revísala en Vercel y vuelve a publicar.';
  if (e.code === 'insufficient_quota' || estado === 402) return 'Tu cuenta de OpenAI no tiene saldo para la API. Se paga aparte de ChatGPT, en platform.openai.com.';
  if (estado === 429) return 'OpenAI recibió demasiados pedidos seguidos. Espera un minuto.';
  if (estado === 403 || estado === 404) return `Tu cuenta de OpenAI todavía no puede usar ${MODELO} por API.`;
  return 'Astra no respondió: ' + String(e.message || estado).replace(/sk-[\w*-]+/g, 'sk-...').slice(0, 200);
}

export default async function astra(req, res) {
  if (req.method !== 'POST') return manda(res, 405, { error: 'Solo POST' });
  if (falta().length) return manda(res, 503, { error: 'Astra está apagada: falta ' + falta().join(' y ') + ' en Vercel.' });
  if (!conClave(req)) return manda(res, 401, { error: 'Astra necesita tu clave' });
  let cuerpo; try { cuerpo = pedido(typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}); } catch (e) { return manda(res, 400, { error: e.message }); }
  // Un paso puede tardar minutos. Los espacios mantienen viva la conexión del cel y no estorban al leer el JSON.
  res.statusCode = 200; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store, no-transform'); res.setHeader('x-accel-buffering', 'no'); res.write(' ');
  const late = setInterval(() => res.write(' '), 8000), corte = new AbortController(); req.on?.('aborted', () => corte.abort()); res.on('close', () => { if (!res.writableEnded) corte.abort(); });
  let sale; try {
    const pide = async c => { const r = await fetch(PUERTA + '/responses', { method: 'POST', headers: { authorization: 'Bearer ' + llave(), 'content-type': 'application/json' }, body: JSON.stringify(c), signal: corte.signal }); return [r, await r.json().catch(() => null)]; };
    let [r, j] = await pide(cuerpo);
    // Si el modelo no acepta de vuelta su razonamiento cifrado, el paso se repite sin él.
    if (r.status === 400 && /reasoning|encrypted/i.test(JSON.stringify(j?.error || '')) && cuerpo.input.some(x => x.type === 'reasoning')) [r, j] = await pide({ ...cuerpo, input: cuerpo.input.filter(x => x.type !== 'reasoning') });
    if (!r.ok || !j || j.error || j.status === 'failed') { console.error('astra', r.status, j?.error?.code || '', String(j?.error?.message || '').replace(/sk-[\w*-]+/g, 'sk-...').slice(0, 400)); sale = { error: queja(r.status, j?.error || {}) }; }
    else sale = { salida: (j.output || []).filter(x => ['message', 'function_call', 'reasoning'].includes(x.type)), costo: costo(j.usage), incompleto: j.status === 'incomplete' ? j.incomplete_details?.reason || true : false };
  } catch (e) { sale = { error: corte.signal.aborted ? 'Detenido' : 'No pude hablar con Astra: ' + e.message }; }
  clearInterval(late); res.end(JSON.stringify(sale));
}
