/** UXability Extension: una pagina stesa ad asciugare. La lente segue il mouse e le ridà il colore. */
import { PlaneGeometry, TorusGeometry, Vector2, type Texture } from 'three';
import { punto, scatola, type Cantiere } from '../scena/cantiere';
import { fogliame } from './comuni';
import type { Bottega, Oggetto } from './tipi';

const COLONNE = 26;
const RIGHE = 10;

/** l'albero da una parte, il palo dall'altra, la corda in mezzo */
function sostegni(c: Cantiere, suolo: Bottega['suolo'], o: number, w: number, h: number) {
	const { scuro, medio } = c.mat;
	const X = w / 2 + 9.5;
	const corda = h / 2 + 1.3;
	const z = -8;
	const base = punto(o * X, suolo(o * X, z) - 1, z);
	const biforca = punto(o * (X - 0.4), corda - 2, z);
	c.trave(base, biforca, 1.25, scuro)
		.trave(biforca, punto(o * (X + 0.5), corda + 4, z), 0.95, scuro)
		.trave(biforca, punto(o * (X - 4.4), corda + 3.4, z + 0.6), 0.5, scuro)
		.trave(biforca, punto(o * (X + 4.6), corda + 2.6, z - 0.6), 0.5, scuro);
	for (const [x, y, dz, r] of [
		[-3.6, 5.4, 0.8, 3.3],
		[0.4, 8.4, 0, 4.1],
		[4.4, 5, -0.6, 3.7],
		[0.6, 4.6, 1.8, 3.2],
		[-1.6, 7, -1.8, 3.2],
	]) {
		c.pezzo(fogliame(), medio, [o * (X + x), corda + y, z + dz], { gira: [x, y, dz], scala: r });
	}

	const palo = -o * (w / 2 + 2.3);
	const tirante = palo - o * 5;
	c.trave(punto(palo, suolo(palo, -1) - 1, 0), punto(palo, corda + 1.6, -0.6), 0.42, scuro)
		.trave(punto(palo, corda - 1, -0.6), punto(palo - o * 1.6, corda + 2.2, -0.6), 0.3, scuro)
		.trave(punto(palo, corda, -0.6), punto(tirante, suolo(tirante, -3) - 0.5, -3), 0.14);

	const nodi = [
		punto(palo, corda + 0.5, -0.6),
		punto(-o * w * 0.3, corda - 0.75, -0.2),
		punto(0, corda - 1, -0.1),
		punto(o * w * 0.3, corda - 0.6, -0.4),
		punto(o * (X - 0.5), corda + 1.2, z),
	];
	for (let i = 0; i < 4; i++) c.trave(nodi[i], nodi[i + 1], 0.13, scuro);
}

function lenteDi(c: Cantiere, raggio: number, o: number) {
	const { scuro } = c.mat;
	const l = c.parte();
	const lungo = (r: number) => punto(o * 0.62, -0.78, 0).multiplyScalar(r);
	l.pezzo(new TorusGeometry(raggio + 0.35, 0.5, 10, 56), scuro)
		.pezzo(new TorusGeometry(raggio, 0.16, 6, 56), c.mat.medio, [0, 0, 0.3])
		.trave(lungo(raggio + 0.5), lungo(raggio + 2), 0.42)
		.trave(lungo(raggio + 1.8), lungo(raggio + 8), 0.85, scuro)
		.chiudi();
	return l.gruppo;
}

/** proporzione: altezza della pagina diviso larghezza */
export function pagina({ c, suolo, lato, nota }: Bottega, stampa: Texture, proporzione: number): Oggetto {
	const { scuro, chiaro } = c.mat;
	const w = 23.4;
	const h = w * proporzione;
	sostegni(c, suolo, lato, w, h);
	for (const x of [-0.4, -0.13, 0.14, 0.4]) {
		c.pezzo(scatola(0.55, 2, 0.8), scuro, [x * w, h / 2 + 0.15, 0]);
		c.pezzo(scatola(0.75, 0.3, 1), chiaro, [x * w, h / 2 + 0.5, 0]);
	}

	const carta = new PlaneGeometry(w, h, COLONNE, RIGHE);
	const p = carta.getAttribute('position');
	const materiale = c.mat.lente(stampa);
	const bersaglio = c.vivo(carta, materiale);
	const raggio = h * 0.335;
	const lente = lenteDi(c, raggio, lato);
	c.foglio(nota, 15, 2.44, [-lato * 3.6, -h / 2 - 1.7, 0.75]).rotation.z = 0.02;

	const qui = materiale.uniforms.uLente.value.set(0.36, 0.5, raggio / h, w / h);
	const meta = new Vector2(0.36, 0.5);
	let visto = -9;
	return {
		bersaglio,
		punta(uv, ora) {
			meta.copy(uv);
			visto = ora;
		},
		anima(ora) {
			// senza il mouse gira da sola, piano
			const sola = ora - visto > 1.6;
			if (sola) meta.set(0.5 + 0.3 * Math.sin(ora * 0.5 - 0.6), 0.53 + 0.14 * Math.sin(ora * 0.83));
			const presa = sola ? 0.03 : 0.14;
			qui.x += (meta.x - qui.x) * presa;
			qui.y += (meta.y - qui.y) * presa;
			lente.position.set((qui.x - 0.5) * w, (qui.y - 0.5) * h, 1.7);
			for (let i = 0; i < p.count; i++) {
				const x = w * ((i % (COLONNE + 1)) / COLONNE - 0.5);
				const giu = Math.floor(i / (COLONNE + 1)) / RIGHE;
				p.setZ(i, Math.sin(x * 0.22 + ora * 0.9) * 0.4 * giu + giu * giu * 0.5);
			}
			p.needsUpdate = true;
		},
	};
}
