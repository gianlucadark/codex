/**
 * Il cammino della penna sul nome: è la stessa targa appesa nel cielo della prima tappa.
 * In lettere.json ci sono i tratti di ogni lettera, presi sullo scheletro del carattere e messi
 * nell'ordine in cui si scrivono a mano; le coordinate sono il doppio di quelle della targa larga.
 */
import { TARGA } from '../disegni';
import { limita } from '../numeri';
import lettere from './lettere.json';

type Punto = readonly [x: number, y: number];

const TRATTI = lettere.tratti as unknown as readonly (readonly (readonly Punto[])[])[];
/** dove cade ogni parola nelle due impaginazioni */
const { largo: LARGO, alto: ALTO } = lettere.parole;
/** le lettere di "Gianluca": da qui in poi comincia il cognome, che in finestra stretta va a capo */
const NOME = 8;

export interface Traccia {
	/** un campione ogni 1/HZ secondi, in quote della targa (da 0 a 1) */
	readonly u: Float32Array;
	readonly v: Float32Array;
	/** altezza della punta dal foglio: 0 = scrive */
	readonly alza: Float32Array;
	/** secondi */
	readonly durata: number;
	/** misure della targa */
	readonly larga: number;
	readonly alta: number;
}
export const HZ = 120;
/** distanza fra due punti del tratto, in punti della targa */
const PASSO = 1.5;

/** una curva morbida che passa per tutti i punti (Catmull-Rom centripeta), a passi uguali */
function liscia(p: readonly Punto[]): Punto[] {
	const n = p.length;
	const oltre = (a: Punto, b: Punto): Punto => [2 * a[0] - b[0], 2 * a[1] - b[1]];
	const q = [oltre(p[0], p[1]), ...p, oltre(p[n - 1], p[n - 2])];
	const fitti: Punto[] = [];
	for (let i = 1; i < n; i++) {
		const [A, B, C, D] = q.slice(i - 1, i + 3);
		const nodo = (a: Punto, b: Punto) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
		const k1 = nodo(A, B);
		const k2 = k1 + nodo(B, C);
		const k3 = k2 + nodo(C, D);
		const fra = (a: Punto, b: Punto, ta: number, tb: number, t: number): Punto => {
			const f = (t - ta) / (tb - ta);
			return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
		};
		for (let s = 0; s < 14; s++) {
			const t = k1 + ((k2 - k1) * s) / 14;
			const a = fra(A, B, 0, k1, t);
			const b = fra(B, C, k1, k2, t);
			const c = fra(C, D, k2, k3, t);
			fitti.push(fra(fra(a, b, 0, k2, t), fra(b, c, k1, k3, t), k1, k2, t));
		}
	}
	fitti.push(p[n - 1]);

	const pari: Punto[] = [fitti[0]];
	let resto = PASSO;
	for (let i = 1; i < fitti.length; i++) {
		let a = fitti[i - 1];
		const b = fitti[i];
		let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
		while (d >= resto) {
			a = [a[0] + ((b[0] - a[0]) * resto) / d, a[1] + ((b[1] - a[1]) * resto) / d];
			pari.push(a);
			resto = PASSO;
			d = Math.hypot(b[0] - a[0], b[1] - a[1]);
		}
		resto -= d;
	}
	return pari;
}

/** quanto è stretta la curva in un punto: la mano rallenta lì */
function curvatura(p: readonly Punto[], j: number) {
	const q = p[j];
	const a = p[Math.max(0, j - 4)];
	const c = p[Math.min(p.length - 1, j + 4)];
	const giro = Math.atan2(c[1] - q[1], c[0] - q[0]) - Math.atan2(q[1] - a[1], q[0] - a[0]);
	return Math.abs(Math.atan2(Math.sin(giro), Math.cos(giro))) / 6;
}

/** ritmo di una mano vera: veloce nei tratti dritti, lenta nelle curve strette, piccole pause in aria */
export function traccia(stretto: boolean, ritmo: (lettera: number, quante: number) => number): Traccia {
	const [larga, alta] = stretto ? TARGA.stretto : TARGA.largo;
	const posa = (lettera: number, [x, y]: Punto): Punto => {
		if (!stretto) return [x / 2, y / 2];
		const p = lettera < NOME ? 0 : 1;
		const k = ALTO.corpo[p] / LARGO.corpo;
		return [ALTO.x[p] + (x / 2 - LARGO.x[p]) * k, ALTO.base[p] + (y / 2 - LARGO.base) * k];
	};
	const k = stretto ? 1 / 1.4 : 1;
	const passi: { t: number; p: Punto; su: number }[] = [];
	let t = 0;
	let prima: Punto | null = null;

	TRATTI.forEach((tratti, i) => {
		const svelta = ritmo(i, TRATTI.length);
		for (const tratto of tratti) {
			const p = liscia(tratto.map((q) => posa(i, q)));
			const n = p.length;
			if (prima) {
				// in aria da un tratto all'altro: all'inizio, da vicino, la mano si alza meno e più piano
				const [ax, ay] = prima as Punto;
				const [bx, by] = p[0];
				const d = Math.hypot(bx - ax, by - ay) * k;
				const calma = (1 - i / (TRATTI.length - 1)) ** 2;
				const dura = (0.085 + 0.2 * calma + d / 1150) / svelta ** 0.75;
				const su = Math.min(1, 0.16 + d / 260) * (1 - 0.52 * calma);
				for (let s = 1; s < 16; s++) {
					const f = s / 16;
					const e = f * f * (3 - 2 * f);
					t += dura / 16;
					passi.push({ t, p: [ax + (bx - ax) * e, ay + (by - ay) * e], su: su * Math.sin(Math.PI * f) ** 1.2 });
				}
				t += dura / 16;
			}
			p.forEach((q, j) => {
				if (j) {
					const bordo = Math.min(j, n - j) * PASSO * k;
					const curva = limita((0.022 / Math.max(curvatura(p, j) / k, 1e-4)) ** (1 / 3), 0.34, 1.25);
					t += (PASSO * k) / (330 * curva * (0.42 + 0.58 * Math.min(1, bordo / 11)) * svelta);
				}
				passi.push({ t, p: q, su: 0 });
			});
			prima = p[n - 1];
		}
	});

	// gli stessi passi, letti a intervalli di tempo uguali
	const N = Math.ceil(t * HZ) + 1;
	const [u, v, alza] = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
	let j = 0;
	for (let i = 0; i < N; i++) {
		const ora = i / HZ;
		while (j < passi.length - 2 && passi[j + 1].t < ora) j++;
		const [a, b] = [passi[j], passi[j + 1]];
		const f = limita((ora - a.t) / Math.max(1e-6, b.t - a.t));
		u[i] = (a.p[0] + (b.p[0] - a.p[0]) * f) / larga;
		v[i] = (a.p[1] + (b.p[1] - a.p[1]) * f) / alta;
		alza[i] = a.su + (b.su - a.su) * f;
	}
	return { u, v, alza, durata: t, larga, alta };
}
