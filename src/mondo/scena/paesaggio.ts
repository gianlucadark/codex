/** Il mondo intero: lo monta un pezzo alla volta, lo fa vivere e lo disegna da qualunque camera. */
import {
	Mesh,
	PlaneGeometry,
	Scene,
	Vector3,
	type BufferGeometry,
	type PerspectiveCamera,
	type ShaderMaterial,
	type Texture,
	type Vector2,
	type WebGLRenderer,
	type WebGLRenderTarget,
} from 'three';
import type { Stampe } from '../disegni';
import { sorte } from '../numeri';
import { cavalletto } from '../oggetti/cavalletto';
import { OGGETTI } from '../oggetti';
import { Officina } from '../officina/officina';
import { PAGINA_ALTA } from '../percorso';
import { Disegno, sgombra } from '../resa/disegno';
import { Materiali } from '../resa/materiali';
import { Ombre, SENZA_OMBRA } from '../resa/ombre';
import { PAGINA_Z, type IdProgetto } from '../tappe';
import { bosco } from './bosco';
import { Cantiere, scatola } from './cantiere';
import { luoghi, type Luogo } from './luoghi';
import { arco, citta, ingranaggi, insegna, ponte, portali, viteAerea, type Contesto } from './monumenti';
import type { Quota } from './rilievo';
import { terreno } from './terreno';
import { volatori } from './volatori';

type Superficie = Mesh<BufferGeometry, ShaderMaterial>;

/** come si disegna un'immagine del mondo */
export interface Ripresa {
	ora: number;
	/** fittezza del tratteggio e spessore della penna, in punti */
	fitto: number;
	penna: number;
	/** distanza oltre la quale resta carta bianca */
	velo: number;
	aspetto: number;
	/** quanto è sbiadito il nome nel cielo: 0 pieno, 1 assente */
	nomeSbiadito?: number;
	/** lo stesso per l'uomo vitruviano: da lontano spunterebbe dietro il foglio 1120 */
	uomoSbiadito?: number;
	/** si vede la pagina gigante */
	pagina?: boolean;
	margine?: number;
	crudo?: number;
	corsa?: number;
	/** rifà anche le ombre (se no, restano quelle dell'ultima volta) */
	ombre?: boolean;
}

/** il tremito della mano cambia otto volte al secondo, come nei cartoni animati */
export const FOGLI_AL_SECONDO = 8;
export const tremito = (ora: number) => (Math.floor(ora * FOGLI_AL_SECONDO) % 97) * 0.37;

export class Paesaggio {
	readonly scena = new Scene();
	readonly luoghi: readonly Luogo[];
	readonly quota: Quota;
	/** superfici che aprono un progetto, con l'indice della tappa */
	readonly bersagli = new Map<Mesh, number>();
	readonly materiali: Materiali;
	/** la tappa dove si disegna */
	officina!: Officina;

	private readonly disegno: Disegno;
	private readonly ombre: Ombre;
	private readonly contesto: Contesto;
	private readonly moti: ((ora: number, occhio: Vector3) => void)[] = [];
	private readonly punte = new Map<number, (uv: Vector2, ora: number) => void>();
	private nome!: Superficie;
	private uomo!: Superficie;
	private gigante!: { foglio: Superficie; blocco: Superficie; coperta: Superficie };

	constructor(
		private readonly rumore: Texture,
		private readonly stampe: Stampe,
		private readonly stretto: boolean,
		latoOmbra: number,
	) {
		this.materiali = new Materiali(rumore);
		this.disegno = new Disegno(stampe.pergamena, rumore, this.materiali.comuni.uVelo);
		this.ombre = new Ombre(this.materiali, latoOmbra);
		const posti = luoghi(stretto);
		this.luoghi = posti.luoghi;
		this.quota = posti.quota;
		this.contesto = {
			c: new Cantiere(this.scena, this.materiali),
			quota: posti.quota,
			riguardi: posti.riguardi,
			caso: sorte(11),
			stretto,
		};
	}

	/** monta il mondo. Ogni `yield` è un momento buono per lasciare respirare la pagina */
	*monta(): Generator<void, void> {
		const { contesto: k, stampe: s, moti } = this;
		for (let i = 0; i < this.luoghi.length; i++) {
			if (!this.luoghi[i].posa) continue;
			this.oggetto(i);
			yield;
		}
		yield* terreno(k.c, k.quota);
		moti.push(ingranaggi(k), viteAerea(k));
		yield;
		ponte(k);
		citta(k);
		yield;
		portali(k, s.portali);
		insegna(k, s.insegna);
		arco(k, s.sigilli);
		yield;
		this.finale();
		yield* bosco(k);
		moti.push(volatori(k.c));
		this.scena.updateMatrixWorld(true);
	}

	/** le misure della pagina gigante seguono quelle della finestra */
	impagina(aspetto: number) {
		const h = PAGINA_ALTA;
		const w = h * aspetto;
		this.gigante.foglio.scale.set(w, h, 1);
		this.gigante.blocco.scale.set(w + 1.5, h + 1.5, 6);
		this.gigante.coperta.scale.set(w + 7, h + 6, 1.8);
	}

