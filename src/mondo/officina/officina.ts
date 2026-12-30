/**
 * La tappa del foglio 1120. Una pergamena tesa in un telaio, con una macchina volante senza ali: chi
 * visita ne traccia una, l'altra si disegna allo specchio, la tela si tende e la macchina prende il volo.
 */
import {
	CanvasTexture,
	Matrix4,
	PlaneGeometry,
	Quaternion,
	Vector3,
	type Object3D,
	type PerspectiveCamera,
	type Ray,
	type Texture,
	type WebGLRenderer,
} from 'three';
import { scrivi } from '../disegni';
import { insegue, limita, misto, sfuma } from '../numeri';
import type { Materiali } from '../resa/materiali';
import { SENZA_OMBRA } from '../resa/ombre';
import { Cantiere, punto, scatola } from '../scena/cantiere';
import type { Luogo } from '../scena/luoghi';
import type { Quota } from '../scena/rilievo';
import { indiceDi, PAGINA_Z } from '../tappe';
import type { Lingua, Testo } from '../tipi';
import { ala, aDestra, chiudi, pari, type Punto } from './forma';
import { Ali, battito, Macchina } from './macchina';
import { MARGINE, misure, TELAIO, type Misure } from './misure';
import { ancoraggi, prepara, SPORGE } from './pelle';
import { piuma } from './piuma';
import { ESEMPIO, PRONTE } from './pronte';
import { assetto, CROCIERA, Rotta, sulGiro, type Giro } from './volo';

export type Stato = 'vuoto' | 'disegna' | 'chiude' | 'liscia' | 'nasce' | 'vola' | 'fatto';

/** la tappa del foglio */
const QUI = indiceDi('foglio-1120');
/** scritte a mano sul foglio. Niente "f": in questo carattere si legge male */
const SCRITTE = {
	manca: { it: 'Manca un’ala.', en: 'One wing is missing.' },
	tocca: { it: 'Disegnala tu.', en: 'Your turn: draw it.' },
	guarda: { it: 'Guarda su: è la tua.', en: 'Look up: it’s yours.' },
} satisfies Record<string, Testo>;

/** secondi */
const TEMPI = { chiude: 0.85, liscia: 0.6, nasce: 1.7, stacca: 0.95 } as const;
/** quanto ci mette la penna a disegnare un'ala pronta */
const PRONTA = 2.6;
/** punti per unità dello strato dei segni */
const DENSITA = 32;
/** da quanto fuori dalla pelle parte la macchina */
const FILO = 0.07;
const X = new Vector3(1, 0, 0);

interface Attrezzi {
	scena: Object3D;
	materiali: Materiali;
	rumore: Texture;
	pergamena: Texture;
	luogo: Luogo;
	stretto: boolean;
}

export class Officina {
	stato: Stato = 'vuoto';
	/** chi ha chiesto meno movimento: si disegna, ma niente decollo */
	calmo = false;
	alCambio: (s: Stato) => void = () => {};
	/** il gesto era troppo corto */
	alCorto: () => void = () => {};
	/** un'ala nuova: è il momento di ricordarla. `data`: AAAA-MM-GG */
	allaNascita: (contorno: Punto[], data: string) => void = () => {};

	private readonly m: Misure;
	private readonly gruppo: Object3D;
	private readonly fondo = new CanvasTexture(document.createElement('canvas'));
	private readonly corpo = new CanvasTexture(document.createElement('canvas'));
	private readonly segni = new CanvasTexture(document.createElement('canvas'));
	/** quanto del corpo si vede ancora sulla pelle, dal muso alla coda */
	private readonly uCorpo = { value: 1.3 };
	private readonly telo: PlaneGeometry;
	private readonly penna: Object3D;
	private readonly uNasce = { value: 0 };
	private readonly vicina: Macchina;
	private readonly lontana: Macchina;
	private readonly rotta: Rotta;
	private readonly giroLontano: Giro;
	private readonly centro: Vector3;

	private pronto = false;
	private lingua: Lingua = 'it';
	private mano = 'cursive';
	private stampa = 'serif';
	private data = '';

