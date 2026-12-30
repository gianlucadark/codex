/** Il foglio (carta, disegno del mondo e scritta fresca sotto la stessa luce) e il tavolo che lo regge. */
import { Mesh, PlaneGeometry, type Texture, type Vector2 } from 'three';
import { CAMPIONE } from './carta';
import { luce, materiale, ombra, type Uniformi } from './stanza';

const foglioF = /* glsl */ `
in vec3 vP;
out vec4 o;
${luce}
${ombra}
uniform sampler2D tCarta, tPergamena, tDisegno, tMisure, tForma, tQuando;
uniform vec3 uVista;
uniform vec2 uPunti, uMeta;
uniform float uAspetto, uPiatto, uSchermo, uPasso, uDurata, uTocca, uMatita;
// la finestra sul mondo: occhio del mondo, centro della finestra e suoi assi; targa del nome (altezza, z, larghezza, alta)
uniform vec3 uMondo, uCentro, uDestra, uSopra;
uniform vec4 uTarga;

vec2 targa(vec2 p) {
	vec3 d = uCentro + uDestra * p.x - uSopra * p.y - uMondo;
	vec3 h = uMondo + d * ((uTarga.y - uMondo.z) / d.z);
	return vec2(h.x / uTarga.z + .5, (h.y - uTarga.x) / uTarga.w + .5);
}

void main() {
	vec3 P = vP, V = normalize(uOcchio - P);
	vec2 p = P.xz, m = uMeta - abs(p);
	float bordo = min(m.x, m.y) + (rum(p * .23) - .5) * .10 + (rum(p * 1.1) - .5) * .04;
	if (bordo < 0. && uSchermo < .5) discard;
	float vero = 1. - uPiatto;

	// carta: due copie sfalsate dello stesso campione, così la ripetizione non si vede
	vec2 q = p / ${CAMPIONE.toFixed(1)};
	vec4 c = mix(texture(tCarta, q), texture(tCarta, q + vec2(.37, .61)), smoothstep(.40, .60, rum(p * .071)));
	vec2 e = vec2(.30, 0.);
	vec2 onda = vec2(rum((p + e) * .038) - rum((p - e) * .038), rum((p + e.yx) * .038) - rum((p - e.yx) * .038)) * .62;
	vec2 g = (c.rg - .5) * 2.05 + onda;
	vec3 N = normalize(vec3(-g.x, 1., -g.y));
	float fin = finestra(P), om = ombra(P), radente = max(0., dot(N, uSole)) / uSole.y;
	vec3 viva = LUCE * radente * c.b * fin * (1. - om) + CIELO * (.55 + .45 * c.b) * (1. - .45 * smoothstep(.9, .0, length(P - uPunta)) * uTocca);

	// colori: la stessa pergamena e lo stesso disegno del mondo, moltiplicati come fa lui
	vec2 v = vec2(p.x / (9. * uAspetto) + .5, .5 - p.y / 9.);
	vec2 f = uSchermo > .5 ? gl_FragCoord.xy / uPunti : (v - .5) / 1.25 + .5;
	if (uSchermo > .5) v = f;
	vec4 no = texture(tMisure, f);
	float lim = mix(.499, .425, vero);
	vec2 orlo = smoothstep(lim, lim + .05, abs(v - .5));
	vec3 perg = mix(texture(tPergamena, v).rgb, texture(tPergamena, .5 + (v - .5) * vec2(.62, .58) + (rum(p * .05) - .5) * .06).rgb, max(orlo.x, orlo.y));
	perg *= mix(1., .80 + .20 * smoothstep(.0, .55, bordo + (rum(p * .6) - .5) * .4), vero);
	vec3 pap = mix(perg, vec3(1.), step(5., no.x) * step(no.y, 5.) * .72), dis = texture(tDisegno, f).rgb;
	float vig = 1. - .22 * smoothstep(.45, 1.05, length(v - .5) * 1.4);
	vec3 col = lin(pap * dis) * mix(vec3(1.), mix(vec3(.90, .87, .81), vec3(1.10, 1.09, 1.06), c.a), vero * .75);
	// un filo di lucido sulle fibre controluce
	vec3 lampo = LUCE * fin * (1. - om) * c.b * pow(max(0., dot(N, normalize(V + uSole))), 26.) * .055;

	vec2 k = targa(p);
	if (uSchermo < .5 && all(greaterThan(k, vec2(.001))) && all(lessThan(k, vec2(.999)))) {
		if (uMatita > .001) { // la traccia a matita: grafite che resta solo sulle fibre alte
			vec2 z = k * vec2(textureSize(tQuando, 0)) - .5, fz = fract(z);
			ivec2 iz = ivec2(floor(z));
			float da = 34. * mix(
				mix(texelFetch(tQuando, iz, 0).g, texelFetch(tQuando, iz + ivec2(1, 0), 0).g, fz.x),
				mix(texelFetch(tQuando, iz + ivec2(0, 1), 0).g, texelFetch(tQuando, iz + ivec2(1, 1), 0).g, fz.x), fz.y);
			float px = fwidth(da), lar = max(1.25 + .7 * rum(k * vec2(9., 3.)), px * .62), sf = max(.6, px * .8);
			float gr = smoothstep(lar + sf, lar - sf * .6, da) * mix(.62, 1., smoothstep(.30, .62, c.a + (rum(p * 5.3) - .5) * .5)) * (.62 + .5 * rum(k * vec2(23., 8.) + .4)) * uMatita;
			col = mix(col, lin(vec3(.30, .28, .27)), gr * mix(.62, .86, smoothstep(.7, 2.2, px)));
		}
		// l'inchiostro: esce lucido, viene bevuto dalla carta, asciuga e diventa seppia
		vec3 fo = texture(tForma, k).rgb;
		float eta = (uPasso - texture(tQuando, k).r) * uDurata, rp = length(p - uPunta.xz);
		float men = uTocca * smoothstep(.052, .034, rp + (rum(p * 3.1) - .5) * .02);
		if ((eta > 0. && fo.b > .02) || men > 0.) {
			float beve = 1. - exp(-max(0., eta) * 1.5);
			float filo = (rum(p * 2.7) - .5) * .30 + (rum(p * 7.9 + .3) - .5) * .20 + (c.a - .45) * .16;
			float bordi = mix(fo.g, fo.b, .55 * vero) + filo * (.22 + .55 * beve) * vero;
			float a = max(smoothstep(.39, .60, bordi) * step(0., eta), men);
			vec2 kx = targa(p + vec2(.011, 0.)) - k, ky = targa(p + vec2(0., .011)) - k;
			float hx = texture(tForma, k + kx).b - texture(tForma, k - kx).b, hy = texture(tForma, k + ky).b - texture(tForma, k - ky).b;
			float asciuga = clamp(max(0., eta) / (1.25 + 2.1 * rum(k * vec2(13., 4.)) + .9 * fo.b), 0., 1.);
			float umido = max((1. - smoothstep(.22, .92, asciuga)) * a, men);
			vec3 secco = lin(perg * (.08 + .92 * vec3(.30, .155, .085))) * mix(1., .70 + .62 * rum(k * vec2(17., 5.) + .2) + .20 * smoothstep(.95, .55, fo.b), vero);
			vec3 fresco = vec3(.0046, .0028, .0022);
			vec2 gi = vec2(hx, hy) * .95 + mix(onda, g, .10 + .5 * (1. - umido)) * .7;
			gi += men * (p - uPunta.xz) / max(rp, .01) * -.5;
			vec3 Ni = normalize(vec3(-gi.x, 1., -gi.y)), r = reflect(-V, Ni);
			r.y = abs(r.y);
			float F = .036 + .964 * pow(1. - max(0., dot(Ni, V)), 5.);
			col = mix(col, mix(secco, fresco, umido), a * mix(1., .97, umido));
			lampo = mix(lampo, stanza(r, .025 + .07 * (1. - umido), 1. - smoothstep(.40, .62, V.y)) * F * (1. - om * .75) * (.35 + .65 * fin) * umido * umido * umido, umido);
		}
	}

	vec3 fuori = col * lin(vec3(vig)) * mix(viva, vec3(1.), uPiatto) + lampo * vero;
	if (uSchermo < .5) {
		fuori *= mix(.42, 1., smoothstep(-.1, 1.4, bordo / max(1e-4, fwidth(bordo))));
		fuori *= mix(vec3(1.), vec3(1.16, 1.14, 1.10), smoothstep(.12, .02, bordo));
	}
	o = vec4(fuori, cerchio(P, uVista));
}`;

