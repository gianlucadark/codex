/**
 * La penna d'oca, con le misure di una vera: canna tagliata a coltello, asta, barbe una per una.
 * Asse locale: y dalla punta verso l'alto, x di fianco, z dalla parte del taglio. Lunghezze in millimetri.
 */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, Vector3 } from 'three';
import { limita, sfuma, sorte } from '../numeri';
import { luce, materiale, type Uniformi } from './stanza';

/** da millimetri a unità del foglio (la penna è un po' più grande di quella di un'oca) */
const MM = 0.05 * 1.32;
/** raggio della canna e lunghezza dell'asta */
const CANNA = 2.55;
const FINE = 144;
/** quanto è spessa la parete della canna */
const PARETE = 0.36;

/** mezza apertura del taglio lungo la penna: dalla punta larga alla canna intera */
const TAGLIO: readonly (readonly [s: number, mezza: number])[] = [
	[0, 0.5], [0.4, 0.52], [1.2, 0.58], [2.5, 0.74], [4, 1.02], [5.2, 1.36], [6.2, 1.9], [7.1, 2.65], [8, 3.35],
	[9.2, 3.85], [11, 4.12], [13.5, 4.35], [16.5, 4.85], [19.5, 5.9], [21.6, 7.2], [22.6, Math.PI * CANNA], [400, Math.PI * CANNA],
];
function apertura(s: number) {
	let i = 0;
	while (i < TAGLIO.length - 2 && TAGLIO[i + 1][0] < s) i++;
	const [a, b] = [TAGLIO[i], TAGLIO[i + 1]];
	return a[1] + (b[1] - a[1]) * limita((s - a[0]) / (b[0] - a[0]));
}

/** l'asta: raggio che si assottiglia e curva dolce all'indietro */
const raggio = (s: number) => CANNA * (1 - 0.88 * limita((s - 30) / (FINE - 30)) ** 0.85);
const asse = (s: number) => {
	const k = Math.max(0, s - 22) / (FINE - 22);
	return new Vector3(2.5 * k * k, s, CANNA - 0.83 - 14 * k * k);
};
const tangente = (s: number) => asse(s + 0.5).sub(asse(s - 0.5)).normalize();

/** un punto della canna: s lungo la penna, v attorno (da -1 a 1), sulla faccia fuori o dentro */
function sullaCanna(s: number, v: number, dentro: boolean) {
	let mezza = 0;
	for (let k = -3; k <= 3; k++) mezza += apertura(Math.max(0, s + k * 0.28)) / 7;
	const giro = v * Math.min(mezza / CANNA, Math.PI) * (1 + 0.01 * Math.sin(s * 5.1) * Math.sin(s * 1.7));
	const spessa = dentro ? Math.min(PARETE, raggio(s) * 0.5) * sfuma(-0.4, 1.4, s + 0.3) : 0;
	const r = (raggio(s) - spessa) * (1 + 0.02 * Math.cos(2 * giro));
	const a = asse(s);
	const piega = 0.013 * Math.max(0, 8 - s) ** 2;
	return new Vector3(a.x + Math.sin(giro) * r, s, a.z - Math.cos(giro) * r + (0.83 - 0.013 * 64 + piega));
}