	private prima = 0;
	private daQui = 0;
	/** quanto si è vicini alla tappa: 1 = fermi davanti al foglio */
	private davanti = 0;
	private s = 0;
	private sporca = true;
	private accenno = 1;

	private gesto: Punto[] = [];
	private autore: 'mano' | 'penna' = 'mano';
	private daSe: Punto[] = [];
	private nuova: ReturnType<typeof ala> = null;
	private ali: Ali | null = null;
	private prossima = 0;

	private readonly puntatore = { x: 0, y: 0, dentro: false, giu: false, visto: -9 };
	private readonly nib = new Vector3(1.4, 2.6, 0.8);
	private readonly nibPrima = new Vector3();
	private inclina = 0;
	/** velocità della punta della penna, unità al secondo */
	private svelta = 0;

	private distanza = 0;
	private corsa = 0;
	private fase = 0;
	private ampia = 0;
	private daStacco = 0;
	private scossa = 0;
	private daScossa = 9;
	private sposta = 0;
	private readonly assettoOra = new Quaternion();
	private readonly bersaglio = new Quaternion();
	private readonly p = new Vector3();
	private readonly q = new Quaternion();
	private readonly testa = { su: 0, lato: 0, ora: 0 };
	private readonly inverso = new Matrix4();

	constructor(
		private readonly c: Cantiere,
		suolo: Quota,
		private readonly a: Attrezzi,
	) {
		const { materiali: mat, stretto, luogo, scena } = a;
		this.m = misure(stretto);
		this.gruppo = c.gruppo;
		const { w, h } = this.m;
		this.telaio(suolo);

		this.telo = new PlaneGeometry(w + SPORGE * 2, h + SPORGE * 2, 24, 16);
		for (const t of [this.fondo, this.corpo, this.segni]) t.anisotropy = 8;
		c.vivo(this.telo, mat.pelle(this.fondo, this.corpo, this.segni, this.uCorpo)).layers.set(SENZA_OMBRA);
		this.penna = piuma(c);

		const cielo = new Cantiere(scena, mat);
		const [tela, stecche] = [mat.nascente(-0.1, this.uNasce), mat.nascente(0.25, this.uNasce)];
		this.vicina = new Macchina(cielo, tela, stecche);
		const sempre = { value: 1e3 };
		this.lontana = new Macchina(cielo, mat.nascente(-0.1, sempre), mat.nascente(0.25, sempre));

		this.centro = luogo.posa!.centro.clone();
		const { occhio, avanti, destra } = luogo;
		const fuori = occhio.clone().sub(this.centro).setY(0).normalize();
		const nelCielo = occhio.clone().addScaledVector(avanti, 108).addScaledVector(destra, stretto ? 0 : 3).setY(occhio.y + (stretto ? 50 : 34));
		this.rotta = new Rotta(
			{ occhio, avanti, destra, foglio: this.centro.clone().addScaledVector(fuori, FILO), fuori, stretto },
			{ centro: nelCielo.clone(), raggio: stretto ? 20 : 42, fondo: stretto ? 0.5 : 0.42 },
		);
		this.qui = nelCielo;
		this.seguito = new Vector3(stretto ? 0 : -10, stretto ? 56 : 46, PAGINA_Z + 86);
		this.giroLontano = { centro: new Vector3(stretto ? 0 : 10, stretto ? 56 : 47, -14), raggio: stretto ? 20 : 40, fondo: 0.62 };
	}
	/** il centro del giro davanti al foglio, e quello alla tappa dopo per chi prosegue */
	private readonly qui: Vector3;
	private readonly seguito: Vector3;

	/** quello che si può fare solo con la scheda grafica e i caratteri pronti */
	prepara(R: WebGLRenderer, mano: string, stampa: string, lingua: Lingua) {
		[this.mano, this.stampa, this.lingua] = [mano, stampa, lingua];
		const { materiali, pergamena, rumore } = this.a;
		prepara(this.fondo, this.corpo, this.m, R, materiali, pergamena, rumore, mano);
		const c = this.segni.image as HTMLCanvasElement;
		c.width = (this.m.w + SPORGE * 2) * DENSITA;
		c.height = (this.m.h + SPORGE * 2) * DENSITA;
		this.segni.dispose();
		this.pronto = this.sporca = true;
	}
	get immagini() {
		return [this.fondo, this.corpo, this.segni];
	}

