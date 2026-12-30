/**
 * Chi manda avanti il film. La prima volta va da solo. Dalla seconda in poi la camera si ferma sul tavolo ed
 * è chi scorre a far scrivere la penna: avanti scrive, indietro riassorbe l'inchiostro, fermo aspetta.
 * Solo numeri: niente Three.js e niente pagina.
 */
import { limita, sfuma, verso } from '../numeri';
import { TEMPI, type Regia } from './regia';

/** film: va da solo · entra: la stessa ripresa, svelta · ritorno: dal mondo al tavolo · mano: segue lo scroll */
export type Modo = 'film' | 'entra' | 'ritorno' | 'mano';
/** a che punto è l'apertura: lo sa anche il CSS, in html[data-scena] */
export type Scena = Exclude<Modo, 'mano'> | 'scrive' | 'da-scrivere' | 'scritto';

/** secondi di film che valgono la discesa dal tavolo alla prima lettera */
const DISCESA = 1.7;
/** dove la camera si posa scendendo dal tavolo: la penna sta per toccare la carta */
const APPOGGIO = TEMPI.tocca - 0.06;
/** secondi di film per unità di scroll (uno scatto di rotella vale .22) */
const PRESA = 2.9;
/** secondi di film per scendere dalla sosta alla carta, prima di attraversarla */
const PASSAGGIO = 0.62;
/** quanto lo scroll può correre avanti alla penna, in secondi di film */
const GUINZAGLIO = 2.4;

export class Guida {
	modo: Modo = 'film';
	/** secondi del film */
	tempo = 0;
	/** 0 = la camera sta dove vuole il film, 1 = ferma in alto sul tavolo */
	alto = 0;
	/** 0 = la penna sta dove vuole il film, 1 = appoggiata accanto al foglio */
	posata = 0;
	/** la traccia a matita del nome, da ripassare: c'è dalla seconda volta in poi */
	matita = 0;
	/** ore del mondo che il film non conta: fermi sul tavolo, dentro il foglio la vita continua */
	attesa = 0;
	finito = false;

	private marcia = 1;
	private spinta = 0;
	private ripasso = false;
	private daTavolo = false;
	private fretta = 0;

	// Lo scroll muove "x": da -DISCESA (sul tavolo) a 0 (sul foglio), poi sono i secondi del film.
	private x = -DISCESA;
	private meta = -DISCESA;
	private vx = 0;
	private senso: 1 | -1 = 1;
	private quieto = 9;
	private limite = Infinity;
	private riposo = 0;
	/** con il nome finito ci si ferma sempre a guardare il tavolo: per entrare serve un gesto nuovo, o insistere */
	private varco = false;
	private insiste = 0;

	/** calmo: chi ha chiesto meno movimento passa dal tavolo al mondo senza volo */
	constructor(
		private readonly regia: Regia,
		private readonly calmo: boolean,
	) {}

	/** l'istante in cui il foglio intero sta sul tavolo, con il nome scritto e la penna posata */
	get cima() {
		return this.regia.fine + TEMPI.posa;
	}

	get scena(): Scena {
		if (this.modo !== 'mano') return this.modo;
		if (Math.max(this.x, this.meta) < -DISCESA * 0.9) return 'da-scrivere';
		// l'invito compare quando uno scatto basta davvero a entrare
		return this.varco && this.riposo > 0.25 ? 'scritto' : 'scrive';
	}

	/** riprende da dove era arrivata un'altra guida: la finestra ha cambiato forma e la scena si è rimontata */
	riprendi(altra: Guida) {
		const { regia } = this;
		Object.assign(this, altra, { regia });
	}

	// ── comandi ───────────────────────────────────────────────────────────────

	/** dal mondo al tavolo. `mondo` è l'ora del mondo: così ciò che vola non fa salti */
	torna(mondo: number) {
		const { regia } = this;
		this.ricomincia();
		this.attesa = mondo;
		if (this.calmo) return this.siedi();
		this.attesa -= regia.vita(regia.durata);
		Object.assign(this, { modo: 'ritorno', tempo: regia.durata, marcia: -0.3, spinta: 0, alto: 0, posata: 0, riposo: 0 });
	}

	/** subito sul tavolo, in attesa */
	tavolo() {
		this.ricomincia();
		this.attesa = 0;
		this.siedi();
	}

