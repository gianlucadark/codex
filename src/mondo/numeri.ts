/** Piccola matematica condivisa. Nessuna dipendenza: la usano anche i moduli senza Three.js. */

export const GIRO = Math.PI * 2;

export const limita = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));

/** passaggio morbido da 0 a 1 fra a e b (che possono anche essere in ordine inverso) */
export const sfuma = (a: number, b: number, x: number) => {
	const t = limita((x - a) / (b - a));
	return t * t * (3 - 2 * t);
};

export const misto = (a: number, b: number, t: number) => a + (b - a) * t;

/** resto sempre positivo: serve al giro che ricomincia */
export const modulo = (x: number, n: number) => ((x % n) + n) % n;

/** avvicina x alla meta con la stessa prontezza a qualunque numero di fotogrammi al secondo */
export const insegue = (x: number, meta: number, prontezza: number, dt: number) =>
	x + (meta - x) * (1 - Math.exp(-dt * prontezza));

/** muove x verso la meta di un passo fisso, senza superarla */
export const verso = (x: number, meta: number, passo: number) =>
	x < meta ? Math.min(meta, x + passo) : Math.max(meta, x - passo);

/** numeri a caso sempre uguali: il disegno non cambia da una visita all'altra */
export function sorte(seme: number): () => number {
	let s = seme;
	return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