	set parla(l: Lingua) {
		this.lingua = l;
		this.sporca = true;
	}

	/** serve ridisegnare ogni fotogramma: qualcosa si muove in fretta davanti a chi guarda */
	get viva() {
		if (this.stato === 'vola' || this.daScossa < 2.5) return true;
		if (this.davanti < 0.3 || this.stato === 'fatto') return false;
		return this.stato !== 'vuoto' || this.svelta > 0.8;
	}
	/** il cursore è sul foglio e la penna gli va dietro */
	get sotto() {
		return this.puntatore.giu || (this.puntatore.dentro && this.aperta);
	}
	get aperta() {
		return this.davanti > 0.5 && (this.stato === 'vuoto' || this.stato === 'chiude' || (this.stato === 'disegna' && this.autore === 'mano'));
	}

	// ── mouse e dito ──────────────────────────────────────────────────────────

	/** il punto del foglio sotto un raggio; `null` se è fuori */
	private sul(r: Ray): Punto | null {
		this.inverso.copy(this.gruppo.matrixWorld).invert();
		const o = r.origin.clone().applyMatrix4(this.inverso);
		const d = r.direction.clone().transformDirection(this.inverso);
		if (d.z > -0.05) return null;
		const t = -o.z / d.z;
		return [o.x + d.x * t, o.y + d.y * t];
	}
	private entro([x, y]: Punto): Punto {
		const [a, b] = [this.m.w / 2 - MARGINE, this.m.h / 2 - MARGINE];
		return [limita(x, -a, a), limita(y, -b, b)];
	}

	muovi(r: Ray) {
		const p = this.sul(r);
		const { puntatore: k, m } = this;
		k.dentro = !!p && Math.abs(p[0]) < m.w / 2 && Math.abs(p[1]) < m.h / 2;
		if (!p || (!k.dentro && !k.giu)) return;
		[k.x, k.y] = this.entro(p);
		k.visto = this.prima;
		if (!k.giu || this.stato !== 'disegna') return;
		const [x, y] = this.gesto[this.gesto.length - 1];
		if (Math.hypot(k.x - x, k.y - y) > 0.12) this.gesto.push([k.x, k.y]);
	}

	/** vero se da qui in poi il gesto è del foglio */
	giu(r: Ray): boolean {
		this.muovi(r);
		const { puntatore: k } = this;
		if (!k.dentro || !this.aperta) return false;
		// chi stacca un attimo la penna può riprendere da dove era
		if (this.stato !== 'chiude') this.gesto = [];
		k.giu = true;
		this.autore = 'mano';
		this.gesto.push([k.x, k.y]);
		this.passa('disegna');
		return true;
	}

	su() {
		const { puntatore: k } = this;
		if (!k.giu) return;
		k.giu = false;
		if (this.stato === 'disegna') this.finito();
	}

	/** la penna disegna da sola una delle ali pronte */
	pronta() {
		if (this.stato !== 'vuoto' && this.stato !== 'fatto') return;
		const k = Math.min(1, (this.m.w / 2 - MARGINE) / 14.6);
		this.daSe = pari(PRONTE[this.prossima++ % PRONTE.length].map(([x, y]): Punto => [x * k, y * k]), 150, false);
		this.gesto = [];
		this.autore = 'penna';
		this.passa('disegna');
	}

	/** foglio di nuovo bianco. La macchina di prima resta in cielo finché non ne nasce un'altra */
	daccapo() {
		if (this.stato !== 'fatto') return;
		this.gesto = [];
		this.passa('vuoto');
	}

	/** una macchina disegnata in un'altra visita: è già in volo */
	ricorda(contorno: Punto[], data: string) {
		this.data = data;
		this.nuova = { contorno, grezzo: contorno };
		this.cambiaAli(contorno);
		this.uNasce.value = 1e3;
		this.distanza = this.rotta.lunga + 40;
		this.corsa = CROCIERA;
		this.ampia = 0.3;
		this.passa('fatto');
	}

