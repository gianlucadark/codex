/**
 * L'inchiostro della scritta: due immagini calcolate all'inizio. "forma" dice quanto inchiostro c'è
 * (bordo fine e bombatura), "quando" in che istante la penna passa di lì.
 */
import {
	CanvasTexture,
	DoubleSide,
	Float32BufferAttribute,
	GLSL3,
	HalfFloatType,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	LinearFilter,
	LinearMipmapLinearFilter,
	NearestFilter,
	ShaderMaterial,
	Vector2,
	WebGLRenderTarget,
	type Texture,
	type WebGLRenderer,
} from 'three';
import { passante } from '../resa/disegno';
import { banco } from './banco';
import type { Traccia } from './traccia';

const sfocaF = /* glsl */ `
in vec2 v;
out vec4 o;
uniform sampler2D tA;
uniform vec2 uD;
uniform float uPrimo;
void main() {
	vec3 s = vec3(0.), w = vec3(0.);
	for (int i = -12; i <= 12; i++) {
		float x = float(i);
		vec3 g = exp(-x * x / vec3(5., 26., 90.));
		vec4 c = texture(tA, v + uD * x);
		s += g * (uPrimo > .5 ? vec3(c.a) : c.rgb);
		w += g;
	}
	o = vec4(s / w, 1.);
}`;
// ogni pezzetto del percorso colora ciò che gli sta più vicino: la profondità fa da misura della distanza
const quandoV = /* glsl */ `
in vec4 aAB;
in vec2 aT;
uniform vec2 uDim;
out vec2 p;
flat out vec4 ab;
flat out vec2 tt;
const float R = 34.;
void main() {
	vec2 a = aAB.xy, b = aAB.zw, d = b - a;
	float l = length(d);
	d = l > 1e-4 ? d / l : vec2(1., 0.);
	p = (position.x < 0. ? a - d * R : b + d * R) + vec2(-d.y, d.x) * position.y * R;
	ab = aAB;
	tt = aT;
	vec2 c = p / uDim * 2. - 1.;
	gl_Position = vec4(c.x, -c.y, 0., 1.);
}`;
const quandoF = /* glsl */ `
in vec2 p;
flat in vec4 ab;
flat in vec2 tt;
out vec4 o;
void main() {
	vec2 d = ab.zw - ab.xy;
	float f = clamp(dot(p - ab.xy, d) / max(dot(d, d), 1e-5), 0., 1.), r = length(p - ab.xy - d * f);
	if (r > 34.) discard;
	gl_FragDepth = r / 34.;
	o = vec4(mix(tt.x, tt.y, f), r / 34., 0., 1.);
}`;

export interface Inchiostro {
	forma: WebGLRenderTarget;
	quando: WebGLRenderTarget;
}

/** campioni della traccia per ogni segmento */
const PASSO = 2;

export function inchiostro(R: WebGLRenderer, scritta: HTMLCanvasElement, traccia: Traccia): Inchiostro {
	const { larga: w, alta: h } = traccia;
	const [tw, th] = [scritta.width, scritta.height];

	const nera = new CanvasTexture(scritta);
	nera.generateMipmaps = false;
	nera.minFilter = LinearFilter;
	const u = {
		tA: { value: nera as Texture },
		uD: { value: new Vector2(1 / tw, 0) },
		uPrimo: { value: 1 },
	};
	const sfoca = new ShaderMaterial({
		glslVersion: GLSL3,
		vertexShader: passante,
		fragmentShader: sfocaF,
		uniforms: u,
		depthTest: false,
	});
	const mezza = new WebGLRenderTarget(tw, th, { depthBuffer: false });
	const forma = new WebGLRenderTarget(tw, th, {
		depthBuffer: false,
		generateMipmaps: true,
		minFilter: LinearMipmapLinearFilter,
		anisotropy: 8,
	});

	const segna = new ShaderMaterial({
		glslVersion: GLSL3,
		vertexShader: quandoV,
		fragmentShader: quandoF,
		uniforms: { uDim: { value: new Vector2(w, h) } },
		side: DoubleSide,
	});
	const quando = new WebGLRenderTarget(w, h, {
		type: HalfFloatType,
		minFilter: NearestFilter,
		magFilter: NearestFilter,
	});
	const percorso = segmenti(traccia);

	banco(R, (passa) => {
		passa(sfoca, mezza);
		u.tA.value = mezza.texture;
		u.uD.value.set(0, 1 / th);
		u.uPrimo.value = 0;
		passa(sfoca, forma);
		R.setClearColor(0xffffff, 1);
		passa(segna, quando, percorso);
	});
	for (const x of [nera, mezza, sfoca, segna, percorso]) x.dispose();
	return { forma, quando };
}

/** il percorso della penna a pezzetti, solo dove tocca la carta */
function segmenti({ u, v, alza, larga: w, alta: h }: Traccia): InstancedBufferGeometry {
	const capi: number[] = [];
	const tempi: number[] = [];
	const n = u.length;
	for (let i = 0; i + 1 < n; i += PASSO) {
		const j = Math.min(n - 1, i + PASSO);
		if (alza[i] > 0.012 && alza[j] > 0.012) continue;
		capi.push(u[i] * w, v[i] * h, u[j] * w, v[j] * h);
		tempi.push(i / n, j / n);
	}
	const g = new InstancedBufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
	g.setIndex([0, 1, 2, 0, 2, 3]);
	g.setAttribute('aAB', new InstancedBufferAttribute(new Float32Array(capi), 4));
	g.setAttribute('aT', new InstancedBufferAttribute(new Float32Array(tempi), 2));
	g.instanceCount = tempi.length / 2;
	return g;
}
