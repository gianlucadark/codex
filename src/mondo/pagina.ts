/**
 * Il punto d'incontro fra il mondo e la pagina: mette le sezioni davanti al paesaggio, ascolta chi legge
 * e tiene d'accordo tappe, menu, indirizzi e lingua.
 */
import { Carte } from './carte';
import { comandi } from './comandi';
import { fuocoSulTitolo } from './fuoco';
import { linguaDellaPagina } from './lingua';
import { Mondo } from './mondo';
import { sfuma } from './numeri';
import { Foglio1120 } from './officina/pagina';
import { sezioneDi } from './sezioni';
import { Storia } from './storia';
import { QUANTE, TAPPE, tappaDaAncora } from './tappe';
import type { DatiMondo, Lingua } from './tipi';

const uno = <E extends HTMLElement>(q: string) => document.querySelector<E>(q)!;
const html = document.documentElement;
/** lo scorrimento ammorbidito della pagina: nel mondo tace, altrimenti in due si contendono la rotella */
const scorrimento = () => (window as unknown as { lenis?: { start(): void; stop(): void } }).lenis;

/** appena entrati, i gesti che avanzano dall'apertura non spingono già alla tappa dopo (millisecondi) */
const SORDO = 400;

export class Pagina {
	/** il mondo non può più continuare: chi l'ha aperto decide cosa dire */
	alGuasto: () => void = () => {};
	/** finita l'apertura, si è nel mondo */
	allArrivo: () => void = () => {};

	private readonly carte: Carte;
	private readonly foglio1120: Foglio1120;
	private readonly tacche = [...document.querySelectorAll<HTMLAnchorElement>('[data-tacca]')];
	private readonly annuncio = uno('[data-annuncio]');
	private readonly invito = uno('[data-invito]');
	private readonly foglio = uno<HTMLDialogElement>('[data-foglio]');
	private ascolti: AbortController | null = null;
	private storia: Storia | null = null;
	private readonly main = uno('main');
	private tappa = -1;
	private annunciata = -1;
	/** si sta tornando all'inizio per riaprire il film */
	private ritorno = false;
	private sordoFino = 0;

	private constructor(
		readonly mondo: Mondo,
		private readonly tela: HTMLCanvasElement,
		private readonly calmo: boolean,
	) {
		this.carte = new Carte(mondo.immagini.pergamena, mondo.font);
		this.foglio1120 = new Foglio1120(mondo);
		mondo.alFotogramma = () => this.aggiorna();
		mondo.alGuasto = () => {
			this.esci();
			this.alGuasto();
		};
	}

	/** la parte lunga: scarica le immagini, monta il mondo, prepara la scheda grafica */
	static async prepara(calmo: boolean, apertura: boolean): Promise<Pagina> {
		const tela = uno<HTMLCanvasElement>('[data-tela]');
		const dati = JSON.parse(uno('[data-dati-mondo]').textContent!) as DatiMondo;
		const mondo = await Mondo.crea(tela, dati, { lingua: linguaDellaPagina(), calmo, apertura });
		return new Pagina(mondo, tela, calmo);
	}

	get dentro() {
		return this.ascolti !== null;
	}

	/** in scena la penna: da sola la prima volta, poi ferma sul tavolo ad aspettare chi scorre */
	apri(tavolo: boolean) {
		this.mondo.apri(tavolo);
		this.accendi(this.mondo.guida ? 'apertura' : 'mondo', 0);
	}

	/** dalla pagina al mondo */
	entra(tappa: number) {
		this.accendi('mondo', tappa);
	}