	/** lo stesso punto, dopo che il mondo si è rimontato */
	riprendi(da: Officina) {
		this.calmo = da.calmo;
		this.alCambio = da.alCambio;
		this.alCorto = da.alCorto;
		this.allaNascita = da.allaNascita;
		this.prossima = da.prossima;
		if (da.ali) this.ricorda([...da.ali.contorno], da.data);
		if (da.stato !== 'fatto' && da.stato !== 'vola') this.passa('vuoto');
	}

	// ── il tempo ──────────────────────────────────────────────────────────────

	private passa(s: Stato) {
		if (this.stato === s) return;
		this.stato = s;
		this.daQui = 0;
		this.sporca = true;
		this.alCambio(s);
	}

	private finito() {
		if (this.gesto.length > 2 && ala(this.gesto, this.spazio)) return this.passa('chiude');
		this.gesto = [];
		this.passa('vuoto');
		this.alCorto();
	}
	private get spazio() {
		return { w: this.m.w - MARGINE * 2, h: this.m.h - MARGINE * 2 };
	}

	private cambiaAli(contorno: readonly Punto[]) {
		this.ali?.libera();
		this.ali = new Ali(contorno);
		for (const x of [this.vicina, this.lontana]) x.monta(this.ali);
		this.lontana.gruppo.visible = this.vicina.gruppo.visible = true;
	}

	anima = (ora: number) => {
		if (!this.pronto) return;
		const passato = limita(ora - this.prima, 0, 2);
		let resta = passato;
		this.prima = ora;
		while (resta > 1e-5) {
			const dt = Math.min(resta, 1 / 50);
			resta -= dt;
			this.passo(dt);
		}
		if (passato) this.posaPenna(passato);
		this.tendi();
		this.lontano();
		if (this.sporca) this.traccia();
	};

	private passo(dt: number) {
		this.daQui += dt;
		this.daScossa += dt;
		const { daQui: t } = this;
		const accenno = this.stato === 'vuoto' ? 1 : 0;
		if (this.accenno !== accenno) {
			this.accenno = accenno ? 1 : Math.max(0, this.accenno - dt * 4);
			this.sporca = true;
		}
		switch (this.stato) {
			case 'disegna': {
				this.sporca = true;
				if (this.autore === 'mano') break;
				const n = Math.round(this.daSe.length * sfuma(0.25, PRONTA, t) ** 0.9);
				this.gesto = this.daSe.slice(0, n);
				if (t >= PRONTA) this.finito();
				break;
			}
			case 'chiude':
				this.sporca = true;
				if (t < TEMPI.chiude || this.puntatore.giu) break;
				this.nuova = ala(this.gesto, this.spazio);
				this.passa('liscia');
				break;
			case 'liscia':
				this.sporca = true;
				if (t >= TEMPI.liscia) this.nasce();
				break;
			case 'nasce':
				this.uNasce.value = this.larga * (t / TEMPI.nasce) ** 1.25;
				if (t < TEMPI.nasce) break;
				this.uNasce.value = 1e3;
				this.allaNascita([...this.nuova!.contorno], this.data);
				if (this.calmo) this.ricorda([...this.nuova!.contorno], this.data);
				else this.passa('vola');
				break;
			case 'vola':
				if (this.distanza >= this.rotta.lunga) this.passa('fatto');
				break;
		}
		// parte con la macchina, che in quel momento lo copre; torna quando si ricomincia
		const via = this.stato === 'fatto' || (this.stato === 'vola' && this.distanza > 1.3);
		this.uCorpo.value = via ? -0.2 : Math.min(1.3, this.uCorpo.value + dt * 1.1);
		this.vola(dt);
	}

	/** quanto deve allargarsi l'inchiostro per coprire tutta l'ala */
	private get larga() {
		return Math.max(...this.nuova!.contorno.map(([x, y]) => Math.hypot(x, y))) + 3;
	}

	private nasce() {
		this.data = new Date().toLocaleDateString('sv'); // AAAA-MM-GG, nell'ora di chi disegna
		this.uNasce.value = 0;
		this.cambiaAli(this.nuova!.contorno);
		this.distanza = this.corsa = this.fase = this.ampia = this.daStacco = this.sposta = 0;
		this.gruppo.getWorldQuaternion(this.assettoOra).multiply(this.q.setFromAxisAngle(X, Math.PI / 2));
		this.passa('nasce');
	}

