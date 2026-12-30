/** Forme usate da più oggetti: ingranaggi, alberi, macchine volanti. */
import {
	CylinderGeometry,
	ExtrudeGeometry,
	IcosahedronGeometry,
	Path,
	Shape,
	ShapeGeometry,
	SphereGeometry,
	Vector2,
	type BufferGeometry,
} from 'three';
import { GIRO } from '../numeri';
import { punto, type Cantiere } from '../scena/cantiere';

/** una ruota dentata con il foro al centro */
export function ingranaggio(raggio: number, denti: number, foro: number, spesso: number, dente = 1.5) {
	const s = new Shape();
	const profilo = [
		[0, raggio],
		[0.22, raggio + dente],
		[0.5, raggio + dente],
		[0.72, raggio],
	];
	for (let i = 0; i < denti; i++) {
		for (const [k, r] of profilo) {
			const a = ((i + k) / denti) * GIRO;
			if (i || k) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
		}
	}
	s.closePath();
	s.holes.push(new Path().absarc(0, 0, foro, 0, GIRO, true));
	const g = new ExtrudeGeometry(s, { depth: spesso, bevelEnabled: false, curveSegments: 40 });
	return g.translate(0, 0, -spesso / 2);
}

/** sposta i punti di una geometria e rifà le normali */
export function deforma<G extends BufferGeometry>(g: G, f: (x: number, y: number, z: number) => [number, number, number]): G {
	const p = g.getAttribute('position');
	for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i)));
	g.computeVertexNormals();
	return g;
}

/** la chioma di un albero, a ciuffi */
export const chioma = () =>
	deforma(new IcosahedronGeometry(1.75, 2), (x, y, z) => {
		const k = 1 + 0.2 * Math.sin(x * 2.6 + 1) * Math.sin(y * 2.9) + 0.17 * Math.sin(z * 3.3 + y * 1.7);
		return [x * k, y * k * 0.9 + 3.3, z * k];
	});
export const tronco = () => new CylinderGeometry(0.16, 0.3, 3, 5).translate(0, 1.2, 0);

/** fronde fitte, per gli alberi visti da vicino */
export const fogliame = () =>
	deforma(new SphereGeometry(1, 40, 28), (x, y, z) => {
		const ciuffi = Math.abs(Math.sin(x * 6.3 + y * 2) * Math.sin(y * 7.1 + z * 3));
		const k = 1 + 0.09 * ciuffi + 0.1 * Math.abs(Math.sin(z * 6.7 + x * 4));
		return [x * k, y * k * 0.86, z * k];
	});

function ala() {
	const s = new Shape();
	s.moveTo(0, 1.4);
	s.quadraticCurveTo(5, 4.4, 14.5, 2.4);
	s.quadraticCurveTo(12.4, 0.4, 11, -2.4);
	s.quadraticCurveTo(9.2, -1, 7.6, -3.9);
	s.quadraticCurveTo(5.8, -2.1, 4, -4.4);
	s.quadraticCurveTo(2.2, -2.7, 0, -3.6);
	return new ShapeGeometry(s, 14).rotateX(-Math.PI / 2);
}
const coda = () =>
	new ShapeGeometry(
		new Shape([new Vector2(0, 0), new Vector2(2.6, -4), new Vector2(0, -3), new Vector2(-2.6, -4)]),
	).rotateX(-Math.PI / 2);

/** la macchina volante di Leonardo. `batti` muove le ali: da -1 (giù) a 1 (su) */
export function macchinaVolante(c: Cantiere, scala: number) {
	const corpo = c.parte();
	corpo.gruppo.scale.setScalar(scala);
	corpo
		.pezzo(new SphereGeometry(1, 14, 8).scale(1.15, 0.8, 5), c.mat.scuro)
		.pezzo(coda(), c.mat.medio, [0, 0.3, 4.2])
		.chiudi();
	const ali = [-1, 1].map((verso) => {
		const a = corpo.parte([0, 0.5, 0]);
		a.gruppo.scale.x = verso;
		a.pezzo(ala(), c.mat.chiaro);
		for (const [x, z] of [[14.5, -2.4], [11, 2.4], [7.6, 3.9], [4, 4.4]]) {
			a.trave(punto(0, 0.08, -0.8), punto(x, 0.08, z), 0.13);
		}
		a.chiudi();
		return a.gruppo;
	});
	return {
		gruppo: corpo.gruppo,
		batti(colpo: number) {
			ali.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (0.14 + colpo * 0.42)));
		},
	};
}
