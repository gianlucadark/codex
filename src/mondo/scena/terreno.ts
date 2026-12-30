/** Il terreno e l'acqua, a blocchi: quelli fuori vista non si disegnano. */
import { PlaneGeometry, Vector3 } from 'three';
import { SENZA_OMBRA } from '../resa/ombre';
import type { Cantiere } from './cantiere';
import type { Quota } from './rilievo';

export const BLOCCO = 185;
/** da dove comincia il primo blocco */
export const INIZIO_Z = 110;
const BLOCCHI = 7;

export function* terreno(c: Cantiere, quota: Quota) {
	const acqua = c.mat.acqua();
	const n = new Vector3();
	for (let k = 0; k < BLOCCHI; k++) {
		const z = INIZIO_Z - BLOCCO * (k + 0.5);
		const g = new PlaneGeometry(440, BLOCCO, 150, 66).rotateX(-Math.PI / 2).translate(0, 0, z);
		const p = g.getAttribute('position');
		const normali = g.getAttribute('normal');
		for (let i = 0; i < p.count; i++) {
			const px = p.getX(i);
			const pz = p.getZ(i);
			const y = quota(px, pz);
			p.setY(i, y);
			n.set(y - quota(px + 1, pz), 1, y - quota(px, pz + 1)).normalize();
			normali.setXYZ(i, n.x, n.y, n.z);
		}
		// per ultimi: così non si tratteggia il terreno che alberi e monumenti poi coprono
		c.vivo(g, c.mat.terra).renderOrder = 1;
		const specchio = c.vivo(new PlaneGeometry(90, BLOCCO).rotateX(-Math.PI / 2), acqua, [0, -0.7, z]);
		specchio.renderOrder = 2;
		specchio.layers.set(SENZA_OMBRA);
		yield;
	}
}
