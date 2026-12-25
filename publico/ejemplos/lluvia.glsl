// NAME: Lluvia de bloques
uniform float velocidad; // @min 0.1 @max 5 @default 1.3
uniform float tamano; // @min 3 @max 24 @default 8
uniform vec3 color; // @default 0.2,0.75,1.0
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution) {
  vec2 celda = vec2(tamano, tamano * u_foto.y / u_foto.x) ; vec2 g = pared * vec2(160.) / celda * vec2(1., .5625);
  vec2 i = floor(g); float col = azar(vec2(i.x, 3.));
  float y = fract(g.y / 22. + time * velocidad * (.08 + col * .14) + col);
  float cola = pow(y, 6.), punta = step(.955, y);
  vec2 f = fract(g); float hueco = step(.08, f.x) * step(.08, f.y);
  return vec4((color * cola + vec3(1.) * punta * .8) * hueco, 1.);
}