function canna(): BufferGeometry {
	const lungo: number[] = [];
	for (let i = 0; i < 70; i++) lungo.push(24 * (i / 70) ** 1.15);
	for (let i = 0; i <= 46; i++) lungo.push(24 + (FINE - 24) * (i / 46) ** 1.2);
	const ATTORNO = 40;
	const punti: number[] = [];
	const q: number[] = [];
	const facce: number[] = [];
	for (const d of [0, 1]) {
		for (const s of lungo) {
			for (let j = 0; j <= ATTORNO; j++) {
				const v = (j / ATTORNO) * 2 - 1;
				const p = sullaCanna(s, v, d === 1);
				punti.push(p.x * MM, p.y * MM, p.z * MM);
				q.push(s, v, d, 0);
			}
		}
	}
	const id = (d: number, i: number, j: number) => (d * lungo.length + i) * (ATTORNO + 1) + j;
	for (let i = 0; i < lungo.length - 1; i++) {
		for (let j = 0; j < ATTORNO; j++) {
			const [a, b, c, e] = [id(0, i, j), id(0, i, j + 1), id(0, i + 1, j), id(0, i + 1, j + 1)];
			facce.push(a, b, c, b, e, c);
			if (lungo[i] >= 60) continue;
			const [a1, b1, c1, e1] = [id(1, i, j), id(1, i, j + 1), id(1, i + 1, j), id(1, i + 1, j + 1)];
			facce.push(a1, c1, b1, b1, c1, e1);
		}
		if (lungo[i] >= 23) continue;
		// i due orli del taglio
		for (const j of [0, ATTORNO]) {
			const [a, c, a1, c1] = [id(0, i, j), id(0, i + 1, j), id(1, i, j), id(1, i + 1, j)];
			facce.push(...(j ? [a, a1, c, c, a1, c1] : [a, c, a1, c, c1, a1]));
		}
	}
	for (let j = 0; j < ATTORNO; j++) {
		facce.push(id(0, 0, j), id(1, 0, j), id(0, 0, j + 1), id(0, 0, j + 1), id(1, 0, j), id(1, 0, j + 1));
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(punti, 3));
	g.setAttribute('aQ', new Float32BufferAttribute(q, 4));
	g.setIndex(facce);
	g.computeVertexNormals();
	return g;
}

function vessillo(): BufferGeometry {
	const caso = sorte(23);
	const pos: number[] = [];
	const nor: number[] = [];
	const tan: number[] = [];
	const q: number[] = [];
	const facce: number[] = [];

	/** una barba: un nastro stretto lungo i punti dati */
	const nastro = (punti: Vector3[], largo: (u: number) => number, piano: Vector3, piuma: 0 | 1) => {
		const base = pos.length / 3;
		const sorteggio = caso();
		punti.forEach((p, i) => {
			const t = punti[Math.min(punti.length - 1, i + 1)].clone().sub(punti[Math.max(0, i - 1)]).normalize();
			const l = piano.clone().cross(t).normalize();
			const N = t.clone().cross(l).normalize();
			const u = i / (punti.length - 1);
			for (const k of [-1, 1]) {
				const P = p.clone().addScaledVector(l, k * largo(u)).addScaledVector(N, k * 0.05);
				pos.push(P.x * MM, P.y * MM, P.z * MM);
				nor.push(N.x, N.y, N.z);
				tan.push(t.x, t.y, t.z);
				q.push(u, k, sorteggio, piuma);
			}
			const a = base + i * 2;
			if (i < punti.length - 1) facce.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
		});
	};

	// strappi: dove le barbe si separano, come in una penna usata
	const strappi = [-1, 1].map(() => Array.from({ length: 5 }, () => ({ s: 52 + 82 * caso(), a: 0.05 + 0.13 * caso() })));
	const PUNTI = 9;
	for (const lato of [-1, 1]) {
		const sinistra = lato < 0;
		for (let s = 37; s < FINE - 1; s += 0.36) {
			const lungo = tangente(s);
			const fianco = new Vector3(1, 0, 0).addScaledVector(lungo, -lungo.x).normalize();
			const fronte = fianco.clone().cross(lungo).normalize();
			const f = (s - 37) / (FINE - 37);
			const pieno = sfuma(-0.02, 0.16, f) * (1 - 0.42 * sfuma(0.62, 1, f));
			const coda = f > 0.93 ? 1 - (0.35 * (f - 0.93)) / 0.07 : 1;
			const passo = ((sinistra ? 11.5 : 27) * pieno * (0.96 + 0.08 * caso()) * coda) / (PUNTI - 1);
			const a0 = (sinistra ? 0.62 : 0.84) - 0.4 * f ** 1.4 + 0.03 * (caso() - 0.5);
			let strappo = 0;
			for (const k of strappi[sinistra ? 0 : 1]) strappo += k.a * Math.sign(s - k.s) * Math.exp(-Math.abs(s - k.s) / 5);

			const p = asse(s).addScaledVector(fianco, lato * raggio(s) * 0.8).addScaledVector(fronte, -raggio(s) * 0.15);
			const punti: Vector3[] = [];
			for (let i = 0; i < PUNTI; i++) {
				punti.push(p.clone());
				const u = i / (PUNTI - 1);
				const a = a0 * (1 - 0.42 * u) - strappo * u * 0.9;
				p.addScaledVector(fianco, lato * Math.sin(a) * passo)
					.addScaledVector(lungo, Math.cos(a) * passo)
					.addScaledVector(fronte, (-0.16 - 0.34 * u) * passo * (sinistra ? 0.5 : 1));
			}
			nastro(punti, (u) => 0.44 - 0.2 * u, fronte, 0);
		}
	}

	// piumino alla base
	for (let i = 0; i < 84; i++) {
		const s = 30 + 13 * caso() ** 0.8;
		const lato = caso() < 0.5 ? -1 : 1;
		const passo = (4 + 5.5 * caso()) / 8;
		const gira = caso() * 1.1 - 0.2;
		const sporge = (caso() - 0.5) * 1.6;
		const p = asse(s).add(new Vector3(lato * raggio(s) * 0.8, 0, 0));
		const punti: Vector3[] = [];
		for (let k = 0; k < PUNTI; k++) {
			punti.push(p.clone());
			const u = k / (PUNTI - 1);
			const a = 0.9 + gira * u + 0.5 * Math.sin(u * 7 + i);
			const z = sporge * 0.4 + 0.35 * Math.sin(u * 5 + i * 2.1);
			p.addScaledVector(new Vector3(lato * Math.sin(a), Math.cos(a) * 0.8, z), passo);
		}
		nastro(punti, (u) => 0.07 * (1 - 0.6 * u), new Vector3(0, 0, 1), 1);
	}

	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(pos, 3));
	g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
	g.setAttribute('aT', new Float32BufferAttribute(tan, 3));
	g.setAttribute('aQ', new Float32BufferAttribute(q, 4));
	g.setIndex(facce);
	return g;
}