	/** "Salta" e "Entra": la stessa ripresa, mandata avanti */
	entra() {
		if (this.modo === 'entra') return;
		this.daTavolo = this.alto > 0.3;
		this.marcia = this.modo === 'ritorno' ? 0 : 1;
		this.modo = 'entra';
		this.spinta = 0;
	}

	/** rotella, dito o frecce; positivo = avanti */
	spingi(d: number) {
		if (this.modo === 'entra') return;
		if (this.calmo) {
			if (d > 0) this.entra();
			return;
		}
		if (this.modo === 'film') {
			this.spinta = limita(this.spinta + d * 5, -5, 7);
			return;
		}
		if (this.modo === 'ritorno') {
			// la camera sta ancora tornando: chi scorre ha fretta di scrivere, non di rientrare
			this.fretta = limita(this.fretta + d, 0, 0.9);
			return;
		}
		const { x, cima, regia } = this;
		const svelto = x > regia.fine ? 1.15 : 1;
		const fin = this.varco || x > cima + 0.12 ? regia.durata : cima;
		this.quieto = 0;
		this.limite = Infinity;
		this.senso = d < 0 ? -1 : 1;
		this.meta = limita(this.meta + d * PRESA * svelto, Math.max(-DISCESA, x - GUINZAGLIO), Math.min(fin, x + GUINZAGLIO));
	}

	/** tasti: da sola fino alla prossima sosta, a passo di penna */
	prossima(v: 1 | -1) {
		if (this.modo === 'ritorno') return this.spingi(v);
		if (this.modo !== 'mano' || this.calmo) {
			if (v > 0) this.entra();
			return;
		}
		const soste = [-DISCESA, this.cima, this.regia.durata];
		const meta = v > 0 ? soste.find((m) => m > this.x + 0.2) : soste.findLast((m) => m < this.x - 0.2);
		if (meta === undefined) return;
		this.vai(meta, 2.4);
		this.senso = v;
		this.quieto = -99;
	}

	// ── il passare del tempo ──────────────────────────────────────────────────

	avanti(dt: number) {
		const prima = this.tempo;
		const { regia } = this;
		if (this.modo === 'film') this.vaDaSola(dt);
		else if (this.modo === 'entra') this.vaDentro(dt);
		else if (this.modo === 'ritorno') this.vaIndietro(dt);
		else this.segue(dt);
		this.matita = this.ripasso ? 1 - sfuma(regia.fine - 1, regia.fine, this.tempo) : 0;
		// il mondo dentro il foglio vive al suo passo, anche se il film corre, si ferma o torna indietro
		if (this.tempo > regia.fine) this.attesa += dt - (regia.vita(this.tempo) - regia.vita(prima));
		if (this.modo !== 'ritorno' && this.tempo >= regia.durata - 1e-4) {
			Object.assign(this, { tempo: regia.durata, finito: true, alto: 0, posata: 0, matita: 0 });
		}
	}

	private ricomincia() {
		Object.assign(this, { finito: false, ripasso: true, fretta: 0 });
	}

	/** ferma sul tavolo: da qui in poi comanda lo scroll */
	private siedi() {
		Object.assign(this, { modo: 'mano', tempo: 0, alto: 1, posata: 1 });
		Object.assign(this, { x: -DISCESA, meta: -DISCESA, vx: 0, quieto: 9, limite: Infinity, riposo: 0, varco: false, insiste: 0 });
		if (this.fretta) this.spingi(this.fretta);
		this.fretta = 0;
	}

	private vai(meta: number, limite: number) {
		this.meta = meta;
		this.limite = limite;
	}

	/** sopra il foglio la camera può stare in alto; appena lo attraversa comanda il film */
	private tetto(t: number) {
		return 1 - sfuma(this.cima + 0.02, this.cima + PASSAGGIO, t);
	}

	private corri(dt: number, v: number, prontezza: number) {
		this.marcia += (v - this.marcia) * (1 - Math.exp(-dt * prontezza));
		this.tempo += dt * this.marcia;
	}

	private vaDaSola(dt: number) {
		this.tempo = Math.max(0, this.tempo + dt * (1 + this.spinta));
		this.spinta *= Math.exp(-dt * 2.6);
	}

