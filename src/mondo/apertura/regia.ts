/**
 * La regia: una sola ripresa, senza stacchi. Tutto dipende dal tempo del film, quindi si può accelerare
 * con lo scroll, saltare avanti o riavvolgere per tornare all'inizio.
 */
import { limita, misto, sfuma } from '../numeri';
import { HZ, traccia, type Traccia } from './traccia';

type Chiave = readonly [secondo: number, valore: number];

/** tempi della ripresa in secondi: la penna tocca, la scritta dura, dopo si entra nel foglio e si arriva */
export const TEMPI = { tocca: 0.75, scrive: 6.4, dopo: 4.1, posa: 1.4 } as const;

export interface Inquadratura {
	/** centro inquadrato sul foglio */
	x: number;
	z: number;
	distanza: number;
	/** in gradi: alzo sul foglio, giro attorno, inclinazione, campo visivo */
	alzo: number;
	giro: number;
	rollio: number;
	campo: number;
	/** apertura dell'obiettivo */
	apertura: number;
	/** quanta profondità ha il disegno: 0 = piatto sulla carta, 1 = una finestra */
	profondo: number;
}

export interface Gesto {
	/** la punta della penna */
	x: number;
	y: number;
	z: number;
	/** ritardo della piuma sulla mano */
	lx: number;
	lz: number;
	/** 0 = mano che scrive, 1 = la penna si raddrizza e mostra la piuma */
	posa: number;
	/** 0 = sul foglio, 1 = appoggiata sul tavolo */
	via: number;
	/** a che punto è la scritta, da 0 a 1 */
	passo: number;
	/** quanto la punta tocca la carta */
	tocca: number;
}

const campana = (raggio: number, sigma: number) => {
	const pesi = Array.from({ length: 2 * raggio + 1 }, (_, k) => Math.exp(-0.5 * ((k - raggio) / sigma) ** 2));
	const somma = pesi.reduce((a, b) => a + b, 0);
	return pesi.map((p) => p / somma);
};

/** legge una lista di valori anche fra un campione e l'altro */
const leggi = (a: Float32Array, i: number) => {
	const x = limita(i, 0, a.length - 1.001);
	const k = Math.floor(x);
	return a[k] + (a[k + 1] - a[k]) * (x - k);
};

/** movimento da braccio motorizzato: chiavi unite da rette e poi ammorbidite, mai uno scatto */
function pista(chiavi: readonly Chiave[], durata: number, morbido: number): (t: number) => number {
	const F = 60;
	const m = Math.ceil(morbido * 3 * F);
	const pesi = campana(m, morbido * F);
	const grezzo = (t: number) => {
		let i = 0;
		while (i < chiavi.length - 2 && chiavi[i + 1][0] < t) i++;
		const [a, x] = chiavi[i];
		const [b, y] = chiavi[i + 1];
		return x + (y - x) * limita((t - a) / (b - a));
	};
	const valori = Float32Array.from({ length: Math.ceil(durata * F) + 1 }, (_, i) =>
		pesi.reduce((s, p, k) => s + p * grezzo((i + k - m) / F), 0),
	);
	return (t) => leggi(valori, t * F);
}

/** la stessa lista, ammorbidita su `sigma` secondi */
function morbida(a: Float32Array, sigma: number): Float32Array {
	const m = Math.ceil(sigma * HZ * 3);
	const pesi = campana(m, sigma * HZ);
	return a.map((_, i) => pesi.reduce((s, p, k) => s + p * a[limita(i + k - m, 0, a.length - 1)], 0));
}

export class Regia {
	readonly traccia: Traccia;
	readonly durata: number;
	/** l'istante in cui il nome è finito */
	readonly fine: number;
	/** dove la camera si ferma ad aspettare: in alto, con foglio, codice, lettera, compasso e calamaio */
	readonly sosta = { x: 0, z: 0.3, distanza: 1, alzo: 87.5, giro: -1.6 };

	/** cammino della punta, della piuma che la segue e della camera */
	private readonly punta: readonly [Float32Array, Float32Array];
	private readonly piuma: readonly [Float32Array, Float32Array];
	private readonly occhio: readonly [Float32Array, Float32Array];
	private readonly k: Record<keyof Inquadratura | 'centro', (t: number) => number>;

