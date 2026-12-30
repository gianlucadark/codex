/** Alberi e case della città: tante copie di poche forme, piantate dove non danno fastidio. */
import {
	ConeGeometry,
	CylinderGeometry,
	InstancedMesh,
	Object3D,
	type BufferGeometry,
	type ShaderMaterial,
} from 'three';
import { GIRO } from '../numeri';
import { chioma, tronco } from '../oggetti/comuni';
import { PAGINA_Z } from '../tappe';
import { CITTA, type Contesto } from './monumenti';
import { fiume } from './rilievo';
import { BLOCCO, INIZIO_Z } from './terreno';

/** posizione, scala x y z, giro */
type Copia = readonly [x: number, y: number, z: number, sx: number, sy: number, sz: number, giro: number];

/** oltre questa z la valle è spianata: niente alberi */
const RADURA = PAGINA_Z + 175;

function pianta({ c }: Contesto, forma: BufferGeometry, materiale: ShaderMaterial, copie: readonly Copia[]) {
	const m = new InstancedMesh(forma, materiale, copie.length);
	const o = new Object3D();
	copie.forEach(([x, y, z, sx, sy, sz, giro], i) => {
		o.position.set(x, y, z);
		o.scale.set(sx, sy, sz);
		o.rotation.y = giro;
		o.updateMatrix();
		m.setMatrixAt(i, o.matrix);
	});
	m.computeBoundingSphere();
	c.gruppo.add(m);
}

export function* bosco(k: Contesto) {
	const { quota, riguardi, caso, c } = k;
	const cipresso = new ConeGeometry(1, 7, 7).translate(0, 3.3, 0);
	const chiome = chioma();
	const tronchi = tronco();
	const occupato = (x: number, z: number) => riguardi.some(([X, Z, r]) => Math.hypot(x - X, z - Z) < r);

	for (let blocco = 0; blocco < 6; blocco++) {
		const posto = (da: number, largo: number): [number, number] => {
			for (let n = 0; ; n++) {
				const z = Math.min(48, INIZIO_Z - BLOCCO * blocco) - caso() * BLOCCO;
				const x = (caso() < 0.5 ? -1 : 1) * (da + caso() ** 1.5 * largo) + fiume(z);
				if (z > RADURA && (n > 60 || !occupato(x, z))) return [x, z];
				if (z <= RADURA && n > 200) return [x + 200, z];
			}
		};
		const cipressi = Array.from({ length: 120 }, (): Copia => {
			const [x, z] = posto(19, 90);
			const s = 0.6 + caso() * 0.8;
			return [x, quota(x, z) - 0.3, z, s, s * (1 + caso() * 0.5), s, 0];
		});
		const alberi = Array.from({ length: 62 }, (): Copia => {
			const [x, z] = posto(17, 60);
			const s = 0.6 + caso() * 0.7;
			return [x, quota(x, z) - 0.5, z, s, s * 1.12, s, 0];
		});
		pianta(k, cipresso, c.mat.scuro, cipressi);
		pianta(k, chiome, c.mat.medio, alberi);
		pianta(k, tronchi, c.mat.scuro, alberi);
		yield;
	}

	const case_ = Array.from({ length: 80 }, (): Copia => {
		const a = caso() * GIRO;
		const r = 9 + caso() ** 0.7 * 24;
		const x = CITTA.x + Math.cos(a) * r;
		const z = CITTA.z + Math.sin(a) * r;
		const h = 4 + caso() * (r < 16 ? 9 : 4);
		const w = 3 + caso() * 3;
		return [x, quota(x, z) + h / 2 - 1.5, z, w, h, w * 1.2, caso() * 0.5];
	});
	pianta(k, new CylinderGeometry(0.72, 0.72, 1, 4, 1).rotateY(Math.PI / 4), c.mat.medio, case_);
	pianta(k, new ConeGeometry(0.88, 0.55, 4).rotateY(Math.PI / 4).translate(0, 0.77, 0), c.mat.scuro, case_);
}
