/** Le immagini disegnate a mano su tela: insegne, sigilli, cartigli, vele, stendardi. */
import { CanvasTexture, MirroredRepeatWrapping, type Texture } from 'three';
import type { Caratteri } from './caratteri';
import type { Tavole } from './lingua';
import { indiceDi, type IdProgetto } from './tappe';
import type { DatiMondo, Testo } from './tipi';

export const INCHIOSTRO = '#2f2012';
export const ROSSO = '#7c2f17';

type Tela = CanvasRenderingContext2D;

interface Stile {
	font: string;
	px: number;
	colore?: string;
	allinea?: CanvasTextAlign;
	/** spessore del ripasso intorno alle lettere: dà corpo alla penna */
	ripasso?: number;
	/** se il testo è più lungo di così, si rimpicciolisce */
	largo?: number;
}

export function scrivi(x: Tela, testo: string, X: number, Y: number, s: Stile) {
	let { px } = s;
	if (s.largo) {
		x.font = `${px}px ${s.font}`;
		px = Math.min(px, (px * s.largo) / x.measureText(testo).width);
	}
	x.font = `${px}px ${s.font}`;
	x.textAlign = s.allinea ?? 'center';
	x.fillStyle = x.strokeStyle = s.colore ?? INCHIOSTRO;
	x.lineWidth = s.ripasso ?? px / 48;
	x.lineJoin = 'round';
	x.fillText(testo, X, Y);
	if (x.lineWidth && s.ripasso !== 0) x.strokeText(testo, X, Y);
}

type Punti = readonly (readonly [x: number, y: number])[];
export function spezzata(punti: Punti): Path2D {
	const p = new Path2D();
	punti.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
	p.closePath();
	return p;
}
const cerchio = (x: Tela, X: number, Y: number, r: number) => {
	x.beginPath();
	x.arc(X, Y, r, 0, 7);
	x.stroke();
};

/** un foglio di carta color crema */
function crema(x: Tela, carta: HTMLImageElement, w: number, h: number) {
	x.fillStyle = '#efe0bd';
	x.fillRect(0, 0, w, h);
	x.globalAlpha = 0.55;
	x.drawImage(carta, 120, 60, carta.width - 240, carta.height - 120, 0, 0, w, h);
	x.globalAlpha = 1;
}
function cornice(x: Tela, im: HTMLImageElement, X: number, Y: number, w: number, h: number) {
	x.drawImage(im, X, Y, w, h);
	x.strokeStyle = INCHIOSTRO;
	x.lineWidth = 4;
	x.strokeRect(X, Y, w, h);
}
const altezza = (im: HTMLImageElement, w: number) => (w / im.width) * im.height;

/** la targa con il nome: la stessa nel cielo della prima tappa e sul foglio dell'apertura */
export const TARGA = { largo: [2048, 410], stretto: [2048, 1024] } as const;
export function targa(x: Tela, mano: string, stretto: boolean) {
	const nero = { font: mano, colore: '#000' };
	if (stretto) {
		scrivi(x, 'Gianluca', 1024, 420, { ...nero, px: 430, ripasso: 15 });
		scrivi(x, 'D’Arcangelo', 1024, 880, { ...nero, px: 380, ripasso: 14 });
	} else {
		scrivi(x, 'Gianluca D’Arcangelo', 1024, 270, { ...nero, px: 300, ripasso: 9, largo: 1960 });
	}
}

export interface Immagini {
	pergamena: HTMLImageElement;
	ritratto: HTMLImageElement;
	uomo: HTMLImageElement;
	copertine: Record<IdProgetto, HTMLImageElement>;
}

export interface Stampe {
	pergamena: Texture;
	uomo: Texture;
	ritratto: Texture;
	nome: Texture;
	insegna: Texture;
	portali: Texture[];
	sigilli: Texture[];
	formati: Texture[];
	vela: Texture;
	/** proporzione: altezza diviso larghezza */
	stendardo: { mappa: Texture; proporzione: number };
	pagina: { mappa: Texture; proporzione: number };
	progetti: Record<IdProgetto, { immagine: Texture; nota: Texture }>;
}