	/** ali e strada, qualunque cosa stia facendo chi guarda */
	private vola(dt: number) {
		if (!this.ali) return;
		const { vicina: v, rotta: r } = this;
		const ferma = this.stato === 'nasce';
		if (!ferma) {
			this.daStacco += dt;
			const colpo = this.daStacco > TEMPI.stacca || this.distanza > 8;
			// le ali si alzano piano dalla carta; al primo colpo verso il basso la macchina salta via
			const meta = colpo ? r.velocita(this.distanza) : 0.7;
			this.corsa = insegue(this.corsa, meta, this.distanza > 30 ? 0.9 : 1.5, dt);
			this.distanza += this.corsa * dt;
			const crociera = sfuma(r.lunga * 0.5, r.lunga, this.distanza);
			const ritmo = colpo ? misto(6.6, 3.3, crociera) : Math.PI / 2 / TEMPI.stacca;
			this.fase += ritmo * dt;
			// in crociera plana: batte, poi si lascia portare
			const plana = crociera * sfuma(0.1, 0.8, Math.sin(this.fase * 0.13));
			this.ampia = insegue(this.ampia, misto(0.62, 0.36, crociera) * (1 - 0.8 * plana), colpo ? 2 : 6, dt);
			if (colpo && this.scossa === 0 && this.distanza < 8) (this.scossa = 1), (this.daScossa = 0);
			if (this.distanza > 60) this.scossa = 0;
		}
		const b = battito(this.fase, this.ampia, ferma ? 0 : 0.1 * sfuma(1, 12, this.distanza));
		// finché il foglio è vicino, le ali non lo attraversano
		const sotto = -Math.asin(limita((this.distanza + FILO) / (this.ali.apertura + 2), 0, 0.9));
		b.alza = Math.max(b.alza, sotto);
		b.piega = Math.max(b.piega, sotto - b.alza);
		const mobile = sfuma(0, 0.6, this.daStacco);
		if (!ferma) this.ali.batti({ alza: b.alza * mobile, piega: b.piega * mobile, gonfia: b.gonfia * mobile });

		// chi va avanti se la porta dietro: il giro si sposta verso la tappa dopo
		const segue = this.distanza > r.lunga ? sfuma(QUI + 0.15, QUI + 0.9, this.s) : 0;
		this.sposta = insegue(this.sposta, segue, 0.7, dt);
		r.giro.centro.lerpVectors(this.qui, this.seguito, this.sposta);

		r.posa(this.distanza, dt, this.p, this.bersaglio);
		const prontezza = misto(0, 3.4, sfuma(2.4, 16, this.distanza)) + 8 * sfuma(60, 110, this.distanza);
		this.assettoOra.rotateTowards(this.bersaglio, prontezza * dt);
		v.gruppo.position.copy(this.p);
		v.gruppo.quaternion.copy(this.assettoOra);
		v.gruppo.scale.setScalar(misto(this.m.scala, 1, sfuma(4, 40, this.distanza)));
	}

	/** quella che si ritrova all'inizio del giro. Dipende solo dall'ora: nella pagina gigante e di là è nello stesso punto */
	private lontano() {
		if (!this.ali) return;
		const g = this.giroLontano;
		const a = (this.prima * CROCIERA * 0.8) / g.raggio + 1.2;
		sulGiro(g, a, this.lontana.gruppo.position);
		sulGiro(g, a + 0.05, this.p).sub(this.lontana.gruppo.position);
		assetto(this.p, 0.32, this.lontana.gruppo.quaternion);
	}

