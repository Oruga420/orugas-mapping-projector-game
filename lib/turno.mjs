// Arma lo que se le manda al modelo. El navegador solo pone la conversación: modelo, instrucciones y herramientas se fijan aquí.
import { HERRAMIENTAS } from './herramientas.mjs';
import { INSTRUCCIONES } from './instrucciones.mjs';
import { MODELO } from './acceso.mjs';

const FUERA = new Set(['exportar_zona', 'subir_medio', 'traer_medio']);
export const FUNCIONES = HERRAMIENTAS.filter(h => !FUERA.has(h.name)).map(h => ({ type: 'function', name: h.name, description: h.description, parameters: h.inputSchema, strict: false }));
const ESFUERZOS = ['low', 'medium', 'high', 'xhigh'], corta = (s, n) => String(s ?? '').slice(0, n);

// Deja pasar solo las piezas conocidas de una conversación, con tamaños razonables.
export function limpiar(input) {
  if (!Array.isArray(input) || !input.length || input.length > 400) throw new Error('Conversación inválida');
  return input.map(x => {
    if (x?.type === 'function_call') return { type: 'function_call', call_id: corta(x.call_id, 120), name: corta(x.name, 60), arguments: corta(x.arguments, 200000) };
    if (x?.type === 'function_call_output') return { type: 'function_call_output', call_id: corta(x.call_id, 120), output: corta(x.output, 120000) };
    if (x?.type === 'reasoning' && typeof x.encrypted_content === 'string') return { type: 'reasoning', id: corta(x.id, 200), summary: [], encrypted_content: x.encrypted_content };
    if (x?.role === 'user' || x?.role === 'assistant') {
      const partes = (Array.isArray(x.content) ? x.content : [{ type: 'input_text', text: x.content }]).map(p => p.type === 'input_image' ? (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.image_url || '') ? { type: 'input_image', image_url: p.image_url, detail: 'auto' } : null) : { type: x.role === 'user' ? 'input_text' : 'output_text', text: corta(p.text, 60000) }).filter(Boolean);
      return { type: 'message', role: x.role, content: partes };
    }
    return null;
  }).filter(Boolean);
}
export const pedido = ({ input, esfuerzo }) => ({ model: MODELO, instructions: INSTRUCCIONES, tools: FUNCIONES, input: limpiar(input), reasoning: { effort: ESFUERZOS.includes(esfuerzo) ? esfuerzo : 'medium' }, include: ['reasoning.encrypted_content'], store: false, max_output_tokens: 24000 });
