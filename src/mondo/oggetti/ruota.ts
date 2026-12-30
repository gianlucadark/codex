/** Orbit: una ruota panoramica che porta in giro i formati dei file. */
import { SphereGeometry, TorusGeometry, type Texture } from 'three';
import { GIRO } from '../numeri';
import { cilindro, punto, scatola } from '../scena/cantiere';
import { ingranaggio } from './comuni';
import type { Bottega, Oggetto } from './tipi';

const RAGGIO = 16.6;

export function ruota({ c, suolo, immagine, nota }: Bottega, formati: readonly Texture[]): Oggetto {
	const { scuro, chiaro } = c.mat;
	const w = 24;
	const h = w / 1.905;

	const cerchio = c.parte([0, 0, -2]);
	cerchio
		.pezzo(ingranaggio(RAGGIO, 48, RAGGIO - 1.1, 0.9, 0.8))
		.pezzo(new TorusGeometry(RAGGIO - 3.1, 0.2, 6, 60), scuro)
		.pezzo(new TorusGeometry(RAGGIO, 0.3, 6, 60), scuro, [0, 0, -3])
		.pezzo(cilindro(2.6, 2.6, 4.4, 20).rotateX(Math.PI / 2), scuro, [0, 0, -1.6]);
	for (let i = 0; i < 16; i++) {
		const x = Math.cos((i / 16) * GIRO);
		const y = Math.sin((i / 16) * GIRO);
		cerchio.trave(punto(x * 2, y * 2, 0), punto(x * (RAGGIO - 0.8), y * (RAGGIO - 0.8), 0), 0.16);
		if (i % 2 === 0) cerchio.trave(punto(x * RAGGIO, y * RAGGIO, -3), punto(x * RAGGIO, y * RAGGIO, 2.6), 0.22);
	}
	cerchio.chiudi();

	const cartellini = formati.map((f) => {
		const appeso = c.parte();
		appeso.trave(punto(0, 0, 0), punto(0, -1, 0), 0.07).chiudi();
		appeso.foglio(f, 3.5, 4.3, [0, -3, 0], true);
		return appeso.gruppo;
	});

	// il cavalletto che la regge
	for (const s of [-1, 1]) {
		for (const z of [-7, -4.4]) c.trave(punto(0, 0, z), punto(s * 11.5, suolo(s * 11.5, z) - 1, z), 0.55, scuro);
	}
	const traversa = suolo(0, -7) * 0.5;
	c.trave(punto(-5.6, traversa, -7), punto(5.6, traversa, -7), 0.3);
	c.trave(punto(0, 0, -7.4), punto(0, 0, 0), 0.8, scuro);

	c.pezzo(scatola(w + 0.9, h + 0.9, 0.5), chiaro, [0, 0, 0.6]);
	for (const x of [-1, 1]) {
		for (const y of [-1, 1]) {
			c.pezzo(new SphereGeometry(0.34, 8, 6), scuro, [x * (w / 2 + 0.1), y * (h / 2 + 0.1), 0.95]);
		}
	}
	const bersaglio = c.foglio(immagine, w, h, [0, 0, 0.9]);
	c.foglio(nota, 16, 2.6, [0, -h / 2 - 2.5, 1]);

	return {
		bersaglio,
		anima(ora) {
			const giro = ora * 0.13;
			cerchio.gruppo.rotation.z = giro;
			cartellini.forEach((g, i) => {
				const a = giro + (i / cartellini.length) * GIRO;
				g.position.set(Math.cos(a) * RAGGIO, Math.sin(a) * RAGGIO, 0.7);
				g.rotation.z = Math.sin(ora * 1.3 + i * 1.7) * 0.1;
			});
		},
	};
}
