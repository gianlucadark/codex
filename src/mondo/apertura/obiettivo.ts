/** L'obiettivo: profondità di campo vera (ogni punto si apre in un dischetto), alone, grana. */
import {
	Camera,
	GLSL3,
	HalfFloatType,
	LinearMipmapLinearFilter,
	Mesh,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	Vector2,
	WebGLRenderTarget,
	type WebGLRenderer,
} from 'three';
import { passante } from '../resa/disegno';
import type { Uniformi } from './stanza';

const dimezzaF = /* glsl */ `
in vec2 v;
out vec4 o;
uniform sampler2D tA;
uniform vec2 uPx;
void main() {
	vec3 s = vec3(0.);
	float w = 0., vic = 1e3, som = 0.;
	for (int i = 0; i < 4; i++) {
		vec4 c = textureLod(tA, v + (vec2(i & 1, i >> 1) - .5) * uPx, 0.);
		float k = 1. / (1. + dot(c.rgb, vec3(.08)));
		s += c.rgb * k;
		w += k;
		vic = min(vic, c.a);
		som += c.a * .25;
	}
	o = vec4(s / w, vic < -1. ? vic : som);
}`;

// raccolta a spirale: un campione conta solo se il suo dischetto arriva fin qui
const sfocaF = /* glsl */ `
in vec2 v;
out vec4 o;
uniform sampler2D tM;
uniform vec2 uPx;
uniform float uMax;
uniform int uN;
void main() {
	vec4 c = texture(tM, v);
	float cc = abs(c.a) * .5, n = float(uN), lod = max(0., log2(uMax * 1.77 / sqrt(n)) - .35), tot = 1., avanti = 0.;
	vec3 s = c.rgb;
	for (int i = 1; i <= uN; i++) {
		float k = float(i), r = uMax * sqrt((k - .5) / n), a = k * 2.399963;
		vec4 q = textureLod(tM, v + vec2(cos(a), sin(a)) * r * uPx, lod);
		float qc = abs(q.a) * .5;
		if (q.a > c.a + .5) qc = min(qc, cc * 1.6);
		float m = smoothstep(r - 1.2, r + 1.2, qc);
		s += mix(s / tot, q.rgb, m);
		tot += 1.;
		avanti += m * step(q.a, -2.) * step(q.a, c.a - 1.5);
	}
	o = vec4(s / tot, clamp(avanti / n * 3.2, 0., 1.));
}`;

const sviluppoF = /* glsl */ `
in vec2 v;
out vec4 o;
uniform sampler2D tA, tM, tB;
uniform float uFilm, uAspetto, uSeme, uSfoca, uLiscia;
uniform vec2 uPunti;
float caso(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * .1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
// come una pellicola: dritta fino alle luci, poi si piega
float curva(float x) { return min(x, .66) + .34 * (1. - exp(-max(x - .66, 0.) / .34)); }
vec3 piega(vec3 x) {
	float m = max(1e-4, max(x.r, max(x.g, x.b)));
	return mix(x * curva(m) / m, vec3(curva(x.r), curva(x.g), curva(x.b)), .45);
}
// bordi lisci senza campioni multipli: cerca il verso del bordo e media lungo quello
float lu(vec3 c) {
	float l = dot(c, vec3(.30, .59, .11));
	return l / (1. + l);
}
vec3 liscio(vec3 m) {
	vec2 q = 1. / uPunti;
	float M = lu(m), A = lu(texture(tA, v + vec2(-q.x, q.y)).rgb), B = lu(texture(tA, v + q).rgb);
	float C = lu(texture(tA, v - q).rgb), E = lu(texture(tA, v + vec2(q.x, -q.y)).rgb);
	float mi = min(M, min(min(A, B), min(C, E))), ma = max(M, max(max(A, B), max(C, E)));
	if (ma - mi < max(.025, ma * .11)) return m;
	vec2 g = vec2((C + E) - (A + B), (A + C) - (B + E));
	g = clamp(g / (min(abs(g.x), abs(g.y)) + max((A + B + C + E) * .03125, .0078)), -8., 8.) * q;
	vec3 s = .5 * (texture(tA, v - g / 6.).rgb + texture(tA, v + g / 6.).rgb);
	vec3 t = s * .5 + .25 * (texture(tA, v - g * .5).rgb + texture(tA, v + g * .5).rgb);
	float T = lu(t);
	return T < mi || T > ma ? s : t;
}
void main() {
	vec2 d = v - .5;
	vec4 n = texture(tA, v), b = texture(tB, v);
	if (uLiscia > .5) n.rgb = liscio(n.rgb);
	float k = uSfoca * max(smoothstep(.8, 2.6, abs(n.a)), b.a);
	vec3 c = mix(n.rgb, b.rgb, k * uFilm);
	if (uFilm > .001) {
		vec2 f = d * dot(d, d) * .0020 * uFilm; // i colori si separano di un soffio verso gli angoli
		vec3 nitido = uLiscia > .5 ? n.rgb : vec3(texture(tA, v + f).r, n.g, texture(tA, v - f).b);
		c = mix(c, mix(nitido, vec3(texture(tB, v + f).r, b.g, texture(tB, v - f).b), k), uFilm);
		vec3 alone = textureLod(tM, v, 3.5).rgb * .5 + textureLod(tM, v, 5.2).rgb * .5;
		c = mix(c, alone, .055 * uFilm) + max(alone - .85, 0.) * vec3(.16, .11, .06) * uFilm;
		c *= 1. - uFilm * .46 * smoothstep(.30, 1.02, length(d * vec2(min(1., uAspetto * .8), 1.)) * 1.5);
	}
	c = mix(c, piega(c), uFilm);
	vec3 s = pow(max(c, 0.), vec3(1. / 2.2));
	float g = caso(gl_FragCoord.xy + uSeme * 91.7) + caso(gl_FragCoord.yx + uSeme * 37.3) - 1.;
	s += g * .022 * uFilm * (1. - .55 * dot(s, vec3(.33)));
	o = vec4(s, 1.);
}`;

