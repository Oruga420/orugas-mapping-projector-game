// Le dice a la página que está en la web, qué le falta a Astra y si tu clave es la buena.
import { conClave, falta, manda, MODELO } from '../lib/acceso.mjs';
export default function estado(req, res) { manda(res, 200, { web: true, listo: !falta().length && conClave(req), falta: falta(), modelo: MODELO }); }