	private accendi(vista: 'apertura' | 'mondo', tappa: number) {
		if (this.dentro) return;
		this.ascolti = new AbortController();
		const { signal } = this.ascolti;
		scorrimento()?.stop();
		this.mostra(vista);
		const luogo = {
			tappa: () => this.mondo.viaggio.tappa,
			vaiA: this.vaiA,
			fuoco: (t: number) => this.carte.di(t)?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true }),
		};
		this.storia = new Storia(this.foglio, luogo, signal);
		this.carte.posa();
		this.tappa = this.annunciata = -1;
		this.mondo.viaggio.vaiA(tappa, true);
		this.ascolta(signal);
		void this.mondo.impagina().then(() => this.mondo.avvia());
	}

	/** dal mondo alla pagina, nello stesso punto */
	esci() {
		if (!this.dentro) return;
		this.storia!.chiudi();
		this.ascolti!.abort();
		this.ascolti = this.storia = null;
		this.mondo.ferma();
		this.carte.togli();
		this.main.inert = this.ritorno = false;
		delete html.dataset.vista;
		delete html.dataset.scena;
		scorrimento()?.start();
		const punto = sezioneDi(this.mondo.viaggio.tappa);
		if (punto) punto.scrollIntoView({ behavior: 'instant', block: 'start' });
		else scrollTo({ top: 0, behavior: 'instant' });
	}

	/** nell'apertura le sezioni sono coperte: chi legge o usa la tastiera non le incontra */
	private mostra(vista: 'apertura' | 'mondo') {
		html.dataset.vista = vista;
		this.main.inert = vista === 'apertura';
		if (vista === 'mondo') delete html.dataset.scena;
		else this.carte.mostra(null);
	}

	/** "Torna all'apertura": si vola alla prima tappa e da lì, senza stacchi, si esce dal foglio */
	private riapri() {
		if (this.ritorno || this.mondo.guida) return;
		this.storia!.chiudi();
		this.mondo.prepara();
		this.vaiA(0);
		this.ritorno = true;
	}
	private async riavvolgi() {
		this.ritorno = false;
		try {
			await this.mondo.riavvolgi();
		} catch (errore) {
			console.error('[codex] l’apertura non si apre:', errore); // si resta nel mondo
		}
	}

	private vaiA = (tappa: number, subito = false) => {
		const { viaggio } = this.mondo;
		this.ritorno = false;
		if (this.mondo.guida) {
			// un indirizzo scelto durante l'apertura: ci si va direttamente
			this.mondo.entra();
			this.arriva();
			subito = true;
		}
		if (tappa === viaggio.meta) return;
		viaggio.vaiA(tappa, subito);
		if (this.calmo || subito) this.tela.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
	};

	/** mentre si viaggia, il fuoco non trattiene la carta che si lascia */
	private lasciaCarta() {
		const attivo = document.activeElement;
		if (attivo instanceof HTMLElement && this.carte.tappaDi(attivo) >= 0) attivo.blur();
	}

	private ascolta(signal: AbortSignal) {
		const { mondo } = this;
		const { viaggio } = mondo;
		this.foglio1120.ascolta(this.tela, signal);
		comandi(
			this.tela,
			{
				occupato: () => this.foglio1120.occupato || !!document.querySelector('dialog[open]'),
				spingi: (quanto) => {
					if (mondo.guida) return mondo.guida.spingi(quanto);
					if (this.ritorno || performance.now() < this.sordoFino) return;
					this.lasciaCarta();
					viaggio.spingi(quanto);
				},
				trattieni: (giu) => (viaggio.trattenuto = giu && !mondo.guida),
				passo: (verso, lungo) => {
					const { guida } = mondo;
					if (guida) return lungo || guida.modo === 'film' ? guida.prossima(verso) : guida.spingi(verso * 0.22);
					this.ritorno = false;
					this.lasciaCarta();
					viaggio.passo(verso);
				},
				estremo: (verso) => {
					if (mondo.guida) {
						if (verso > 0) mondo.guida.entra();
						return;
					}
					this.lasciaCarta();
					this.vaiA(verso > 0 ? QUANTE - 1 : 0);
				},
				fuga: () => {
					if (!mondo.guida && !this.ritorno) return false;
					this.ritorno = false;
					mondo.guida?.entra();
					return true;
				},
				indica: (x, y) => mondo.indica(x, y),
				clicca: (x, y) => {
					if (mondo.guida) return;
					const i = mondo.cosaCe(x, y);
					if (i >= 0) void this.storia!.apri(TAPPE[i].id);
				},
				tetto: () => (mondo.guida ? 600 : 160),
			},
			signal,
		);

		document.addEventListener('click', this.clic, { signal, capture: true });
		// Tab entra nella carta di una tappa: la camera la raggiunge
		uno('main').addEventListener(
			'focusin',
			(e) => {
				const i = this.carte.tappaDi(e.target as Node);
				if (i >= 0) this.vaiA(i);
			},
			{ signal },
		);
		addEventListener('codex:lingua', (e) => mondo.cambiaLingua((e as CustomEvent<Lingua>).detail), { signal });
		document.addEventListener('visibilitychange', () => (document.hidden ? mondo.ferma() : mondo.avvia()), { signal });
		let attesa = 0;
		addEventListener(
			'resize',
			() => {
				clearTimeout(attesa);
				attesa = window.setTimeout(() => void mondo.impagina(), 120);
			},
			{ signal },
		);
	}

	/** i link restano link veri: qui si evita soltanto di ricaricare quello che c'è già */
	private clic = (e: MouseEvent) => {
		if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		const nodo = e.target as HTMLElement;
		const leggi = nodo.closest<HTMLElement>('[data-leggi]');
		if (leggi) {
			this.storia!.leggiTutto(leggi.closest<HTMLElement>('[data-tappa]')!);
			return;
		}
		if (nodo.closest('[data-salta]')) {
			this.mondo.guida?.entra();
			return;
		}
		if (nodo.closest('[data-chiudi]')) {
			this.storia!.chiudi();
			return;
		}
		const link = nodo.closest<HTMLAnchorElement>('a[href]');
		if (!link || link.target || link.origin !== location.origin) return;

		const progetto = /^\/progetti\/([\w-]+)/.exec(link.pathname)?.[1];
		if (progetto) {
			e.preventDefault();
			void this.storia!.apri(progetto);
			return;
		}
		if (link.pathname !== '/') return;
		if (link.search.includes('intro=1')) {
			e.preventDefault();
			this.riapri();
			return;
		}
		const tappa = link.hash ? tappaDaAncora(link.hash) : 0;
		if (tappa < 0) return;
		e.preventDefault();
		this.storia!.chiudi();
		this.vaiA(tappa);
	};

	/** dal foglio al mondo: tornano le carte, il menu e il punto da cui leggere */
	private arriva() {
		this.mostra('mondo');
		this.sordoFino = performance.now() + SORDO;
		this.tappa = this.annunciata = -1;
		fuocoSulTitolo();
		this.allArrivo();
	}

	/** a ogni fotogramma: poche scritture, e solo quando qualcosa cambia */
	private aggiorna() {
		if (!this.dentro) return;
		const { mondo } = this;
		const { viaggio, guida } = mondo;
		if (guida) {
			if (html.dataset.vista !== 'apertura') this.mostra('apertura');
			if (html.dataset.scena !== guida.scena) html.dataset.scena = guida.scena;
			return;
		}
		if (html.dataset.vista === 'apertura') this.arriva();
		if (this.ritorno && viaggio.arrivato) void this.riavvolgi();

		const s = viaggio.nelGiro;
		this.carte.mostra(s);
		const quasi = 1 - sfuma(0.1, 0.3, Math.min(s, QUANTE - s));
		this.invito.style.opacity = quasi.toFixed(2);
		this.tela.style.cursor = this.foglio1120.penna ? 'none' : mondo.sotto >= 0 ? 'pointer' : '';

		if (viaggio.tappa !== this.tappa) {
			this.tappa = viaggio.tappa;
			this.tacche.forEach((t, i) => (i === this.tappa ? t.setAttribute('aria-current', 'step') : t.removeAttribute('aria-current')));
			html.dataset.qui = TAPPE[this.tappa].id;
		}
		if (viaggio.arrivato && this.annunciata !== this.tappa) {
			this.annunciata = this.tappa;
			this.storia!.segna(this.tappa);
			const l = linguaDellaPagina();
			const nome = TAPPE[this.tappa].nome[l];
			this.annuncio.textContent =
				l === 'en' ? `Stop ${this.tappa + 1} of ${QUANTE}, ${nome}` : `Tappa ${this.tappa + 1} di ${QUANTE}, ${nome}`;
		}
	}
}
