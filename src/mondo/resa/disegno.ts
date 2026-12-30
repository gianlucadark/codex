/** Il secondo passaggio: ripassa i contorni con mano tremante e appoggia tutto sulla pergamena. */
import {
	Camera,
	GLSL3,
	HalfFloatType,
	LinearMipmapLinearFilter,
	Mesh,
	NearestFilter,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	Vector2,
	WebGLRenderTarget,
	type IUniform,
	type Texture,
	type WebGLRenderer,
} from 'three';

export const passante = /* glsl */ `
out vec2 v;
void main() {
	v = uv;
	gl_Position = vec4(position.xy, 0., 1.);
}`;

const inchiostro = /* glsl */ `
layout(location = 0) out vec4 o;
in vec2 v;
uniform sampler2D tDisegno, tMisura, tCarta, tRumore;
uniform vec2 uPunti;
uniform float uPenna, uTremito, uMargine, uCrudo, uVelo, uCorsa, uAspetto;
const vec3 INCHIOSTRO = vec3(.24, .12, .065);

float rumore(vec2 p) { return texture(tRumore, p).r; }

// un contorno c'è dove la distanza fa un salto o la superficie cambia verso
float contorno(vec2 u, float raggio) {
	vec2 e = raggio / uPunti;
	vec4 c = texture(tMisura, u);
	vec4 a = texture(tMisura, u + vec2(e.x, 0.)), b = texture(tMisura, u - vec2(e.x, 0.));
	vec4 d = texture(tMisura, u + vec2(0., e.y)), f = texture(tMisura, u - vec2(0., e.y));
	if (max(max(c.x, a.x), max(b.x, max(d.x, f.x))) > 5.) return 0.;
	float m = min(c.w, min(min(a.w, b.w), min(d.w, f.w)));
	if (m > 800.) return 0.;
	float salto = abs(a.w + b.w - 2. * c.w) + abs(d.w + f.w - 2. * c.w);
	float piega = max(
		max(1. - dot(c.xyz, a.xyz), 1. - dot(c.xyz, b.xyz)),
		max(1. - dot(c.xyz, d.xyz), 1. - dot(c.xyz, f.xyz)));
	float segno = max(smoothstep(.035, .11, salto / m), smoothstep(.3, .75, piega) * smoothstep(240., 60., m));
	return segno * (.3 + .7 * exp(-m / 150.)) * (1. - smoothstep(uVelo - 25., uVelo, m));
}

void main() {
	vec2 p = v * vec2(uAspetto, 1.);
	vec2 mano = vec2(rumore(p * .9 + uTremito * .17), rumore(p * .9 + .5 + uTremito * .23)) - .5;
	vec2 ripasso = vec2(rumore(p * 1.7 + .3 + uTremito * .31), rumore(p * 1.7 + .8)) - .5;
	vec3 c = texture(tDisegno, v + mano * .002).rgb;

	if (uCorsa > .02) { // in corsa i bordi si allungano
		vec2 q = v - .5;
		vec3 s = c;
		for (int i = 1; i < 7; i++) s += texture(tDisegno, v - q * float(i) * .007 * uCorsa * smoothstep(.15, .6, length(q))).rgb;
		c = s / 7.;
	}

	// due passate di penna che non coincidono mai del tutto
	float e = max(
		contorno(v + mano * .0065, 1.15 * uPenna) * (.65 + .5 * rumore(p * 2.3)),
		contorno(v + ripasso * .009, .8 * uPenna) * .5);
	c = mix(c, INCHIOSTRO, e * .93);

	// sul foglio il disegno sfuma prima del bordo
	vec2 q = abs(v - .5) * 2.;
	c = mix(c, vec3(1.), uMargine * smoothstep(.8, .93, max(q.x, q.y) + (rumore(p * 1.3) - .5) * .16));

	vec2 tipo = texture(tMisura, v).xy; // le immagini a colori prendono meno grana
	c *= mix(texture(tCarta, v).rgb, vec3(1.), max(uCrudo, step(5., tipo.x) * step(tipo.y, 5.) * .72));
	c *= 1. - .22 * (1. - uCrudo) * (1. - uMargine) * smoothstep(.45, 1.05, length(v - .5) * 1.4);
	o = vec4(c, 1.);
}`;