	/**
	 * posa: da un punto della targa a uno del foglio. h0: la distanza da cui il foglio riempie la finestra.
	 * arrivo: la distanza finale, già dentro il disegno
	 */
	constructor(
		stretto: boolean,
		posa: (u: number, v: number) => readonly [number, number],
		h0: number,
		private readonly campo: number,
		private readonly arrivo: number,
	) {
		// la prima lettera si gusta, le ultime volano
		const ritmo = (a: number) => (i: number, n: number) => a * (1 + 2.9 * (i / (n - 1)) ** 1.15);
		const prova = traccia(stretto, ritmo(1));
		const T = (this.traccia = traccia(stretto, ritmo(prova.durata / TEMPI.scrive)));
		const punti = Array.from(T.u, (u, i) => posa(u, T.v[i]));
		this.punta = [Float32Array.from(punti, (p) => p[0]), Float32Array.from(punti, (p) => p[1])];
		this.piuma = [morbida(this.punta[0], 0.1), morbida(this.punta[1], 0.1)];
		this.occhio = [morbida(this.punta[0], 0.42), morbida(this.punta[1], 0.42)];

		const A = TEMPI.tocca;
		const B = (this.fine = A + T.durata);
		const F = (this.durata = B + TEMPI.dopo);
		const q = stretto ? 0.6 : 0.9;
		const largo = (gradi: number) => (campo * gradi) / 48;
		const p = (chiavi: readonly Chiave[], morbido: number) => pista(chiavi, F, morbido);
		this.k = {
			x: p([[0, 0.1 * q], [A + 1.2, 0.12 * q], [3.4, -0.18 * q], [B - 1, -0.05], [B, 0]], 0.34),
			z: p([[0, -0.05], [A + 1.4, -0.02], [3.2, 0.04], [B, 0.15]], 0.34),
			centro: p([[0, 0], [B - 1.5, 0], [B + 0.75, 1]], 0.3),
			distanza: p(
				[
					[0, 1.62 * q], [A, 1.7 * q], [A + 1.6, 2.05 * q], [3.6, 2.9 * q], [B - 1.35, 4.4 * q], [B + 0.05, h0 * 0.95],
					[B + 1.12, h0 * 1.74], [B + 1.46, h0 * 1.66], [F - 0.84, arrivo * 0.9], [F - 0.26, arrivo], [F, arrivo],
				],
				0.24,
			),
			alzo: p([[0, 17], [A + 0.8, 21], [3, 29], [B - 1.5, 41], [B, 61], [B + 1.05, 90], [F, 90]], 0.26),
			giro: p([[0, -34], [A + 1, -27], [3.4, -13], [B - 1, 1], [B, 7], [B + 0.9, 0], [F, 0]], 0.3),
			rollio: p([[0, -5], [3, -2], [B - 0.6, 3.5], [B + 0.9, 0], [F, 0]], 0.3),
			campo: p([[0, largo(25)], [3.4, largo(27)], [B - 1.2, largo(31)], [B + 0.9, campo], [F, campo]], 0.28),
			apertura: p([[0, 74], [3, 56], [B - 1, 34], [B + 0.6, 12], [B + 1.4, 4], [B + 1.8, 0], [F, 0]], 0.25),
			profondo: p([[0, 0], [B + 0.3, 0], [B + 1.44, 1], [F, 1]], 0.16),
		};
	}

	/** da quanto vive il mondo dentro il foglio, in secondi */
	vita = (t: number) => Math.max(0, t - this.fine - 0.1);

	inquadra(t: number): Inquadratura {
		const { k, durata } = this;
		const i = (t - TEMPI.tocca) * HZ;
		const c = k.centro(t);
		// le piste sono ammorbidite: si toglie il piccolo resto, così l'ultimo fotogramma è esattamente la tappa Inizio
		const resto = (k.distanza(durata) - this.arrivo) * sfuma(durata - 1, durata, t);
		return {
			x: (leggi(this.occhio[0], i) + k.x(t)) * (1 - c),
			z: (leggi(this.occhio[1], i) + k.z(t)) * (1 - c),
			distanza: k.distanza(t) - resto,
			alzo: Math.min(90, k.alzo(t)),
			giro: k.giro(t),
			rollio: k.rollio(t),
			campo: k.campo(t),
			apertura: Math.max(0, k.apertura(t)),
			profondo: limita(k.profondo(t)),
		};
	}

	/** dal film al tavolo: prima si allontana guardando in basso, poi raddrizza lo sguardo. alto = 1: ferma sul tavolo */
	solleva(q: Inquadratura, alto: number): Inquadratura {
		if (alto <= 0) return q;
		const s = this.sosta;
		const giu = 1 - alto;
		const mira = sfuma(0, 0.74, giu);
		const piega = sfuma(0.26, 1, giu);
		return {
			...q,
			x: misto(s.x, q.x, mira),
			z: misto(s.z, q.z, mira),
			distanza: Math.exp(misto(Math.log(s.distanza), Math.log(q.distanza), sfuma(0, 1, giu))),
			alzo: misto(s.alzo, q.alzo, piega),
			giro: misto(s.giro, q.giro, piega),
			rollio: misto(0, q.rollio, piega),
			campo: misto(this.campo, q.campo, sfuma(0.12, 1, giu)),
			apertura: misto(0, q.apertura, sfuma(0.34, 1, giu)),
		};
	}

	gesto(t: number): Gesto {
		const i = (t - TEMPI.tocca) * HZ;
		const n = this.traccia.u.length;
		const scende = Math.max(0, 1 - t / TEMPI.tocca) ** 2;
		const via = limita((t - this.fine) / TEMPI.posa);
		const scrive = i >= 0 && i < n - 1;
		const y = scende * 0.4 + (scrive ? leggi(this.traccia.alza, i) * 0.26 : 0);
		const x = leggi(this.punta[0], i);
		const z = leggi(this.punta[1], i);
		return {
			x: x + scende * 0.2,
			y,
			z: z - scende * 0.12,
			lx: leggi(this.piuma[0], i) - x,
			lz: leggi(this.piuma[1], i) - z,
			posa: sfuma(this.fine - 2.2, this.fine, t),
			via,
			passo: Math.max(-0.01, i / n),
			tocca: Math.max(0, 1 - y * 26) * Math.max(0, 1 - via * 30),
		};
	}
}
