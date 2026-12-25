---
name: pintar-con-codigo
description: Escribir shaders GLSL para pintar zonas de la pared (espirales, fuego, agua, luz sobre relieve, contornos, patrones, texto en movimiento con imagen). Usar para casi todo efecto visual que no necesite ser jugable. Es la primera opción antes de generar imagen o video.
---

# Pintar con código

Contrato: GLSL ES 3.00, sin `#version` ni `main`. Es el mismo formato de Mapshroom, así que los shaders simples sirven en los dos.

```glsl
// NAME: Nombre corto
uniform float velocidad; // @min 0 @max 4 @default 1
uniform vec3 color; // @default 1.0,0.4,0.1
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution) {
  return vec4(color * (.5 + .5 * sin(uv.y * 20. - time * velocidad)), 1.);
}
```

- `uv`: 0 a 1 dentro de la zona, (0,0) abajo a la izquierda, ya con la perspectiva corregida.
- `resolution`: medida de la zona en pixeles de la foto. Úsala para no estirar formas.
- `tex`: la imagen o video, si pasas `archivo` junto con el shader.
- Declara de 3 a 6 `uniform` con `@min @max @default`: salen como deslizadores para el usuario.

## Extras de esta app

| Nombre | Qué es |
|---|---|
| `pared` | posición en la pared completa, 0 a 1, y hacia arriba. Une un dibujo entre varias zonas |
| `u_centro` | centro de la zona en ese mismo espacio. Úsalo para que cada zona sea **un solo pixel** |
| `u_indice`, `u_total` | número de zona y total. Desfasa animaciones |
| `u_z`, `profundidad(pared)`, `relieve(pared, f)` | profundidad. Ver `$medir-profundidad` |
| `u_raton` | puntero del usuario sobre la pared |
| `azar(v)`, `ruido(v)`, `tono(h)` | azar, ruido suave y arcoíris |

## Criterio

- Parte de un `ejemplo` (`espiral`, `relieve`, `lluvia`, `contorno`) si se parece a lo pedido.
- El proyector suma luz y no puede pintar negro. Colores saturados y claros, fondo negro, mucho contraste.
- Sobre objetos de colores, un tono parecido al del objeto se ve más intenso.
- Detalles menores a 4 px se pierden. Formas grandes, movimiento lento a medio. Nada de destellos de pantalla completa más rápidos que 3 por segundo.
- Si no compila, el error trae la línea de tu código: corrige y reintenta.