/** disegna tutto; ogni `yield` è un momento buono per lasciare respirare la pagina */
export function* stampe(
	dati: DatiMondo,
	im: Immagini,
	{ mano, stampa }: Caratteri,
	tavole: Tavole,
	stretto: boolean,
): Generator<void, Stampe> {
	const { pergamena: carta } = im;

	const pergamena = tavole.nuova(1920, 1080, (x) =>
		x.drawImage(carta, 0, 0, carta.width, carta.height * 0.55, 0, 0, 1920, 1080),
	);
	// sul tavolo dell'apertura il foglio esce dai bordi del disegno: la carta continua, specchiata
	pergamena.wrapS = pergamena.wrapT = MirroredRepeatWrapping;
	const uomo = tavole.nuova(1400, 1400, (x) => x.drawImage(im.uomo, 30, 30, 1340, 1340));
	yield;

	const ritratto = tavole.nuova(
		913,
		1200,
		(x, l) => {
			x.drawImage(carta, 60, 0, carta.width - 120, carta.height, 0, 0, 913, 1200);
			x.drawImage(im.ritratto, 45, 45, 823, altezza(im.ritratto, 823));
			scrivi(x, dati.didascalia[l], 456.5, 1148, { font: mano, px: 62, largo: 773 });
		},
		indiceDi('autore'),
	);
	yield;

	const [w, h] = TARGA[stretto ? 'stretto' : 'largo'];
	const nome = tavole.nuova(w, h, (x) => targa(x, mano, stretto));
	const insegna = tavole.nuova(2048, 410, (x) =>
		scrivi(x, 'Gianluca Hand', 1024, 270.6, { font: mano, px: 340, colore: '#000', ripasso: 340 / 26, largo: 1945 }),
	);
	const portali = dati.portali.map((titolo) =>
		tavole.nuova(1024, 172, (x) =>
			scrivi(x, titolo, 512, 113.5, { font: stampa, px: 130, colore: '#000', ripasso: 0, largo: 973 }),
		),
	);
	const sigilli = dati.sigilli.map((sigla) =>
		tavole.nuova(512, 512, (x) => {
			x.strokeStyle = '#000';
			x.lineWidth = 7;
			cerchio(x, 256, 256, 168);
			x.lineWidth = 3;
			cerchio(x, 256, 256, 150);
			// la corona d'alloro
			for (const s of [-1, 1]) {
				for (let i = 0; i < 13; i++) {
					const t = Math.PI / 2 + s * (0.25 + i * 0.2);
					for (const o of [-0.55, 0.55]) {
						x.save();
						x.translate(256 + Math.cos(t) * 208, 256 + Math.sin(t) * 208);
						x.rotate(t + (s * Math.PI) / 2 + o);
						x.beginPath();
						x.ellipse(20, 0, 24, 8.5, 0, 0, 7);
						x.lineWidth = 4;
						x.stroke();
						x.restore();
					}
				}
			}
			scrivi(x, sigla, 256, 292, { font: stampa, px: sigla.length > 3 ? 104 : 122, colore: '#000', ripasso: 3 });
		}),
	);
	yield;

	const formati = dati.formati.map((t) =>
		tavole.nuova(280, 344, (x, l) => cartellino(x, carta, t[l], stampa), bilingue(t, 'orbit')),
	);
	yield;

	const { lightship, uxability, 'uxability-extension': estensione } = im.copertine;
	const vela = tavole.nuova(1430, 756, (x) => {
		crema(x, carta, 1430, 756);
		x.strokeStyle = '#2f201266';
		x.lineWidth = 3;
		for (let k = 0; k <= 10; k++) {
			x.beginPath();
			x.moveTo(k * 143, 0);
			x.lineTo(k * 143, 756);
			x.stroke();
		}
		const h = altezza(lightship, 1320);
		cornice(x, lightship, 55, (756 - h) / 2, 1320, h);
		x.lineWidth = 12;
		x.strokeRect(0, 0, 1430, 756);
	});
	yield;

	const CODE = 236;
	const corpo = altezza(uxability, 1420) + 108;
	const stendardo = tavole.nuova(
		1540,
		corpo + CODE,
		(x, l) => disegnaStendardo(x, carta, uxability, dati.voti.map((v) => v[l]), corpo, CODE, stampa),
		indiceDi('uxability'),
	);
	yield;

	const alta = altezza(estensione, 1400) + 130;
	const pagina = tavole.nuova(1500, alta, (x) => {
		crema(x, carta, 1500, alta);
		cornice(x, estensione, 50, 78, 1400, alta - 130);
		x.lineWidth = 9;
		x.strokeRect(0, 0, 1500, alta);
	});
	yield;

	const progetti = {} as Stampe['progetti'];
	for (const id of Object.keys(dati.note) as IdProgetto[]) {
		const immagine = new CanvasTexture(im.copertine[id]);
		immagine.anisotropy = 8;
		progetti[id] = {
			immagine,
			nota: tavole.nuova(1200, 195, (x, l) => cartiglio(x, carta, dati.note[id][l], mano), indiceDi(id)),
		};
		yield;
	}

	return {
		pergamena,
		uomo,
		ritratto,
		nome,
		insegna,
		portali,
		sigilli,
		formati,
		vela,
		stendardo: { mappa: stendardo, proporzione: (corpo + CODE) / 1540 },
		pagina: { mappa: pagina, proporzione: alta / 1500 },
		progetti,
	};
}

