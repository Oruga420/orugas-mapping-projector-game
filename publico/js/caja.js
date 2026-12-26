// Guarda la sesión en el propio cel o navegador (IndexedDB). En la versión web nada de esto sube al servidor.
let base; const abre = () => base ??= new Promise((ok, no) => { const r = indexedDB.open('pared-viva', 1); r.onupgradeneeded = () => r.result.createObjectStore('caja'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const con = async (modo, f) => { const d = await abre(); return new Promise((ok, no) => { const r = f(d.transaction('caja', modo).objectStore('caja')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
export const traer = k => con('readonly', c => c.get(k)).catch(() => undefined);
export const llevar = (k, v) => con('readwrite', c => c.put(v, k)).catch(() => undefined);