	/** dopo la camera del viaggio: chi guarda segue un po' la macchina con la testa */
	guarda(camera: PerspectiveCamera, s: number, ora: number) {
		this.s = s;
		this.davanti = 1 - sfuma(0.08, 0.35, Math.abs(s - QUI));
		const { testa } = this;
		const dt = limita(ora - testa.ora, 0, 0.1);
		testa.ora = ora;
		let [su, lato] = [0, 0];
		if (this.stato === 'vola' && !this.calmo) {
			this.p.copy(this.vicina.gruppo.position);
			camera.worldToLocal(this.p);
			const d = this.p.length();
			const davanti = sfuma(-0.1, 0.45, -this.p.z / d) * sfuma(3, 16, this.distanza);
			su = Math.max(0.17 * sfuma(30, 60, this.distanza), limita(Math.asin(this.p.y / d) + testa.su, 0, 0.55) * 0.6 * davanti);
			lato = limita(Math.atan2(this.p.x, Math.max(1, -this.p.z)) - testa.lato, -0.4, 0.4) * 0.35 * davanti;
		}
		testa.su = insegue(testa.su, su, 1.7, dt);
		testa.lato = insegue(testa.lato, -lato, 1.7, dt);
		camera.rotateY(testa.lato * this.davanti);
		camera.rotateX(testa.su * this.davanti);
		camera.updateMatrixWorld();
	}

	/** la pelle vibra come un tamburo quando la macchina si stacca */
	private tendi() {
		const p = this.telo.getAttribute('position');
		const t = this.daScossa;
		const forza = t < 2.5 ? 0.75 * Math.exp(-2.1 * t) * Math.sin(t * 17) : 0;
		if (!forza && !this.mossa) return;
		this.mossa = !!forza;
		const [W, H] = [this.m.w + SPORGE * 2, this.m.h + SPORGE * 2];
		for (let i = 0; i < p.count; i++) p.setZ(i, forza * Math.cos((p.getX(i) / W) * Math.PI) * Math.cos((p.getY(i) / H) * Math.PI));
		p.needsUpdate = true;
		this.telo.computeVertexNormals();
	}
	private mossa = false;

	/** la penna segue la mano; se nessuno la tiene, ripassa in aria l'esempio */
	private posaPenna(dt: number) {
		const { puntatore: k, nib, penna, stato } = this;
		const scrive = stato === 'disegna';
		let [x, y, z] = [1.25, 2.6, 0.9 + 0.16 * Math.sin(this.prima * 2.1)];
		let svelta = 5;
		if (scrive && this.gesto.length) {
			[x, y] = this.autore === 'mano' ? [k.x, k.y] : this.gesto[this.gesto.length - 1];
			[z, svelta] = [0.02, 60];
		} else if (stato === 'vuoto' && k.dentro && this.prima - k.visto < 4) {
			[x, y, z, svelta] = [k.x, k.y, 0.55, 26];
		} else if (stato === 'vuoto') {
			const giro = (this.daQui % 8.5) - 1.6;
			const f = sfuma(0, 4.4, giro);
			if (giro > 0 && f < 1) [x, y] = this.esempio[Math.round(f * (this.esempio.length - 1))];
			if (giro > 0 && f < 1) z = 0.4;
		} else if (stato !== 'disegna') {
			// finito il lavoro, si mette da parte e poi esce
			[x, y, z] = [this.m.w / 2 + 1.2, -this.m.h / 2 + 3.5, 1.6];
			svelta = 2.4;
		}
		this.nibPrima.copy(nib);
		nib.set(insegue(nib.x, x, svelta, dt), insegue(nib.y, y, svelta, dt), insegue(nib.z, z, scrive ? 30 : 7, dt));
		this.svelta = nib.distanceTo(this.nibPrima) / dt;
		this.inclina = insegue(this.inclina, limita(((nib.x - this.nibPrima.x) / dt) * 0.012, -0.35, 0.35), 7, dt);
		penna.position.copy(nib);
		penna.rotation.set(0.5, 0, -0.52 - this.inclina);
		penna.visible = this.davanti > 0 || Math.abs(this.s - QUI) < 1.2;
	}
	private get esempio(): Punto[] {
		const k = Math.min(1, (this.m.w / 2 - MARGINE) / 14.6);
		return (this.esempi ??= pari(ESEMPIO.map(([x, y]): Punto => [x * k, y * k]), 200, false));
	}
	private esempi: Punto[] | null = null;

	// ── l'inchiostro ──────────────────────────────────────────────────────────

