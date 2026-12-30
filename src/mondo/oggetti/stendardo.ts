/** UXability: uno stendardo portato in volo, con i quattro voti nelle code. */
import { PlaneGeometry, SphereGeometry, type Texture } from 'three';
import { punto } from '../scena/cantiere';
import { macchinaVolante } from './comuni';
import type { Bottega, Oggetto } from './tipi';

const COLONNE = 40;
const RIGHE = 14;

/** proporzione: altezza dello stendardo diviso larghezza, code comprese */
export function stendardo({ c, nota }: Bottega, tessuto: Texture, proporzione: number): Oggetto {
	const { scuro } = c.mat;
	const volo = c.parte();
	const w = 28;
	const h = w * proporzione;
	const cima = h / 2;

	const stoffa = new PlaneGeometry(w, h, COLONNE, RIGHE);
	const p = stoffa.getAttribute('position');
	const bersaglio = volo.vivo(stoffa, c.mat.immagine(tessuto, true));

	volo.trave(punto(-w / 2 - 0.8, cima, -0.1), punto(w / 2 + 0.8, cima, -0.1), 0.3, scuro);
	const macchine = [-1, 1].map((s) => {
		const x = s * (w / 2 - 3);
		volo.pezzo(new SphereGeometry(0.62, 10, 8), scuro, [s * (w / 2 + 1), cima, -0.1]);
		for (const k of [-4, 3.4]) volo.trave(punto(x + k * 0.1, cima + 5, -1), punto(x + k, cima, -0.1), 0.08);
		const m = macchinaVolante(volo, 0.56);
		m.gruppo.position.set(x, cima + 5.4, -1);
		m.gruppo.rotation.y = s * -0.3;
		return m;
	});
	volo.chiudi();
	volo.foglio(nota, 13, 2.1, [0, cima + 1.9, 0.1]);

	return {
		bersaglio,
		anima(ora) {
			// l'onda parte dall'asta, ferma, e cresce verso le code
			for (let i = 0; i < p.count; i++) {
				const x = w * ((i % (COLONNE + 1)) / COLONNE - 0.5);
				const giu = Math.floor(i / (COLONNE + 1)) / RIGHE;
				p.setXYZ(
					i,
					x + Math.sin(ora * 1.1 + giu * 2) * giu * 0.5,
					h * (0.5 - giu) + Math.sin(x * 0.3 - ora * 2) * 0.12 * giu,
					Math.sin(x * 0.34 - ora * 2.1 + giu * 1.4) * (0.12 + giu * 1.25) * 0.72,
				);
			}
			p.needsUpdate = true;
			stoffa.computeVertexNormals();
			volo.gruppo.position.y = Math.sin(ora * 0.9) * 0.55;
			volo.gruppo.rotation.z = Math.sin(ora * 0.6) * 0.02;
			macchine.forEach((m, i) => m.batti(Math.sin(ora * 5 + i * 2)));
		},
	};
}
