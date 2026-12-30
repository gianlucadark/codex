/** Le misure del foglio 1120, in unità del mondo. Le usano sia l'officina sia la strada della camera. */

export interface Misure {
	/** la pelle su cui si disegna */
	w: number;
	h: number;
	scala: number;
	/** distanza dalla camera e altezza del centro rispetto all'occhio */
	distanza: number;
	altezza: number;
	/** quanto in alto guarda chi si ferma qui: fra il menu e il foglio deve restare del cielo */
	sguardo: number;
	/** altezza della camera quando ci passa sopra */
	sopra: number;
}

export const misure = (stretto: boolean): Misure =>
	stretto
		? { w: 27, h: 29, scala: 0.86, distanza: 49, altezza: 1.5, sguardo: 4.3, sopra: 39 }
		: { w: 34, h: 21.5, scala: 0.86, distanza: 44, altezza: -1.4, sguardo: 2.7, sopra: 34 };

/** quanto il telaio sporge dalla pelle, per lato */
export const TELAIO = 2.6;
/** dal bordo della pelle a dove si può disegnare */
export const MARGINE = 1.3;
