---
name: tocar-con-las-manos
description: Hacer que la pared reaccione cuando alguien pasa la mano enfrente (romper, abrir, borrar, encender, empujar, revelar, instrumentos, botones en la pared). Usar cuando el usuario hable de tocar, manos, interactivo, sensor, o de algo que se rompa o se abra al acercarse.
---

# Escenas que se tocan

La cámara compara lo que ve contra lo que se está proyectando. Donde no coincide, hay una mano, un brazo o su sombra. Se prende solo cuando el código de `poner_escena` usa `p.manos` o `p.toque`. No hay que activar nada.

| `p.` | Qué es |
|---|---|
| `toque(zona)` | de 0 a 1, cuánto de esa zona está tapado. Usa `> .2` como "la tocaron" |
| `manos` | `[{x, y, r, vx, vy}]` en pixeles de la foto. `vx` y `vy` en pixeles por segundo. Puede venir vacío o traer varias |

El mouse, el dedo en la pantalla y el dedo en el cel también llegan como manos, así que todo se puede probar sin proyector.

## Ya hechas

- `ejemplo: "romper"`: cada zona es un vidrio que estalla, los pedazos caen y se vuelve a armar.
- `ejemplo: "abrir"`: cada zona es una puertita con alguien adentro que sigue la mano con los ojos.

Si piden eso tal cual, úsalas. Para una variante, escribe la escena completa con la misma idea.

## Criterio

- **La luz es el sensor.** La mano solo se nota donde hay luz encendida o el cuarto no está negro. Deja cada zona tocable con brillo de al menos 40 %. Una zona apagada casi no siente.
- Responde en el mismo cuadro en que `toque` pasa de .2: un destello, un cambio de color. Luego viene lo lento.
- Todo regresa solo después de unos segundos. Nadie va a presionar reiniciar en una pared.
- Si la mano sigue ahí cuando toca volver, espera a que se quite.
- Evita parpadeos de más de 3 por segundo en zonas grandes, por la gente con epilepsia.
- Prefiere zonas del tamaño de una mano o más. En zonas muy chicas, haz que reaccionen también las vecinas usando `p.manos`.
- Si nadie toca en unos 5 segundos, invita: una ola suave de brillo que recorra las zonas.
- Usa `hud` para decir qué hacer, y al terminar dile al usuario que deje una lamparita prendida y no mueva la cámara.

```js
function cuadro(ctx, p) {
  const m = p.m; m.k ??= {};
  for (const z of p.zonas) {
    const k = m.k[z.id] = Math.max(p.toque(z) > .2 ? 1 : 0, (m.k[z.id] || 0) - p.dt / 2);   // se prende al tocar, baja en 2 s
    p.pintar(z, `hsl(${210 - 180 * k} 90% ${48 + 30 * k}%)`);
  }
  p.hud('Pasa la mano por la pared');
}
```
