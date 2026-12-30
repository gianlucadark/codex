import type { IdProgetto } from './tappe';

export type Lingua = 'it' | 'en';
export type Testo = Record<Lingua, string>;
/** la forma della finestra: un computer, o un telefono in piedi */
export type Formato = 'largo' | 'stretto';

/**
 * Tutto ciò che il mondo disegna dentro le immagini. Lo prepara il server da `src/data`
 * (vedi Mondo.astro) e viaggia nella pagina: qui non c'è nessun testo da tenere aggiornato.
 */
export interface DatiMondo {
	/** la nota scritta a mano accanto a ogni progetto */
	note: Record<IdProgetto, Testo>;
	/** i titoli dei gruppi di competenze, sui quattro portali */
	portali: string[];
	/** le sigle dei riconoscimenti, sull'arco */
	sigilli: string[];
	didascalia: Testo;
	voti: Testo[];
	formati: Testo[];
	immagini: Record<Formato, IndirizziImmagini>;
}

export interface IndirizziImmagini {
	pergamena: string;
	ritratto: string;
	uomo: string;
	copertine: Record<IdProgetto, string>;
	/** il tavolo dell'apertura e le sue altezze */
	tavolo: { lastra: string; altezze: string };
}
