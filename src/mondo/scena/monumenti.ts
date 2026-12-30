/** Ciò che si incontra fra una tappa e l'altra: gli studi di Leonardo diventati luoghi. */
import {
	BufferGeometry,
	ConeGeometry,
	ExtrudeGeometry,
	Float32BufferAttribute,
	LatheGeometry,
	Path,
	Shape,
	Vector2,
	type Texture,
} from 'three';
import { GIRO } from '../numeri';
import { ingranaggio } from '../oggetti/comuni';
import { cilindro, punto, scatola, type Cantiere } from './cantiere';
import type { Riguardo } from './luoghi';
import { fiume, type Quota } from './rilievo';

export interface Contesto {
	c: Cantiere;
	quota: Quota;
	/** cerchi in cui non crescono alberi: ogni monumento aggiunge i suoi */
	riguardi: Riguardo[];
	caso: () => number;
	stretto: boolean;
}
type Moto = (ora: number) => void;

/** prima di Lightship si passa dentro un grande ingranaggio, mosso da due più piccoli */
export function ingranaggi({ c, quota, riguardi }: Contesto): Moto {
	const { medio, scuro } = c.mat;
	const z = -122;
	const x = fiume(z);
	const corona = c.parte([x, 16, z]);
	corona.pezzo(ingranaggio(19, 46, 15.6, 3.4)).pezzo(ingranaggio(16.6, 60, 15.1, 5.2, 0.5), scuro);
	for (let i = 0; i < 23; i++) {
		const px = Math.cos((i / 23) * GIRO) * 15.2;
		const py = Math.sin((i / 23) * GIRO) * 15.2;
		corona.trave(punto(px, py, -3.2), punto(px, py, 3.2), 0.32);
	}
	corona.chiudi();

	const fermi = c.parte();
	const pignoni = [-1, 1].map((s) => {
		const X = x + s * 28.2;
		const p = c.parte([X, 16, z]);
		p.pezzo(ingranaggio(7.2, 18, 1.2, 3), medio);
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * GIRO;
			p.pezzo(cilindro(1.35, 1.35, 3.7, 12).rotateX(Math.PI / 2), scuro, [Math.cos(a) * 4.3, Math.sin(a) * 4.3, 0]);
		}
		p.chiudi();
		const y = quota(X, z) - 4;
		for (const dz of [-3.4, 3.4]) {
			fermi.trave(punto(X, 17.5, z + dz), punto(x + s * 23.5, y - 3, z + dz * 2), 0.6);
			fermi.trave(punto(X, 17.5, z + dz), punto(x + s * 34, y, z + dz * 2), 0.6);
		}
		fermi.trave(punto(X, 16, z - 5), punto(X, 16, z + 5), 1);
		riguardi.push([x + s * 28, z, 13]);
		return p.gruppo;
	});
	fermi.chiudi();

	return (ora) => {
		corona.gruppo.rotation.z = ora * 0.16;
		pignoni.forEach((g, i) => (g.rotation.z = (-ora * 0.16 * 46) / 18 + i * 0.17));
	};
}

/** la vite aerea, sulla riva di Lightship */
export function viteAerea({ c, quota, riguardi }: Contesto): Moto {
	const { medio, scuro } = c.mat;
	const z = -212;
	const x = fiume(z) - 31;
	const base = c.parte([x, quota(x, z) + 1, z]);
	base.pezzo(cilindro(8.5, 9, 1.2, 28), medio, [0, 0.6, 0]).pezzo(cilindro(3, 3.4, 2.4, 16), scuro, [0, 2.2, 0]).chiudi();

	const PASSI = 110;
	const LARGA = 5;
	const punti: number[] = [];
	const indici: number[] = [];
	for (let i = 0; i <= PASSI; i++) {
		const u = i / PASSI;
		const raggio = 14.5 - 6 * u;
		for (let j = 0; j <= LARGA; j++) {
			const r = 0.5 + ((raggio - 0.5) * j) / LARGA;
			punti.push(Math.cos(u * 11) * r, 9 + u * 13 - Math.sin((j / LARGA) * 3.14) * 0.8, Math.sin(u * 11) * r);
			if (i === PASSI || j === LARGA) continue;
			const k = i * (LARGA + 1) + j;
			indici.push(k, k + 1, k + 6, k + 1, k + 7, k + 6);
		}
	}
	const tela = new BufferGeometry();
	tela.setAttribute('position', new Float32BufferAttribute(punti, 3));
	tela.setIndex(indici);
	tela.computeVertexNormals();

	const vite = base.parte();
	vite.pezzo(tela).trave(punto(0, 0, 0), punto(0, 25, 0), 0.45);
	for (let i = 0; i < 11; i++) {
		const u = i / 11;
		const raggio = 14.5 - 6 * u;
		const orlo = punto(Math.cos(u * 11) * raggio, 9 + u * 13, Math.sin(u * 11) * raggio);
		vite.trave(punto(0, 9 + u * 13, 0), orlo, 0.16).trave(punto(0, 2.2, 0), orlo, 0.07);
	}
	vite.chiudi();
	riguardi.push([x, z, 18]);
	return (ora) => (vite.gruppo.rotation.y = -ora * 0.9);
}