	private traccia() {
		this.sporca = false;
		const c = this.segni.image as HTMLCanvasElement;
		const x = c.getContext('2d')!;
		x.setTransform(1, 0, 0, 1, 0, 0);
		x.clearRect(0, 0, c.width, c.height);
		x.setTransform(DENSITA, 0, 0, -DENSITA, c.width / 2, c.height / 2);
		x.lineCap = x.lineJoin = 'round';
		x.strokeStyle = x.fillStyle = '#000';

		const { stato, daQui: t } = this;
		if (this.accenno > 0) this.invito(x, this.accenno);
		if (stato === 'disegna') this.tratto(x, this.gesto, false);
		else if (stato === 'chiude') {
			const p = aDestra(this.gesto);
			this.tratto(x, p, false);
			const tutto = chiudi(this.gesto);
			const f = sfuma(0.12, TEMPI.chiude - 0.1, t);
			const [a, b] = [p[0], p[p.length - 1]];
			const verso = (da: Punto, al: Punto) => this.tratto(x, [da, [misto(da[0], al[0], f), misto(da[1], al[1], f)]], false);
			if (tutto.length === p.length) verso(b, a);
			else verso(a, tutto[0]), verso(b, tutto[tutto.length - 1]);
		} else if (stato === 'liscia') {
			const f = sfuma(0, TEMPI.liscia - 0.05, t);
			const { grezzo, contorno } = this.nuova!;
			this.tratto(x, contorno.map(([a, b], i): Punto => [misto(grezzo[i][0], a, f), misto(grezzo[i][1], b, f)]), true);
		} else if (stato === 'nasce') this.tratto(x, this.nuova!.contorno, true);
		else if (this.nuova && stato !== 'vuoto') {
			// resta l'impronta, come quando si stacca una foglia da un libro
			x.globalAlpha = 0.26;
			this.tratto(x, this.impronta(this.nuova.contorno), true);
			x.globalAlpha = 1;
			if (stato === 'fatto') this.didascalia(x);
		}
		this.segni.needsUpdate = true;
	}

	/** l'ala può arrivare da un foglio più largo, disegnata prima che la finestra cambiasse forma */
	private impronta(p: readonly Punto[]): readonly Punto[] {
		const { w, h } = this.spazio;
		const k = Math.min(1, w / 2 / Math.max(...p.map((q) => q[0])), h / 2 / Math.max(...p.map((q) => Math.abs(q[1]))));
		return k < 1 ? p.map(([x, y]): Punto => [x * k, y * k]) : p;
	}

