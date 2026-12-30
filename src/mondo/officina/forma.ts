/**
 * Da un gesto qualunque a un'ala che può volare. Coordinate del foglio: x dal corpo verso fuori, y verso
 * il muso. Il gesto viene chiuso contro il corpo, riempito come una macchia d'inchiostro, e della macchia
 * si tiene il bordo: così anche uno scarabocchio che si incrocia dà un contorno solo e pulito.
 */
export type Punto = readonly [x: number, y: number];

/** fianco del corpo, dove si attaccano le ali */
export const FIANCO = 0.85;
/** da dove a dove un'ala può attaccarsi al corpo */
export const ATTACCO = { giu: -3.4, su: 3.4 } as const;
/** punti di ogni contorno */
const QUANTI = 120;
/** apertura minima di un'ala: sotto, la macchina sembrerebbe un pesce */
const APERTURA = 9.5;
/** mezza larghezza minima di ciò che si disegna */
const SPESSORE = 0.3;
/** passo della griglia su cui si riempie la macchia */
const PASSO = 0.22;

const limita = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const lontani = (a: Punto, b: Punto) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const lunghezza = (p: readonly Punto[]) => p.reduce((s, q, i) => (i ? s + lontani(p[i - 1], q) : 0), 0);

/** gli stessi punti, a distanze uguali */
export function pari(p: readonly Punto[], n: number, chiuso: boolean): Punto[] {
	const q = chiuso ? [...p, p[0]] : p;
	const tutta = lunghezza(q);
	if (!(tutta > 0)) return Array.from({ length: n }, () => p[0]);
	const passo = tutta / (chiuso ? n : n - 1);
	const esce: Punto[] = [];
	let fatta = 0;
	let j = 1;
	for (let i = 0; i < n; i++) {
		const meta = i * passo;
		while (j < q.length - 1 && fatta + lontani(q[j - 1], q[j]) < meta) fatta += lontani(q[j - 1], q[j++]);
		const [a, b] = [q[j - 1], q[j]];
		const f = limita((meta - fatta) / (lontani(a, b) || 1), 0, 1);
		esce.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
	}
	return esce;
}

/** il gesto dal lato destro, comunque sia stato fatto */
export function aDestra(p: readonly Punto[]): Punto[] {
	const lato = p.reduce((s, q) => s + q[0], 0) < 0 ? -1 : 1;
	return p.map(([x, y]) => [Math.max(FIANCO, x * lato), y]);
}

const area = (p: readonly Punto[]) =>
	p.reduce((s, [x, y], i) => {
		const [a, b] = p[(i + 1) % p.length];
		return s + (x * b - a * y) / 2;
	}, 0);

/**
 * Chiude il gesto contro il corpo. Un anello resta un anello; una linea che parte dalla spalla e finisce
 * lontano è il bordo d'attacco di un'ala, e il bordo d'uscita torna al corpo da sé.
 */
export function chiudi(gesto: readonly Punto[]): Punto[] {
	const p = aDestra(gesto);
	const [a, b] = [p[0], p[p.length - 1]];
	const largo = Math.max(...p.map((q) => q[0]));
	if (lontani(a, b) < 0.16 * lunghezza(p) && Math.min(a[0], b[0]) > FIANCO + 2.2) return p;
	const quota = (y: number) => limita(y, ATTACCO.giu, ATTACCO.su);
	let [ya, yb] = [quota(a[1]), quota(b[1])];
	// l'attacco non è mai più corto di così, o l'ala si reggerebbe su un punto
	const corda = 3.6;
	if (Math.abs(ya - yb) < corda) {
		const giu = p.reduce((s, q) => s + q[1], 0) / p.length < (ya + yb) / 2;
		// il capo più vicino al corpo resta dov'è, l'altro si sposta
		const fermoA = a[0] <= b[0];
		const verso = b[0] > largo * 0.6 || a[0] > largo * 0.6 ? -1 : (giu ? -1 : 1);
		if (fermoA) yb = ya + verso * corda;
		else ya = yb + verso * corda;
		const fuori = Math.max(0, Math.max(ya, yb) - ATTACCO.su) - Math.max(0, ATTACCO.giu - Math.min(ya, yb));
		ya -= fuori;
		yb -= fuori;
	}
	return [[FIANCO, ya], ...p, [FIANCO, yb]];
}

