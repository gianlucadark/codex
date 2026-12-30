/** Il renderer, uno solo per apertura e mondo, e la qualità che si regola da sola. */
import { WebGLRenderer, type WebGLRenderTarget } from 'three';
import { doppia } from './disegno';

/** quota di risoluzione e lato della mappa delle ombre, dal migliore al più leggero */
const LIVELLI = [
	{ punti: 1, ombra: 2048 },
	{ punti: 0.8, ombra: 1536 },
	{ punti: 0.62, ombra: 1024 },
] as const;
/** più punti di così non si vedono, su un disegno a penna */
const DENSITA = { largo: 1.25, stretto: 2 } as const;

/** sotto questa proporzione la finestra è "stretta": un telefono, o un tablet in piedi */
export const STRETTA = 0.85;
export const finestraStretta = () => innerWidth / innerHeight < STRETTA;

export class Palco {
	readonly R: WebGLRenderer;
	/** disegno e misure, grandi come lo schermo */
	misure!: WebGLRenderTarget;
	larga = 1;
	alta = 1;
	livello = 0;
	private readonly passo = new Passo();

	constructor(readonly tela: HTMLCanvasElement) {
		this.R = new WebGLRenderer({
			canvas: tela,
			alpha: false,
			antialias: false,
			depth: false,
			powerPreference: 'high-performance',
		});
		this.R.autoClear = false;
		this.R.setClearColor(0xffffff, 1);
		this.R.info.autoReset = false;
		// dal più vicino al più lontano: il tratto costa, e quello nascosto non si calcola
		this.R.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || a.z - b.z);
	}

	get aspetto() {
		return this.larga / this.alta;
	}
	get ombra() {
		return LIVELLI[this.livello].ombra;
	}

	/** adatta la tela alla finestra. Falso se era già a misura */
	impagina(): boolean {
		const [w, h] = [innerWidth, innerHeight];
		const densita = Math.min(devicePixelRatio, w / h < STRETTA ? DENSITA.stretto : DENSITA.largo);
		const punti = densita * LIVELLI[this.livello].punti;
		const pw = Math.floor(w * punti);
		const ph = Math.floor(h * punti);
		this.larga = w;
		this.alta = h;
		if (this.misure?.width === pw && this.misure.height === ph) return false;
		this.R.setDrawingBufferSize(w, h, punti);
		this.misure?.dispose();
		this.misure = doppia(pw, ph);
		return true;
	}

	/**
	 * Tiene d'occhio la durata dei fotogrammi. Vero se la qualità è cambiata: bisogna impaginare di nuovo.
	 */
	osserva(ms: number): boolean {
		const prima = this.livello;
		this.livello = this.passo.scegli(ms, prima, LIVELLI.length - 1);
		return this.livello !== prima;
	}

	libera() {
		this.misure?.dispose();
		this.R.dispose();
	}
}

/** millisecondi oltre i quali il movimento non è più fluido */
const LENTO = 20.5;
/** fotogrammi da guardare prima di decidere */
const CAMPIONE = 45;

/** decide quando scendere di qualità, e torna indietro se scendere non è servito */
class Passo {
	private somma = 0;
	private quanti = 0;
	private prima = 0;
	private deciso = false;

	scegli(ms: number, livello: number, ultimo: number): number {
		// le pause lunghe (scheda nascosta, finestra spostata) non dicono niente della scheda grafica
		if (this.deciso || ms > 250) return livello;
		this.somma += ms;
		if (++this.quanti < CAMPIONE) return livello;
		const media = this.somma / this.quanti;
		this.somma = this.quanti = 0;
		if (this.prima && media > this.prima * 0.93) {
			// non è la risoluzione a rallentare (schermo a 50 Hz, risparmio energetico): tanto vale vederci bene
			this.deciso = true;
			return livello - 1;
		}
		this.prima = 0;
		if (media < LENTO || livello === ultimo) return livello;
		this.prima = media;
		return livello + 1;
	}
}