/** due immagini in una volta: il disegno (colori) e le sue misure (numeri più precisi) */
export function doppia(w: number, h: number): WebGLRenderTarget {
	const t = new WebGLRenderTarget(w, h, { count: 2 });
	t.textures[1].type = HalfFloatType;
	t.textures[1].minFilter = t.textures[1].magFilter = NearestFilter;
	return t;
}

/** un'immagine finita, da guardare anche di sbieco e da lontano */
export function stampabile(w: number, h: number): WebGLRenderTarget {
	return new WebGLRenderTarget(w, h, {
		depthBuffer: false,
		generateMipmaps: true,
		minFilter: LinearMipmapLinearFilter,
		anisotropy: 8,
	});
}

const CIELO = new Float32Array([0, 0, 0, 900]);
/** pulisce una "doppia": carta bianca, e il cielo più lontano di tutto. Così non serve disegnarlo */
export function sgombra(R: WebGLRenderer, a: WebGLRenderTarget) {
	R.setRenderTarget(a);
	R.clear();
	const gl = R.getContext() as WebGL2RenderingContext;
	gl.clearBufferfv(gl.COLOR, 1, CIELO);
}

export interface Passata {
	/** spessore della penna in punti */
	penna: number;
	tremito: number;
	/** proporzioni della finestra */
	aspetto: number;
	/** 1 = il disegno sfuma prima del bordo del foglio */
	margine?: number;
	/** 1 = senza pergamena: la aggiungerà chi lo usa */
	crudo?: number;
	/** quanto si corre, da 0 a 1 */
	corsa?: number;
}

export class Disegno {
	private readonly scena = new Scene();
	private readonly camera = new Camera();
	private readonly u: Record<string, IUniform>;
	private readonly materiale: ShaderMaterial;
	private readonly piano = new PlaneGeometry(2, 2);

	constructor(
		readonly pergamena: Texture,
		rumore: Texture,
		velo: IUniform,
	) {
		this.u = {
			tDisegno: { value: null },
			tMisura: { value: null },
			tCarta: { value: pergamena },
			tRumore: { value: rumore },
			uPunti: { value: new Vector2() },
			uPenna: { value: 1 },
			uTremito: { value: 0 },
			uMargine: { value: 0 },
			uCrudo: { value: 0 },
			uVelo: velo,
			uCorsa: { value: 0 },
			uAspetto: { value: 1.78 },
		};
		this.materiale = new ShaderMaterial({
			glslVersion: GLSL3,
			vertexShader: passante,
			fragmentShader: inchiostro,
			depthTest: false,
			depthWrite: false,
			uniforms: this.u,
		});
		const q = new Mesh(this.piano, this.materiale);
		q.frustumCulled = false;
		this.scena.add(q);
	}

	/** dalla doppia allo schermo (a = null) o a un'altra immagine */
	stampa(R: WebGLRenderer, da: WebGLRenderTarget, a: WebGLRenderTarget | null, p: Passata) {
		const { u } = this;
		u.tDisegno.value = da.textures[0];
		u.tMisura.value = da.textures[1];
		u.uPunti.value.set(da.width, da.height);
		u.uPenna.value = p.penna;
		u.uTremito.value = p.tremito;
		u.uAspetto.value = p.aspetto;
		u.uMargine.value = p.margine ?? 0;
		u.uCrudo.value = p.crudo ?? 0;
		u.uCorsa.value = p.corsa ?? 0;
		R.setRenderTarget(a);
		R.render(this.scena, this.camera);
	}

	libera() {
		this.materiale.dispose();
		this.piano.dispose();
	}
}
