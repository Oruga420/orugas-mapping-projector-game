// Junta las instrucciones y skills del taller en un módulo para la versión web, donde no hay CLI de Codex.
// Uso: node instrucciones-web.mjs   (una prueba avisa si se te olvidó correrlo)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const T = new URL('./taller/', import.meta.url), lee = p => readFileSync(new URL(p, T), 'utf8').replace(/\r/g, '');
export function juntar() {
  const guia = lee('AGENTS.md').replace(/## Cómo llamar las herramientas[\s\S]*?(?=\n## )/, `## Cómo llamar las herramientas

Son funciones directas: llámalas por su nombre. Las imágenes que piden \`mirar_pared\` y \`ver_resultado\` te llegan solas justo después de la respuesta. Puedes llamar varias a la vez si no dependen entre sí.

- Aquí la cámara y casi siempre la pantalla son de un celular. No hay disco ni Higgsfield: todo se hace con código, y con las imágenes que adjunte el usuario.
- Cada vuelta cuesta dinero al usuario. Traza en lotes grandes, no repitas miradas y termina en cuanto quede bien.
`).replace(/ Imagen o video solo donde[^\n]*/, ' Imagen solo si el usuario adjuntó una.');
  const skills = readdirSync(new URL('.agents/skills/', T)).filter(s => s !== 'medios-higgsfield').sort().map(s => `# Skill: ${s}\n\n${lee(`.agents/skills/${s}/SKILL.md`).replace(/^---[\s\S]*?---\n+/, '')}`);
  return [guia, ...skills].join('\n\n---\n\n');
}
export const archivo = () => `// Generado por instrucciones-web.mjs a partir de taller/. No lo edites a mano.\nexport const INSTRUCCIONES = ${JSON.stringify(juntar())};\n`;
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) { writeFileSync(new URL('./lib/instrucciones.mjs', import.meta.url), archivo()); console.log('Listo: lib/instrucciones.mjs'); }