	/** un pennino largo: spesso di traverso, sottile lungo il taglio. Da tutte e due le parti */
	private tratto(x: CanvasRenderingContext2D, p: readonly Punto[], chiuso: boolean) {
		const n = p.length;
		for (const lato of [1, -1]) {
			let largo = 0.15;
			for (let i = 1; i < n + (chiuso ? 1 : 0); i++) {
				const [a, b] = [p[i - 1], p[i % n]];
				const taglio = Math.abs(Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]) - 0.75));
				largo += ((chiuso ? 0.17 : 0.09 + 0.17 * taglio) - largo) * 0.3;
				x.lineWidth = largo;
				x.beginPath();
				x.moveTo(a[0] * lato, a[1]);
				x.lineTo(b[0] * lato, b[1]);
				x.stroke();
			}
		}
	}

	private aMano(x: CanvasRenderingContext2D, testo: string, X: number, Y: number, alto: number, largo: number, font = this.mano, allinea: CanvasTextAlign = 'left') {
		x.save();
		x.translate(X, Y);
		x.scale(1 / DENSITA, -1 / DENSITA);
		scrivi(x, testo, 0, 0, { font, px: alto * DENSITA, colore: '#000', allinea, largo: largo * DENSITA, ripasso: font === this.mano ? (alto * DENSITA) / 30 : 0 });
		x.restore();
	}

	private invito(x: CanvasRenderingContext2D, alfa: number) {
		const { w, h } = this.m;
		x.save();
		x.globalAlpha = 0.5 * alfa;
		x.lineWidth = 0.1;
		x.setLineDash([0.34, 0.42]);
		x.beginPath();
		this.esempio.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
		x.stroke();
		x.setLineDash([]);
		x.globalAlpha = alfa;
		const [manca, tu] = [SCRITTE.manca[this.lingua], SCRITTE.tocca[this.lingua]];
		if (this.a.stretto) {
			// in alto: in fondo, sugli schermi bassi, arrivano i pulsanti
			this.aMano(x, manca, -w / 2 + 2.2, h / 2 - 4.2, 2.5, w / 2 + 2);
			this.aMano(x, tu, -w / 2 + 2.2, h / 2 - 7.1, 2.5, w / 2 - 3.2);
		} else {
			this.aMano(x, manca, -w / 2 + 1.7, -2.4, 2.7, w / 2 - 3.6);
			this.aMano(x, tu, -w / 2 + 1.7, -5.5, 2.7, w / 2 - 3.6);
		}
		x.restore();
	}

	private didascalia(x: CanvasRenderingContext2D) {
		const { w, h } = this.m;
		const { stretto } = this.a;
		const Y = stretto ? h / 2 - 4 : -h / 2 + 2.1;
		this.aMano(x, SCRITTE.guarda[this.lingua], -w / 2 + (stretto ? 2.2 : 1.7), Y, stretto ? 2.1 : 1.75, stretto ? w / 2 + 2 : w / 2 - 3);
		if (!this.data) return;
		const giorno = new Date(`${this.data}T12:00`).toLocaleDateString(this.lingua === 'en' ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
		if (stretto) this.aMano(x, giorno, -w / 2 + 2.2, Y - 2, 1.15, w / 2 - 3, this.stampa);
		else this.aMano(x, giorno, w / 2 - 1.8, Y, 1.05, w / 2 - 3, this.stampa, 'right');
	}

	// ── il telaio ─────────────────────────────────────────────────────────────

	private telaio(suolo: Quota) {
		const { c } = this;
		const { w, h } = this.m;
		const { scuro, medio, chiaro } = c.mat;
		const [X0, Y0] = [w / 2 + TELAIO, h / 2 + TELAIO];
		const dietro = -0.55;
		for (const s of [-1, 1]) {
			const terra = suolo(s * X0, dietro) - 2;
			c.trave(punto(s * X0, terra, dietro), punto(s * X0, Y0 + 1.7, dietro), 0.42, medio);
			c.trave(punto(s * X0, Y0 * 0.55, dietro - 0.4), punto(s * (X0 + 0.6), suolo(s * X0, -9) - 1, -9), 0.3, scuro);
			c.trave(punto(-X0 - 1.5, s * Y0, dietro + 0.5), punto(X0 + 1.5, s * Y0, dietro + 0.5), 0.38, medio);
			// le legature agli incroci
			for (const t of [-1, 1]) {
				for (const k of [-0.24, 0, 0.24]) c.pezzo(scatola(1.05, 0.13, 1.5), scuro, [t * X0, s * Y0 + k, dietro + 0.25], { gira: [0, 0, 0.5 * t * s] });
			}
		}
		// una corda per ogni punta della pelle, tirata da un piolo
		ancoraggi(w, h).forEach(([x, y, dx, dy], i) => {
			const da = punto(x + dx * SPORGE * 0.6, y + dy * SPORGE * 0.6, 0);
			const a = dx && dy ? punto(dx * (X0 - 0.3), dy * (Y0 - 0.3), dietro + 0.5) : dx ? punto(dx * X0, y + 0.35 * (i % 2 ? 1 : -1), dietro + 0.4) : punto(x + 0.35 * (i % 2 ? 1 : -1), dy * Y0, dietro + 0.9);
			c.trave(da, a, 0.055, scuro);
			c.pezzo(scatola(0.34, 0.34, 0.34), scuro, [da.x, da.y, 0.05], { gira: [0, 0, 0.785] });
			c.trave(punto(a.x, a.y, a.z - 0.5), punto(a.x + dx * 0.1, a.y + dy * 0.1, a.z + 0.95), 0.13, chiaro);
		});
	}

	libera() {
		this.fondo.dispose();
		this.corpo.dispose();
		this.segni.dispose();
		this.ali?.libera();
	}
}