/** punti raccolti per ogni dischetto quando la sfocatura è massima */
const PUNTI = 72;

const passata = (fragmentShader: string, uniforms: Uniformi) =>
	new ShaderMaterial({
		glslVersion: GLSL3,
		vertexShader: passante,
		fragmentShader,
		depthTest: false,
		depthWrite: false,
		uniforms,
	});
const n = (value: unknown = null) => ({ value });

export class Obiettivo {
	/** la scena vera, a risoluzione piena */
	ripresa!: WebGLRenderTarget;
	/** quando la penna è uscita di scena basta questa */
	semplice!: WebGLRenderTarget;

	private meta!: WebGLRenderTarget;
	private sfocata!: WebGLRenderTarget;
	private readonly scena = new Scene();
	private readonly camera = new Camera();
	private readonly quadro = new Mesh(new PlaneGeometry(2, 2));
	private readonly dimezza = passata(dimezzaF, { tA: n(), uPx: n(new Vector2()) });
	private readonly sfoca = passata(sfocaF, { tM: n(), uPx: n(new Vector2()), uMax: n(24), uN: n(PUNTI) });
	private readonly sviluppo = passata(sviluppoF, {
		tA: n(),
		tM: n(),
		tB: n(),
		uFilm: n(1),
		uAspetto: n(1),
		uSeme: n(0),
		uSfoca: n(1),
		uLiscia: n(0),
		uPunti: n(new Vector2()),
	});

	constructor(private readonly R: WebGLRenderer) {
		this.quadro.frustumCulled = false;
		this.scena.add(this.quadro);
	}

	/** `tuffo`: quota di risoluzione mentre si attraversa il foglio */
	misura(w: number, h: number, campioni: number, tuffo: number) {
		this.sgombra();
		const type = HalfFloatType;
		const [mw, mh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
		this.ripresa = new WebGLRenderTarget(w, h, { type, samples: campioni });
		this.semplice = new WebGLRenderTarget(Math.round(w * tuffo), Math.round(h * tuffo), { type });
		this.meta = new WebGLRenderTarget(mw, mh, {
			type,
			depthBuffer: false,
			generateMipmaps: true,
			minFilter: LinearMipmapLinearFilter,
		});
		this.sfocata = new WebGLRenderTarget(mw, mh, { type, depthBuffer: false });
		this.sfoca.uniforms.uPx.value.set(1 / mw, 1 / mh);
		this.sviluppo.uniforms.uAspetto.value = w / h;
	}

	/**
	 * Dalla ripresa allo schermo. film: 1 = obiettivo vero, 0 = immagine del mondo così com'è.
	 * `raggio`: il dischetto più grande, in punti.
	 */
	sviluppa(da: WebGLRenderTarget, film: number, raggio: number, seme: number) {
		const [d, s, v] = [this.dimezza.uniforms, this.sfoca.uniforms, this.sviluppo.uniforms];
		const sfoca = film > 0.001 && raggio > 2.5;
		d.uPx.value.set(1 / da.width, 1 / da.height);
		d.tA.value = v.tA.value = da.texture;
		s.tM.value = v.tM.value = this.meta.texture;
		s.uMax.value = Math.max(2, raggio / 2);
		// pochi punti quando il dischetto è piccolo
		s.uN.value = Math.round(Math.min(PUNTI, Math.max(14, (PUNTI * raggio) / 30)));
		v.tB.value = (sfoca ? this.sfocata : this.meta).texture;
		v.uSfoca.value = sfoca ? Math.min(1, (raggio - 2.5) / 3) : 0;
		v.uLiscia.value = da !== this.semplice && !da.samples ? 1 : 0;
		v.uPunti.value.set(da.width, da.height);
		v.uFilm.value = film;
		v.uSeme.value = seme;
		if (film > 0.001) {
			this.passa(this.dimezza, this.meta);
			if (sfoca) this.passa(this.sfoca, this.sfocata);
		}
		this.passa(this.sviluppo, null);
	}

	/** prepara i programmi senza bloccare la pagina */
	async compila() {
		for (const [m, a] of [
			[this.dimezza, this.meta],
			[this.sfoca, this.sfocata],
			[this.sviluppo, null],
		] as const) {
			this.quadro.material = m;
			this.R.setRenderTarget(a);
			await this.R.compileAsync(this.scena, this.camera);
		}
	}

	/** libera le immagini; i programmi restano pronti */
	sgombra() {
		for (const x of [this.ripresa, this.semplice, this.meta, this.sfocata]) x?.dispose();
	}
	libera() {
		this.sgombra();
		for (const x of [this.dimezza, this.sfoca, this.sviluppo, this.quadro.geometry]) x.dispose();
	}

	private passa(m: ShaderMaterial, a: WebGLRenderTarget | null) {
		this.quadro.material = m;
		this.R.setRenderTarget(a);
		this.R.render(this.scena, this.camera);
	}
}
