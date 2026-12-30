/** Quanto spazio occupa ogni oggetto e da dove si guarda. Serve prima di costruirlo. */
import type { IdProgetto } from '../tappe';

export interface Ingombro {
	/** distanza dalla camera quando ci si ferma davanti (finestra larga) */
	distanza: number;
	/** metà larghezza */
	mezzo: number;
	/** altezza del centro rispetto all'occhio, in finestra larga e stretta */
	altezza: number;
	altezzaStretta: number;
	/** galleggia: il letto del fiume si scava per fargli posto */
	baia?: true;
}

export const INGOMBRI: Record<IdProgetto, Ingombro> = {
	orbit: { distanza: 50, mezzo: 18.6, altezza: 5, altezzaStretta: 8 },
	lightship: { distanza: 46, mezzo: 13.6, altezza: 2, altezzaStretta: 8, baia: true },
	uxability: { distanza: 45, mezzo: 16, altezza: 3.4, altezzaStretta: 9 },
	'uxability-extension': { distanza: 39, mezzo: 14.5, altezza: 2.4, altezzaStretta: 8 },
	'portfolio-3d': { distanza: 46, mezzo: 16.5, altezza: 2.6, altezzaStretta: 8.5 },
	creta: { distanza: 47, mezzo: 12, altezza: 1.2, altezzaStretta: 8 },
};
