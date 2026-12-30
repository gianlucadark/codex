/**
 * Le carte con i testi. Sono le sezioni della pagina: qui si ritaglia il foglio su cui stanno, uno
 * diverso per ogni tappa, e si decide quanto se ne vede mentre ci si avvicina.
 */
import type { Caratteri } from './caratteri';
import { INCHIOSTRO, ROSSO, scrivi } from './disegni';
import { GIRO, sfuma, sorte } from './numeri';
import { indiceDi, QUANTE, TAPPE, type IdTappa } from './tappe';

type Punto = readonly [x: number, y: number];

/** quanto il disegno sporge dalla carta: ombre, spaghi, aste */
const BORDO = 30;
const CARTA = '#f0e3c2';
/** larghezza sotto la quale la carta è quella di un telefono */
const STRETTA = 480;

/** penna e forbici: disegna su una carta larga w e alta h, con la mano che trema sempre allo stesso modo */
class Mano {
	readonly stretta: boolean;
	private readonly trema: () => number;

	constructor(
		readonly x: CanvasRenderingContext2D,
		readonly w: number,
		readonly h: number,
		private readonly pergamena: HTMLImageElement,
		readonly font: Caratteri,
		seme: number,
	) {
		const caso = sorte(seme);
		this.trema = () => caso() - 0.5;
		this.stretta = w < STRETTA;
	}

	linea(punti: readonly Punto[], chiusa = true, mossa = 1.5): Path2D {
		const p = new Path2D();
		const tutti = chiusa ? [...punti, punti[0]] : punti;
		tutti.forEach(([X, Y], i) => {
			if (!i) return p.moveTo(X, Y);
			const [a, b] = tutti[i - 1];
			const n = Math.max(1, Math.round(Math.hypot(X - a, Y - b) / 16));
			for (let k = 1; k <= n; k++) {
				p.lineTo(a + ((X - a) * k) / n + this.trema() * mossa, b + ((Y - b) * k) / n + this.trema() * mossa);
			}
		});
		if (chiusa) p.closePath();
		return p;
	}
	cerchio(X: number, Y: number, r: number, n = 26) {
		const punti = Array.from(
			{ length: n },
			(_, i): Punto => [X + Math.cos((i / n) * GIRO) * r, Y + Math.sin((i / n) * GIRO) * r],
		);
		return this.linea(punti, true, 0.7);
	}
	rettangolo(a: number, b: number, c: number, d: number, mossa?: number) {
		return this.linea([[a, b], [c, b], [c, d], [a, d]], true, mossa);
	}

	inchiostra(p: Path2D, spessore = 1.7, colore = INCHIOSTRO) {
		this.x.strokeStyle = colore;
		this.x.lineWidth = spessore;
		this.x.stroke(p);
	}
	tratto(a: number, b: number, c: number, d: number, spessore?: number, colore?: string) {
		this.inchiostra(this.linea([[a, b], [c, d]], false, 1), spessore, colore);
	}
	tinta(p: Path2D, colore: string) {
		this.x.fillStyle = colore;
		this.x.fill(p);
	}
	/** un pezzo di carta, con la sua ombra e la sua grana */
	foglio(p: Path2D, colore = CARTA) {
		const { x, w, h, pergamena: c } = this;
		x.save();
		x.shadowColor = '#3a220f55';
		x.shadowBlur = 16;
		x.shadowOffsetY = 5;
		this.tinta(p, colore);
		x.restore();
		x.save();
		x.clip(p);
		x.globalAlpha = 0.5;
		x.drawImage(c, 120, 60, c.width - 240, c.height - 120, -BORDO, -BORDO, w + BORDO * 2, h + BORDO * 2);
		x.restore();
	}
	/** foglio e contorno insieme */
	ritaglio(p: Path2D, spessore?: number, colore?: string) {
		this.foglio(p, colore);
		this.inchiostra(p, spessore);
	}
	tratteggio(X: number, Y: number, w: number, h: number, passo: number) {
		const { x } = this;
		x.save();
		x.beginPath();
		x.rect(X, Y, w, h);
		x.clip();
		for (let k = -h; k < w; k += passo) this.tratto(X + k, Y + h, X + k + h, Y, 0.8);
		x.restore();
	}
	sigla(X: number, Y: number, px: number) {
		scrivi(this.x, 'GD', X, Y, { font: this.font.stampa, px, colore: '#f6e6c4', ripasso: 0.6 });
	}
}

