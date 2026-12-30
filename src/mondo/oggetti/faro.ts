/** Lightship: una nave faro ormeggiata nel fiume. Il terminale è la vela. */
import {
	BufferGeometry,
	ConeGeometry,
	Float32BufferAttribute,
	PlaneGeometry,
	SphereGeometry,
	type Texture,
} from 'three';
import { GIRO, limita } from '../numeri';
import { cilindro, punto, type Cantiere } from '../scena/cantiere';
import type { Bottega, Oggetto } from './tipi';

const LUNGA = 27;
const bordo = (u: number) =>
	5 + 4.2 * (2 * u - 1) ** 2 + (u > 0.5 ? 2.2 * (2 * u - 1) ** 3 : 0);
const mezzaLarghezza = (u: number) => 4.3 * Math.sin(Math.PI * limita(u, 0.004, 0.996)) ** 0.55;

function scafo() {
	const sezioni = 30;
	const archi = 12;
	const p: number[] = [];
	const indici: number[] = [];
	for (let i = 0; i <= sezioni; i++) {
		const u = i / sezioni;
		const chiglia = -1.6 + 3.6 * Math.abs(2 * u - 1) ** 3;
		for (let j = 0; j <= archi; j++) {
			const a = (j / archi) * Math.PI;
			p.push(
				(u - 0.5) * (LUNGA + (1 - Math.sin(a)) * 3),
				bordo(u) - (bordo(u) - chiglia) * Math.sin(a) ** 0.75,
				mezzaLarghezza(u) * Math.cos(a),
			);
			if (i === sezioni || j === archi) continue;
			const n = i * (archi + 1) + j;
			indici.push(n, n + 1, n + archi + 1, n + 1, n + archi + 2, n + archi + 1);
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(p, 3));
	g.setIndex(indici);
	g.computeVertexNormals();
	return g;
}

function fasciame(nave: Cantiere) {
	const { scuro } = nave.mat;
	const orlo = (u: number, lato: number) => punto((u - 0.5) * (LUNGA + 3), bordo(u), lato * mezzaLarghezza(u));
	for (const lato of [-1, 1]) {
		for (let i = 0; i < 14; i++) {
			const a = orlo(i / 14, lato);
			const b = orlo((i + 1) / 14, lato);
			nave.trave(a, b, 0.3, scuro);
			for (const [giu, stringe] of [[1.5, 0.95], [2.9, 0.82]]) {
				nave.trave(
					punto(a.x * 0.985, a.y - giu, a.z * stringe + lato * 0.12),
					punto(b.x * 0.985, b.y - giu, b.z * stringe + lato * 0.12),
					0.09,
					scuro,
				);
			}
		}
	}
	for (let i = 2; i < 9; i++) {
		const a = orlo(i / 10, 1);
		const b = orlo(i / 10, -1);
		a.y -= 1.2;
		b.y -= 1.2;
		nave.trave(a, b, 0.28);
	}
}

function lanterna(nave: Cantiere, cima: number) {
	const { scuro, chiaro } = nave.mat;
	const l = nave.parte([0, cima, -0.9]);
	l.pezzo(cilindro(1.5, 1.2, 0.5, 12), scuro, [0, 0.2, 0]);
	for (let i = 0; i < 8; i++) {
		const x = Math.cos((i / 8) * GIRO) * 1.2;
		const z = Math.sin((i / 8) * GIRO) * 1.2;
		l.trave(punto(x, 0.4, z), punto(x, 3, z), 0.1);
	}
	l.pezzo(new SphereGeometry(0.7, 12, 8), chiaro, [0, 1.6, 0]);
	l.pezzo(new ConeGeometry(1.8, 1.5, 12), scuro, [0, 3.7, 0]);
	l.chiudi();
	const raggi = l.parte([0, 1.7, 0]);
	for (let i = 0; i < 16; i++) {
		const x = Math.cos((i / 16) * GIRO);
		const y = Math.sin((i / 16) * GIRO);
		const r = i % 2 ? 4.6 : 6.4;
		raggi.trave(punto(x * 2.6, y * 2.6, 0), punto(x * r, y * r, 0), 0.1, scuro);
	}
	raggi.chiudi();
	return raggi.gruppo;
}

export function faro({ c, centro, scala, nota }: Bottega, vela: Texture): Oggetto {
	const { scuro } = c.mat;
	const barca = c.parte();
	const w = 26;
	const h = 26 / 2.048 + 1.9;
	/** la linea dell'acqua, vista da qui */
	const acqua = (-0.7 - centro.y) / scala;

	const legno = barca.parte([0, acqua, 0]);
	legno.pezzo(scafo());
	fasciame(legno);
	legno.chiudi();

	// albero, pennoni e sartie
	const cima = h / 2 + 4.4;
	barca
		.trave(punto(0, acqua + 1, -0.9), punto(0, cima, -0.9), 0.5, scuro)
		.trave(punto(-w / 2 - 1, h / 2 + 0.1, -0.4), punto(w / 2 + 1, h / 2 + 0.1, -0.4), 0.32, scuro)
		.trave(punto(-w / 2 - 0.5, -h / 2 - 0.1, -0.4), punto(w / 2 + 0.5, -h / 2 - 0.1, -0.4), 0.28, scuro);
	for (const s of [-1, 1]) {
		barca
			.trave(punto(0, cima, -0.9), punto(s * (LUNGA / 2 + 0.9), acqua + bordo(s > 0 ? 1 : 0), 0), 0.09)
			.trave(punto(0, cima - 0.6, -0.9), punto(s * (w / 2 + 0.6), h / 2 + 0.1, -0.4), 0.07)
			.trave(punto((s * w) / 2, -h / 2, -0.4), punto(s * 9, acqua + 6, 0), 0.08);
	}
	barca.chiudi();

	const COLONNE = 26;
	const RIGHE = 12;
	const tela = new PlaneGeometry(w, h, COLONNE, RIGHE);
	const p = tela.getAttribute('position');
	const bersaglio = barca.vivo(tela, c.mat.immagine(vela, true));
	const gonfia = (ora: number) => {
		for (let i = 0; i < p.count; i++) {
			const x = w * ((i % (COLONNE + 1)) / COLONNE - 0.5);
			const y = h * (0.5 - Math.floor(i / (COLONNE + 1)) / RIGHE);
			const pancia = (1.9 + 0.28 * Math.sin(ora * 1.4)) * Math.cos((x / w) * 3.14) * Math.cos((y / h) * 3.14) ** 0.8;
			p.setXYZ(i, x * (1 - 0.012 * Math.cos((y / h) * 3.14)), y, pancia + 0.14 * Math.sin(x * 0.7 - ora * 3));
		}
		p.needsUpdate = true;
		tela.computeVertexNormals();
	};
	gonfia(0);

	const raggi = lanterna(barca, cima);
	barca.foglio(nota, 15, 2.44, [0, acqua + 3.1, 4.75]).rotation.x = 0.1;

	return {
		bersaglio,
		anima(ora) {
			barca.gruppo.rotation.z = Math.sin(ora * 0.8) * 0.028;
			barca.gruppo.position.y = Math.sin(ora * 0.8 + 1) * 0.3;
			gonfia(ora);
			// la luce pulsa a scatti, come disegnata su più fogli
			const scatto = Math.floor(ora * 5);
			raggi.rotation.z = scatto * 0.05;
			raggi.scale.setScalar(0.9 + 0.14 * Math.sin(scatto * 1.9));
		},
	};
}
