/** La forma del terreno: il fiume che si segue, le rive, le colline e le montagne sul fondo. */
import { sfuma } from '../numeri';
import { PAGINA_Z } from '../tappe';

/** una conca scavata nel letto del fiume, dove galleggia la nave */
export interface Baia {
	x: number;
	z: number;
}
/** altezza del terreno in un punto */
export type Quota = (x: number, z: number) => number;

/** l'asse del fiume: a ogni z corrisponde la x del centro */
export const fiume = (z: number) =>
	(9 * Math.sin(z * 0.0135 + 0.6) * sfuma(20, -120, z) + 13 * Math.sin(z * 0.0081) * sfuma(-90, -260, z)) *
	(1 - sfuma(PAGINA_Z + 200, PAGINA_Z + 90, z));

const ondulato = (x: number, z: number) =>
	Math.sin(x * 0.031 + z * 0.017) * 0.5 +
	Math.sin(x * 0.067 - z * 0.043 + 2) * 0.3 +
	Math.sin(x * 0.013 + z * 0.083 + 5) * 0.25;

export function rilievo(baie: readonly Baia[]): Quota {
	return (x, z) => {
		const riva = Math.abs(x - fiume(z));
		// prima della pagina gigante la valle si spiana
		const aperta = 1 - sfuma(PAGINA_Z + 185, PAGINA_Z + 105, z);
		let scavo = 0;
		for (const b of baie) scavo += 6 * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / 330);
		const colline = sfuma(16, 85, riva) * (15 + 13 * ondulato(x, z));
		const monti = sfuma(80, 190, riva) * (34 + 30 * Math.abs(ondulato(x * 1.7, z * 1.4)));
		const zolle = Math.sin(x * 0.19 + z * 0.13) * sfuma(20, 60, riva) * 0.9;
		return -scavo - 1.6 + sfuma(7, 17, riva) * 2.4 + aperta * (colline + monti + zolle);
	};
}