/** le tappe con un foglio di carta: all'inizio c'è solo il nome, il foglio 1120 sta nel paesaggio */
type ConCarta = Exclude<IdTappa, 'inizio' | 'foglio-1120'>;

const FORME: Record<ConCarta, (m: Mano) => void> = {
	/** una lettera sigillata */
	autore(m) {
		const { w, h } = m;
		m.ritaglio(m.linea([[0, 0], [w - 34, 0], [w, 34], [w, h], [0, h]]));
		m.inchiostra(m.linea([[w - 34, 0], [w - 34, 34], [w, 34]], false));
		m.tinta(m.cerchio(w - 30, h - 12, 25, 16), ROSSO);
		m.inchiostra(m.cerchio(w - 30, h - 12, 18), 1.4, '#f0d9b0');
		m.sigla(w - 30, h - 6, 17);
	},
	/** un cartellino con lo spago */
	orbit(m) {
		const { w, h } = m;
		m.ritaglio(m.linea([[34, 0], [w, 0], [w, h], [34, h], [0, h - 34], [0, 34]]));
		m.inchiostra(m.linea([[37, 7], [w - 7, 7], [w - 7, h - 7], [37, h - 7], [7, h - 37], [7, 37]]), 0.8);
		m.tinta(m.cerchio(26, h / 2, 9), '#6b4a2c');
		m.inchiostra(m.cerchio(26, h / 2, 14), 1.6, ROSSO);
		const spago: Punto[] = [[26, h / 2], [8, h / 2 - 26], [-8, h / 2 - 16], [-27, h / 2 - 52]];
		m.inchiostra(m.linea(spago, false, 2), 2.2, ROSSO);
	},
	/** una bandiera */
	lightship(m) {
		const { w, h, stretta } = m;
		const punta = stretta ? 9 : 22;
		const rientro = w - (stretta ? 6 : -2);
		m.ritaglio(
			m.linea([[0, 2], [w / 2, -5], [w + punta, 4], [rientro, h / 2], [w + punta, h - 4], [w / 2, h + 5], [0, h - 2]]),
		);
		m.tratto(-6, -26, -6, h + 26, 5);
		m.inchiostra(m.cerchio(-6, -26, 4), 3);
		for (const y of [18, h / 2, h - 18]) m.tratto(-10, y, 5, y + 2, 2.4, ROSSO);
	},
	/** un rotolo */
	uxability(m) {
		const { w, h } = m;
		const fuori = m.stretta ? 5 : 20;
		m.ritaglio(m.rettangolo(0, 0, w, h));
		for (const y of [0, h]) {
			m.ritaglio(m.rettangolo(6 - fuori, y - 10, w + fuori - 6, y + 10), 1.8, '#e2cc9d');
			m.tratteggio(6 - fuori, y + 2, w + fuori * 2 - 12, 8, 6);
			for (const X of [-fuori, w + fuori]) m.tinta(m.cerchio(X, y, 7), '#5b3a20');
		}
	},
	/** la finestra di un browser */
	'uxability-extension'(m) {
		const { w, h } = m;
		m.ritaglio(m.rettangolo(0, 0, w, h));
		m.tratto(0, 36, w, 36);
		for (const k of [0, 1, 2]) m.inchiostra(m.cerchio(20 + k * 19, 18, 5.5), 1.5, k ? INCHIOSTRO : ROSSO);
		m.inchiostra(m.rettangolo(84, 9, w - 52, 27), 1.2);
		m.inchiostra(m.cerchio(w - 30, 16, 7), 1.7, ROSSO);
		m.tratto(w - 25, 21, w - 16, 30, 2.4, ROSSO);
	},
	/** la finestra di un vecchio Windows */
	'portfolio-3d'(m) {
		const { w, h } = m;
		m.ritaglio(m.rettangolo(0, 0, w, h), 2.4);
		m.tinta(m.rettangolo(2, 2, w - 2, 36), ROSSO);
		for (const k of [0, 1, 2]) {
			const X = w - 30 - k * 27;
			const tasto = m.rettangolo(X, 8, X + 21, 30);
			m.tinta(tasto, '#f0dfb8');
			m.inchiostra(tasto, 1.2);
			if (k === 0) {
				m.tratto(X + 6, 14, X + 15, 24, 1.8);
				m.tratto(X + 15, 14, X + 6, 24, 1.8);
			} else if (k === 1) m.inchiostra(m.rettangolo(X + 5, 13, X + 16, 25), 1.5);
			else m.tratto(X + 5, 24, X + 15, 24, 2.2);
		}
	},
	/** una tavoletta di argilla */
	creta(m) {
		const { w, h } = m;
		const n = 46;
		const tavoletta = (gonfia: number, giu = 0) =>
			m.linea(
				Array.from({ length: n }, (_, i): Punto => {
					const c = Math.cos((i / n) * GIRO);
					const s = Math.sin((i / n) * GIRO);
					return [
						w / 2 + Math.sign(c) * Math.abs(c) ** 0.3 * (w / 2 + gonfia) + Math.sin(i * 2.3) * 2.4,
						h / 2 + giu + Math.sign(s) * Math.abs(s) ** 0.3 * (h / 2 + gonfia) + Math.cos(i * 1.7) * 2.4,
					];
				}),
			);
		m.ritaglio(tavoletta(4, 11), undefined, '#b98a5e');
		m.ritaglio(tavoletta(4), undefined, '#e6c9a0');
		for (let i = 0; i < 9; i++) {
			m.tratto(w - 74 + i * 7, h - 9 + (i % 3) * 2, w - 71 + i * 7, h - 17 + (i % 2) * 3, 2, '#8a5a34');
		}
	},
	/** una tavola quotata */
	competenze(m) {
		const { w, h } = m;
		m.ritaglio(m.rettangolo(0, 0, w, h));
		m.inchiostra(m.rettangolo(8, 8, w - 8, h - 8), 0.8);
		m.tratto(0, -14, w, -14, 1.2, ROSSO);
		for (const k of [0, 0.25, 0.5, 0.75, 1]) m.tratto(w * k, -20, w * k, -8, 1.4, ROSSO);
	},
	/** un quaderno di calligrafia */
	font(m) {
		const { w, h } = m;
		const foglio = m.rettangolo(0, 0, w, h);
		m.foglio(foglio);
		for (let y = 20; y < h - 8; y += 17) m.tratto(10, y, w - 10, y, 0.5, '#d9bf94');
		const margine = m.stretta ? 13 : 38;
		for (const X of [margine, w - margine]) m.tratto(X, 0, X, h, 1.1, ROSSO);
		m.inchiostra(foglio);
	},
	/** un nastro */
	riconoscimenti(m) {
		const { w, h } = m;
		for (const [k, X] of [[-1, 0], [1, w]]) {
			const coda: Punto[] = [
				[X - k * 26, 20],
				[X + k * 28, 20],
				[X + k * 10, h / 2 + 12],
				[X + k * 28, h + 16],
				[X - k * 26, h + 16],
			];
			m.ritaglio(m.linea(coda), undefined, '#cfae7c');
			m.tratteggio(Math.min(X, X + k * 20), h + 1, 20, 14, 4);
		}
		m.ritaglio(m.linea([[0, 0], [w / 2, 7], [w, 0], [w, h - 2], [w / 2, h + 5], [0, h - 2]]));
	},
	/** una busta affrancata */
	contatti(m) {
		const { w, h, x } = m;
		m.ritaglio(m.rettangolo(0, 0, w, h));
		for (const [a, b] of [[0, 1], [w, -1]]) {
			m.tratto(a, 0, a + b * 46, 24, 1.1);
			m.tratto(a, h, a + b * 46, h - 24, 1.1);
		}
		// il francobollo: in alto nella busta larga, in basso in quella stretta
		if (m.stretta) x.translate(0, h - 104);
		const X = w - 72;
		m.tinta(m.rettangolo(X, 14, X + 46, 70), ROSSO);
		m.inchiostra(m.rettangolo(X + 4, 18, X + 42, 66), 1, '#f0d9b0');
		m.sigla(X + 23, 49, 22);
		for (const k of [0, 1, 2]) {
			const onda = Array.from({ length: 12 }, (_, i): Punto => [X - 34 + i * 5, 30 + k * 9 + Math.sin(i * 1.1) * 2.5]);
			m.inchiostra(m.linea(onda, false, 0.5), 1.1);
		}
	},
};

