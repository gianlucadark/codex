/** Chi sono: il ritratto su un cavalletto da pittore. */
import type { Texture } from 'three';
import { punto, scatola, type Cantiere } from '../scena/cantiere';
import { RITRATTO } from '../scena/luoghi';
import type { Quota } from '../scena/rilievo';

export function cavalletto(c: Cantiere, suolo: Quota, foglio: Texture) {
	const { chiaro, scuro } = c.mat;
	const { larghezza: w, altezza: h } = RITRATTO;
	const terra = suolo(0, 0) - 3;
	c.pezzo(scatola(w + 1, h + 1, 0.5), chiaro, [0, 0, -0.35]);
	for (const s of [-1, 1]) {
		c.trave(punto(s * w * 0.36, h * 0.62, -0.9), punto(s * w * 0.46, terra, -0.2), 0.32, scuro);
		c.trave(punto(s * w * 0.3, h * 0.4, -1), punto(s * w * 0.34, terra, -8), 0.26, scuro);
	}
	c.trave(punto(-w * 0.48, h * 0.56, -0.9), punto(w * 0.48, h * 0.56, -0.9), 0.28, scuro);
	c.foglio(foglio, w, h);
}
