/** Rotella, dito, mouse e tastiera: tutto diventa "avanti", "indietro" o "vai lì". */
import { limita } from './numeri';

export interface Destinatario {
	/** c'è una finestra aperta sopra il mondo: i gesti sono suoi */
	occupato(): boolean;
	/** rotella e dito; positivo = avanti. Uno scatto di rotella vale .22 */
	spingi(quanto: number): void;
	/** il dito è appoggiato sullo schermo */
	trattieni(giu: boolean): void;
	/** frecce e tasti di pagina. `lungo`: PagGiù, PagSu, barra spaziatrice */
	passo(verso: 1 | -1, lungo: boolean): void;
	/** tasti Inizio e Fine */
	estremo(verso: 1 | -1): void;
	/** Esc, o Invio quando il fuoco non è su niente: falso se non aveva niente da fare */
	fuga(): boolean;
	indica(x: number, y: number): void;
	clicca(x: number, y: number): void;
	/** il massimo che un colpo solo di rotella può valere, in punti */
	tetto(): number;
}

const FRECCE: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
const PAGINE: Record<string, 1 | -1> = { PageDown: 1, PageUp: -1 };
/** quanta strada fa un dito che attraversa tutto lo schermo, in tappe */
const DITO = 1.7;
/** oltre questo spostamento non è più un tocco, è uno scorrimento */
const TOCCO = 12;

const scrive = (e: EventTarget | null) => e instanceof HTMLElement && !!e.closest('input, textarea, select, [contenteditable]');
const cliccabile = (e: EventTarget | null) => e instanceof HTMLElement && !!e.closest('a, button, summary');

export function comandi(tela: HTMLElement, d: Destinatario, signal: AbortSignal) {
	let dito: number | null = null;
	let y = 0;
	let percorso = 0;

	addEventListener(
		'wheel',
		(e) => {
			if (d.occupato() || e.ctrlKey) return;
			const max = d.tetto();
			d.spingi((limita(e.deltaY * (e.deltaMode ? 30 : 1), -max, max) / 100) * 0.22);
		},
		{ passive: true, signal },
	);

	addEventListener(
		'pointerdown',
		(e) => {
			percorso = 0;
			d.indica(e.clientX, e.clientY);
			if (e.pointerType !== 'touch' || d.occupato()) return;
			// il secondo dito è uno zoom: si lascia fare al browser
			dito = dito === null ? e.pointerId : null;
			y = e.clientY;
			d.trattieni(dito !== null);
		},
		{ signal },
	);
	addEventListener(
		'pointermove',
		(e) => {
			d.indica(e.clientX, e.clientY);
			if (e.pointerId !== dito) return;
			d.spingi(((y - e.clientY) / innerHeight) * DITO);
			percorso += Math.abs(y - e.clientY);
			y = e.clientY;
		},
		{ passive: true, signal },
	);
	const alza = () => {
		dito = null;
		d.trattieni(false);
	};
	addEventListener('pointerup', alza, { signal });
	addEventListener('pointercancel', alza, { signal });
	tela.addEventListener('click', (e) => percorso < TOCCO && d.clicca(e.clientX, e.clientY), { signal });

	addEventListener(
		'keydown',
		(e) => {
			if (d.occupato() || e.altKey || e.ctrlKey || e.metaKey || scrive(e.target)) return;
			const spazio = e.key === ' ' && !cliccabile(e.target);
			if (e.key in FRECCE) d.passo(FRECCE[e.key], false);
			else if (e.key in PAGINE) d.passo(PAGINE[e.key], true);
			else if (spazio) d.passo(e.shiftKey ? -1 : 1, true);
			else if (e.key === 'Home' || e.key === 'End') d.estremo(e.key === 'End' ? 1 : -1);
			else if (e.key !== 'Escape' && !(e.key === 'Enter' && e.target === document.body)) return;
			else if (!d.fuga()) return;
			e.preventDefault();
		},
		{ signal },
	);
}
