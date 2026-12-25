// NAME: Luz sobre relieve
// Usa el mapa de profundidad: una luz recorre la pared y resalta los volúmenes reales.
uniform float velocidad; // @min 0 @max 3 @default 0.6
uniform float fuerza; // @min 0 @max 30 @default 12
uniform float radio; // @min 0.1 @max 1.5 @default 0.6
uniform vec3 luz; // @default 1.0,0.72,0.38
uniform vec3 sombra; // @default 0.05,0.06,0.22
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution) {
  vec2 a = vec2(u_foto.x / u_foto.y, 1.);
  vec2 foco = .5 + vec2(cos(time * velocidad) * .42, sin(time * velocidad * 1.3) * .34);
  vec2 d = (foco - pared) * a;
  vec3 n = relieve(pared, fuerza), l = normalize(vec3(d, .35));
  float cae = smoothstep(radio, 0., length(d)), b = max(0., dot(n, l));
  float filo = pow(1. - n.z, 1.5);
  return vec4(sombra * (.25 + profundidad(pared)) + luz * b * cae + luz * filo * cae * .8, 1.);
}
