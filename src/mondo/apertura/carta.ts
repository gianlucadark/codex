/**
 * Carta fatta a mano, generata dalla scheda grafica: niente immagini da scaricare. Migliaia di fibre di
 * cotone (nastri curvi) una sull'altra, poi feltro, vergelle e luce radente già calcolata.
 */
import {
	DoubleSide,
	Float32BufferAttribute,
	GLSL3,
	HalfFloatType,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	ShaderMaterial,
	WebGLRenderTarget,
	type Texture,
	type Vector3,
	type WebGLRenderer,
} from 'three';
import { sorte } from '../numeri';
import { passante } from '../resa/disegno';
import { banco } from './banco';
import type { Uniformi } from './stanza';

/** lato del campione in unità del foglio (6 cm) */
export const CAMPIONE = 3;

const fibraV = /* glsl */ `
in vec4 aA, aB;
out vec3 q;
void main() {
	float u = position.x, a = aA.z, k = 0.;
	vec2 p = aA.xy, t = vec2(1., 0.);
	const int N = 14;
	float du = u / float(N);
	for (int i = 0; i < N; i++) {
		k += du;
		float g = a + aB.z * k + .42 * sin(k * 7. + aA.w * 40.) * abs(aB.z);
		t = vec2(cos(g), sin(g));
		p += t * du * aB.x;
	}
	float w = aB.y * (.75 + .5 * fract(aA.w * 7.3 + .5 * sin(k * 9. + aA.w * 60.))) * smoothstep(.5, .40, abs(u));
	p += vec2(-t.y, t.x) * position.y * w;
	float emerge = smoothstep(-.75, .55, sin(k * (4. + 5. * fract(aA.w * 13.)) + aA.w * 90.));
	q = vec3(position.y, aB.w * (.22 + .78 * emerge), aA.w);
	gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;
const fibraF = /* glsl */ `
in vec3 q;
out vec4 o;
void main() {
	float h = q.y * pow(max(0., 1. - q.x * q.x), .65);
	gl_FragDepth = 1. - h * .9;
	o = vec4(h, q.z, 1., 1.);
}`;
const altezzaF = /* glsl */ `
in vec2 v;
out vec4 o;
uniform sampler2D tF, tR;
void main() {
	vec4 f = texture(tF, v);
	float r1 = texture(tR, v * 3.).r - .5, r2 = texture(tR, v * 7. + .31).r - .5, r3 = texture(tR, v * 19. + .7).r - .5;
	float r4 = texture(tR, v * 43. + .2).r - .5, m = texture(tR, v * 2. + .5).r;
	float vergelle = cos(v.y * 6.28318 * 58. + r1 * 1.6) * .42 * smoothstep(.30, .62, m), filoni = 0.;
	for (int i = 0; i < 2; i++) {
		float d = abs(fract(v.x - .23 - float(i) * .5 + .5) - .5 + r1 * .004);
		filoni += exp(-d * d * 60000.);
	}
	o = vec4(f.r * 2.1 + r1 * 6.2 + r2 * 4.6 + r3 * 2.5 + r4 * .95 + vergelle - filoni * .9, f.g, f.b, 1.);
}`;
const cotturaF = /* glsl */ `
in vec2 v;
out vec4 o;
uniform sampler2D tH;
uniform float uPx;
uniform vec3 uS;
float H(vec2 d) { return textureLod(tH, v + d * uPx, 0.).r; }
void main() {
	vec4 c = texture(tH, v);
	float h = c.r;
	vec2 n = vec2(H(vec2(1., 0.)) - H(vec2(-1., 0.)), H(vec2(0., 1.)) - H(vec2(0., -1.))) * .5;
	vec2 l = normalize(vec2(uS.x, uS.z));
	float te = uS.y / length(uS.xz), om = 0.;
	for (int i = 1; i < 15; i++) {
		float d = 1.1 * pow(float(i), 1.35);
		om = max(om, (H(l * d) - h - d * te * .82) / (1. + d * .10));
	}
	float ao = 0.;
	for (int i = 0; i < 12; i++) {
		float a = float(i) * 2.39996, r = 1.5 + float(i) * 1.15;
		ao += max(0., H(vec2(cos(a), sin(a)) * r) - h) / r;
	}
	o = vec4(clamp(n * .42, -1., 1.) * .5 + .5, exp(-max(0., om) * 1.1) * (1. - min(.55, ao * .085)), c.g * c.b);
}`;

/** le fibre, ripetute dall'altra parte quando escono dal bordo: il campione si accosta a sé stesso */
function fibre(): InstancedBufferGeometry {
	const caso = sorte(7);
	const posto: number[] = [];
	const forma: number[] = [];
	const fibra = (lunga: number, larga: number, curva: number, alta: number) => {
		const x = caso();
		const y = caso();
		const verso = caso() * 6.2832;
		const k = caso();
		const r = lunga * 0.55;
		const oltre = (a: number) => (a < r ? [0, 1] : a > 1 - r ? [0, -1] : [0]);
		for (const dx of oltre(x)) {
			for (const dy of oltre(y)) {
				posto.push(x + dx, y + dy, verso, k);
				forma.push(lunga, larga, curva, alta);
			}
		}
	};
	// fibre sottili del fondo, fibre lunghe in superficie, qualche filaccia di straccio
	for (let i = 0; i < 17000; i++) {
		fibra(0.016 + 0.07 * caso() ** 1.8, 0.0003 + 0.0003 * caso(), (caso() - 0.5) * 3.4, 0.06 + 0.34 * caso());
	}
	for (let i = 0; i < 950; i++) {
		fibra(0.05 + 0.15 * caso() ** 1.7, 0.00038 + 0.00042 * caso() ** 2, (caso() - 0.5) * 4.2, 0.28 + 0.36 * caso());
	}
	for (let i = 0; i < 46; i++) {
		fibra(0.05 + 0.13 * caso(), 0.0008 + 0.001 * caso(), (caso() - 0.5) * 3.6, 0.58 + 0.3 * caso());
	}

	const PASSI = 18;
	const nastro: number[] = [];
	const facce: number[] = [];
	for (let i = 0; i <= PASSI; i++) {
		const u = i / PASSI - 0.5;
		nastro.push(u, -1, 0, u, 1, 0);
		const a = i * 2;
		if (i < PASSI) facce.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
	}
	const g = new InstancedBufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(nastro, 3));
	g.setIndex(facce);
	g.setAttribute('aA', new InstancedBufferAttribute(new Float32Array(posto), 4));
	g.setAttribute('aB', new InstancedBufferAttribute(new Float32Array(forma), 4));
	g.instanceCount = posto.length / 4;
	return g;
}

/** rilievo (rg), luce già calcolata (b) e pasta (a) di un campione di carta che si ripete */
export function carta(R: WebGLRenderer, lato: number, rumore: Texture, sole: Vector3): WebGLRenderTarget {
	const mat = (vertexShader: string, fragmentShader: string, uniforms: Uniformi = {}, depthTest = false) =>
		new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, depthTest, side: DoubleSide });
	const ripete = { wrapS: RepeatWrapping, wrapT: RepeatWrapping } as const;
	const mezzo = { ...ripete, type: HalfFloatType } as const;
	const intreccio = new WebGLRenderTarget(lato, lato, mezzo);
	const rilievo = new WebGLRenderTarget(lato, lato, { ...mezzo, depthBuffer: false });
	const finita = new WebGLRenderTarget(lato, lato, {
		...ripete,
		generateMipmaps: true,
		minFilter: LinearMipmapLinearFilter,
		anisotropy: 8,
		depthBuffer: false,
	});
	const g = fibre();
	const passate = [
		mat(fibraV, fibraF, {}, true),
		mat(passante, altezzaF, { tF: { value: intreccio.texture }, tR: { value: rumore } }),
		mat(passante, cotturaF, { tH: { value: rilievo.texture }, uPx: { value: 1 / lato }, uS: { value: sole } }),
	];
	banco(R, (passa) => {
		R.setClearColor(0x000000, 0);
		passa(passate[0], intreccio, g);
		passa(passate[1], rilievo);
		passa(passate[2], finita);
	});
	for (const x of [...passate, intreccio, rilievo, g]) x.dispose();
	return finita;
}
