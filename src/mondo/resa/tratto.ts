/**
 * Il tratto a penna. Ogni superficie è fatta di linee parallele: la densità resta costante sullo
 * schermo, l'ombra ne decide lo spessore. Si scrivono due immagini insieme: il disegno, e le misure
 * (normale e distanza) da cui poi si ricavano i contorni.
 */

export const vertice = /* glsl */ `
out vec3 vP, vN, vW;
out vec2 vU;
out float vD;
#ifdef FUSO
	in vec3 locale; // posizione prima che i pezzi venissero uniti: il tratteggio segue ogni pezzo
#endif

void main() {
	vec4 p = vec4(position, 1.);
	vec3 n = normal;
	#ifdef USE_INSTANCING
		p = instanceMatrix * p;
		n = mat3(instanceMatrix) * n;
	#endif
	#ifdef FUSO
		vP = locale;
		vU = vec2(0.);
	#else
		vP = p.xyz;
		vU = uv;
	#endif
	vec4 w = modelMatrix * p;
	vW = w.xyz;
	vN = normalize(mat3(modelMatrix) * n);
	vec4 v = viewMatrix * w;
	vD = -v.z;
	gl_Position = projectionMatrix * v;
}`;

const comune = /* glsl */ `
layout(location = 0) out vec4 disegno;
layout(location = 1) out vec4 misura;
in vec3 vP, vN, vW;
in vec2 vU;
in float vD;
uniform sampler2D tRumore, tOmbra, tMappa;
uniform mat4 uLuce;
uniform vec3 uSole;
uniform float uTono, uFitto, uTremito, uVelo;

const vec3 SEPPIA = vec3(.30, .155, .085);
const vec3 LUMI = vec3(.3, .59, .11);
// nella seconda immagine: "qui niente contorni", con o senza la grana della carta sopra
const vec2 FOGLIO = vec2(9., 1.);
const vec2 SCRITTO = vec2(9., 9.);

float rumore(vec2 p) { return texture(tRumore, p).r; }

float linea(float c, float spessore, float sfumo) {
	float d = abs(fract(c + .5) - .5);
	return 1. - smoothstep(spessore * .5 - sfumo * .6, spessore * .5 + sfumo * .8, d);
}

// quanto il disegno è già "svelato" a questa distanza: lontano resta carta bianca
float velo() {
	return 1. - smoothstep(uVelo - 30., uVelo, vD + rumore(gl_FragCoord.xy * .0021) * 26.);
}

// linee perpendicolari a "verso"; quando si infittiscono troppo se ne toglie una su due
float tratteggio(vec3 verso, float buio, float fitto, float seme) {
	if (buio <= .01) return 0.;
	float c = dot(vP, verso) * 4. + (rumore(vP.xz * .021 + vP.y * .013 + seme) - .5) * 5.;
	float g = length(vec2(dFdx(c), dFdy(c))) + 1e-6;
	float l = log2(g * fitto), L = floor(l), f = l - L, k = exp2(-L);
	float lungo = dot(vP, cross(verso, vec3(.31, .9, .29)));
	float stacco = rumore(vec2(lungo * .045 * k, floor(c * k + .5) * .137 + seme + uTremito * .11));
	float spessore = mix(.1, .66, buio) * smoothstep(.16, .46, stacco + buio * .45);
	float a = linea(c * k, spessore, g * k);
	float b = linea(c * k * .5, spessore * .5, g * k * .5);
	return mix(a, min(a, b * 1.2), f) * smoothstep(0., .12, buio);
}

// 1 = al sole, 0 = in ombra
float sole() {
	vec3 s = (uLuce * vec4(vW + vN * .25, 1.)).xyz * .5 + .5;
	if (any(greaterThan(abs(s - .5), vec3(.5)))) return 1.;
	float o = 0.;
	for (int i = 0; i < 4; i++) {
		vec2 q = (vec2(i & 1, i >> 1) - .5) / 1400.;
		o += step(s.z - .0016, texture(tOmbra, s.xy + q).r);
	}
	return o * .25;
}

void superficie(vec3 N) {
	float vicino = exp(-max(0., vD - 30.) / 150.);
	float buio = clamp(1.06 - (max(dot(N, uSole), 0.) * .95 * sole() + .22) + uTono, 0., 1.);
	buio *= 1. - smoothstep(uVelo - 75., uVelo - 35., vD + rumore(gl_FragCoord.xy * .003) * 30.);

	float a = tratteggio(normalize(vec3(.62, .62, .48)), smoothstep(.18, .85, buio), uFitto, 0.);
	a = max(a, .9 * tratteggio(normalize(vec3(-.6, .66, .45)), smoothstep(.52, 1., buio), uFitto * 1.1, .37));
	a = max(a, .85 * tratteggio(normalize(vec3(.12, .95, -.28)), smoothstep(.74, 1.1, buio), uFitto * .9, .71));
	// la riga dell'acqua sulla riva
	a = max(a, (1. - smoothstep(0., .16, abs(vW.y + .68))) * step(abs(vN.x) + abs(vN.z), .9) * .8 * step(vP.y, 1.));

	vec3 fondo = mix(vec3(1.), vec3(.80, .63, .45), buio * .62 * vicino);
	disegno = vec4(mix(fondo, SEPPIA, a * (.25 + .68 * vicino) * smoothstep(0., .25, vicino)), 1.);
	misura = vec4(N, vD);
}

vec3 normale() { return normalize(gl_FrontFacing ? vN : -vN); }
`;

