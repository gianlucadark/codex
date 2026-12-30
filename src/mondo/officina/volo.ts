/**
 * La strada della macchina: si stacca dal foglio, passa sopra chi guarda, torna davanti e si mette a girare.
 * Decollo e giro sono una curva sola, misurata in distanza percorsa: nel passaggio non cambia niente.
 */
import { CatmullRomCurve3, Quaternion, Vector3, Matrix4 } from 'three';
import { insegue, limita, sfuma } from '../numeri';

interface Riferimento {
	/** l'occhio di chi guarda, la direzione in cui guarda e la sua destra */
	occhio: Vector3;
	avanti: Vector3;
	destra: Vector3;
	/** il centro del foglio */
	foglio: Vector3;
	/** verso chi guarda, perpendicolare al foglio */
	fuori: Vector3;
	stretto: boolean;
}

const SU = new Vector3(0, 1, 0);

export interface Giro {
	centro: Vector3;
	raggio: number;
	/** quanto è schiacciato in profondità */
	fondo: number;
}

const m = new Matrix4();
const [dx, dy, dz] = [new Vector3(), new Vector3(), new Vector3()];

/** muso verso `verso`, dorso verso l'alto, coricata di `inclina` radianti */
export function assetto(verso: Vector3, inclina: number, q: Quaternion) {
	dz.copy(verso).normalize().negate();
	dx.crossVectors(SU, dz).normalize();
	dy.crossVectors(dz, dx);
	q.setFromRotationMatrix(m.makeBasis(dx, dy, dz));
	return q.multiply(coricata.setFromAxisAngle(Z, inclina));
}
const Z = new Vector3(0, 0, 1);
const coricata = new Quaternion();

/** un punto del giro nel cielo; l'angolo cresce in senso antiorario visto dall'alto */
export function sulGiro({ centro, raggio, fondo }: Giro, a: number, p: Vector3) {
	return p.set(centro.x + Math.cos(a) * raggio, centro.y + Math.sin(a * 2 + 0.6) * 1.8, centro.z - Math.sin(a) * raggio * fondo);
}

/** velocità di crociera e di decollo, unità al secondo */
export const CROCIERA = 11;
const DECOLLO = 33;

export class Rotta {
	private readonly curva: CatmullRomCurve3;
	readonly lunga: number;
	/** l'angolo in cui la strada entra nel giro */
	private readonly da: number;
	private readonly verso = new Vector3();
	private readonly prima = new Vector3();
	private readonly dopo = new Vector3();
	private inclina = 0;

	constructor(
		{ occhio, avanti, destra, foglio, fuori, stretto }: Riferimento,
		readonly giro: Giro,
	) {
		const k = stretto ? 0.45 : 1;
		const p = (r: number, u: number, f: number) =>
			occhio.clone().addScaledVector(destra, r * k).addScaledVector(SU, u).addScaledVector(avanti, f);
		this.da = stretto ? 0.35 : 0.1;
		const passi = [-0.34, -0.17, 0].map((a) => sulGiro(giro, this.da + a, new Vector3()));
		this.curva = new CatmullRomCurve3(
			[
				foglio.clone(),
				foglio.clone().addScaledVector(fuori, 3.4).addScaledVector(SU, 1),
				foglio.clone().addScaledVector(fuori, 11).addScaledVector(SU, 5),
				p(-5, 12, 15),
				p(-4, 17, -6),
				p(4, 19.5, -13),
				p(12, 20.5, -3),
				p(15, 22, 24),
				...passi,
			],
			false,
			'centripetal',
		);
		this.curva.arcLengthDivisions = 400;
		this.lunga = this.curva.getLength();
	}

	/** quanto si corre a questa distanza dal foglio */
	velocita(d: number) {
		const via = 1.6 + (DECOLLO - 1.6) * sfuma(-9, 20, d);
		return via + (CROCIERA - via) * sfuma(this.lunga * 0.66, this.lunga, d);
	}

	dove(d: number, p: Vector3) {
		if (d < this.lunga) return this.curva.getPointAt(limita(d / this.lunga), p);
		return sulGiro(this.giro, this.da + (d - this.lunga) / this.giro.raggio, p);
	}

	/** posizione e assetto; si corica nelle curve come un aliante */
	posa(d: number, dt: number, p: Vector3, q: Quaternion) {
		this.dove(Math.max(0, d - 2), this.prima);
		this.dove(d + 3, this.dopo);
		this.dove(d, p);
		this.verso.copy(this.dopo).sub(this.prima);
		const [ax, az] = [p.x - this.prima.x, p.z - this.prima.z];
		const [bx, bz] = [this.dopo.x - p.x, this.dopo.z - p.z];
		const svolta = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
		this.inclina = insegue(this.inclina, limita(-svolta * 3.4, -0.75, 0.75) * sfuma(4, 20, d), 2.2, dt);
		assetto(this.verso, this.inclina, q);
	}
}
