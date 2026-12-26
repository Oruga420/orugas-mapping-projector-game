# Pared Viva

![Librero con cada libro iluminado como un pixel](imagenes/portada.jpg)

> **Esta es la versión para uso personal y de entretenimiento.** Úsala en tu casa, con tus amigos, para jugar y aprender. Sin uso comercial. Lo que cada quien haga con este código es su responsabilidad, no de Oruga420. Ver [Deslinde](#deslinde).

Projection mapping con un agente. Volteas la laptop hacia la pared, escribes lo que quieres ver, y Astra (`gpt-6.3-astra` con Codex) mira por la cámara, traza cada zona con un cursor a la vista y le pone luz: shaders, imágenes, video o un juego de 8 bits donde cada libro es un pixel.

## Arranca

Necesitas Node 20, Chrome y Codex 0.177 o más nuevo con sesión iniciada. No hay dependencias que instalar.

```bash
git clone https://github.com/Oruga420/orugas-mapping-projector-game
cd orugas-mapping-projector-game
npm run preparar   # una sola vez: revisa Codex y conecta Higgsfield si quieres
npm run remoto     # laptop y cel; usa "npm start" para solo la laptop
```

En Windows también puedes dar doble clic en `Iniciar Pared Viva.bat`. Si tu proyector es inalámbrico, conéctalo antes con Windows+K y elige Extender con Windows+P. Al abrir la salida, la app la manda a esa pantalla, mide cuánto se retrasa la señal y calza la pared sola. Si la señal se traba, repite la lectura más despacio.

La guía completa, con cómo acomodar el proyector y qué hacer si algo falla, está en [`guia.html`](guia.html). Ábrela en el navegador.

## Solo con el cel, en la web

La carpeta también se publica en Vercel y entonces no hace falta laptop. El cel transmite su pantalla al proyector (Smart View, transmitir pantalla o un cable USB-C a HDMI) y con la cámara de atrás ve dónde cae la luz. Tocas **Proyectar en la pared**, lo dejas quieto unos 25 segundos y se calza solo.

- **Sin inteligencia artificial y sin costo:** Romper, Abrir, Arcade, Espiral, Lluvia y Contornos, sobre una cuadrícula o las zonas que dibujes. La foto se queda en tu cel.
- **Con Astra:** usa la [API de OpenAI](https://platform.openai.com), que se paga aparte de ChatGPT. Al terminar cada pedido dice cuánto costó y se detiene en 1.50 USD.
- **Si mueves el cel:** Ajustar otra vez regresa cada zona a su lugar.

[**Publicar mi copia en Vercel**](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FOruga420%2Forugas-mapping-projector-game%2Ftree%2Fweb-cel&project-name=pared-viva&repository-name=pared-viva&env=OPENAI_API_KEY,PARED_CLAVE&envDescription=OPENAI_API_KEY%20es%20tu%20llave%20de%20OpenAI.%20PARED_CLAVE%20es%20una%20palabra%20larga%20que%20inventas%20para%20usar%20Astra%20desde%20el%20cel.). Te pide estas dos variables ahí mismo. Nunca las pongas en el código:

| Variable | Qué es |
|---|---|
| `OPENAI_API_KEY` | Tu llave de OpenAI. Solo la usa el servidor; no llega al navegador. |
| `PARED_CLAVE` | Una palabra larga que inventas tú. La página la pide una vez, para que nadie más gaste tu saldo. |

Sin esas variables la página funciona igual, con Astra apagada. Conviene ponerle un límite mensual de gasto a la llave en OpenAI. Si cambias algo en `taller/`, corre `node instrucciones-web.mjs` para que la web use lo mismo. La guía está en [`publico/guia-cel.html`](publico/guia-cel.html).

## Con las manos

La pared puede reaccionar cuando pasas la mano: con **Romper con la mano** cada zona estalla y se vuelve a armar, y con **Abrir con la mano** cada una es una puertita. También puedes pedirle a Astra tu propia idea.

No usa modelos ni descargas. La app aprende cómo se ve la pared con cada color del proyector y compara eso con lo que ve la cámara: lo que no coincide es tu mano o tu sombra. La imagen de la cámara no sale de tu laptop para esto. Funciona mejor con una lamparita prendida y sin mover la laptop.

## Dónde está cada cosa

| Carpeta | Qué hay |
|---|---|
| `publico/` | La app: cámara, cursor, zonas, motor WebGL, salida al proyector, control desde el cel |
| `publico/ejemplos/` | Shaders, el juego de invasores y las escenas que se tocan: romper y abrir |
| `servidor.mjs`, `lib/` | Servidor local, herramientas MCP y Codex sin interfaz |
| `api/`, `vercel.json` | Versión web: pasa cada paso de Astra a la API de OpenAI |
| `taller/` | Lo único que ve Astra: sus instrucciones y seis skills |
| `pruebas/` | `npm test`: geometría, escaneo del proyector, imán a bordes, profundidad, juego y manos |

## Estado

El circuito completo se probó con el CLI real de Codex, un modelo simulado y una cámara falsa. Las manos se probaron con una simulación de luz, ruido, exposición automática y retraso, no con una mano real. La versión web se probó con un cel simulado: cámara, retraso, cambio de lugar, toques y un modelo falso. Falta probar todo con Astra, Higgsfield, un cel y un proyector de verdad. La profundidad usa Depth Anything V2, que se descarga la primera vez.

Con "Solo código" no gasta créditos de Higgsfield. Si eliges imágenes o video, Astra los gasta sin preguntar en cada uno.

La idea nació viendo [Mapshroom](https://mapshroom.dev), de Mirco Aurelio. Los shaders siguen su mismo formato; el código de este proyecto es propio.

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE.md): puedes usarlo, cambiarlo y compartirlo sin fines comerciales, conservando la licencia y sus avisos.

## Deslinde

Este código se comparte tal cual, gratis, para uso personal y de entretenimiento. **Quien lo use, lo cambie o lo comparta lo hace por su cuenta y riesgo.** En la medida en que la ley lo permita, Oruga420:

- No da garantías, soporte ni mantenimiento.
- No responde por daños, pérdidas, gastos, créditos consumidos ni problemas legales que resulten de usarlo.
- No participa en lo que otras personas hagan con él, no lo revisa y no lo respalda. Eso incluye versiones modificadas, eventos, instalaciones y lo que se proyecte.

Cada persona que lo usa es responsable de:

- **Sus cuentas y costos.** El proyecto no trae llaves ni cuentas. Usas las tuyas y cumples los términos de cada servicio.
- **La cámara.** La foto de la pared se manda a OpenAI, y a Higgsfield si generas a partir de ella. Pide permiso antes de captar a otras personas.
- **Lo que proyecta y dónde.** Usa imágenes que tengas derecho a usar y superficies donde tengas permiso.
- **La seguridad.** Los destellos pueden afectar a personas con epilepsia fotosensible. No apuntes el proyector a los ojos, a la calle, a vehículos ni a aeronaves.

Es un proyecto independiente. No está afiliado ni respaldado por OpenAI, Higgsfield, Mapshroom ni otros servicios que menciona; sus marcas son de sus dueños.

> **English:** Provided "as is", for personal and entertainment use, without warranty of any kind. To the extent permitted by law, Oruga420 is not liable for any use, modification or distribution of this code by others, and does not endorse it. You use it at your own risk and are responsible for your accounts, costs, content, privacy and safety.

## Seguridad

Nunca subas llaves, contraseñas ni archivos `.env`. `npm test` incluye una revisión que falla si encuentra una llave en el proyecto. En la versión web, las llaves viven en las variables de Vercel. Con `npm run remoto`, la dirección para el cel lleva una clave nueva en cada arranque: compártela solo con quien quieras que controle tu pared.
