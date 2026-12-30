/** Creta: un vaso sul tornio, con la pagina che gli gira intorno. */
import { CylinderGeometry, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { GIRO } from '../numeri';
import { SENZA_OMBRA } from '../resa/ombre';
import { cilindro, punto } from '../scena/cantiere';
import type { Bottega, Oggetto } from './tipi';

const RAGGIO = 11.6;
/** quanto giro del vaso copre l'immagine, in radianti */
const ARCO = 1.98;

export function vaso({ c, suolo, immagine, nota }: Bottega): Oggetto {
	const { medio, scuro, chiaro } = c.mat;
	const h = (RAGGIO * ARCO) / 2.118;
	const t = h / 2;
	const terra = suolo(0, 0);

	const argilla = c.parte();
	const profilo = [
		[0, -12], [5.4, -12], [5.8, -11.4], [8.6, -10.5], [RAGGIO - 0.3, -9.1], [RAGGIO, -8.6],
		[RAGGIO, t + 0.7], [RAGGIO - 0.4, t + 1.5], [8.6, t + 3.6], [5.4, t + 4.9], [4.4, t + 6.2],
		[4.6, t + 8], [6.4, t + 9.4], [6.3, t + 9.9], [5, t + 9.7],
	];
	const anello = (raggio: number, filo: number, spicchi: number) =>
		new TorusGeometry(raggio, filo, 6, spicchi).rotateX(Math.PI / 2);
	argilla.pezzo(new LatheGeometry(profilo.map(([x, y]) => new Vector2(x, y)), 56));
	for (const y of [t + 0.35, -t - 0.35, -8.6]) argilla.pezzo(anello(RAGGIO + 0.05, 0.2, 80), scuro, [0, y, 0]);
	argilla.pezzo(anello(8.8, 0.18, 60), scuro, [0, t + 3.5, 0]);
	argilla.pezzo(anello(5.6, 0.18, 60), scuro, [0, t + 4.8, 0]);
	for (const s of [-1, 1]) {
		const manico = new TorusGeometry(3.3, 0.75, 9, 24, Math.PI * 1.1);
		argilla.pezzo(manico, scuro, [s * 7.2, t + 4.6, 0], { gira: [0, 0, s > 0 ? -1.75 : 1.45] });
	}
	argilla.pezzo(cilindro(9, 9, 1.1, 40), scuro, [0, -12.6, 0]).chiudi();

	const fascia = (r: number, alta: number, spicchi: number, arco: number) =>
		new CylinderGeometry(r, r, alta, spicchi, 1, true, -arco / 2, arco);
	const bersaglio = argilla.vivo(fascia(RAGGIO + 0.08, h, 56, ARCO), c.mat.immagine(immagine, true));
	const cartiglio = argilla.vivo(
		fascia(RAGGIO + 0.1, 2.3, 40, 1.16),
		c.mat.immagine(nota, true),
		[0, -t - 1.85, 0],
	);
	bersaglio.layers.set(SENZA_OMBRA);
	cartiglio.layers.set(SENZA_OMBRA);

	// il tornio: asse, volano a pedale, tre gambe
	c.pezzo(cilindro(1, 1.2, -13 - terra + 1, 14), medio, [0, (terra - 13) / 2, 0]);
	const volano = c.parte([0, terra + 1.4, 0]);
	volano.pezzo(cilindro(11.5, 11.5, 1.2, 40), chiaro);
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * GIRO;
		volano.trave(punto(0, 0.75, 0), punto(Math.cos(a) * 11, 0.75, Math.sin(a) * 11), 0.25, scuro);
	}
	volano.chiudi();
	for (let i = 0; i < 3; i++) {
		const x = Math.cos((i / 3) * GIRO + 0.5);
		const z = Math.sin((i / 3) * GIRO + 0.5);
		c.trave(punto(x * 13.4, terra - 1, z * 13.4), punto(x * 9.6, -13.6, z * 9.6), 0.5, scuro);
	}
	c.pezzo(new TorusGeometry(9.8, 0.5, 8, 50).rotateX(Math.PI / 2), medio, [0, -13.8, 0]);

	return {
		bersaglio,
		anima(ora) {
			argilla.gruppo.rotation.y = Math.sin(ora * 0.55) * 0.3;
			volano.gruppo.rotation.y = ora * 0.8;
		},
	};
}
