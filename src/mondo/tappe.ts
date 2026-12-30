/**
 * Le tredici tappe del viaggio, nell'ordine in cui si incontrano.
 * È l'unico punto che lega sezioni della pagina, indirizzi e posti nel mondo: per aggiungere un
 * progetto servono una riga qui e il suo oggetto in `oggetti/`.
 */
import type { Testo } from './tipi';

export type IdProgetto =
	| 'orbit'
	| 'lightship'
	| 'uxability'
	| 'uxability-extension'
	| 'portfolio-3d'
	| 'creta';

export type IdTappa =
	| 'inizio'
	| 'autore'
	| IdProgetto
	| 'competenze'
	| 'font'
	| 'riconoscimenti'
	| 'foglio-1120'
	| 'contatti';

/** dove si posa la carta con il testo */
export type Posto = 'sinistra' | 'destra' | 'basso' | null;

export interface Tappa {
	id: IdTappa;
	/** l'ancora che porta qui (senza #); vuota per l'inizio */
	ancora: string;
	nome: Testo;
	/** posizione lungo il fiume, scarto di lato, altezza dell'occhio */
	z: number;
	dx: number;
	y: number;
	/** da che parte sta l'oggetto: 1 a destra, -1 a sinistra; 0 = di fronte */
	lato: -1 | 0 | 1;
	carta: Posto;
	progetto: boolean;
}

const uguale = (nome: string): Testo => ({ it: nome, en: nome });

function progetto(id: IdProgetto, nome: string, z: number, dx: number, y: number, lato: -1 | 1): Tappa {
	return {
		id,
		ancora: id,
		nome: uguale(nome),
		z,
		dx,
		y,
		lato,
		carta: lato > 0 ? 'sinistra' : 'destra',
		progetto: true,
	};
}

function sezione(
	id: IdTappa,
	ancora: string,
	it: string,
	en: string,
	[z, dx, y]: [number, number, number],
	carta: Posto,
): Tappa {
	return {
		id,
		ancora,
		nome: { it, en },
		z,
		dx,
		y,
		lato: carta === 'destra' ? -1 : 0,
		carta,
		progetto: false,
	};
}

export const TAPPE: readonly Tappa[] = [
	sezione('inizio', '', 'Inizio', 'Start', [74, 0, 40], null),
	sezione('autore', 'chi-sono', 'Chi sono', 'About', [6, 2, 17], 'destra'),
	progetto('orbit', 'Orbit', -54, 0, 16, 1),
	progetto('lightship', 'Lightship', -148, 3, 15, 1),
	progetto('uxability', 'UXability', -242, 0, 14, -1),
	progetto('uxability-extension', 'UXability Browser Extension', -346, 2, 14, 1),
	progetto('portfolio-3d', 'Portfolio 3D', -430, 0, 14, -1),
	progetto('creta', 'Creta', -516, 0, 16, 1),
	sezione('competenze', 'competenze', 'Competenze', 'Skills', [-606, 0, 13], 'basso'),
	sezione('font', 'font', 'Il font', 'Typeface', [-724, 0, 15], 'basso'),
	sezione('riconoscimenti', 'riconoscimenti', 'Riconoscimenti', 'Awards', [-812, 0, 15], 'basso'),
	sezione('foglio-1120', 'foglio-1120', 'Il foglio 1120', 'Sheet 1120', [-902, 0, 15], null),
	sezione('contatti', 'contatti', 'Contatti', 'Contact', [-992, 3, 17], 'destra'),
];

export const QUANTE = TAPPE.length;

/** la pagina gigante che chiude il giro e riporta all'inizio */
export const PAGINA_Z = -1170;

export const indiceDi = (id: string) => TAPPE.findIndex((t) => t.id === id);

/** la tappa di un'ancora; #progetti porta al primo progetto. -1 se l'ancora non è una tappa */
export function tappaDaAncora(ancora: string): number {
	const nome = ancora.replace(/^#/, '');
	if (!nome) return -1;
	if (nome === 'progetti') return TAPPE.findIndex((t) => t.progetto);
	return TAPPE.findIndex((t) => t.ancora === nome);
}
