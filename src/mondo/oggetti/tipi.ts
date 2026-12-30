import type { Mesh, Texture, Vector2, Vector3 } from 'three';
import type { Cantiere } from '../scena/cantiere';
import type { Quota } from '../scena/rilievo';

/** quello che ogni oggetto riceve. Coordinate locali: +z verso chi guarda, origine al centro dell'immagine */
export interface Bottega {
	c: Cantiere;
	/** altezza del terreno sotto un punto, in coordinate locali */
	suolo: Quota;
	/** da che parte del fiume sta: 1 a destra, -1 a sinistra */
	lato: number;
	scala: number;
	/** il centro dell'oggetto nel mondo */
	centro: Vector3;
	/** la copertina e la nota scritta a mano */
	immagine: Texture;
	nota: Texture;
}

export interface Oggetto {
	/** la superficie che si può cliccare per aprire il progetto */
	bersaglio: Mesh;
	anima(ora: number, occhio: Vector3): void;
	/** il mouse è su questo punto dell'immagine */
	punta?(uv: Vector2, ora: number): void;
}
