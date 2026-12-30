/** Le macchine volanti: ognuna gira nella sua zona, mai lungo la strada della camera. */
import { macchinaVolante } from '../oggetti/comuni';
import type { Cantiere } from './cantiere';

/** centro del giro, raggio, velocità (negativa = verso opposto), scala */
const ROTTE = [
	[-10, 31, -60, 46, 0.2, 1],
	[20, 40, -190, 40, -0.24, 0.9],
	[-20, 33, -215, 30, 0.3, 0.8],
	[0, 46, -330, 50, 0.17, 1],
	[10, 36, -470, 45, -0.2, 0.9],
	[-10, 44, -640, 60, 0.15, 1.1],
	[15, 52, -790, 48, 0.18, 0.9],
];

export function volatori(c: Cantiere) {
	const macchine = ROTTE.map(([, , , , , scala]) => macchinaVolante(c, scala));
	return (ora: number) =>
		macchine.forEach(({ gruppo, batti }, i) => {
			const [x, y, z, raggio, velocita] = ROTTE[i];
			const a = ora * velocita + i * 2;
			const senso = Math.sign(velocita);
			gruppo.position.set(
				x + Math.cos(a) * raggio,
				y + Math.sin(ora * 0.7 + i) * 2,
				z + Math.sin(a) * raggio * 0.8,
			);
			gruppo.rotation.set(0, Math.atan2(Math.sin(a) * senso, -Math.cos(a) * senso), senso * -0.28);
			batti(Math.sin(ora * 3.4 + i * 1.9));
		});
}