export const superficie = /* glsl */ `${comune}
void main() { superficie(normale()); }`;

/** la pelle del foglio 1120. Prende le ombre vere: è da lì che si capisce che la macchina si sta staccando */
export const pelle = /* glsl */ `${comune}
uniform sampler2D tCorpo, tSegni;
uniform float uCorpo;
void main() {
	vec4 f = texture(tMappa, vU);
	if (f.a < .5) discard;
	vec3 N = normale();
	if (!gl_FrontFacing) { superficie(N); return; }
	float ombra = 1. - sole();
	float a = tratteggio(normalize(vec3(.62, .62, .48)), ombra * .62, uFitto, .3);
	// il corpo della macchina si ridisegna dal muso alla coda; dove manca resta l'impronta
	float qui = 1. - smoothstep(uCorpo - .03, uCorpo + .03, (1. - vU.y) + (rumore(vP.xy * .06) - .5) * .12);
	vec3 c = f.rgb * mix(vec3(1.), texture(tCorpo, vU).rgb, mix(.24, 1., qui));
	c *= mix(vec3(1.), vec3(.83, .70, .55), ombra * .7);
	c = mix(c, SEPPIA, a * .75);
	c = mix(c, SEPPIA * .82, texture(tSegni, vU).a * .94);
	disegno = vec4(c, 1.);
	misura = vec4(N, vD);
}`;

/** ali e stecche: compaiono a partire dalla spalla, come inchiostro che si allarga nella carta */
export const nascente = /* glsl */ `${comune}
uniform float uNasce;
void main() {
	float r = length(vec2(abs(vP.x), vP.z));
	if (r + (rumore(vP.xz * .043) - .5) * 5. > uNasce) discard;
	superficie(normale());
}`;

