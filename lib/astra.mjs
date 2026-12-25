// Lanza Astra con el CLI de Codex, sin interfaz (codex exec), y traduce sus eventos para la app.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { HIGGSFIELD } from './herramientas.mjs';

const WIN = process.platform === 'win32';
export const MODELO = process.env.PARED_MODELO || 'gpt-6.3-astra';
const CODEX = process.env.PARED_CODEX || 'codex';

// En Windows el CLI es un .cmd y necesita shell; se citan los argumentos a mano.
const cita = a => WIN && /[\s&()^%!"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a;
const correr = (args, op) => spawn(WIN ? cita(CODEX) : CODEX, args.map(cita), { ...op, shell: WIN, windowsHide: true });

export function revisarCodex() {
  const v = spawnSync(WIN ? cita(CODEX) : CODEX, ['--version'], { shell: WIN, encoding: 'utf8', windowsHide: true });
  const version = v.stdout?.match(/(\d+)\.(\d+)\.(\d+)/);
  if (v.error || !version) return { listo: false, motivo: 'No encuentro el CLI de Codex. Instálalo con: npm install -g @openai/codex@latest' };
  const [, a, b] = version.map(Number);
  if (a === 0 && b < 177) return { listo: false, motivo: `Tu Codex es ${version[0]} y Astra pide 0.177 o más nuevo. Actualiza con: npm install -g @openai/codex@latest` };
  const s = spawnSync(WIN ? cita(CODEX) : CODEX, ['login', 'status'], { shell: WIN, encoding: 'utf8', windowsHide: true });
  if (s.status !== 0 && !process.env.PARED_SIN_LOGIN) return { listo: false, version: version[0], motivo: 'Codex no tiene sesión. Corre: codex login' };
  return { listo: true, version: version[0], modelo: MODELO };
}

export class Astra {
  constructor({ taller, puerto, emitir }) { Object.assign(this, { taller, puerto, emitir, hilo: null, proceso: null }); }

  // El taller es la única carpeta que Astra conoce: skills, instrucciones y esta configuración.
  #configurar(modo) {
    mkdirSync(join(this.taller, '.codex'), { recursive: true });
    const hf = HIGGSFIELD[modo] ?? null;
    writeFileSync(join(this.taller, '.codex', 'config.toml'), `# La app reescribe este archivo en cada pedido.
[mcp_servers.pared]
url = "http://127.0.0.1:${this.puerto}/mcp"
default_tools_approval_mode = "approve"
tool_timeout_sec = 240
required = true

[mcp_servers.higgsfield]
url = "https://mcp.higgsfield.ai/mcp"
enabled = ${!!hf}
default_tools_approval_mode = "approve"
tool_timeout_sec = 240
${hf ? `enabled_tools = ${JSON.stringify(hf)}\n` : ''}`);
  }

  get ocupada() { return !!this.proceso; }

  pedir({ texto, imagenes, modo, esfuerzo }) {
    if (this.proceso) throw new Error('Astra todavía está trabajando');
    this.#configurar(modo);
    const seguir = this.hilo;
    // -i va primero y otro flag lo cierra: acepta varios archivos y se comería el "-" del prompt.
    const args = ['exec', ...(seguir ? ['resume', seguir] : []), ...imagenes.flatMap(i => ['-i', i]),
      '--json', '--skip-git-repo-check', '--trust', '-m', MODELO, '--effort', esfuerzo || 'high',
      ...(seguir ? [] : ['-s', 'read-only']), '-'];
    const p = this.proceso = correr(args, { cwd: this.taller, stdio: ['pipe', 'pipe', 'pipe'] });
    let cola = '', fallo = null, termino = false;
    p.stdin.on('error', () => { }); p.stdin.end(texto);
    p.stderr.on('data', d => { cola = (cola + d).slice(-3000); });
    createInterface({ input: p.stdout }).on('line', l => {
      let e; try { e = JSON.parse(l); } catch { return; }
      if (e.type === 'thread.started') this.hilo = e.thread_id;
      else if (e.type === 'turn.completed') { termino = true; this.emitir({ tipo: 'uso', uso: e.usage }); }
      else if (e.type === 'turn.failed') fallo = e.error?.message || 'Astra no pudo terminar';
      else if (e.type === 'error') fallo = e.message;
      else if (e.item) this.#item(e.type, e.item);
    });
    const fin = (codigo, err) => {
      if (this.proceso !== p) return;
      this.proceso = null;
      const cortado = p.cortado;
      const error = cortado ? null : err ? err.message : (codigo !== 0 || !termino) ? (fallo || cola.trim().split('\n').slice(-4).join('\n') || `Codex salió con código ${codigo}`) : null;
      if (error && seguir && /no (saved )?session|not found|no rollout/i.test(error)) this.hilo = null;
      this.emitir({ tipo: 'fin', error, cortado: !!cortado });
    };
    p.on('error', e => fin(-1, e)); p.on('close', c => fin(c));
    this.emitir({ tipo: 'inicio', modelo: MODELO, continua: !!seguir });
  }

  #item(evento, it) {
    if (it.type === 'agent_message' && evento === 'item.completed') this.emitir({ tipo: 'dice', texto: it.text });
    else if (it.type === 'reasoning' && evento === 'item.completed') this.emitir({ tipo: 'piensa', texto: it.text || it.summary || '' });
    else if (it.type === 'mcp_tool_call') this.emitir({ tipo: 'herramienta', id: it.id, servidor: it.server, nombre: it.tool, estado: evento === 'item.started' ? 'corre' : it.status === 'failed' || it.error ? 'falla' : 'lista', error: it.error?.message });
    else if (it.type === 'command_execution' && evento === 'item.completed') this.emitir({ tipo: 'herramienta', id: it.id, servidor: 'taller', nombre: 'leer', estado: 'lista' });
    else if (it.type === 'error') this.emitir({ tipo: 'aviso', texto: it.message });
  }

  parar() {
    const p = this.proceso; if (!p) return;
    p.cortado = true;
    if (WIN) spawnSync('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }); else p.kill('SIGTERM');
  }
  olvidar() { this.hilo = null; }
}
