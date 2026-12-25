// Una sola vez: revisa Codex, la sesión y conecta Higgsfield si lo quieres.
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { homedir } from 'node:os';
import { revisarCodex, MODELO } from './lib/astra.mjs';

const WIN = process.platform === 'win32', codex = process.env.PARED_CODEX || 'codex';
const corre = (args, ver) => spawnSync(codex, args, { cwd: homedir(), shell: WIN, encoding: 'utf8', stdio: ver ? 'inherit' : 'pipe' });
const [n] = process.versions.node.split('.').map(Number);
if (n < 20) { console.log(`Tu Node es ${process.versions.node}. Necesitas 20 o más nuevo: https://nodejs.org`); process.exit(1); }

const c = revisarCodex(); if (!c.listo) { console.log('\n' + c.motivo + '\n'); process.exit(1); }
console.log(`\nCodex ${c.version} con sesión iniciada. Modelo: ${MODELO}`);

const fila = () => (corre(['mcp', 'list']).stdout || '').split('\n').find(l => /higgsfield/i.test(l));
const r = createInterface({ input: process.stdin, output: process.stdout });
const conectado = () => /oauth|logged in/i.test(fila() || '') && !/not logged in/i.test(fila());
if (conectado()) console.log('Higgsfield ya está conectado en Codex.');
else {
  const q = await r.question('\n¿Conectar Higgsfield para que Astra genere imágenes y video? Se agrega a tu configuración de Codex y se abre el navegador para que entres a tu cuenta. (s/n) ');
  if (/^s/i.test(q)) { if (!fila()) corre(['mcp', 'add', 'higgsfield', '--url', 'https://mcp.higgsfield.ai/mcp'], true); if (!conectado()) corre(['mcp', 'login', 'higgsfield'], true); }
  else console.log('Sin problema: todo lo demás funciona solo con código.');
}
r.close();
console.log('\nListo. Arranca con:\n  npm start         solo en esta compu\n  npm run remoto    también desde tu cel, en la misma red\n');