/** il ponte abitato, fra UXability e la sua estensione */
export function ponte({ c, riguardi, caso }: Contesto) {
	const { medio, scuro, chiaro, nero } = c.mat;
	const z = -318;
	const x = fiume(z);
	const strada = (px: number) => 27 - (px / 46) ** 2 * 11;
	const s = new Shape();
	s.moveTo(-46, -6);
	for (let i = 0; i <= 40; i++) s.lineTo(-46 + i * 2.3, strada(-46 + i * 2.3));
	s.lineTo(46, -6);
	s.lineTo(27, -6);
	for (let i = 0; i <= 40; i++) {
		const px = 27 - i * 1.35;
		s.lineTo(px, 22.5 - (px / 27) ** 2 * 28.5);
	}
	s.closePath();
	for (const [px, py, r] of [[-31, 12, 4.2], [31, 12, 4.2], [-37.5, 6, 2.6], [37.5, 6, 2.6]]) {
		s.holes.push(new Path().absarc(px, py, r, 0, GIRO, true));
	}
	const p = c.parte([x, 0, z]);
	p.pezzo(new ExtrudeGeometry(s, { depth: 11, bevelEnabled: false }).translate(0, 0, -5.5));
	for (let i = 0; i < 15; i++) {
		const px = -35 + i * 5;
		const y = strada(px);
		const h = 5 + caso() * 4;
		p.pezzo(scatola(4.6, h, 8), i % 2 ? medio : chiaro, [px, y + h / 2 - 0.4, 0]);
		p.pezzo(cilindro(0.1, 4.7, 2.6, 4).rotateY(Math.PI / 4).scale(0.72, 1, 1.25), scuro, [px, y + h + 0.9, 0]);
		for (const k of [-1.1, 1.1]) p.pezzo(scatola(0.9, 1.5, 8.3), nero, [px + k, y + 2.9, 0]);
	}
	p.chiudi();
	for (let k = -44; k <= 44; k += 11) riguardi.push([x + k, z, 9]);
}

/** dove sta la città di creta: le sue case le mette il bosco, che conosce il terreno */
export const CITTA = { x: fiume(-592) - 50, z: -592 } as const;

/** la cupola, la torre e i vasi ad asciugare sulla riva */
export function citta({ c, quota, riguardi }: Contesto) {
	const { medio, scuro } = c.mat;
	const { x, z } = CITTA;
	const d = c.parte([x, quota(x, z) - 2, z]);
	const cupola = Array.from({ length: 15 }, (_, i) => {
		const a = (i / 14) * 1.42;
		return new Vector2(Math.cos(a) * 8.6, Math.sin(a) * 11.5);
	});
	d.pezzo(cilindro(8, 8, 15, 8), medio, [0, 7, 0])
		.pezzo(new LatheGeometry(cupola, 8), scuro, [0, 14.5, 0])
		.pezzo(cilindro(1.3, 1.5, 4, 8), medio, [0, 27.5, 0])
		.pezzo(new ConeGeometry(1.7, 3, 8), scuro, [0, 31, 0])
		.pezzo(scatola(5, 27, 5), medio, [15, 12, 5])
		.pezzo(new ConeGeometry(3.9, 6, 4).rotateY(Math.PI / 4), scuro, [15, 28.5, 5])
		.chiudi();
	riguardi.push([x, z, 34]);

	const profilo = [
		[0, 0], [2.6, 0], [3, 0.6], [4.6, 3.4], [5, 5.6], [4, 8], [2.2, 9.6], [2, 10.8], [2.8, 11.8],
	].map(([a, b]) => new Vector2(a, b));
	const vasi = c.parte();
	for (const [dx, vz, scala] of [[-17, -556, 1.15], [-24, -566, 0.8], [-19, -578, 1]]) {
		const vx = fiume(vz) + dx;
		vasi.pezzo(new LatheGeometry(profilo, 26), medio, [vx, quota(vx, vz) - 0.3, vz], { scala });
		riguardi.push([vx, vz, 8]);
	}
	vasi.chiudi();
}