/** distanza da un segmento */
function daSegmento(x: number, y: number, [ax, ay]: Punto, [bx, by]: Punto) {
	const [dx, dy] = [bx - ax, by - ay];
	const f = limita(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
	return Math.hypot(x - ax - dx * f, y - ay - dy * f);
}

/** il bordo della macchia riempita dal poligono; di più macchie si tiene la più grande */
function bordo(poligono: readonly Punto[]): Punto[] {
	const p = pari(poligono, 150, true);
	// un anello lontano dal corpo si lega con un braccio
	const vicino = p.reduce((m, q) => (q[0] < m[0] ? q : m));
	const radice: Punto = [FIANCO, limita(vicino[1], ATTACCO.giu + 1, ATTACCO.su - 1)];
	const legato = vicino[0] < FIANCO + 0.2;

	const xs = p.map((q) => q[0]);
	const ys = [...p.map((q) => q[1]), radice[1]];
	const [x0, y0] = [FIANCO - 3 * PASSO, Math.min(...ys) - 1.6];
	const colonne = Math.ceil((Math.max(...xs) + 1.6 - x0) / PASSO) + 1;
	const righe = Math.ceil((Math.max(...ys) + 1.6 - y0) / PASSO) + 1;
	const campo = new Float32Array(colonne * righe);
	for (let r = 0; r < righe; r++) {
		for (let c = 0; c < colonne; c++) {
			const [x, y] = [x0 + c * PASSO, y0 + r * PASSO];
			let d = 1e9;
			let giri = 0;
			for (let i = 0; i < p.length; i++) {
				const [a, b] = [p[i], p[(i + 1) % p.length]];
				d = Math.min(d, daSegmento(x, y, a, b));
				if (a[1] <= y !== b[1] <= y) {
					const lato = (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]);
					if (b[1] > a[1] ? lato > 0 : lato < 0) giri += b[1] > a[1] ? 1 : -1;
				}
			}
			let v = giri ? Math.max(d, SPESSORE - d) : SPESSORE - d;
			if (!legato) v = Math.max(v, 1.1 - daSegmento(x, y, radice, vicino));
			// il bordo della griglia è sempre fuori: ogni contorno si chiude
			campo[r * colonne + c] = r && c && r < righe - 1 && c < colonne - 1 ? v : -1;
		}
	}

	// quadrati in marcia: ogni lato attraversato dà un punto, ogni quadrato lega due lati
	const segue = new Map<number, number>();
	const dove = new Map<number, Punto>();
	const punto = (k: number, m: number): number => {
		const id = k * 2 + (m === k + 1 ? 0 : 1);
		if (!dove.has(id)) {
			const f = campo[k] / (campo[k] - campo[m]);
			const [c, r] = [k % colonne, Math.floor(k / colonne)];
			dove.set(id, [x0 + (c + (id % 2 ? 0 : f)) * PASSO, y0 + (r + (id % 2 ? f : 0)) * PASSO]);
		}
		return id;
	};
	for (let r = 0; r < righe - 1; r++) {
		for (let c = 0; c < colonne - 1; c++) {
			const [a, b] = [r * colonne + c, r * colonne + c + 1];
			const [e, d] = [a + colonne, b + colonne];
			const caso = +(campo[a] > 0) | (+(campo[b] > 0) << 1) | (+(campo[d] > 0) << 2) | (+(campo[e] > 0) << 3);
			if (!caso || caso === 15) continue;
			// i quattro lati: sotto, destra, sopra, sinistra; si gira tenendo il pieno a sinistra
			const lati = [() => punto(a, b), () => punto(b, d), () => punto(e, d), () => punto(a, e)];
			const lega = (da: number, al: number) => segue.set(lati[da](), lati[al]());
			if (caso === 1) lega(0, 3);
			else if (caso === 2) lega(1, 0);
			else if (caso === 3) lega(1, 3);
			else if (caso === 4) lega(2, 1);
			else if (caso === 5) lega(0, 1), lega(2, 3);
			else if (caso === 6) lega(2, 0);
			else if (caso === 7) lega(2, 3);
			else if (caso === 8) lega(3, 2);
			else if (caso === 9) lega(0, 2);
			else if (caso === 10) lega(1, 2), lega(3, 0);
			else if (caso === 11) lega(1, 2);
			else if (caso === 12) lega(3, 1);
			else if (caso === 13) lega(0, 1);
			else lega(3, 0);
		}
	}
	let migliore: Punto[] = [];
	while (segue.size) {
		const giro: Punto[] = [];
		let k = segue.keys().next().value as number;
		while (segue.has(k)) {
			giro.push(dove.get(k)!);
			const dopo = segue.get(k)!;
			segue.delete(k);
			k = dopo;
		}
		if (Math.abs(area(giro)) > Math.abs(area(migliore))) migliore = giro;
	}
	return migliore;
}

