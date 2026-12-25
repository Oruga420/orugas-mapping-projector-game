---
name: ver-pared
description: Ver la pared por la cámara y trazar zonas exactas sobre objetos reales (lomos de libro, cajones, cuadros, ventanas, macetas). Usar al empezar cualquier pedido de mapping, cuando falten zonas, o cuando el usuario diga que una zona quedó mal.
---

# Ver la pared y trazar zonas

Las coordenadas son pixeles de la foto completa, `[x, y]`, con y hacia abajo. La capa `regla` las trae escritas.

## Pasos

1. Haz un inventario antes de trazar: qué superficies hay, cuántas, y cuáles pidió el usuario. Cuenta de verdad (por ejemplo, libros por repisa).
2. Si los objetos miden menos de unos 60 px de ancho, acércate por partes: `mirar_pared` con `capas:["regla"]` y `recorte`. Un recorte por repisa funciona bien. Las coordenadas siguen siendo de la foto completa.
3. Traza por lotes con `trazar_zonas`, agrupando lo que se va a pintar junto.
4. Revisa con `mirar_pared` y `capas:["zonas"]`. Busca zonas que junten dos objetos, que se salgan al fondo o que falten.
5. Corrige volviendo a trazar con el mismo `id`.

## Cómo trazar bien

- Objeto rectangular: 4 puntos, en orden arriba izquierda, arriba derecha, abajo derecha, abajo izquierda. Sigue la perspectiva, no hagas cajas rectas.
- Objeto irregular: 6 a 16 puntos por la silueta visible.
- `imantar` pega cada lado al borde más fuerte a unos 8 px. Apágalo si el borde es suave, transparente o está junto a otro borde más contrastado.
- Deja fuera sombras, manijas y lo que tape al objeto.
- Un libro es una zona. No partas un lomo por sus letras ni juntes dos lomos del mismo color.
- Si la respuesta trae `cruza_planos`, la zona abarca dos profundidades: pártela.

## Nombres

- `id`: minúsculas con guiones, estable y ordenado: `libro-r2-07` (repisa 2, libro 7).
- `grupo`: lo que se pinta junto: `repisa-2`, `libros`, `cuadros`. Para juegos conviene un solo grupo por tipo de objeto.
- `etiqueta`: corta y clara para el usuario: "Libro rojo".