	private vaDentro(dt: number) {
		const { cima, regia } = this;
		const { fine } = regia;
		if (this.calmo) {
			this.tempo = regia.durata;
			return;
		}
		this.posata = verso(this.posata, 0, dt * (this.daTavolo ? 2.6 : 4));
		if (!this.daTavolo) {
			this.corri(dt, this.tempo > fine ? 2.6 : 9, 12);
			this.alto = Math.min(verso(this.alto, 0, dt * 4), this.tetto(this.tempo));
			return;
		}
		// dal tavolo: la penna prende il volo, scrive tutto il nome in un secondo, poi si entra
		this.corri(dt, this.tempo < fine - 0.4 ? 0.4 + 7.6 * (1 - this.posata) ** 2 : 2.2, 7);
		this.alto = Math.min(verso(this.alto, 1, dt * 2), 1 - sfuma(fine - 0.3, cima + PASSAGGIO, this.tempo));
	}

	private vaIndietro(dt: number) {
		const { cima, tempo: t } = this;
		const { fine } = this.regia;
		const svelto = 1 + 0.9 * Math.min(1, this.fretta / 0.3);
		// esce dal foglio e si alza sul tavolo; intanto la penna ripassa sul nome e si riprende l'inchiostro
		const v = t > cima + 0.75 ? 2.1 : t > fine ? 1.35 : 1.6 + 6 * sfuma(0, 0.8, fine - t);
		if (t > 0) this.corri(dt, -Math.min(v * svelto, 0.8 + t * 4.5), 5.5);
		this.tempo = Math.max(0, this.tempo);
		if (this.tempo < cima + PASSAGGIO) this.riposo = Math.min(1, this.riposo + (dt * svelto) / 1.25);
		this.alto = Math.min(sfuma(0, 1, this.riposo), this.tetto(this.tempo));
		if (this.tempo > 0) return;
		this.posata = Math.min(1, this.posata + dt * svelto);
		if (this.posata === 1) this.siedi();
	}

	private segue(dt: number) {
		const { regia, cima } = this;
		this.quieto += dt;
		if (Math.abs(this.x - cima) < 0.12) {
			this.insiste += dt;
			if (this.insiste > (this.quieto > 0.22 ? 0.7 : 1.1)) this.varco = true;
		} else if (this.x < cima) {
			this.varco = false;
			this.insiste = 0;
		}
		if (this.quieto > 0.28) this.accompagna();

		// una molla morbida: gli scatti della rotella diventano un gesto continuo
		const W = 7.4;
		const { x } = this;
		const a = limita(W * W * (this.meta - x) - 2 * W * this.vx, -26, 26);
		// si può scrivere in fretta, ma la camera scende, sale ed entra sempre con calma; da vicino, ancora di più
		const scrivendo = 3.3 * sfuma(0.4, 3.4, x) * (1 - sfuma(regia.fine - 0.6, regia.fine, x));
		const incima = 0.8 * sfuma(cima - 0.3, cima, x) * (1 - sfuma(cima + PASSAGGIO, cima + 1, x));
		const max = Math.min(this.limite, 1.9 + scrivendo - incima);
		this.vx = limita(this.vx + a * dt, -max, max);
		this.x += this.vx * dt;
		if (Math.abs(this.meta - this.x) < 1e-3 && Math.abs(this.vx) < 1e-2) {
			this.x = this.meta;
			this.vx = 0;
			if (this.quieto < 0) this.quieto = 0.3;
		}
		this.tempo = Math.max(0, this.x);
		this.posata = limita(-this.x / DISCESA);
		// ferma in cima con il nome scritto: la camera si alza ancora un poco e mostra tutto il tavolo
		const ferma = Math.abs(this.x - cima) < 0.1 && (this.quieto > 0.28 || !this.varco);
		this.riposo = verso(this.riposo, ferma ? 1 : 0, dt / (ferma ? 1.3 : 0.7));
		this.alto = Math.min(this.tetto(this.tempo), Math.max(this.posata, sfuma(0, 1, this.riposo)));
	}

	/**
	 * Smettendo di scorrere la camera finisce il movimento da sola, come fra le tappe del mondo.
	 * Mentre si scrive invece no: la penna resta dov'è e aspetta.
	 */
	private accompagna() {
		const { x, meta, cima, regia } = this;
		const avanti = this.senso > 0;
		if (x < APPOGGIO && meta < APPOGGIO) {
			if (meta > -DISCESA + 0.01) this.vai(avanti ? APPOGGIO : -DISCESA, 1.6);
		} else if (x > regia.fine) {
			if (avanti) this.vai(x > cima + 0.12 ? regia.durata : cima, 1.25);
			else this.vai(x < cima - 0.12 ? regia.fine - 0.03 : cima, 1.25);
		}
	}
}
