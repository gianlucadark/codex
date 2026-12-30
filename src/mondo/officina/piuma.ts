/** La penna d'oca, la stessa dell'apertura ma tracciata a inchiostro. La punta sta nell'origine, l'asta sale lungo y. */
import { CatmullRomCurve3, Group, Shape, ShapeGeometry, TubeGeometry, type BufferGeometry } from 'three';
import { punto, type Cantiere } from '../scena/cantiere';

const LUNGA = 13.5;
const asta = (s: number) => punto(1.5 * (s / LUNGA) ** 2, s, -0.9 * (s / LUNGA) ** 2);

/** un lato delle barbe: largo in basso, a punta in alto, con qualche strappo */
function barbe(lato: number, larga: number, strappi: readonly number[]): BufferGeometry {
	const da = LUNGA * 0.3;
	const s = new Shape();
	const N = 44;
	const orlo = (f: number) => {
		const pieno = Math.min(1, f * 5.5) ** 0.7 * (1 - f ** 3.2) ** 0.8;
		let w = larga * pieno;
		for (const k of strappi) w *= 1 - 0.5 * Math.exp(-(((f - k) / 0.012) ** 2));
		return w;
	};
	s.moveTo(0, da);
	for (let i = 1; i <= N; i++) s.lineTo(lato * orlo(i / N), da + (i / N) * (LUNGA - da) + 0.55 * orlo(i / N));
	s.lineTo(0, LUNGA);
	for (let i = N - 1; i > 0; i--) s.lineTo(0, da + (i / N) * (LUNGA - da));
	const g = new ShapeGeometry(s);
	const p = g.getAttribute('position');
	for (let i = 0; i < p.count; i++) {
		const [x, y] = [p.getX(i), p.getY(i)];
		const a = asta(Math.min(LUNGA, y));
		p.setXYZ(i, x + a.x, y, a.z - 0.16 * Math.abs(x));
	}
	g.computeVertexNormals();
	return g;
}

export function piuma(c: Cantiere): Group {
	const { chiaro, medio, scuro } = c.mat;
	const p = c.parte();
	const curva = (da: number, a: number) =>
		new CatmullRomCurve3(Array.from({ length: 6 }, (_, i) => asta(da + ((a - da) * i) / 5)));
	p.pezzo(new TubeGeometry(curva(0.7, LUNGA), 16, 0.12, 6), chiaro)
		.trave(punto(0, 0, 0), asta(0.95), 0.07, c.mat.nero)
		.pezzo(barbe(-1, 0.75, [0.32, 0.71]), chiaro)
		.pezzo(barbe(1, 1.5, [0.24, 0.52, 0.8]), medio);
	// qualche barba segnata
	for (const f of [0.38, 0.47, 0.6, 0.72, 0.86]) {
		const a = asta(f * LUNGA);
		p.trave(a, punto(a.x + 0.95, a.y + 0.8, a.z - 0.1), 0.025, scuro);
	}
	p.chiudi();
	return p.gruppo as Group;
}
