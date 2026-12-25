// NAME: Espiral de pixeles
// Cada zona es un pixel: el color sale del centro de la zona, no de cada punto.
uniform float velocidad; // @min 0 @max 4 @default 1.2
uniform float brazos; // @min 1 @max 8 @default 3
uniform float apertura; // @min 1 @max 30 @default 12
uniform vec3 calido; // @default 1.0,0.42,0.08
uniform vec3 frio; // @default 0.05,0.35,1.0
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution) {
  vec2 p = (u_centro - .5) * vec2(u_foto.x / u_foto.y, 1.);
  float r = length(p), a = atan(p.y, p.x);
  float onda = sin(a * floor(brazos + .5) + r * apertura - time * velocidad * 2.);
  float abre = smoothstep(0., .12, time * .28 - r);
  vec3 c = mix(frio, calido, smoothstep(-.25, .25, onda));
  c *= .62 + .38 * abs(onda);
  c = mix(c, tono(fract(r * .8 - time * .12 + a / 6.2832)), smoothstep(3., 7., time) * (.35 + .35 * sin(time * .4)));
  return vec4(c * abre, 1.);
}
