/**
 * Le fronde davanti alla finestra: si vedono solo come ombra sul foglio. Disegnate una volta su una tela;
 * la sfocatura della penombra la fanno i livelli dell'immagine.
 */
import { CanvasTexture, LinearMipmapLinearFilter, MirroredRepeatWrapping } from 'three';
import { sorte } from '../numeri';
import { FRONDE } from './stanza';

const LATO = 1024;

/** da dove a dove va ogni ramo, quanto si incurva, quante coppie di foglie porta */
const RAMI: readonly (readonly [x0: number, y0: number, x1: number, y1: number, arco: number, foglie: number])[] = [
	[21, -9, 7.4, -3.6, 0.1, 13],
	[19, -3, 9.6, 0.6, -0.12, 9],
	[12, -17, 4.2, -8.2, 0.12, 11],
	[-21, 10, -7.6, 5.6, 0.1, 12],
	[-20, 2.5, -10.4, 1.2, -0.1, 9],
	[-7, 20, -3.4, 10.6, 0.1, 10],
	[3, 21, 1.4, 12.8, -0.12, 8],
	[-3, -21, 0.6, -13, 0.1, 8],
];

export function fronde(): CanvasTexture {
	const tela = document.createElement('canvas');
	tela.width = tela.height = LATO;
	const x = tela.getContext('2d')!;
	x.fillStyle = '#fff';
	x.fillRect(0, 0, LATO, LATO);
	x.fillStyle = x.strokeStyle = '#000';
	x.lineCap = 'round';
	const caso = sorte(31);
	const punto = (a: number, b: number) => [(a / FRONDE + 0.5) * LATO, (0.5 - b / FRONDE) * LATO] as const;

	const foglia = (X: number, Y: number, verso: number, lunga: number) => {
		const dx = Math.cos(verso);
		const dy = Math.sin(verso);
		// la luce è bassa: le ombre si allungano nella sua direzione
		const q = (u: number, v: number) => [X + (dx * u - dy * v) * 1.45, Y + dy * u + dx * v] as const;
		x.beginPath();
		x.moveTo(X, Y);
		x.quadraticCurveTo(...q(lunga * 0.42, lunga * 0.4), ...q(lunga, 0));
		x.quadraticCurveTo(...q(lunga * 0.42, -lunga * 0.4), X, Y);
		x.fill();
	};

	for (const [x0, y0, x1, y1, arco, n] of RAMI) {
		const [a, b] = punto(x0, y0);
		const [d, e] = punto(x1, y1);
		const mx = (a + d) / 2 - (e - b) * arco;
		const my = (b + e) / 2 + (d - a) * arco;
		let px = a;
		let py = b;
		for (let i = 1; i <= n; i++) {
			const t = i / n;
			const X = (1 - t) ** 2 * a + 2 * t * (1 - t) * mx + t * t * d;
			const Y = (1 - t) ** 2 * b + 2 * t * (1 - t) * my + t * t * e;
			const verso = Math.atan2(Y - py, X - px);
			x.lineWidth = 7 - 5 * t;
			x.beginPath();
			x.moveTo(px, py);
			x.lineTo(X, Y);
			x.stroke();
			for (const lato of [-1, 1]) {
				if (caso() > 0.16) foglia(X, Y, verso + lato * (0.65 + 0.5 * caso()), (30 + 26 * caso()) * (1.1 - 0.4 * t));
			}
			px = X;
			py = Y;
		}
		foglia(px, py, Math.atan2(e - my, d - mx), 36);
	}

	const t = new CanvasTexture(tela);
	t.wrapS = t.wrapT = MirroredRepeatWrapping;
	t.minFilter = LinearMipmapLinearFilter;
	return t;
}
