---
name: medir-profundidad
description: Medir qué tan cerca o lejos está cada parte de la pared con Depth Anything V2 y usarlo para separar planos, revisar zonas y crear luz que sigue el relieve. Usar cuando haya objetos con volumen, repisas, plantas, esculturas, o cuando el usuario pida profundidad, relieve, 3D o distancias.
---

# Medir y usar profundidad

`medir_profundidad` corre el modelo en la laptop, sobre la misma foto. `z` va de 0 (lo más lejano de la foto) a 1 (lo más cercano). Es relativo a esa foto.

## Para separar zonas

1. Llama sin puntos: devuelve `planos` (cada uno con su rango de z y qué parte de la foto ocupa) y el z de cada zona trazada.
2. Un objeto que sobresale va en su propia zona, aunque tenga el color del fondo.
3. `salto` arriba de 0.18 dentro de una zona significa que cruza dos planos. Acércate y pártela.
4. Usa puntos cuando dudes entre dos objetos vecinos: mide uno en cada lado del borde.

## Para pintar

- En GLSL tienes `profundidad(pared)` (0 lejos, 1 cerca) y `relieve(pared, fuerza)`, que da la normal de la superficie. El ejemplo `relieve` ya usa ambas.
- `u_z` es la profundidad media de la zona: sirve para que una ola llegue primero a lo que está más cerca.
- Las orillas del mapa son suaves. No lo uses para recortar: para eso están las zonas.

## Distancias

- `cm` solo aparece si el usuario eligió el modelo en centímetros. Es una estimación de una sola foto: repórtala como "aproximado" y nunca como medida exacta.
- El mapa no sabe dónde pega el proyector. Eso lo resuelve el calce de la app, no la profundidad.
