// Las herramientas que Astra ve por MCP. Casi todas se ejecutan en la página abierta (cámara, cursor, GPU).
const punto = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: '[x, y] en pixeles de la foto' };
const puntos = { type: 'array', items: punto, minItems: 3, maxItems: 40 };
const ids = { type: 'array', items: { type: 'string' }, description: 'ids de zonas' };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

export const HERRAMIENTAS = [
  {
    name: 'mirar_pared', lee: true,
    description: 'Mira la pared por la cámara. Devuelve las capas pedidas como imágenes: foto (limpia), regla (foto con coordenadas en pixeles), profundidad (claro = cerca), zonas (foto con las zonas ya trazadas). Usa recorte para acercarte: la regla del recorte sigue marcando coordenadas de la foto completa. nueva=true toma otra foto de la cámara.',
    inputSchema: obj({
      capas: { type: 'array', items: { type: 'string', enum: ['foto', 'regla', 'profundidad', 'zonas'] }, minItems: 1 },
      recorte: obj({ x: { type: 'number' }, y: { type: 'number' }, ancho: { type: 'number' }, alto: { type: 'number' } }, ['x', 'y', 'ancho', 'alto']),
      nueva: { type: 'boolean' }
    }, ['capas'])
  },
  {
    name: 'medir_profundidad', lee: true,
    description: 'Mide profundidad con Depth Anything V2. Sin puntos: devuelve los planos de la escena y la profundidad de cada zona. Con puntos: el valor en cada uno. z va de 0 (lejos) a 1 (cerca); cm solo aparece con el modelo en centímetros y es una estimación.',
    inputSchema: obj({ puntos: { type: 'array', items: punto, maxItems: 60 } })
  },
  {
    name: 'trazar_zonas',
    description: 'Traza zonas con el cursor, a la vista del usuario. Cada zona es un polígono sobre una superficie física. Con imantar (por defecto) cada lado se pega al borde visible más cercano. Devuelve los puntos finales y avisa si una zona cruza dos profundidades. Un id que ya existe se vuelve a trazar.',
    inputSchema: obj({
      zonas: {
        type: 'array', minItems: 1, maxItems: 80,
        items: obj({ id: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' }, etiqueta: { type: 'string', maxLength: 40 }, grupo: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' }, puntos }, ['id', 'etiqueta', 'grupo', 'puntos'])
      },
      imantar: { type: 'boolean' }
    }, ['zonas'])
  },
  { name: 'leer_zonas', lee: true, description: 'Lista las zonas con id, etiqueta, grupo, puntos, medidas, profundidad y contenido actual. Incluye los ajustes que el usuario hizo a mano.', inputSchema: obj({ grupo: { type: 'string' } }) },
  { name: 'borrar_zonas', description: 'Borra zonas por ids, por grupo, o todas.', inputSchema: obj({ ids, grupo: { type: 'string' }, todas: { type: 'boolean' } }) },
  {
    name: 'pintar_zonas',
    description: 'Pone contenido en zonas (por ids o por grupo). tipo glsl: shader con vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution), en codigo o en ejemplo. tipo imagen o video: archivo devuelto por traer_medio o adjuntado por el usuario. tipo color: color #rrggbb. tipo apagar: negro. alcance continuo reparte una sola imagen sobre todo el grupo. Si un shader no compila devuelve el error con la línea.',
    inputSchema: obj({
      ids, grupo: { type: 'string' },
      tipo: { type: 'string', enum: ['glsl', 'imagen', 'video', 'color', 'apagar'] },
      codigo: { type: 'string', maxLength: 90000 }, ejemplo: { type: 'string', enum: ['espiral', 'relieve', 'lluvia', 'contorno'] },
      archivo: { type: 'string' }, color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
      ajuste: { type: 'string', enum: ['cubrir', 'contener', 'estirar'] }, alcance: { type: 'string', enum: ['por_zona', 'continuo'] },
      controles: { type: 'object', description: 'valores para los uniform con @min @max @default', additionalProperties: true }
    }, ['tipo'])
  },
  {
    name: 'poner_escena',
    description: 'Pone una escena o juego en JavaScript que corre por encima de todas las zonas y conoce cada una. El código define function cuadro(ctx, p). Si usa p.manos o p.toque(zona), la pared reacciona a las manos. Usa ejemplo para partir de uno que ya funciona. quitar=true la apaga.',
    inputSchema: obj({ nombre: { type: 'string', maxLength: 40 }, grupo: { type: 'string', description: 'limita la escena a un grupo de zonas' }, codigo: { type: 'string', maxLength: 90000 }, ejemplo: { type: 'string', enum: ['invasion', 'romper', 'abrir'] }, quitar: { type: 'boolean' } })
  },
  { name: 'ver_resultado', lee: true, description: 'Captura cómo se ve ahora: la pared con la luz encima y, aparte, el cuadro exacto que sale al proyector. Úsala siempre antes de terminar.', inputSchema: obj({ esperar_s: { type: 'number', minimum: 0, maximum: 8 } }) },
  { name: 'exportar_zona', description: 'Guarda en disco el recorte de la foto que ocupa una zona o un grupo, ya enderezado, para usarlo como referencia en Higgsfield. Devuelve archivo, medidas y proporción.', inputSchema: obj({ id: { type: 'string' }, grupo: { type: 'string' } }) },
  { name: 'subir_medio', servidor: true, description: 'Sube un archivo de esta app (de exportar_zona o adjunto) a la upload_url que dio media_upload de Higgsfield. Después llama media_confirm.', inputSchema: obj({ archivo: { type: 'string' }, upload_url: { type: 'string' }, content_type: { type: 'string' } }, ['archivo', 'upload_url']) },
  { name: 'traer_medio', servidor: true, description: 'Descarga una imagen o video terminado (la URL de resultado de Higgsfield) y devuelve el archivo para pintar_zonas.', inputSchema: obj({ url: { type: 'string' }, nombre: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' } }, ['url', 'nombre']) }
];

// Lo que Astra puede llamar de Higgsfield según lo que el usuario eligió en la app.
const HF_BASE = ['models_explore', 'balance', 'jobs_wait', 'job_display', 'show_generation_by_ids', 'media_upload', 'media_confirm', 'media_import_url', 'estimate_image_cost', 'generate_image', 'remove_background', 'get_preferences'];
export const HIGGSFIELD = { codigo: null, imagen: HF_BASE, video: [...HF_BASE, 'estimate_video_cost', 'generate_video'] };