/** la tappa, solo per i testi che nelle due lingue sono diversi */
const bilingue = (t: Testo, tappa: string) => (t.it === t.en ? undefined : indiceDi(tappa));

/** l'icona di un file, con il formato scritto sopra */
function cartellino(x: Tela, carta: HTMLImageElement, testo: string, stampa: string) {
	const bordo = spezzata([[8, 8], [196, 8], [272, 84], [272, 336], [8, 336]]);
	x.save();
	x.clip(bordo);
	crema(x, carta, 280, 344);
	x.restore();
	x.strokeStyle = INCHIOSTRO;
	x.lineWidth = 9;
	x.stroke(bordo);
	x.lineWidth = 6;
	x.beginPath();
	x.moveTo(196, 8);
	x.lineTo(196, 84);
	x.lineTo(272, 84);
	for (let k = 0; k < 3; k++) {
		x.moveTo(44, 238 + k * 30);
		x.lineTo(k === 2 ? 160 : 236, 238 + k * 30);
	}
	x.stroke();
	scrivi(x, testo, 140, 186, { font: stampa, px: 92, colore: ROSSO, ripasso: 2, largo: 220 });
}

/** la striscia di carta strappata con la nota scritta a mano */
function cartiglio(x: Tela, carta: HTMLImageElement, testo: string, mano: string) {
	const strappo = (X: number, k: number) =>
		Array.from({ length: 7 }, (_, i) => [X + (i % 2 ? k : 0), 6 + i * 30.5] as const);
	const bordo = spezzata([...strappo(6, 12), ...strappo(1194, -12).reverse()]);
	x.save();
	x.clip(bordo);
	crema(x, carta, 1200, 195);
	x.restore();
	x.strokeStyle = INCHIOSTRO;
	x.lineWidth = 7;
	x.stroke(bordo);
	scrivi(x, testo, 600, 128, { font: mano, px: 118, colore: '#6d2410', ripasso: 5.5, largo: 1100 });
}

/** lo stendardo con una coda per ogni voto; `corpo` è l'altezza sopra le code */
function disegnaStendardo(
	x: Tela,
	carta: HTMLImageElement,
	im: HTMLImageElement,
	voti: readonly string[],
	corpo: number,
	code: number,
	stampa: string,
) {
	const w = 1540;
	const n = voti.length;
	const passo = w / n;
	const orlo: [number, number][] = [[4, 4], [w - 4, 4], [w - 4, corpo]];
	for (let i = n - 1; i >= 0; i--) {
		orlo.push(
			[(i + 1) * passo - 8, corpo + code - 90],
			[(i + 0.5) * passo, corpo + code - 8],
			[i * passo + 8, corpo + code - 90],
			[i * passo + (i ? 0 : 4), corpo + 6],
		);
	}
	const bordo = spezzata(orlo);
	x.save();
	x.clip(bordo);
	crema(x, carta, w, corpo + code);
	x.fillStyle = '#7c2f1722';
	for (let i = 0; i < n; i += 2) x.fillRect(i * passo, corpo, passo, code);
	x.restore();
	x.strokeStyle = INCHIOSTRO;
	x.lineWidth = 8;
	x.stroke(bordo);
	cornice(x, im, 60, 50, 1420, corpo - 108);
	voti.forEach((t, i) =>
		scrivi(x, t, (i + 0.5) * passo, corpo + 98, {
			font: stampa,
			px: 84,
			colore: ROSSO,
			ripasso: 1.5,
			largo: passo - 60,
		}),
	);
}