interface Carta {
	el: HTMLElement;
	id: Exclude<IdTappa, 'inizio'>;
	tappa: number;
	/** la carta ritagliata; `null` se i testi stanno direttamente davanti al paesaggio */
	tela: HTMLCanvasElement | null;
	vista: number;
}

export class Carte {
	private readonly carte: Carta[];
	private readonly occhio: ResizeObserver;

	constructor(
		private readonly pergamena: HTMLImageElement,
		private readonly font: Caratteri,
	) {
		this.carte = [...document.querySelectorAll<HTMLElement>('main [data-tappa]')].flatMap((el): Carta[] => {
			const id = el.dataset.tappa as IdTappa;
			if (id === 'inizio') return [];
			const carta: Carta = { el, id, tappa: indiceDi(id), tela: null, vista: -1 };
			if (id !== 'foglio-1120') {
				carta.tela = document.createElement('canvas');
				carta.tela.className = 'forma';
				carta.tela.ariaHidden = 'true';
			}
			return [carta];
		});
		// la carta si ritaglia da sola quando cambia misura: finestra, lingua, testo
		this.occhio = new ResizeObserver((voci) => {
			for (const { target } of voci) this.ritaglia(this.carte.find((c) => c.el === target)!);
		});
	}

	/** le sezioni diventano carte */
	posa() {
		for (const c of this.carte) {
			c.el.dataset.carta = TAPPE[c.tappa].carta ?? '';
			c.vista = -1;
			if (!c.tela) continue;
			c.el.prepend(c.tela);
			this.occhio.observe(c.el);
		}
	}
	/** e tornano sezioni di una pagina */
	togli() {
		this.occhio.disconnect();
		for (const { el, tela } of this.carte) {
			tela?.remove();
			el.style.removeProperty('--vista');
			delete el.dataset.carta;
			el.removeAttribute('data-davanti');
		}
	}

