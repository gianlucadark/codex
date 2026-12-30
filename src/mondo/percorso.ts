/** La strada della camera: una curva sola, che passa per tutte le tappe e finisce dentro la pagina gigante. */
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { limita, modulo, sfuma } from './numeri';
import { misure } from './officina/misure';
import { fiume } from './scena/rilievo';
import type { Luogo } from './scena/luoghi';
import { PAGINA_Z, QUANTE } from './tappe';

/** altezza della pagina gigante */
export const PAGINA_ALTA = 75;
/** campo visivo verticale in gradi, per finestre larghe e strette */
export const CAMPO = { largo: 48, stretto: 62 } as const;

/** punti obbligati fra una tappa e l'altra: [posizione, scarto dal fiume, altezza, z] */
const VARCHI: readonly (readonly [s: number, x: number, y: number, z: number])[] = [
	[0.5, 0, 25, 38],
	[2.8, 0, 15.5, -128], // dentro il grande ingranaggio
	[4.6, 0, 11, -300], // sotto il ponte
	[4.8, 0, 11, -326],
	[7.5, 0, 14, -566],
	[8.35, 0, 12.5, -646], // attraverso i portali
	[8.6, 0, 13, -682],
	[9.6, 0, 14, -780], // sotto l'insegna
	[10.55, 0, 13, -868], // sotto l'arco
	[10.75, 0, 13, -886],
	[12.55, 0, 27, PAGINA_Z + 125],
];
/** in finestra stretta la camera sta già al centro: questi due la farebbero ondeggiare */
const SOLO_LARGO = new Set([4.6, 7.5]);

const SU = new Vector3(0, 1, 0);
const matrice = new Matrix4();
const guarda = (da: Vector3, a: Vector3, q = new Quaternion()) =>
	q.setFromRotationMatrix(matrice.lookAt(da, a, SU));

export class Percorso {
	private readonly chiavi: { s: number; p: Vector3 }[];
	private readonly curva: CatmullRomCurve3;
	private readonly sguardi: Quaternion[];
	private readonly tangente = new Vector3();
	private readonly avanti = new Quaternion();

	constructor(luoghi: readonly Luogo[], stretto: boolean) {
		const campo = stretto ? CAMPO.stretto : CAMPO.largo;
		// alla fine la pagina riempie la finestra tanto quanto il disegno della prima tappa
		const arrivo = new Vector3(0, 40, PAGINA_Z + 30 / Math.tan((campo * Math.PI) / 360));

		const accanto = luoghi.flatMap(({ tappa, occhio, avanti, destra, posa }, i) => {
			if (!posa) return [];
			const tratto = tappa.z - luoghi[i + 1].tappa.z;
			const p = occhio.clone();
			if (tappa.progetto) {
				p.addScaledVector(avanti, posa.avanti).addScaledVector(destra, tappa.lato * posa.scarto);
				return [{ s: i + posa.avanti / tratto, p }];
			}
			// sopra il telaio, dalla parte dove è volata la macchina
			if (tappa.id === 'foglio-1120') return [{ s: i + posa.avanti / tratto, p: p.addScaledVector(avanti, posa.avanti).setY(misure(stretto).sopra) }];
			// il ritratto: sotto in finestra stretta, di fianco in quella larga
			if (stretto) return [{ s: i + 42 / tratto, p: p.addScaledVector(avanti, 42).setY(occhio.y - 9) }];
			return [{ s: i + 0.42, p: p.addScaledVector(avanti, 52).addScaledVector(destra, -tappa.lato) }];
		});
		const varchi = VARCHI.filter(([s]) => !stretto || !SOLO_LARGO.has(s)).map(([s, x, y, z]) => ({
			s,
			p: new Vector3((z > PAGINA_Z + 120 ? fiume(z) : 0) + x, y, z),
		}));

		this.chiavi = [
			...luoghi.map(({ occhio }, s) => ({ s, p: occhio })),
			...accanto,
			...varchi,
			{ s: QUANTE, p: arrivo },
		].sort((a, b) => a.s - b.s);
		this.curva = new CatmullRomCurve3(
			this.chiavi.map((k) => k.p),
			false,
			'centripetal',
		);
		this.sguardi = [
			...luoghi.map((l) => guarda(l.occhio, l.sguardo)),
			guarda(arrivo, new Vector3(0, 40, PAGINA_Z)),
		];
	}

	/** lo sguardo della prima tappa: lì finisce il film dell'apertura */
	get primoSguardo() {
		return this.sguardi[0].clone();
	}

	/**
	 * Mette la camera al punto s del giro. `testa` è lo spostamento del mouse (da -1 a 1): vicino
	 * all'inizio si spegne, così il passaggio dentro la pagina combacia.
	 */
	posa(camera: PerspectiveCamera, posizione: number, testa: { x: number; y: number }) {
		const s = rallenta(modulo(posizione, QUANTE));
		const i = Math.min(QUANTE - 1, Math.floor(s));
		const f = s - i;
		const t = this.lungo(s);
		this.curva.getPoint(t, camera.position);

		// fra due tappe si guarda un po' dove si va
		this.curva.getTangent(t, this.tangente).add(camera.position);
		guarda(camera.position, this.tangente, this.avanti);
		const ultima = i === QUANTE - 1 ? 1 - sfuma(0.35, 0.7, f) : 1;
		camera.quaternion
			.copy(this.sguardi[i])
			.slerp(this.sguardi[i + 1], sfuma(0.12, 0.88, f))
			.slerp(this.avanti, 0.62 * Math.sin(Math.PI * f) ** 2 * ultima);

		const libera = sfuma(0.03, 0.3, Math.min(s, QUANTE - s));
		camera.position.x += testa.x * 2.6 * libera;
		camera.position.y -= testa.y * 1.3 * libera;
		camera.rotateY(-testa.x * 0.07 * libera);
		camera.rotateX(-testa.y * 0.045 * libera);
		camera.updateMatrixWorld();
	}

	private lungo(s: number) {
		const { chiavi } = this;
		let j = 0;
		while (j < chiavi.length - 2 && chiavi[j + 1].s <= s) j++;
		const f = limita((s - chiavi[j].s) / (chiavi[j + 1].s - chiavi[j].s));
		return (j + f) / (chiavi.length - 1);
	}
}

/** ci si attarda davanti alle tappe e si va più svelti nel mezzo */
const rallenta = (s: number) => {
	const i = Math.floor(s);
	const f = s - i;
	return i + f - (0.72 * Math.sin(f * Math.PI * 2)) / (Math.PI * 2);
};

/** quanto si è lontani dalla giuntura fra la fine e l'inizio del giro, in tappe */
export const dallaGiuntura = (posizione: number) => {
	const s = rallenta(modulo(posizione, QUANTE));
	return Math.min(s, QUANTE - s);
};