/** increspature del fiume */
export const acqua = /* glsl */ `${comune}
void main() {
	float luce = sole(), vicino = exp(-max(0., vD - 30.) / 120.);
	float c = vP.z * .55 + (rumore(vP.xz * vec2(.03, .012) + uTremito * .01) - .5) * 7. + sin(vP.x * .22) * .5;
	float g = fwidth(c) + 1e-5;
	float k = exp2(-max(0., floor(log2(g * uFitto * 2.2) + 1.)));
	float riga = floor(c * k + .5);
	float rotta = smoothstep(.44, .66, rumore(vec2(vP.x * .035 * k + riga * .31, riga * .17 + uTremito * .05)));
	float a = linea(c * k, .2, g * k) * rotta * .8;
	a = max(a, tratteggio(normalize(vec3(.1, .3, .95)), (1. - luce) * .75, uFitto, .2));
	vec3 fondo = mix(vec3(1.), vec3(.84, .72, .56), (1. - luce) * .5 + .12);
	disegno = vec4(mix(fondo, SEPPIA, a * vicino * velo()), 1.);
	misura = vec4(0., 1., 0., vD);
}`;

/** scritte e disegni a inchiostro: della mappa conta solo l'opacità */
export const scritta = /* glsl */ `${comune}
void main() {
	float a = texture(tMappa, vU).a, v = velo() * (1. - uTono);
	if (a * v < .25) discard;
	disegno = vec4(mix(vec3(1.), SEPPIA, a * .92 * v), 1.);
	misura = vec4(SCRITTO, 9., vD);
}`;

const seppiata = /* glsl */ `
// da lontano le immagini sono incisioni color seppia, da vicino riprendono i colori veri
vec3 daVicino(vec3 c) {
	vec3 incisa = mix(vec3(1.), mix(SEPPIA, vec3(1.), dot(c, LUMI)), .85) * vec3(.95, .87, .70);
	return mix(vec3(1.), mix(incisa, c * (1. + uTono), smoothstep(92., 50., vD)), velo());
}`;

/** fogli con un'immagine a colori; con CURVA prendono luce e ombra come una stoffa */
export const immagine = /* glsl */ `${comune}${seppiata}
void main() {
	if (!gl_FrontFacing) { superficie(normale()); return; }
	vec4 t = texture(tMappa, vU);
	if (t.a < .5) discard;
	#ifdef CURVA
		t.rgb *= .66 + .42 * clamp(dot(normale(), normalize(vec3(-.42, .35, .84))), 0., 1.);
	#endif
	disegno = vec4(daVicino(t.rgb), 1.);
	misura = vec4(FOGLIO, 9., vD);
}`;

/** la pagina di UXability Extension: incisa, tranne dove passa la lente */
export const lente = /* glsl */ `${comune}${seppiata}
uniform vec4 uLente; // centro, raggio, proporzioni
void main() {
	if (!gl_FrontFacing) { superficie(normale()); return; }
	vec2 q = vU - uLente.xy;
	float dentro = 1. - smoothstep(uLente.z - .004, uLente.z + .004, length(q * vec2(uLente.w, 1.)));
	vec3 grande = texture(tMappa, uLente.xy + q * .74).rgb;
	float g = dot(texture(tMappa, vU).rgb, LUMI);
	vec3 incisa = mix(vec3(1.), mix(SEPPIA, vec3(1.), g), .8) * vec3(.96, .89, .74);
	disegno = vec4(daVicino(mix(incisa, grande, dentro)), 1.);
	misura = vec4(FOGLIO, 9., vD);
}`;

/** la pagina gigante: mostra il disegno della prima tappa così com'è */
export const portale = /* glsl */ `${comune}
void main() {
	if (!gl_FrontFacing) { superficie(normale()); return; }
	// da lontano affiora piano, senza la grana del velo: a macchie sembrerebbe fumo
	disegno = vec4(mix(vec3(1.), texture(tMappa, vU).rgb, 1. - smoothstep(uVelo - 70., uVelo - 8., vD)), 1.);
	// dentro è lontana quasi quanto il cielo (900): ciò che le passa davanti tiene il suo contorno. L'orlo ha già la sua riga
	vec2 orlo = min(vU, 1. - vU);
	misura = min(orlo.x, orlo.y) < .02 ? vec4(SCRITTO, 9., vD) : vec4(0., 0., 0., 890.);
}`;
