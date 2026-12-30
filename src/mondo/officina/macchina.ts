/**
 * La macchina volante: il corpo già disegnato sul foglio e le ali di chi visita. In coordinate sue il muso
 * guarda verso -z e il dorso verso +y; le ali stanno tutte nel piano y = 0, così sul foglio sono piatte.
 */
import {
	BufferGeometry,
	CatmullRomCurve3,
	Float32BufferAttribute,
	Group,
	LatheGeometry,
	Mesh,
	Shape,
	ShapeGeometry,
	Sphere,
	SphereGeometry,
	TubeGeometry,
	Vector2,
	Vector3,
	type ShaderMaterial,
} from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { limita } from '../numeri';
import { ingranaggio } from '../oggetti/comuni';
import { cilindro, punto, type Cantiere } from '../scena/cantiere';
import { ATTACCO, FIANCO, type Punto } from './forma';

/** la coda a ventaglio, vista dall'alto */
function coda() {
	const s = new Shape();
	s.moveTo(0.25, 0);
	const PENNE = 5;
	for (let i = 0; i < PENNE; i++) {
		const [a, b] = [0.62 - (i / PENNE) * 1.24, 0.62 - ((i + 1) / PENNE) * 1.24];
		const m = (a + b) / 2;
		s.lineTo(Math.sin(a) * 3.9, -Math.cos(a) * 3.9);
		s.quadraticCurveTo(Math.sin(m) * 5.1, -Math.cos(m) * 5.1, Math.sin(b) * 3.9, -Math.cos(b) * 3.9);
	}
	s.lineTo(-0.25, 0);
	return new ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
}

/** scafo, spina, coda, argano e pilota. Sta quasi tutto sotto il piano delle ali */
export function corpo(c: Cantiere) {
	const { chiaro, medio, scuro } = c.mat;
	const profilo = [
		[0.02, -5.6], [0.3, -5], [0.62, -3.6], [0.84, -1.6], [0.86, 0.4], [0.68, 2.4], [0.36, 4], [0.12, 4.8],
	].map(([r, z]) => new Vector2(r, z));
	c.pezzo(new LatheGeometry(profilo, 16).rotateX(Math.PI / 2).scale(1, 0.8, 1), medio, [0, -0.86, 0]);
	// il becco, le costole dello scafo e la spina
	c.trave(punto(0, -0.8, -5.2), punto(0, -0.5, -7), 0.1, scuro);
	for (const z of [-3.6, -1.6, 0.4, 2.4]) {
		const r = z === -3.6 ? 0.66 : z === 2.4 ? 0.7 : 0.88;
		for (let i = 0; i < 8; i++) {
			const [a, b] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI];
			c.trave(punto(Math.cos(a) * r, -0.86 + Math.sin(a) * r * 0.82, z), punto(Math.cos(b) * r, -0.86 + Math.sin(b) * r * 0.82, z), 0.07, scuro);
		}
	}
	c.trave(punto(0, -0.12, -5), punto(0, -0.12, 5.2), 0.1, scuro);
	// le traverse a cui si agganciano le ali
	for (const z of [-ATTACCO.su, 0, -ATTACCO.giu]) c.trave(punto(-1.25, -0.1, z), punto(1.25, -0.1, z), 0.13, scuro);
	for (const s of [-1, 1]) c.trave(punto(s * FIANCO, -0.1, -ATTACCO.su - 0.3), punto(s * FIANCO, -0.1, -ATTACCO.giu + 0.3), 0.12, scuro);

	// la coda, un po' più in basso delle ali, con le sue stecche
	c.pezzo(coda(), chiaro, [0, -0.3, 4.3]);
	for (let i = 0; i <= 5; i++) {
		const a = 0.62 - (i / 5) * 1.24;
		c.trave(punto(0, -0.26, 4.4), punto(Math.sin(a) * 3.9, -0.26, 4.3 + Math.cos(a) * 3.9), 0.07, scuro);
	}
	// l'argano che tira le corde
	c.pezzo(ingranaggio(0.72, 12, 0.3, 0.3, 0.22).rotateX(Math.PI / 2), chiaro, [0, 0.02, 1.5]);
	c.pezzo(cilindro(0.16, 0.16, 0.7, 8), scuro, [0, 0, 1.5]);
	// il pilota, sdraiato con le braccia alle leve
	c.pezzo(new SphereGeometry(0.42, 12, 9), chiaro, [0, 0.12, -2.5])
		.pezzo(new SphereGeometry(1, 12, 9).scale(0.5, 0.3, 1.15), chiaro, [0, -0.05, -0.9])
		.trave(punto(0.36, 0.02, -1.7), punto(1.05, 0, -2.7), 0.12, chiaro)
		.trave(punto(-0.36, 0.02, -1.7), punto(-1.05, 0, -2.7), 0.12, chiaro);
	// l'alberetto
	c.trave(punto(0, -0.2, -0.2), punto(0, 2.1, -0.2), 0.1, scuro);
	c.chiudi();
}

