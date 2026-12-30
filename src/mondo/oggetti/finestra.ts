/** Portfolio 3D: una finestra in un muro antico. Le persiane si aprono quando ti avvicini. */
import { ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2 } from 'three';
import { sfuma } from '../numeri';
import { scatola } from '../scena/cantiere';
import { chioma } from './comuni';
import type { Bottega, Oggetto } from './tipi';

/** il profilo sbrecciato del muro, da destra a sinistra */
const CIMA = [
	[15.2, 3], [14.2, 4.6], [14.6, 8.2], [12.8, 9], [13, 11.4], [8.4, 12.2], [7.4, 13.6],
	[1.6, 13.2], [-3, 14.4], [-8.6, 13.4], [-9.4, 11.6], [-13.4, 11.2], [-13.8, 8], [-15.4, 7],
];
/** pietre che sporgono: x, y, larghezza, altezza */
const PIETRE = [
	[-13.4, -8.4, 2.6, 1.3], [-9.6, -10.4, 3, 1.4], [12.9, -8.2, 2.8, 1.4], [9.8, -11.4, 3.2, 1.4],
	[-12.6, 9.4, 2, 1.2], [-6, 12, 2.8, 1.2], [6, 12, 2.6, 1.1], [-13.2, 2, 2, 1.5],
	[13.2, 4, 1.8, 1.4], [13.4, -2.6, 2, 1.3], [-11.8, -12.8, 3, 1.4], [13, -13.6, 2.6, 1.4],
];

export function finestra({ c, suolo, centro, immagine, nota }: Bottega): Oggetto {
	const { medio, scuro, chiaro } = c.mat;
	const w = 23.4;
	const h = w / 2.018;
	const base = Math.min(suolo(-15, 0), suolo(15, 0), suolo(0, 0)) - 2;

	const muro = new Shape();
	muro.moveTo(-15.2, base);
	muro.lineTo(15.2, base);
	for (const [x, y] of CIMA) muro.lineTo(x, y);
	muro.closePath();
	const vano = new Path();
	vano.moveTo(-w / 2, -h / 2);
	vano.lineTo(-w / 2, h / 2);
	vano.lineTo(w / 2, h / 2);
	vano.lineTo(w / 2, -h / 2);
	vano.closePath();
	muro.holes.push(vano);
	c.pezzo(new ExtrudeGeometry(muro, { depth: 3.4, bevelEnabled: false }).translate(0, 0, -3.4));
	for (const [x, y, a, b] of PIETRE) if (y > base + 1) c.pezzo(scatola(a, b, 0.5), chiaro, [x, y, 0.1]);

	// davanzale, architrave e timpano
	c.pezzo(scatola(w + 4, 1.1, 3), scuro, [0, -h / 2 - 0.55, 0.7]);
	for (const x of [-9, 9]) c.pezzo(scatola(1.3, 1.8, 1.6), medio, [x, -h / 2 - 1.9, 0.5]);
	c.pezzo(scatola(w + 3.4, 1, 2), chiaro, [0, h / 2 + 0.6, 0.5]);
	const timpano = new Shape([
		new Vector2(-w / 2 - 1.8, 0),
		new Vector2(w / 2 + 1.8, 0),
		new Vector2(0, 4.4),
	]);
	c.pezzo(new ExtrudeGeometry(timpano, { depth: 1.2, bevelEnabled: false }), medio, [0, h / 2 + 1.1, 0.1]);
	for (const x of [-1, 1]) c.pezzo(scatola(0.7, h, 0.9), chiaro, [x * (w / 2 - 0.35), 0, -0.3]);

	// il vaso con la pianta sul davanzale
	const profilo = [[0, 0], [0.9, 0], [1.25, 1.7], [1.5, 1.8], [1.5, 2.2], [0, 2.2]];
	c.pezzo(new LatheGeometry(profilo.map(([x, y]) => new Vector2(x, y)), 16), scuro, [-w / 2 + 1.4, -h / 2, 1.1]);
	c.pezzo(chioma(), medio, [-w / 2 + 1.4, -h / 2 + 0.4, 1.1], { scala: 0.78 });

	const bersaglio = c.foglio(immagine, w + 2.2, h + 1.1, [0, 0, -2.9]);
	c.foglio(nota, 16, 2.6, [0, -h / 2 - 4.4, 0.35]);

	const persiane = [-1, 1].map((s) => {
		const anta = c.parte([(s * w) / 2, 0, 0.5]);
		const larga = w / 2 - 0.1;
		anta.pezzo(scatola(larga, h, 0.5), chiaro, [(-s * larga) / 2, 0, 0]);
		for (let i = -6; i <= 6; i++) {
			anta.pezzo(scatola(larga - 1.6, 0.32, 1), scuro, [(-s * larga) / 2, (i * h) / 14.4, 0]);
		}
		anta.chiudi();
		return anta.gruppo;
	});

	return {
		bersaglio,
		anima(ora, occhio) {
			const aperta = sfuma(88, 54, occhio.distanceTo(centro)) * 2.02 + Math.sin(ora * 0.7) * 0.03;
			persiane[0].rotation.y = -aperta;
			persiane[1].rotation.y = aperta;
		},
	};
}