// tutta la penna si flette un poco quando la mano cambia direzione
const vertice = (barbe: boolean) => /* glsl */ `
in vec4 aQ;
${barbe ? 'in vec3 aT;' : ''}
uniform vec2 uFlette;
uniform float uOra;
out vec3 vP, vN, vT, vL;
out vec4 vQ;
void main() {
	vec3 p = position;
	float k = max(0., p.y - 2.2) / 11.;
	p.xz += uFlette * k * k * 3.2;
	${barbe ? 'p.z += sin(uOra * 7. + position.y * 2.1 + aQ.z * 3.) * .012 * aQ.x * aQ.x * (1. + 14. * length(uFlette));' : ''}
	vL = p;
	vec4 w = modelMatrix * vec4(p, 1.);
	vP = w.xyz;
	vN = mat3(modelMatrix) * normal;
	vT = mat3(modelMatrix) * ${barbe ? 'aT' : 'vec3(0., 1., 0.)'};
	vQ = aQ;
	gl_Position = projectionMatrix * viewMatrix * w;
}`;

const cannaF = /* glsl */ `
in vec3 vP, vN, vT, vL;
in vec4 vQ;
out vec4 o;
${luce}
uniform vec3 uVista;
void main() {
	vec3 V = normalize(uOcchio - vP), N = normalize(vN);
	if (dot(N, V) < 0.) N = -N;
	float s = vQ.x, v = vQ.y, interno = step(.5, vQ.z);
	// venature lunghe della cheratina, segni del coltello, inchiostro salito nella punta
	float giro = v * 2.2 * min(1., s / 20. + .2);
	float ven = rum(vec2(giro * .9, s * .006)), ven2 = rum(vec2(giro * 2.7 + .3, s * .013)), chi = rum(vec2(giro * .30 + .1, s * .034 + .6));
	float liv = s + (chi - .5) * 6.5 + (ven2 - .5) * 2.2;
	float tinta = 1. - smoothstep(5.4, 5.9, liv), velo = 1. - smoothstep(5.0, 10.5, liv + interno * -2.);
	float fessura = (1. - smoothstep(.030, .055, abs(v + (chi - .5) * .03) * min(1.9, .5 + s * .22))) * step(s, 10.5) * (1. - interno);
	vec3 cor = mix(vec3(.96, .925, .855), vec3(.83, .755, .645), smoothstep(.28, .76, ven * .6 + ven2 * .4));
	cor = mix(cor, vec3(.97, .955, .92), smoothstep(22., 60., s) * .8);
	cor *= mix(vec3(1.), vec3(.54, .42, .30), velo * .62);
	float ink = max(tinta, fessura * .92);
	cor = mix(cor * cor, vec3(.012, .0068, .005), ink);
	N = normalize(N + vec3(ven2 - .5, 0., chi - .5) * .16 * (1. - tinta));

	float nl = dot(N, uSole), fronte = max(0., nl * .8 + .2);
	float attraverso = pow(max(0., -nl * .75 + .35), 1.2) * (1. - ink) * mix(1., .45, interno);
	float incavo = mix(1., .42 + .3 * smoothstep(8., 0., s), interno);
	vec3 rimbalzo = vec3(.60, .52, .40) * max(0., -N.y) * .60 * smoothstep(0., .5, vP.y);
	vec3 L = LUCE * (fronte * .95 + attraverso * vec3(1.0, .90, .72) * .92) * incavo + (CIELO * (.8 + .5 * N.y) + rimbalzo) * incavo;
	float ruvida = mix(.16, .02, tinta) + interno * .1 * (1. - tinta), F = .045 + .955 * pow(1. - max(0., dot(N, V)), 5.);
	float filo = 1. - pow(dot(normalize(vT), normalize(V + uSole)), 2.);
	vec3 lampo = stanza(reflect(-V, N), ruvida, 1.) * F * mix(.62, 1., tinta) * incavo;
	lampo += LUCE * pow(max(0., filo), 220.) * .22 * (1. - tinta) * step(0., nl);
	o = vec4(cor * L + lampo, cerchio(vP, uVista));
}`;