/** quanto sono alzate le ali e quanto si piegano */
interface Battito {
	/** angolo alla spalla, in radianti */
	alza: number;
	/** quanto la punta resta indietro rispetto alla spalla */
	piega: number;
	/** l'aria gonfia la tela: da -1 (verso il basso) a 1 */
	gonfia: number;
}

/** un pezzo d'ala: la posizione a riposo sta in `locale`, il tratteggio la segue e non scivola */
interface Pezzo {
	g: BufferGeometry;
	riposo: Float32Array;
	pancia: Float32Array;
}

/** Le ali di un contorno. Le geometrie sono una volta sola: più macchine in cielo battono insieme */
export class Ali {
	readonly tela: BufferGeometry;
	readonly stecche: BufferGeometry;
	/** quanto è larga un'ala, dal corpo alla punta */
	readonly apertura: number;
	private readonly pezzi: Pezzo[];

	constructor(readonly contorno: readonly Punto[]) {
		const fuori = contorno.map((q) => q[0]);
		this.apertura = Math.max(...fuori) - FIANCO;
		// la spalla: il punto più alto dell'attacco, un po' verso l'interno
		const radici = contorno.filter((q) => q[0] < FIANCO + 0.25).map((q) => q[1]);
		const [giu, su] = radici.length ? [Math.min(...radici), Math.max(...radici)] : [-1, 1];
		const spalla: Punto = [FIANCO, su - Math.min(0.9, (su - giu) * 0.25)];

		const raggi = costole(contorno, spalla);
		const pancia = (x: number, z: number) => {
			const [dx, dy] = [x - spalla[0], -z - spalla[1]];
			const a = Math.atan2(dy, dx);
			const r = Math.hypot(dx, dy);
			for (let i = 1; i < raggi.length; i++) {
				const [p, q] = [raggi[i - 1].angolo, raggi[i].angolo];
				if (a > p || a < q) continue;
				return Math.sin((Math.PI * (p - a)) / (p - q || 1)) ** 2 * r * (p - q) * 0.32;
			}
			return 0;
		};

		const sagoma = new ShapeGeometry(new Shape(contorno.map(([x, y]) => new Vector2(x, y))), 1);
		const fitta = new TessellateModifier(0.95, 6).modify(sagoma.toNonIndexed());
		fitta.deleteAttribute('normal');
		fitta.deleteAttribute('uv');
		this.tela = mergeVertices(fitta, 1e-3).rotateX(-Math.PI / 2);

		const tubi = raggi.map(({ punta }) => tubo([spalla, punta], 0.14, false));
		tubi.push(tubo(contorno, 0.11, true));
		this.stecche = somma(tubi);

		this.pezzi = [this.tela, this.stecche].map((g) => {
			const riposo = new Float32Array(g.getAttribute('position').array);
			g.setAttribute('locale', new Float32BufferAttribute(riposo.slice(), 3));
			g.boundingSphere = new Sphere(new Vector3(), 24);
			const n = riposo.length / 3;
			return { g, riposo, pancia: Float32Array.from({ length: n }, (_, i) => pancia(riposo[i * 3], riposo[i * 3 + 2])) };
		});
		this.batti({ alza: 0, piega: 0, gonfia: 0 });
	}