/** toglie il tremito senza mangiare le punte */
function ammorbidisci(p: readonly Punto[], volte: number): Punto[] {
	let q = [...p];
	const n = q.length;
	for (let v = 0; v < volte; v++) {
		q = q.map(([x, y], i): Punto => {
			const [a, b] = [q[(i + n - 1) % n], q[(i + 1) % n]];
			const [ux, uy, wx, wy] = [x - a[0], y - a[1], b[0] - x, b[1] - y];
			const dritto = (ux * wx + uy * wy) / (Math.hypot(ux, uy) * Math.hypot(wx, wy) || 1);
			const k = 0.5 * limita(dritto, 0.12, 1);
			return [x + ((a[0] + b[0]) / 2 - x) * k, y + ((a[1] + b[1]) / 2 - y) * k];
		});
	}
	return q;
}

interface Ala {
	/** il gesto chiuso, e il contorno finito: stessi punti nello stesso ordine, si passa dall'uno all'altro */
	grezzo: Punto[];
	contorno: Punto[];
}

/** `null` se il gesto è troppo corto per dire qualcosa */
export function ala(gesto: readonly Punto[], spazio: { w: number; h: number }): Ala | null {
	if (gesto.length < 3 || lunghezza(gesto) < 4) return null;
	const chiuso = chiudi(gesto);
	const macchia = bordo(chiuso);
	if (macchia.length < 8) return null;

	// una prova timida diventa comunque un'ala; una troppo grande resta nel foglio
	const massima = spazio.w / 2;
	const largo = Math.max(...macchia.map((q) => q[0])) - FIANCO;
	const alto = Math.max(...macchia.map((q) => Math.abs(q[1])));
	const k = Math.min(Math.max(1, APERTURA / largo), (massima - FIANCO) / largo, spazio.h / 2 / alto);
	let c = ammorbidisci(pari(macchia, QUANTI * 2, true), 14).map(([x, y]): Punto => [FIANCO + Math.max(0, x - FIANCO) * k, y * k]);
	c = pari(c, QUANTI, true);
	if (area(c) < 0) c.reverse();

	let g = pari(chiuso, QUANTI, true);
	if (area(g) < 0) g.reverse();
	// il giro comincia dove i due contorni combaciano meglio
	let [scarto, minimo] = [0, Infinity];
	for (let s = 0; s < QUANTI; s++) {
		let d = 0;
		for (let i = 0; i < QUANTI; i += 4) d += lontani(g[(i + s) % QUANTI], c[i]);
		if (d < minimo) [scarto, minimo] = [s, d];
	}
	g = g.map((_, i) => g[(i + scarto) % QUANTI]);
	return { grezzo: g, contorno: c };
}

/** un contorno riletto dalla memoria del browser: solo se è davvero un'ala */
export function valido(c: unknown): c is Punto[] {
	return (
		Array.isArray(c) &&
		c.length >= 24 &&
		c.length <= 400 &&
		c.every((q) => Array.isArray(q) && q.length === 2 && q.every((n) => Number.isFinite(n) && Math.abs(n) < 40)) &&
		Math.abs(area(c as Punto[])) > 3
	);
}