/** quattro portali, uno per gruppo di competenze: z, metà larghezza, altezza, spessore dell'architrave */
const PORTALI = [
	[-646, 13, 17.4, 3.8],
	[-664, 17, 26, 5.2],
	[-682, 21, 38.6, 6.8],
	[-700, 26, 55, 8.5],
];

export function portali({ c, quota, riguardi }: Contesto, titoli: readonly Texture[]) {
	const { medio, scuro, chiaro } = c.mat;
	const da = fiume(-606);
	const a = fiume(-724);
	PORTALI.forEach(([z, w, y, h], i) => {
		const p = c.parte();
		const x = da + ((a - da) * (-606 - z)) / 118;
		for (const s of [-1, 1]) {
			const X = x + s * w;
			const piede = Math.min(quota(X, z), 6) - 3;
			const alta = y - h / 2 - piede;
			p.pezzo(cilindro(h * 0.27, h * 0.32, alta, 18), medio, [X, piede + alta / 2, z]);
			p.pezzo(scatola(h * 0.82, h * 0.22, h * 0.82), scuro, [X, y - h / 2 - h * 0.1, z]);
			riguardi.push([X, z, 6]);
		}
		p.pezzo(scatola(w * 2 + h * 1.3, h, h * 0.7), chiaro, [x, y, z]);
		p.pezzo(scatola(w * 2 + h * 1.6, h * 0.16, h * 0.95), scuro, [x, y + h * 0.57, z]);
		p.scritta(titoli[i], h * 5.2, h * 0.87, [x, y, z + h * 0.36]);
		p.chiudi();
	});
}

/** l'insegna con il nome del carattere, retta da pali */
export function insegna({ c, quota, riguardi, stretto }: Contesto, scritta: Texture) {
	const z = -795;
	const x = fiume(z);
	const w = stretto ? 46 : 112;
	const passo = w * 0.092;
	const p = c.parte();
	p.scritta(scritta, w, w * 0.2, [x, 37, z]);
	for (let k = -5; k <= 5; k++) {
		const px = x + k * passo;
		// al centro niente pali: ci passa la camera
		const palo = Math.abs(k) > 1;
		if (palo) p.trave(punto(px, 47, z - 2), punto(px, quota(px, z - 2) - 1, z - 2), 0.3);
		if (k < 5) for (const y of [30, 45]) p.trave(punto(px, y, z - 2), punto(px + passo, y, z - 2), 0.2);
		if (palo) {
			riguardi.push([px, z - 2, 5]);
			p.trave(punto(px, 40, z - 2), punto(px, quota(px, z - 14) - 1, z - 14), 0.22);
		}
	}
	p.chiudi();
}

/** l'arco dei riconoscimenti, con un sigillo per premio */
export function arco({ c, riguardi, stretto }: Contesto, sigilli: readonly Texture[]) {
	const { medio, scuro, chiaro } = c.mat;
	const z = -880;
	const x = fiume(z);
	const s = new Shape();
	s.moveTo(-27, -4);
	s.lineTo(-27, 44);
	s.lineTo(27, 44);
	s.lineTo(27, -4);
	s.lineTo(11, -4);
	s.lineTo(11, 14);
	s.absarc(0, 14, 11, 0, Math.PI, false);
	s.lineTo(-11, -4);
	s.closePath();
	const a = c.parte([x, 0, z]);
	a.pezzo(new ExtrudeGeometry(s, { depth: 12, bevelEnabled: false, curveSegments: 30 }).translate(0, 0, -6))
		.pezzo(scatola(59, 1.8, 16), scuro, [0, 28, 0])
		.pezzo(scatola(61, 2.4, 17), scuro, [0, 45, 0]);
	for (const px of [-24, -14.5, 14.5, 24]) {
		a.pezzo(cilindro(1.5, 1.7, 26, 16), chiaro, [px, 13, 7.6])
			.pezzo(scatola(4.4, 1.6, 4.4), scuro, [px, 26.4, 7.6])
			.pezzo(scatola(4.8, 4, 4.8), medio, [px, -0.6, 7.6]);
	}
	const lato = stretto ? 9 : 13.4;
	const passo = stretto ? 9.4 : 17;
	sigilli.forEach((t, i) => a.scritta(t, lato, lato, [(i - (sigilli.length - 1) / 2) * passo, 36.4, 6.3]));
	a.chiudi();
	for (let k = -30; k <= 30; k += 15) riguardi.push([x + k, z, 12]);
}
