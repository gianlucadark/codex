/**
 * Le immagini con del testo dentro. Quando cambia la lingua si ridisegnano una per fotogramma,
 * cominciando da quelle davanti agli occhi: il cambio si vede subito e la camera non inciampa.
 */
import { CanvasTexture } from 'three';
import type { Lingua } from './tipi';

export type Disegna = (x: CanvasRenderingContext2D, lingua: Lingua) => void;

interface Tavola {
	texture: CanvasTexture;
	ridisegna(lingua: Lingua): void;
	/** la tappa dove si vede */
	tappa: number;
	lingua: Lingua;
}

export const linguaDellaPagina = (): Lingua => (document.documentElement.dataset.lang === 'en' ? 'en' : 'it');

export class Tavole {
	private readonly bilingui: Tavola[] = [];
	readonly tutte: CanvasTexture[] = [];

	/** nitidezza: sui telefoni le tavole bastano più piccole */
	constructor(
		private lingua: Lingua,
		private readonly nitidezza = 1,
	) {}

	/** una tavola di w × h punti. Con `tappa` è bilingue e segue i cambi di lingua */
	nuova(w: number, h: number, disegna: Disegna, tappa?: number): CanvasTexture {
		const c = document.createElement('canvas');
		c.width = Math.round(w * this.nitidezza);
		c.height = Math.round(h * this.nitidezza);
		const x = c.getContext('2d')!;
		const ridisegna = (lingua: Lingua) => {
			x.setTransform(1, 0, 0, 1, 0, 0);
			x.clearRect(0, 0, c.width, c.height);
			x.scale(c.width / w, c.height / h);
			disegna(x, lingua);
		};
		ridisegna(this.lingua);
		const texture = new CanvasTexture(c);
		texture.anisotropy = 8;
		this.tutte.push(texture);
		if (tappa !== undefined) this.bilingui.push({ texture, ridisegna, tappa, lingua: this.lingua });
		return texture;
	}

	cambia(lingua: Lingua) {
		this.lingua = lingua;
	}

	/** ridisegna la tavola rimasta indietro più vicina a `tappa`. Falso se non c'era niente da fare */
	passo(tappa: number): boolean {
		let prima: Tavola | null = null;
		for (const t of this.bilingui) {
			if (t.lingua === this.lingua) continue;
			if (!prima || Math.abs(t.tappa - tappa) < Math.abs(prima.tappa - tappa)) prima = t;
		}
		if (!prima) return false;
		prima.ridisegna(this.lingua);
		prima.lingua = this.lingua;
		prima.texture.needsUpdate = true;
		return true;
	}

	libera() {
		for (const t of this.tutte) t.dispose();
	}
}