	/** ciò che si vede nella pagina gigante */
	set pagina(t: Texture) {
		this.gigante.foglio.material.uniforms.tMappa.value = t;
	}

	latoOmbra(lato: number) {
		this.ombre.misura(lato);
	}

	/** il mouse sta su un'immagine; `tappa` = -1 se non è su nessuna */
	punta(tappa: number, uv: Vector2 | undefined, ora: number) {
		if (tappa >= 0 && uv) this.punte.get(tappa)?.(uv, ora);
		for (const [m, i] of this.bersagli) {
			(m.material as ShaderMaterial).uniforms.uTono.value = i === tappa ? 0.08 : 0;
		}
	}

	/** disegna il mondo in `misure` e lo ripassa a inchiostro in `a` (null = lo schermo) */
	riprendi(R: WebGLRenderer, camera: PerspectiveCamera, misure: WebGLRenderTarget, a: WebGLRenderTarget | null, r: Ripresa) {
		const { comuni } = this.materiali;
		const mano = tremito(r.ora);
		comuni.uTremito.value = mano;
		comuni.uFitto.value = r.fitto;
		comuni.uVelo.value = r.velo;
		for (const [scritta, sbiadita = 0] of [[this.nome, r.nomeSbiadito], [this.uomo, r.uomoSbiadito]] as const) {
			scritta.visible = sbiadita < 1;
			scritta.material.uniforms.uTono.value = sbiadita;
		}
		const { foglio, blocco, coperta } = this.gigante;
		foglio.visible = blocco.visible = coperta.visible = r.pagina ?? false;

		for (const f of this.moti) f(r.ora, camera.position);
		if (r.ombre !== false) this.ombre.aggiorna(R, this.scena, camera);
		sgombra(R, misure);
		R.render(this.scena, camera);
		this.disegno.stampa(R, misure, a, {
			penna: r.penna,
			tremito: mano,
			aspetto: r.aspetto,
			margine: r.margine,
			crudo: r.crudo,
			corsa: r.corsa,
		});
	}

	libera() {
		this.scena.traverse((o) => (o as Mesh).geometry?.dispose());
		this.officina.libera();
		this.materiali.libera();
		this.disegno.libera();
		this.ombre.libera();
		for (const { immagine } of Object.values(this.stampe.progetti)) immagine.dispose();
	}

	private oggetto(i: number) {
		const { tappa, occhio, posa } = this.luoghi[i];
		const { centro, scala } = posa!;
		const c = this.contesto.c.parte([centro.x, centro.y, centro.z]);
		const { gruppo } = c;
		gruppo.scale.setScalar(scala);
		gruppo.rotation.y = Math.atan2(occhio.x - centro.x, occhio.z - centro.z);
		gruppo.updateMatrixWorld();
		const p = new Vector3();
		const suolo: Quota = (x, z) => {
			p.set(x, 0, z).applyMatrix4(gruppo.matrixWorld);
			return (this.quota(p.x, p.z) - centro.y) / scala;
		};
		if (tappa.progetto) {
			const id = tappa.id as IdProgetto;
			const o = OGGETTI[id]({ c, suolo, lato: tappa.lato, scala, centro, ...this.stampe.progetti[id] }, this.stampe);
			this.bersagli.set(o.bersaglio, i);
			this.moti.push(o.anima);
			if (o.punta) this.punte.set(i, o.punta);
		} else if (tappa.id === 'foglio-1120') {
			const { scena, materiali, stretto } = this;
			const { pergamena } = this.stampe;
			this.officina = new Officina(c, suolo, { scena, materiali, rumore: this.rumore, pergamena, luogo: this.luoghi[i], stretto });
			this.moti.push(this.officina.anima);
		} else {
			cavalletto(c, suolo, this.stampe.ritratto);
		}
		c.chiudi();
	}

	/** l'uomo vitruviano, il nome nel cielo e la pagina gigante che richiude il giro */
	private finale() {
		const { c } = this.contesto;
		const { stampe: s, stretto, materiali: mat } = this;
		this.uomo = c.scritta(s.uomo, 62, 62, [-53, 31, PAGINA_Z + 95]);
		this.uomo.rotation.y = 0.5;
		this.nome = c.scritta(s.nome, stretto ? 96 : 176, stretto ? 48 : 35.2, [0, stretto ? 92 : 80, -150]);
		const foglio = c.vivo(new PlaneGeometry(1, 1), mat.portale(), [0, 40, PAGINA_Z]);
		foglio.layers.set(SENZA_OMBRA);
		this.gigante = {
			foglio,
			blocco: c.vivo(scatola(1, 1, 1), mat.chiaro, [0, 40, PAGINA_Z - 3.2]),
			coperta: c.vivo(scatola(1, 1, 1), mat.scuro, [0, 40, PAGINA_Z - 7]),
		};
	}
}

/** le camere devono vedere anche i fogli che non fanno ombra */
export const vedeTutto = <C extends PerspectiveCamera>(c: C): C => {
	c.layers.enable(SENZA_OMBRA);
	return c;
};