	/** piega le ali: la spalla comanda, la punta segue in ritardo */
	batti({ alza, piega, gonfia }: Battito) {
		for (const { g, riposo, pancia } of this.pezzi) {
			const p = g.getAttribute('position');
			for (let i = 0; i < p.count; i++) {
				const [x, y, z] = [riposo[i * 3] - FIANCO, riposo[i * 3 + 1], riposo[i * 3 + 2]];
				const u = limita(x / this.apertura);
				const a = alza + piega * u;
				const h = y + pancia[i] * gonfia;
				p.setXYZ(i, FIANCO + x * Math.cos(a) - h * Math.sin(a), x * Math.sin(a) + h * Math.cos(a), z);
			}
			p.needsUpdate = true;
			g.computeVertexNormals();
		}
	}

	libera() {
		for (const { g } of this.pezzi) g.dispose();
	}
}

/** le stecche: a ventaglio dalla spalla, ognuna fino al primo bordo che incontra */
function costole(contorno: readonly Punto[], [sx, sy]: Punto) {
	const angoli = contorno.filter((q) => q[0] > FIANCO + 0.6).map(([x, y]) => Math.atan2(y - sy, x - sx));
	const [da, a] = [Math.max(...angoli), Math.min(...angoli)];
	const n = Math.round(limita((da - a) / 0.3, 3, 8));
	const esce: { angolo: number; punta: Punto }[] = [];
	for (let i = 0; i <= n; i++) {
		const angolo = da - ((da - a) * (i + (i === 0 ? 0.06 : i === n ? -0.06 : 0))) / n;
		const [dx, dy] = [Math.cos(angolo), Math.sin(angolo)];
		let fino = Infinity;
		for (let k = 0; k < contorno.length; k++) {
			const [p, q] = [contorno[k], contorno[(k + 1) % contorno.length]];
			const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
			const det = ex * dy - ey * dx;
			if (Math.abs(det) < 1e-6) continue;
			const [wx, wy] = [p[0] - sx, p[1] - sy];
			const t = (ex * wy - ey * wx) / det;
			const s = (dx * wy - dy * wx) / det;
			if (t > 0.7 && s >= 0 && s <= 1) fino = Math.min(fino, t);
		}
		if (fino < Infinity) esce.push({ angolo, punta: [sx + dx * fino, sy + dy * fino] });
	}
	return esce;
}

function tubo(punti: readonly Punto[], raggio: number, chiuso: boolean) {
	const curva = new CatmullRomCurve3(punti.map(([x, y]) => punto(x, 0, -y)), chiuso, 'centripetal');
	return new TubeGeometry(curva, chiuso ? punti.length : 9, raggio, 5, chiuso);
}

function somma(gg: readonly BufferGeometry[]): BufferGeometry {
	const posizioni: number[] = [];
	const indici: number[] = [];
	for (const g of gg) {
		const da = posizioni.length / 3;
		for (const v of g.getAttribute('position').array) posizioni.push(v);
		for (const i of g.index!.array) indici.push(da + i);
		g.dispose();
	}
	const unita = new BufferGeometry();
	unita.setAttribute('position', new Float32BufferAttribute(posizioni, 3));
	unita.setIndex(indici);
	return unita;
}

/** Una macchina in scena. Le ali si possono cambiare */
export class Macchina {
	readonly gruppo: Group;
	private readonly mesh: { tela: Mesh; stecche: Mesh }[];

	constructor(c: Cantiere, tela: ShaderMaterial, stecche: ShaderMaterial) {
		const parte = c.parte();
		corpo(parte);
		this.gruppo = parte.gruppo as Group;
		this.mesh = [1, -1].map((lato) => {
			const g = new Group();
			g.scale.x = lato;
			const coppia = { tela: new Mesh(new BufferGeometry(), tela), stecche: new Mesh(new BufferGeometry(), stecche) };
			g.add(coppia.tela, coppia.stecche);
			this.gruppo.add(g);
			return coppia;
		});
		this.gruppo.visible = false;
	}

	monta(ali: Ali) {
		for (const m of this.mesh) {
			m.tela.geometry = ali.tela;
			m.stecche.geometry = ali.stecche;
		}
	}
}

/** un battito nel tempo: colpo in giù deciso, ritorno più morbido */
export function battito(fase: number, ampia: number, diedro: number): Battito {
	const s = Math.sin(fase);
	const discesa = Math.cos(fase); // negativa = le ali scendono
	return {
		alza: diedro + ampia * (s + 0.18 * Math.sin(2 * fase)),
		piega: -discesa * ampia * 0.75,
		gonfia: limita(-discesa * 1.6, -0.55, 1) * Math.min(1, ampia * 4),
	};
}
