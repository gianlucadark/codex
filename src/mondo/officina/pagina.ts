/** Il foglio 1120 visto dalla pagina: il mouse e il dito che disegnano, i pulsanti sotto il foglio, la memoria del browser. */
import type { Mondo } from '../mondo';
import { valido, type Punto } from './forma';
import type { Stato } from './officina';

/** l'ala resta sul dispositivo di chi l'ha disegnata: { v: 1, c: contorno, d: AAAA-MM-GG } */
const RICORDO = 'codex-1120';

function rileggi(): { contorno: Punto[]; data: string } | null {
	try {
		const r = JSON.parse(localStorage.getItem(RICORDO) ?? 'null');
		return r && valido(r.c) && /^\d{4}-\d\d-\d\d$/.test(r.d) ? { contorno: r.c, data: r.d } : null;
	} catch {
		return null;
	}
}
function ricorda(contorno: Punto[], d: string) {
	const c = contorno.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]);
	try {
		localStorage.setItem(RICORDO, JSON.stringify({ v: 1, c, d }));
	} catch {} // senza permesso di salvare, la macchina vola fino alla chiusura della pagina
}

export class Foglio1120 {
	private readonly sezione = document.querySelector<HTMLElement>('[data-tappa="foglio-1120"]')!;
	/** testi e pulsanti, ognuno con gli stati in cui si vede */
	private readonly pezzi = [...this.sezione.querySelectorAll<HTMLElement>('[data-se]')];
	/** il mouse o il dito che sta disegnando */
	private mano: number | null = null;
	private corto = false;
	/** il pulsante che aveva il fuoco è sparito: lo riavrà il prossimo che compare */
	private perso = false;

	constructor(private readonly mondo: Mondo) {
		const { officina } = mondo;
		officina.allaNascita = ricorda;
		officina.alCambio = (s) => {
			if (s !== 'vuoto') this.corto = false;
			this.scrivi(s);
		};
		officina.alCorto = () => {
			this.corto = true;
			this.scrivi('vuoto');
		};
		const r = rileggi();
		if (r) officina.ricorda(r.contorno, r.data);
		this.scrivi(officina.stato);
	}

	/** si sta disegnando: i gesti sono del foglio, non del viaggio */
	get occupato() {
		return this.mano !== null;
	}
	/** al posto del cursore c'è la penna */
	get penna() {
		return this.mondo.officina.sotto;
	}

	ascolta(tela: HTMLElement, signal: AbortSignal) {
		const { mondo } = this;
		// si passa prima di chi muove il viaggio: decide il foglio se il gesto è suo
		const prima = { capture: true, passive: true, signal };
		addEventListener(
			'pointerdown',
			(e) => {
				if (e.target !== tela || e.button || this.occupato || mondo.guida) return;
				if (!mondo.officina.giu(mondo.mira(e.clientX, e.clientY))) return;
				this.mano = e.pointerId;
				tela.setPointerCapture(e.pointerId);
			},
			prima,
		);
		addEventListener(
			'pointermove',
			(e) => {
				if (this.occupato ? e.pointerId !== this.mano : mondo.guida) return;
				// i punti che il browser ha accorpato servono: un gesto svelto resta tondo
				const tutti = this.occupato ? (e.getCoalescedEvents?.() ?? []) : [];
				for (const { clientX, clientY } of tutti.length ? tutti : [e]) mondo.officina.muovi(mondo.mira(clientX, clientY));
			},
			prima,
		);
		const alza = () => {
			this.mano = null;
			mondo.officina.su();
		};
		for (const tipo of ['pointerup', 'pointercancel'] as const) addEventListener(tipo, (e) => e.pointerId === this.mano && alza(), prima);
		signal.addEventListener('abort', alza);

		const pulsante = (quale: string, fai: () => void) =>
			this.sezione.querySelector(`[data-${quale}]`)!.addEventListener('click', fai, { signal });
		pulsante('pronta', () => mondo.officina.pronta());
		pulsante('daccapo', () => mondo.officina.daccapo());
	}

	private scrivi(s: Stato) {
		const caso = s === 'vuoto' && this.corto ? 'corto' : s;
		const attivo = document.activeElement as HTMLElement | null;
		for (const p of this.pezzi) {
			p.hidden = !p.dataset.se!.split(' ').includes(caso);
			if (p.hidden && p === attivo) this.perso = true;
		}
		if (!this.perso || (s !== 'vuoto' && s !== 'fatto')) return;
		this.perso = false;
		// chi usa la tastiera ritrova il posto, ma solo se è ancora qui: il fuoco si porta dietro la camera
		const libero = !attivo || attivo === document.body || attivo.hidden;
		if (libero && this.sezione.hasAttribute('data-davanti')) {
			this.sezione.querySelector<HTMLElement>(':is(a, button):not([hidden])')?.focus({ preventScroll: true });
		}
	}
}
