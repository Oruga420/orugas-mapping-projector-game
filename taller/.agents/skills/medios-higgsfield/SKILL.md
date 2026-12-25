---
name: medios-higgsfield
description: Generar imágenes o videos con Higgsfield adaptados a la forma real de una zona y ponerlos en la pared. Usar solo si el estado dice que Higgsfield está encendido y el código no puede dar el resultado (ilustración, personaje, textura realista, escena).
---

# Imágenes y video con Higgsfield

Gasta créditos del usuario. Orden: código, luego imagen, luego video.

## Imagen que calza en la zona

1. `exportar_zona` (id o grupo): da `archivo`, medidas y `proporcion`.
2. Si la imagen debe seguir lo que hay (completar un cuadro, vestir un mueble), sube la referencia: `media_upload` con el nombre del archivo, `subir_medio` con la `upload_url`, y `media_confirm` con `type: "image"`.
3. `generate_image` con `params`: `model: "auto"`, `prompt`, `use_case`, `aspect_ratio` lo más cercano a `proporcion`, `count: 1`, y `medias: [{value: media_id, role: "image"}]` si subiste referencia. Revisa las proporciones que acepta con `models_explore` (`action: "get"`, `model_id: "auto"`, `type: "image"`).
4. `jobs_wait` hasta que termine. Vuelve a llamarla si `all_terminal` es false.
5. `traer_medio` con la URL del resultado y luego `pintar_zonas` con `tipo: "imagen"` y ese `archivo`.

Para repartir una sola imagen entre muchas zonas (un mural sobre los libros), exporta el grupo completo y usa `alcance: "continuo"`.

## Video

Solo si el estado dice que está encendido para video.

- Primero intenta animar la imagen con un shader que use `tex`: desplazar, ondular, brillar. Casi siempre alcanza.
- Si hace falta video: consulta `estimate_video_cost`, usa la imagen aprobada como inicio, `resolution: "480p"`, la duración más corta que acepte el modelo y movimiento que regrese al inicio para que el bucle no brinque.
- Un solo video por pedido, salvo que el usuario pida más.

## Prompts que funcionan proyectados

- "fondo negro puro", colores saturados, contraste alto, formas grandes, sin texto pequeño ni marcos.
- Describe la forma: "composición muy vertical para una tira de 1 a 7".
- Máximo 4 imágenes por pedido. Si una generación queda en duda, consulta su trabajo con `jobs_wait` y no la repitas.
- Nada de personajes, logos ni obras de otros, ni caras de personas reales.
- Si falla por créditos o sesión, termina con código y dilo en una frase.
