/**
 * Dove si è lungo il percorso e dove si sta andando. Solo numeri: niente Three.js e niente pagina,
 * così le regole dello scorrimento si possono provare da sole.
 *
 * Le posizioni si misurano in tappe: 2 è la terza tappa, 2.5 è a metà strada verso la quarta.
 * Il giro non finisce: dopo l'ultima tappa si torna alla prima, in tutte e due le direzioni.
 */
import { insegue, limita, modulo } from './numeri';

/** quanto un colpo solo può portare lontano: mai più di una tappa e mezza */
const GUINZAGLIO = 1.6;
/** dopo quanti secondi di quiete la camera finisce da sola il tratto */
const QUIETE = 0.3;
/** con movimento ridotto: secondi fra una tappa e l'altra, per non saltarne tre con un gesto solo */
const RESPIRO = 0.7;

export class Viaggio {
	posizione = 0;
	meta = 0;
	/** tappe al secondo nell'ultimo passo */
	velocita = 0;
	/** il dito è appoggiato: finché resta giù non si decide dove fermarsi */
	trattenuto = false;

	private fermo = 9;
	private senso: 1 | -1 = 1;
	private accumulo = 0;
	private attesa = 0;

	/** calmo: chi ha chiesto meno movimento passa da una tappa all'altra senza volo */
	constructor(
		private readonly quante: number,
		private readonly calmo = false,
	) {}

	/** la posizione riportata dentro il giro, da 0 (compreso) al numero di tappe (escluso) */
	get nelGiro() {
		return modulo(this.posizione, this.quante);
	}
	/** la tappa più vicina */
	get tappa() {
		return Math.round(this.nelGiro) % this.quante;
	}
	/** si è arrivati e non c'è nessun gesto in corso */
	get arrivato() {
		return (
			!this.trattenuto &&
			this.meta === Math.round(this.meta) &&
			Math.abs(this.meta - this.posizione) < 0.012
		);
	}

	/** rotella e dito; positivo = avanti */
	spingi(quanto: number) {
		if (!quanto) return;
		const { posizione } = this;
		if (this.calmo) {
			if (this.attesa > 0) return;
			this.accumulo += quanto;
			if (Math.abs(this.accumulo) < 0.12) return;
			this.passo(this.accumulo > 0 ? 1 : -1);
			return;
		}
		this.meta = limita(this.meta + quanto, posizione - GUINZAGLIO, posizione + GUINZAGLIO);
		this.senso = quanto > 0 ? 1 : -1;
		this.fermo = 0;
	}

	/** una tappa avanti o indietro */
	passo(verso: 1 | -1) {
		this.vaiA(modulo(Math.round(this.meta) + verso, this.quante));
	}

	/** a una tappa precisa, per la strada più corta */
	vaiA(tappa: number, subito = false) {
		let strada = modulo(tappa - this.meta, this.quante);
		if (strada > this.quante / 2) strada -= this.quante;
		this.meta = Math.round(this.meta + strada);
		this.fermo = 0;
		this.accumulo = 0;
		if (subito || this.calmo) this.posizione = this.meta;
		if (this.calmo) this.attesa = RESPIRO;
	}

	avanza(dt: number) {
		this.attesa = Math.max(0, this.attesa - dt);
		this.fermo += dt;
		if (!this.trattenuto && this.fermo > QUIETE) {
			// un soffio di margine: chi si è appena mosso non viene riportato indietro
			const arrivo = this.senso > 0 ? Math.ceil(this.meta - 0.1) : Math.floor(this.meta + 0.1);
			this.meta = insegue(this.meta, arrivo, 3, dt);
			if (Math.abs(arrivo - this.meta) < 0.002) this.meta = arrivo;
		}
		const prima = this.posizione;
		const lontano = Math.abs(this.meta - this.posizione) > 1.5;
		this.posizione = insegue(this.posizione, this.meta, lontano ? 1.7 : 2.9, dt);
		if (Math.abs(this.meta - this.posizione) < 1e-4) this.posizione = this.meta;
		this.velocita = Math.abs(this.posizione - prima) / Math.max(dt, 1e-3);

		// il numero non cresce all'infinito: si toglie un giro intero, che non cambia niente
		const giri = Math.floor(this.posizione / this.quante) * this.quante;
		if (giri && Math.abs(giri) > this.quante) {
			this.posizione -= giri;
			this.meta -= giri;
		}
	}
}
