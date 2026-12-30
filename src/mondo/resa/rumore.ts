/** Il disturbo della mano: una grana sempre uguale, che si ripete senza giunture. */
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RedFormat,
	RepeatWrapping,
	type Texture,
} from 'three';
import { sorte } from '../numeri';

const LATO = 256;
/** maglie per lato e peso di ogni strato, dal più largo al più fitto */
const STRATI = [
	[8, 0.5],
	[19, 0.3],
	[47, 0.2],
];

export function rumore(): Texture {
	const caso = sorte(5);
	const maglie = STRATI.map(([n]) => new Float32Array(n * n).fill(-1));
	const nodo = (strato: number, n: number, x: number, y: number) => {
		const maglia = maglie[strato];
		const k = (y % n) * n + (x % n);
		if (maglia[k] < 0) maglia[k] = caso();
		return maglia[k];
	};
	const morbido = (t: number) => t * t * (3 - 2 * t);

	const punti = new Uint8Array(LATO * LATO);
	for (let y = 0; y < LATO; y++) {
		for (let x = 0; x < LATO; x++) {
			let v = 0;
			STRATI.forEach(([n, peso], strato) => {
				const a = (x / LATO) * n;
				const b = (y / LATO) * n;
				const i = Math.floor(a);
				const j = Math.floor(b);
				const u = morbido(a - i);
				const w = morbido(b - j);
				const sopra = nodo(strato, n, i, j) * (1 - u) + nodo(strato, n, i + 1, j) * u;
				const sotto = nodo(strato, n, i, j + 1) * (1 - u) + nodo(strato, n, i + 1, j + 1) * u;
				v += (sopra * (1 - w) + sotto * w) * peso;
			});
			punti[(LATO - 1 - y) * LATO + x] = 255 * v;
		}
	}
	const t = new DataTexture(punti, LATO, LATO, RedFormat);
	t.wrapS = t.wrapT = RepeatWrapping;
	t.magFilter = LinearFilter;
	t.minFilter = LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 8;
	t.needsUpdate = true;
	return t;
}
