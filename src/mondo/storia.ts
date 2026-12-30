/**
 * Indirizzi, tasto Indietro e fogli aperti sopra il mondo.
 *
 * Fermarsi a una tappa aggiorna l'indirizzo senza riempire la cronologia. Un progetto aperto dal mondo
 * è la pagina vera, /progetti/orbit, letta e mostrata in un foglio: ha il suo indirizzo, e Indietro lo chiude.
 */
import { TAPPE, tappaDaAncora } from './tappe';

export interface Luogo {
	/** la tappa dove si è fermi */
	tappa(): number;
	vaiA(tappa: number, subito?: boolean): void;
	/** mette il fuoco sulla carta di una tappa */
	fuoco(tappa: number): void;
}

const PROGETTO = /^\/progetti\/([\w-]+)\/?$/;
export const progettoDaIndirizzo = (u: { pathname: string }) => PROGETTO.exec(u.pathname)?.[1] ?? null;

interface Scheda {
	titolo: string;
	articolo: HTMLElement;
}

export class Storia {
	private readonly contenuto: HTMLElement;
	private readonly schede = new Map<string, Promise<Scheda>>();
	private readonly titolo = document.title;
	/** il progetto aperto, se è un progetto */
	private aperto: string | null = null;
	/** si è già chiesto di tornare indietro: un secondo avviso di chiusura non deve portare fuori dal sito */
	private torna = false;
	/** rimette a posto la sezione aperta con "Leggi tutto" */
	private riponi: (() => void) | null = null;

	constructor(
		private readonly foglio: HTMLDialogElement,
		private readonly luogo: Luogo,
		signal: AbortSignal,
	) {
		this.contenuto = foglio.querySelector<HTMLElement>('[data-contenuto]')!;
		foglio.addEventListener('close', () => this.chiuso(), { signal });
		foglio.addEventListener('click', (e) => e.target === foglio && foglio.close(), { signal });
		addEventListener('popstate', () => this.indietro(), { signal });
	}

	get occupata() {
		return this.foglio.open;
	}

	/** l'indirizzo di una tappa: resta uguale tutto il resto, lingua compresa */
	segna(tappa: number) {
		if (this.aperto) return;
		const u = new URL(location.href);
		u.pathname = '/';
		u.hash = TAPPE[tappa].ancora;
		u.searchParams.delete('intro');
		if (u.href !== location.href) history.replaceState({ tappa }, '', u);
	}

	/** apre un progetto. Falso se non si è riusciti: allora ci si va come a una pagina normale */
	async apri(id: string, { nuovo = true } = {}): Promise<void> {
		const indirizzo = `/progetti/${id}`;
		let scheda: Scheda;
		try {
			scheda = await this.leggi(id, indirizzo);
		} catch {
			this.schede.delete(id);
			location.href = indirizzo;
			return;
		}
		const era = this.aperto;
		this.aperto = id;
		const u = new URL(location.href);
		u.pathname = indirizzo;
		u.hash = '';
		if (nuovo) history[era ? 'replaceState' : 'pushState']({ progetto: id }, '', u);
		document.title = scheda.titolo;
		this.contenuto.replaceChildren(scheda.articolo);
		this.foglio.setAttribute('aria-labelledby', 'project-title');
		const tappa = TAPPE.findIndex((t) => t.id === id);
		if (era && tappa >= 0) {
			// sfogliando, il mondo dietro segue. Chiudendo, il fuoco torna alla carta nuova e non alla prima
			this.luogo.vaiA(tappa, true);
			this.foglio.close();
			this.luogo.fuoco(tappa);
		}
		this.mostra();
	}

	/** "Leggi tutto": la sezione stessa, intera, si sposta nel foglio e poi torna al suo posto */
	leggiTutto(sezione: HTMLElement) {
		const segno = document.createComment('');
		sezione.replaceWith(segno);
		this.contenuto.replaceChildren(sezione);
		this.riponi = () => segno.replaceWith(sezione);
		const titolo = sezione.getAttribute('aria-label');
		this.foglio.removeAttribute('aria-labelledby');
		if (titolo) this.foglio.setAttribute('aria-label', titolo);
		this.mostra();
	}

	chiudi() {
		if (this.foglio.open) this.foglio.close();
	}

	private mostra() {
		if (!this.foglio.open) this.foglio.showModal();
		this.foglio.scrollTop = 0;
	}

	private chiuso() {
		if (this.foglio.open) return;
		this.riponi?.();
		this.riponi = null;
		// chiuso con il pulsante o con Esc: vale come il tasto Indietro
		if (this.torna || !this.aperto || !progettoDaIndirizzo(location)) return;
		this.torna = true;
		history.back();
	}

	private indietro() {
		this.torna = false;
		const id = progettoDaIndirizzo(location);
		if (id) {
			void this.apri(id, { nuovo: false });
			return;
		}
		if (this.aperto) {
			// si resta dove si è: sfogliando i progetti il mondo si è già spostato
			this.aperto = null;
			document.title = this.titolo;
			this.chiudi();
			this.segna(this.luogo.tappa());
			return;
		}
		const tappa = tappaDaAncora(location.hash);
		if (tappa >= 0 && tappa !== this.luogo.tappa()) this.luogo.vaiA(tappa);
	}

	private leggi(id: string, indirizzo: string): Promise<Scheda> {
		let scheda = this.schede.get(id);
		if (!scheda) {
			scheda = fetch(indirizzo).then(async (r) => {
				if (!r.ok) throw new Error(`${indirizzo}: ${r.status}`);
				const pagina = new DOMParser().parseFromString(await r.text(), 'text/html');
				const articolo = pagina.querySelector<HTMLElement>('main article');
				if (!articolo) throw new Error(`${indirizzo}: manca il contenuto`);
				return { titolo: pagina.title, articolo: document.importNode(articolo, true) };
			});
			this.schede.set(id, scheda);
		}
		return scheda;
	}
}
