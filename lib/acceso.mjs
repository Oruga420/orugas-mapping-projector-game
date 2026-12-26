// Quién puede usar a Astra en la web y con qué cuenta. Las dos llaves viven en las variables del proyecto en Vercel, nunca en el repo ni en la página:
// OPENAI_API_KEY paga los pedidos y PARED_CLAVE es la palabra que tú escribes en el cel para que nadie más los gaste.
import { createHash, timingSafeEqual } from 'node:crypto';
const huella = s => createHash('sha256').update(String(s)).digest();
const leida = req => { try { return decodeURIComponent(req.headers['x-pared-clave'] || '').trim(); } catch { return ''; } };
export const llave = () => (process.env.OPENAI_API_KEY || '').trim();
export const hayClave = () => !!process.env.PARED_CLAVE;
export const falta = () => [!llave() && 'OPENAI_API_KEY', !hayClave() && 'PARED_CLAVE'].filter(Boolean);
export const conClave = req => hayClave() && timingSafeEqual(huella(leida(req)), huella(process.env.PARED_CLAVE.trim()));
export const PUERTA = process.env.PARED_PUERTA || 'https://api.openai.com/v1';
export const MODELO = process.env.PARED_MODELO || 'gpt-6.3-astra';
export const manda = (res, estado, v) => { res.statusCode = estado; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(v)); };
// Dólares por millón de tokens de gpt-6.3-astra en la API: entrada, entrada repetida y salida. Con otro modelo no se calcula.
const PRECIO = MODELO === 'gpt-6.3-astra' ? [8, .4, 40] : null;
export function costo(u) { if (!u || !PRECIO) return 0; const c = u.input_tokens_details?.cached_tokens || 0; return +(((u.input_tokens - c) * PRECIO[0] + c * PRECIO[1] + u.output_tokens * PRECIO[2]) / 1e6).toFixed(5) || 0; }