const tavoloF = /* glsl */ `
in vec3 vP;
out vec4 o;
${luce}
${ombra}
uniform sampler2D tLastra, tAltezze;
uniform vec2 uLastra, uMeta;
uniform vec3 uVista;
uniform float uQuota;

float foglio(vec2 p) {
	vec2 d = abs(p) - uMeta;
	return length(max(d, 0.)) + min(max(d.x, d.y), 0.);
}
// La lastra è stata ripresa a piombo da "uQuota". Se la camera si sposta, ciò che è alto si sposta di più:
// si scende lungo lo sguardo finché si incontra l'oggetto che la lastra vede in quel punto.
vec2 posto(vec2 q) { return vec2(q.x, -q.y) / uLastra + .5; }
float alta(vec2 q) { return 2.6 * pow(textureLod(tAltezze, posto(q), 0.).r, 2.2); }
vec2 rilievo(vec2 p) {
	float k = smoothstep(6., 11., uOcchio.y);
	if (k < .01 || textureLod(tAltezze, posto(p), 4.).r < .012) return p;
	vec2 C = uOcchio.xz * k;
	float Y = mix(uQuota, uOcchio.y, k), sopra = 2.5, prec = 0.;
	for (int i = 0; i <= 10; i++) {
		float h = 2.5 - .25 * float(i), a = alta((p + (C - p) * h / Y) * uQuota / (uQuota - h));
		if (a >= h) {
			h = mix(sopra, h, clamp((sopra - prec) / max(1e-3, sopra - prec + a - h), 0., 1.));
			return (p + (C - p) * h / Y) * uQuota / (uQuota - h);
		}
		sopra = h;
		prec = a;
	}
	return p;
}
void main() {
	vec3 P = vP;
	vec2 p = P.xz, l = normalize(uSole.xz), s = vec2(1., -1.) / uLastra;
	vec3 w = lin(textureGrad(tLastra, posto(rilievo(p)), dFdx(p) * s, dFdy(p) * s).rgb);
	float cade = smoothstep(-.10, .34, foglio(p + l * .16)), sotto = smoothstep(.0, .55, foglio(p));
	// la lastra è già in pieno sole: qui si aggiungono finestra, ombre vive e il buio sotto il foglio
	float sole = finestra(P) * (1. - ombra(P)) * cade;
	o = vec4(w * mix(vec3(.17, .165, .165) * (.4 + .6 * sotto), vec3(.94), sole), cerchio(P, uVista));
}`;

/** foglio e tavolo sono due piani. `campo`: quanto tavolo copre la lastra; `quota`: da dove è stata ripresa */
export function pianoDiLavoro(u: Uniformi, lastra: Texture, altezze: Texture, campo: Vector2, quota: number) {
	const piano = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	const carta = new Mesh(piano, materiale(foglioF, u));
	const tavolo = new Mesh(
		piano,
		materiale(tavoloF, {
			...u,
			tLastra: { value: lastra },
			tAltezze: { value: altezze },
			uLastra: { value: campo },
			uQuota: { value: quota },
		}),
	);
	tavolo.scale.set(120, 1, 120);
	tavolo.position.y = -0.06;
	carta.frustumCulled = tavolo.frustumCulled = false;
	// prima ciò che sta davanti: quello che resta coperto non viene calcolato
	carta.renderOrder = 1;
	tavolo.renderOrder = 2;
	return { carta, tavolo };
}
