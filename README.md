# Pared Viva

![Librero con cada libro iluminado como un pixel](imagenes/portada.jpg)

> **Esta es la versión para uso personal y de entretenimiento.** Úsala en tu casa, con tus amigos, para jugar y aprender. No se permite el uso comercial: para eso hace falta otra licencia. Ver [Licencia](#licencia).

Projection mapping con un agente. Volteas la laptop hacia la pared, escribes lo que quieres ver, y Astra (`gpt-6.3-astra` con Codex) mira por la cámara, traza cada zona con un cursor a la vista y le pone luz: shaders, imágenes, video o un juego de 8 bits donde cada libro es un pixel.

## Arranca

Necesitas Node 20, Chrome y Codex 0.177 o más nuevo con sesión iniciada. No hay dependencias que instalar.

```bash
git clone https://github.com/Oruga420/orugas-mapping-projector-game
cd orugas-mapping-projector-game
npm run preparar   # una sola vez: revisa Codex y conecta Higgsfield si quieres
npm run remoto     # laptop y cel; usa "npm start" para solo la laptop
```

La guía completa, con cómo acomodar el proyector y qué hacer si algo falla, está en [`guia.html`](guia.html). Ábrela en el navegador.

## Dónde está cada cosa

| Carpeta | Qué hay |
|---|---|
| `publico/` | La app: cámara, cursor, zonas, motor WebGL, salida al proyector, control desde el cel |
| `publico/ejemplos/` | Shaders y el juego de invasores |
| `servidor.mjs`, `lib/` | Servidor local, herramientas MCP y Codex sin interfaz |
| `taller/` | Lo único que ve Astra: sus instrucciones y cinco skills |
| `pruebas/` | `npm test`: geometría, escaneo del proyector, imán a bordes y profundidad |

## Estado

El circuito completo se probó con el CLI real de Codex, un modelo simulado y una cámara falsa. Falta probarlo con Astra, Higgsfield y un proyector de verdad. La profundidad usa Depth Anything V2, que se descarga la primera vez.

Con "Solo código" no gasta créditos de Higgsfield. Si eliges imágenes o video, Astra los gasta sin preguntar en cada uno.

La idea nació viendo [Mapshroom](https://mapshroom.dev), de Mirco Aurelio. Los shaders siguen su mismo formato; el código de este proyecto es propio.

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE.md).

| Qué quieres hacer | ¿Puedes? |
|---|---|
| Usarlo en tu casa, en una fiesta o para aprender | Sí |
| Cambiarlo y compartir tu versión sin cobrar | Sí, con esta misma licencia y el aviso de autoría |
| Venderlo, cobrar por instalarlo, o usarlo en eventos, negocios o productos comerciales | No. Pide una licencia comercial a [Oruga420](https://github.com/Oruga420) |

## Avisos

- **Sin garantía.** Se entrega tal cual. Quien lo usa asume los riesgos, como dice la sección "No Liability" de la licencia.
- **Proyecto independiente.** No está afiliado ni respaldado por OpenAI, Higgsfield, Mapshroom, Google ni otros servicios que menciona. Sus nombres y marcas son de sus dueños.
- **Tus cuentas, tus costos.** El proyecto no incluye llaves ni cuentas. Cada quien usa las suyas, paga sus créditos y cumple los términos de cada servicio.
- **Cámara y privacidad.** La foto de la pared se manda a OpenAI, y a Higgsfield si generas a partir de ella. No captures a otras personas sin su permiso. Tus fotos y sesiones se quedan en `datos/`, que no se sube al repo.
- **Luces.** Los patrones y destellos pueden afectar a personas con epilepsia fotosensible. No apuntes el proyector a los ojos, a la calle, a vehículos ni a aeronaves.
- **Lo que proyectas es tu responsabilidad.** Usa imágenes que tengas derecho a usar y superficies donde tengas permiso.
- **Contribuciones.** Si mandas un cambio, confirmas que es tuyo y aceptas que Oruga420 lo use en este proyecto con cualquier licencia, incluida una comercial.

## Seguridad

Nunca subas llaves, contraseñas ni archivos `.env`. `npm test` incluye una revisión que falla si encuentra una llave en el proyecto. Con `npm run remoto`, la dirección para el cel lleva una clave nueva en cada arranque: compártela solo con quien quieras que controle tu pared.