const barbeF = /* glsl */ `
in vec3 vP, vN, vT, vL;
in vec4 vQ;
out vec4 o;
${luce}
uniform vec3 uVista;
uniform float uPiumino;
void main() {
	vec3 V = normalize(uOcchio - vP), N = normalize(vN), T = normalize(vT);
	if (dot(N, V) < 0.) N = -N;
	float u = vQ.x, k = vQ.y, caso = vQ.z, piuma = step(.5, vQ.w);
	if (piuma > .5 && u > uPiumino) discard; // da lontano il piumino è più sottile di un punto: si ritira
	float chi = rum(vec2(vL.y * .05, vL.x * .11));
	vec3 cor = mix(vec3(.90, .875, .83), vec3(.80, .765, .70), caso * .55 + (1. - u) * .25);
	cor = mix(cor, vec3(.50, .43, .35), smoothstep(.52, .78, chi) * smoothstep(.15, .9, u) * .55);
	cor *= .95 + .05 * sin(u * 260. + k * 4.);
	float nl = dot(N, uSole), fronte = max(0., nl * .72 + .28), attraverso = max(0., -nl * .72 + .30);
	float th = dot(T, normalize(V + uSole)), seta = pow(max(0., 1. - th * th), 60.) * .20;
	float chiuso = mix(.60, 1., smoothstep(0., .22, u)) * (.86 + .14 * k);
	vec3 L = LUCE * (fronte * .92 + attraverso * vec3(1.05, .88, .66) * .95) * chiuso + CIELO * (1.05 + .35 * N.y);
	o = vec4(cor * L + LUCE * seta * (.5 + .5 * caso) + piuma * .10 * LUCE, cerchio(vP, uVista));
}`;

export function penna(u: Uniformi): Group {
	const g = new Group();
	g.add(new Mesh(canna(), materiale(cannaF, u, vertice(false))), new Mesh(vessillo(), materiale(barbeF, u, vertice(true))));
	for (const m of g.children as Mesh<BufferGeometry, ReturnType<typeof materiale>>[]) {
		m.material.side = DoubleSide;
		m.frustumCulled = false;
	}
	g.matrixAutoUpdate = false;
	return g;
}
