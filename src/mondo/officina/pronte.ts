/** Tre ali già pronte, per chi non vuole disegnare o non può: gesti come quelli di una mano, in coordinate del foglio. */
import type { Punto } from './forma';

const arco = (n: number, f: (t: number) => Punto) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

/** pipistrello: bordo d'attacco ad arco, tre festoni dietro */
const pipistrello: Punto[] = [
	...arco(34, (t) => [1 + 12.6 * t, 2.6 + 4.6 * Math.sin(t * 2.5) - 1.6 * t]),
	...arco(16, (t) => [13.6 - 3.6 * t, 3.75 - 4.6 * t + 1.5 * Math.sin(t * Math.PI)]),
	...arco(16, (t) => [10 - 4 * t, -0.85 - 2.4 * t + 1.6 * Math.sin(t * Math.PI)]),
	...arco(16, (t) => [6 - 5 * t, -3.25 - 0.1 * t + 1.7 * Math.sin(t * Math.PI)]),
];
/** rondine: lunga, stretta, piegata all'indietro */
const rondine: Punto[] = [
	...arco(36, (t) => [1 + 13.4 * t, 2.4 + 3.4 * Math.sin(t * 1.9) - 6.8 * t ** 2.2]),
	...arco(32, (t) => [14.4 - 13.4 * t, -1.2 + 3.1 * Math.sin(t * 1.75) - 3.9 * t ** 1.6]),
];
/** libellula: due foglie, una sopra l'altra */
const libellula: Punto[] = [
	...arco(26, (t) => [1 + 12.4 * t, 1.8 + 3 * t + 2.1 * Math.sin(t * Math.PI)]),
	...arco(22, (t) => [13.4 - 9 * t, 4.8 - 3.8 * t - 1.1 * Math.sin(t * Math.PI)]),
	...arco(22, (t) => [4.4 + 7.4 * t, 1 - 3.4 * t + 0.9 * Math.sin(t * Math.PI)]),
	...arco(26, (t) => [11.8 - 10.8 * t, -2.4 - 0.6 * t - 1.9 * Math.sin(t * Math.PI)]),
];

export const PRONTE: readonly (readonly Punto[])[] = [pipistrello, rondine, libellula];
/** l'esempio tratteggiato che si vede sul foglio vuoto */
export const ESEMPIO = pipistrello;
