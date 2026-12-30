/**
 * Dove si montano le cose. I pezzi fermi dello stesso tono finiscono in una geometria sola: una
 * ruota fatta di sessanta travi costa alla scheda grafica come una trave. Ciò che si muove sta in
 * un suo gruppo, con il suo cantiere.
 */
import {
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	CylinderGeometry,
	Euler,
	Float32BufferAttribute,
	Group,
	Matrix3,
	Matrix4,
	Mesh,
	PlaneGeometry,
	Quaternion,
	Vector3,
	type Object3D,
	type ShaderMaterial,
	type Texture,
} from 'three';
import { SENZA_OMBRA } from '../resa/ombre';
import type { Materiali } from '../resa/materiali';

export type Terna = readonly [x: number, y: number, z: number];

export const punto = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const scatola = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);
export const cilindro = (sopra: number, sotto: number, alto: number, lati: number) =>
	new CylinderGeometry(sopra, sotto, alto, lati);

interface Pezzo {
	geometria: BufferGeometry;
	matrice: Matrix4;
}

const SU = new Vector3(0, 1, 0);

export class Cantiere {
	private readonly pezzi = new Map<ShaderMaterial, Pezzo[]>();

	constructor(
		readonly gruppo: Object3D,
		readonly mat: Materiali,
	) {}

	/** un gruppo che si potrà muovere da solo */
	parte(p: Terna = [0, 0, 0]): Cantiere {
		const g = new Group();
		g.position.set(...p);
		this.gruppo.add(g);
		return new Cantiere(g, this.mat);
	}

	/** un pezzo fermo */
	pezzo(
		geometria: BufferGeometry,
		materiale: ShaderMaterial = this.mat.medio,
		p: Terna = [0, 0, 0],
		{ gira = [0, 0, 0], scala = 1 }: { gira?: Terna; scala?: number } = {},
	): this {
		const matrice = new Matrix4().compose(
			punto(...p),
			new Quaternion().setFromEuler(new Euler(...gira)),
			new Vector3().setScalar(scala),
		);
		return this.metti(geometria, materiale, matrice);
	}

	/** una trave tonda fra due punti */
	trave(a: Vector3, b: Vector3, raggio: number, materiale: ShaderMaterial = this.mat.medio): this {
		const d = b.clone().sub(a);
		const lunga = d.length();
		const matrice = new Matrix4().compose(
			a.clone().addScaledVector(d, 0.5),
			new Quaternion().setFromUnitVectors(SU, d.normalize()),
			new Vector3(1, 1, 1),
		);
		return this.metti(new CylinderGeometry(raggio, raggio, lunga, 6), materiale, matrice);
	}

	/** un pezzo che resta separato: ha un materiale suo o cambia forma */
	vivo(geometria: BufferGeometry, materiale: ShaderMaterial, p: Terna = [0, 0, 0]): Mesh<BufferGeometry, ShaderMaterial> {
		const m = new Mesh(geometria, materiale);
		m.position.set(...p);
		this.gruppo.add(m);
		return m;
	}

	/** un foglio con un'immagine a colori */
	foglio(mappa: Texture, w: number, h: number, p: Terna = [0, 0, 0], ombra = false) {
		const m = this.vivo(new PlaneGeometry(w, h), this.mat.immagine(mappa), p);
		if (!ombra) m.layers.set(SENZA_OMBRA);
		return m;
	}

	/** una scritta a inchiostro, senza foglio */
	scritta(mappa: Texture, w: number, h: number, p: Terna = [0, 0, 0]) {
		const m = this.vivo(new PlaneGeometry(w, h), this.mat.scritta(mappa), p);
		m.layers.set(SENZA_OMBRA);
		return m;
	}

	/** unisce i pezzi fermi; da chiamare quando il gruppo è finito */
	chiudi(): void {
		for (const [materiale, pezzi] of this.pezzi) {
			this.gruppo.add(new Mesh(unisci(pezzi), this.mat.fuso(materiale)));
		}
		this.pezzi.clear();
	}

	private metti(geometria: BufferGeometry, materiale: ShaderMaterial, matrice: Matrix4): this {
		const lista = this.pezzi.get(materiale);
		if (lista) lista.push({ geometria, matrice });
		else this.pezzi.set(materiale, [{ geometria, matrice }]);
		return this;
	}
}

/** `locale` ricorda dov'era ogni punto nel suo pezzo: è lì che si misura il tratteggio */
function unisci(pezzi: readonly Pezzo[]): BufferGeometry {
	let punti = 0;
	let indici = 0;
	for (const { geometria: g } of pezzi) {
		const n = g.getAttribute('position').count;
		punti += n;
		indici += g.index?.count ?? n;
	}
	const posizione = new Float32Array(punti * 3);
	const normale = new Float32Array(punti * 3);
	const locale = new Float32Array(punti * 3);
	const indice = new Uint32Array(indici);
	const v = new Vector3();
	const gira = new Matrix3();
	let da = 0;
	let i = 0;
	for (const { geometria: g, matrice } of pezzi) {
		const p = g.getAttribute('position');
		const n = g.getAttribute('normal');
		gira.setFromMatrix4(matrice);
		for (let k = 0; k < p.count; k++) {
			const q = (da + k) * 3;
			v.fromBufferAttribute(p, k).toArray(locale, q);
			v.applyMatrix4(matrice).toArray(posizione, q);
			v.fromBufferAttribute(n, k).applyMatrix3(gira).normalize().toArray(normale, q);
		}
		if (g.index) for (let k = 0; k < g.index.count; k++) indice[i++] = da + g.index.getX(k);
		else for (let k = 0; k < p.count; k++) indice[i++] = da + k;
		da += p.count;
		g.dispose();
	}
	const unita = new BufferGeometry();
	unita.setAttribute('position', new Float32BufferAttribute(posizione, 3));
	unita.setAttribute('normal', new Float32BufferAttribute(normale, 3));
	unita.setAttribute('locale', new Float32BufferAttribute(locale, 3));
	unita.setIndex(new BufferAttribute(indice, 1));
	return unita;
}
