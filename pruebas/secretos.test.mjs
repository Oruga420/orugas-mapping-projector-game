// Falla si alguien está por subir una llave, una ruta personal o las fotos de su casa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const REGLAS = {
  'OpenAI o Anthropic': /\bsk-(?:proj-|ant-|svcacct-)?[A-Za-z0-9_-]{20,}/, GitHub: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/, Google: /\bAIza[A-Za-z0-9_-]{30,}/, AWS: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  Replicate: /\br8_[A-Za-z0-9]{30,}/, 'Hugging Face': /\bhf_[A-Za-z0-9]{30,}/, Slack: /\bxox[abprs]-[A-Za-z0-9-]{10,}/, Vercel: /\bvc[pkia]_[A-Za-z0-9]{20,}/, ElevenLabs: /\bsk_[a-f0-9]{40,}/, 'llave privada': /-----BEGIN [A-Z ]*PRIVATE KEY-----/, JWT: /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\./,
  'valor asignado': /(?:api[_-]?key|secret|password|passwd|access[_-]?token)["']?\s*[:=]\s*["'][A-Za-z0-9+/_-]{16,}["']/i, 'ruta personal': /(?:\/Users\/|\/home\/|C:\\Users\\)[A-Za-z0-9._-]+/
};
const archivos = () => execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean);

test('no hay llaves ni rutas personales', t => {
  let l; try { l = archivos(); } catch { return t.skip('sin git'); }
  const mal = [];
  for (const f of l) { if (f === 'pruebas/secretos.test.mjs') continue; let s; try { s = readFileSync(f, 'latin1').replace(/base64,[A-Za-z0-9+/=]{200,}/g, ''); } catch { continue; } for (const [n, r] of Object.entries(REGLAS)) if (r.test(s)) mal.push(`${f}: ${n}`); }
  assert.deepEqual(mal, []);
});

test('no se suben fotos, sesiones ni credenciales', t => {
  let l; try { l = archivos(); } catch { return t.skip('sin git'); }
  assert.deepEqual(l.filter(f => /^datos\/|^taller\/\.codex\/|(^|\/)\.env|\.(pem|key|p12|pfx)$|(^|\/)auth\.json$/.test(f)), []);
});