	di(tappa: number) {
		return this.carte.find((c) => c.tappa === tappa)?.el;
	}
	/** la tappa a cui appartiene un elemento della pagina, -1 se nessuna */
	tappaDi(nodo: Node | null) {
		return this.carte.find((c) => c.el.contains(nodo))?.tappa ?? -1;
	}

	/** posizione lungo il giro; `null` = si è nell'apertura, nessuna carta */
	mostra(posizione: number | null) {
		for (const c of this.carte) {
			let lontano = Math.abs((posizione ?? -9) - c.tappa);
			lontano = Math.min(lontano, QUANTE - lontano);
			const vista = posizione === null ? 0 : +(1 - sfuma(0.17, 0.36, lontano)).toFixed(3);
			if (vista === c.vista) continue;
			c.vista = vista;
			c.el.style.setProperty('--vista', String(vista));
			c.el.toggleAttribute('data-davanti', vista > 0.5);
		}
	}

	private ritaglia({ el, tela, id }: Carta) {
		const w = el.offsetWidth;
		const h = el.offsetHeight;
		// aperta con "Leggi tutto" la sezione sta nel foglio: lì non è una carta
		if (!w || !tela || id === 'foglio-1120' || !el.closest('main')) return;
		const d = Math.min(2, devicePixelRatio);
		tela.width = (w + BORDO * 2) * d;
		tela.height = (h + BORDO * 2) * d;
		const x = tela.getContext('2d')!;
		x.scale(d, d);
		x.translate(BORDO, BORDO);
		x.lineJoin = x.lineCap = 'round';
		FORME[id](new Mano(x, w, h, this.pergamena, this.font, id.length * 97 + 7));
	}
}
