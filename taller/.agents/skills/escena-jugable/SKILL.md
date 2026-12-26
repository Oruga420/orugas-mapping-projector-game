---
name: escena-jugable
description: Crear juegos y escenas interactivas en JavaScript que usan las zonas de la pared como pixeles o como escenario (invasores, serpiente, pong, ritmo, arcade de 8 bits). Usar cuando el usuario quiera jugar, controlar algo, o cuando las zonas deban reaccionar entre sí.
---

# Escenas y juegos

`poner_escena` recibe código que define `function cuadro(ctx, p)`. Se llama en cada cuadro y dibuja encima de todas las zonas. Fuera de las zonas no se ve nada.

| `p.` | Qué es |
|---|---|
| `t`, `dt` | segundos desde el inicio y desde el cuadro anterior |
| `w`, `h` | tamaño del lienzo, igual a la foto |
| `m` | objeto tuyo que se conserva entre cuadros. Guarda ahí todo el estado |
| `zonas` | `{id, etiqueta, grupo, puntos, cx, cy, caja:[x,y,ancho,alto], z}` |
| `filas` | las zonas acomodadas por repisa: arriba a abajo, izquierda a derecha |
| `teclas` | `{izq, der, arr, aba, a, b}` en true mientras se presionan. También llegan del cel |
| `raton` | `{x, y, abajo}` en pixeles de la foto |
| `manos`, `toque(zona)` | manos frente a la pared. Ver `$tocar-con-las-manos` |
| `pintar(zona, color, alfa)` | llena una zona completa: así cada libro es un pixel |
| `hud(texto)` | una línea en la app y en el cel, no en la pared |

`ctx` es un canvas 2D normal para dibujar libre sobre la pared.

## Criterio

- El ejemplo `invasion` es un juego completo con espiral de espera, niveles y vidas. Parte de ahí para cualquier arcade.
- Con zonas irregulares, guarda las posiciones en pixeles continuos y al pintar busca la zona más cercana de esa fila.
- Fondo tenue y figuras brillantes. Nave, tiros y enemigos con colores muy distintos.
- Siempre: pantalla de espera, qué botón inicia, forma de perder y forma de reiniciar.
- Sin red, sin imágenes externas y sin bucles infinitos: el código corre aislado y se corta si tarda más de 2 segundos.
