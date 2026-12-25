// NAME: Contorno vivo
uniform float grosor; // @min 1 @max 20 @default 5
uniform float velocidad; // @min 0 @max 4 @default 1
uniform vec3 color; // @default 1.0,0.5,0.15
vec4 processColor(sampler2D tex, vec2 uv, float time, vec2 resolution) {
  vec2 q = uv * resolution, d2 = min(q, resolution - q); float d = min(d2.x, d2.y);
  float linea = smoothstep(grosor, grosor * .5, d), halo = exp(-d / (grosor * 2.5)) * .45;
  float vuelta = fract((atan(uv.y - .5, uv.x - .5) / 6.2832) - time * velocidad * .3 + u_indice * .07);
  return vec4(color * (linea + halo) * (.3 + pow(abs(vuelta - .5) * 2., 4.) * 1.3), 1.);
}
