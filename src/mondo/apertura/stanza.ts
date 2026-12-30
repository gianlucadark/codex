/**
 * La stanza dove si scrive: una finestra alta a sinistra, sole basso, pareti calde.
 * Spazio del foglio: x a destra, y verso l'alto, z verso chi scrive. Una unità sono due centimetri.
 */
import { GLSL3, ShaderMaterial, Vector3, type IUniform } from 'three';

export type Uniformi = Record<string, IUniform>;

/** verso il sole: radente e in controluce, è la luce che fa vedere le fibre della carta */
export const SOLE_STANZA = new Vector3(-0.62, 0.5, -0.66).normalize();
/** lato coperto dall'ombra delle fronde */
export const FRONDE = 44;

const vertice = /* glsl */ `
out vec3 vP;
void main() {
	vec4 w = modelMatrix * vec4(position, 1.);
	vP = w.xyz;
	gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const materiale = (fragmentShader: string, uniforms: Uniformi, vertexShader = vertice) =>
	new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms });

/**
 * Luce condivisa da foglio, tavolo e penna.
 * cerchio: quanto è sfocato un punto, negativo davanti al fuoco (uFuoco = distanza, apertura).
 * stanza: la stanza vista di riflesso; la finestra a sei vetri accende l'inchiostro bagnato, la seconda
 * disegna il filo di luce sul bordo dei tratti. finestra: telaio morbido e foglie che si muovono piano.
 */
export const luce = /* glsl */ `
uniform vec3 uSole, uOcchio;
uniform float uOra;
uniform sampler2D tRumore, tFronde;
uniform vec2 uFuoco;
const vec3 LUCE = vec3(1.32, 1.06, .80), CIELO = vec3(.238, .216, .198);
float rum(vec2 p) { return texture(tRumore, p).r; }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float cerchio(vec3 P, vec3 asse) {
	float d = max(.02, dot(P - uOcchio, asse));
	return clamp(uFuoco.y * (d - uFuoco.x) / d, -64., 64.);
}
vec3 stanza(vec3 r, float s, float fronte) {
	vec3 L = normalize(vec3(-.60, .56, -.70)), ex = normalize(cross(vec3(0., 1., 0.), L)), ey = cross(L, ex);
	float d = dot(r, L);
	vec2 q = vec2(dot(r, ex), dot(r, ey)) / max(d, .08);
	vec2 m = smoothstep(vec2(.34, .50) + s, vec2(.34, .50) - s, abs(q));
	float barre = smoothstep(.022 - s * .5, .022 + s + .012, abs(q.x)) * smoothstep(.018 - s * .5, .018 + s + .012, abs(abs(q.y) - .17));
	vec3 muro = mix(vec3(.030, .018, .011), vec3(.13, .105, .080), smoothstep(-.2, .95, r.y)) + vec3(.16, .10, .05) * pow(max(0., d), 4.);
	vec3 c = muro + m.x * m.y * step(.05, d) * mix(barre, 1., min(1., s * 2.2)) * vec3(8.6, 7.7, 6.3) / (1. + s * 3.5);
	L = normalize(vec3(.20, .74, -.64));
	ex = normalize(cross(vec3(0., 1., 0.), L));
	ey = cross(L, ex);
	d = dot(r, L);
	q = vec2(dot(r, ex), dot(r, ey)) / max(d, .08);
	m = smoothstep(vec2(.46, .20) + s, vec2(.46, .20) - s, abs(q));
	return c + m.x * m.y * step(.05, d) * mix(smoothstep(.016 - s * .5, .030 + s, abs(abs(q.x) - .17)), 1., min(1., s * 2.2)) * vec3(6.2, 5.9, 5.4) * fronte / (1. + s * 4.);
}
float finestra(vec3 P) {
	vec2 l = normalize(vec2(-.62, -.66)), q = vec2(dot(P.xz, l), dot(P.xz, vec2(-l.y, l.x)));
	float bx = abs(fract((q.y + 7.5) / 8.6) - .5) * 8.6, by = abs(fract((q.x + 1.7) / 13.) - .5) * 13.;
	float telaio = smoothstep(.02, .80, bx) * smoothstep(.0, 1.25, by);
	vec2 u = q / ${FRONDE.toFixed(1)} + .5;
	vec2 d = vec2(sin(uOra * .61) + .5 * sin(uOra * 1.37 + 1.), cos(uOra * .53) + .4 * sin(uOra * 1.11)) * .0032;
	float foglie = min(textureLod(tFronde, u + d, 3.1).r, .25 + .75 * textureLod(tFronde, u * 1.13 - .07 - d * 1.6, 4.3).r);
	float fuori = smoothstep(19., 11., abs(q.y)) * smoothstep(22., 12., abs(q.x));
	return mix(.34, 1., telaio) * mix(.36, 1., foglie) * fuori;
}`;

/** ombra della penna sul piano: canna, asta e vessillo, con la penombra che cresce salendo */
export const ombra = /* glsl */ `
uniform vec3 uPunta, uAsse, uLato;
float ombra(vec3 P) {
	vec3 L = uSole, w = P - uPunta;
	float b = dot(L, uAsse), d = dot(L, w), e = dot(uAsse, w), den = max(1e-3, 1. - b * b), s = (b * e - d) / den, t = (e - b * d) / den;
	float R = .17 * smoothstep(-.02, 1.5, t) * (1. - .8 * smoothstep(2.0, 9.2, t)) + .022, pen = .010 + max(s, 0.) * .030, c = length(w + L * s - uAsse * t);
	float canna = smoothstep(-.03, .05, t) * step(t, 9.4) * clamp((R + pen - c) / (2. * pen), 0., 1.) * min(1., R / pen * 1.3);
	vec3 C = cross(uAsse, uLato);
	float s2 = -dot(w, C) / dot(L, C);
	vec3 Q = w + L * s2;
	float t2 = dot(Q, uAsse), u = dot(Q, uLato), p2 = .02 + max(s2, 0.) * .030, g = smoothstep(2.2, 3.9, t2) * smoothstep(10.0, 7.8, t2);
	float ves = smoothstep(-p2, p2, u + .46 * g) * smoothstep(-p2, p2, 1.20 * g - u) * smoothstep(-p2, p2, t2 - 2.4) * smoothstep(-p2, p2, 9.8 - t2) * step(0., s2);
	return max(canna * .93, ves * .80);
}`;
