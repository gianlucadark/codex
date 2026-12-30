/** La pergamena tesa nel telaio: la sagoma tirata dalle corde e ciò che c'è già disegnato. */
import {
	Matrix4,
	OrthographicCamera,
	Scene,
	WebGLRenderTarget,
	type CanvasTexture,
	type Texture,
	type WebGLRenderer,
} from 'three';
import { GIRO } from '../numeri';
import { Disegno, doppia, sgombra } from '../resa/disegno';
import type { Materiali } from '../resa/materiali';
import { Cantiere } from '../scena/cantiere';
import { corpo } from './macchina';
import type { Misure } from './misure';

/** dove le corde tirano la pelle, sul bordo del rettangolo w × h */
export function ancoraggi(w: number, h: number): [x: number, y: number, dx: number, dy: number][] {
	const nx = Math.round(w / 5);
	const ny = Math.round(h / 5);
	const punti: [number, number, number, number][] = [];
	const angolo = (a: number, b: number) => punti.push([a * (w / 2 - 0.5), b * (h / 2 - 0.5), a, b]);
	angolo(-1, 1);
	for (let i = 0; i < nx; i++) punti.push([-w / 2 + ((i + 0.5) * w) / nx, h / 2, 0, 1]);
	angolo(1, 1);
	for (let i = 0; i < ny; i++) punti.push([w / 2, h / 2 - ((i + 0.5) * h) / ny, 1, 0]);
	angolo(1, -1);
	for (let i = 0; i < nx; i++) punti.push([w / 2 - ((i + 0.5) * w) / nx, -h / 2, 0, -1]);
	angolo(-1, -1);
	for (let i = 0; i < ny; i++) punti.push([-w / 2, -h / 2 + ((i + 0.5) * h) / ny, -1, 0]);
	return punti;
}

/** punti per unità del foglio fermo */
const DENSITA = 40;
/** quanto la tela sporge oltre w × h: è lo spazio delle punte tirate dalle corde */
export const SPORGE = 1;

/** il corpo della macchina visto dall'alto, disegnato con la stessa penna del mondo: combacia con quello vero */
function pianta(c: HTMLCanvasElement, R: WebGLRenderer, m: Materiali, pergamena: Texture, rumore: Texture, W: number, H: number) {
	const [w, h] = [Math.round(W * DENSITA), Math.round(H * DENSITA)];
	const scena = new Scene();
	corpo(new Cantiere(scena, m));
	const camera = new OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 60);
	camera.position.set(0, 30, 0);
	camera.up.set(0, 0, -1);
	camera.lookAt(0, 0, 0);
	const misure = doppia(w, h);
	const foglio = new WebGLRenderTarget(w, h, { depthBuffer: false });
	const { uLuce, uFitto, uVelo } = m.comuni;
	const prima = [uLuce.value, uFitto.value, uVelo.value];
	uLuce.value = new Matrix4().makeTranslation(9, 9, 9); // fuori dalla mappa: qui non arrivano ombre del mondo
	uFitto.value = 8.5;
	uVelo.value = 430;
	const disegno = new Disegno(pergamena, rumore, uVelo);
	sgombra(R, misure);
	R.render(scena, camera);
	disegno.stampa(R, misure, foglio, { penna: 1.7, tremito: 0.37, aspetto: w / h, crudo: 1 });
	[uLuce.value, uFitto.value, uVelo.value] = prima;

	const punti = new Uint8Array(w * h * 4);
	R.readRenderTargetPixels(foglio, 0, 0, w, h, punti);
	R.setRenderTarget(null);
	[c.width, c.height] = [w, h];
	const x = c.getContext('2d')!;
	const im = x.createImageData(w, h);
	for (let r = 0; r < h; r++) im.data.set(punti.subarray((h - 1 - r) * w * 4, (h - r) * w * 4), r * w * 4);
	x.putImageData(im, 0, 0);
	scena.traverse((o) => 'geometry' in o && (o.geometry as { dispose(): void }).dispose());
	for (const y of [misure, foglio, disegno]) 'dispose' in y ? y.dispose() : y.libera();
}

/** ridisegna il foglio fermo: pelle, linee di costruzione, corpo della macchina, numero della carta */
export function prepara(
	tela: CanvasTexture,
	telaCorpo: CanvasTexture,
	{ w, h }: Misure,
	R: WebGLRenderer,
	m: Materiali,
	pergamena: Texture,
	rumore: Texture,
	mano: string,
) {
	const [W, H] = [w + SPORGE * 2, h + SPORGE * 2];
	const c = tela.image as HTMLCanvasElement;
	[c.width, c.height] = [Math.round(W * DENSITA), Math.round(H * DENSITA)];
	const x = c.getContext('2d')!;
	x.scale(DENSITA, DENSITA);
	x.translate(W / 2, H / 2);
	x.scale(1, -1);

	// la sagoma: fra una corda e l'altra la pelle rientra
	const punti = ancoraggi(w, h);
	const sagoma = new Path2D();
	const punta = ([a, b, dx, dy]: (typeof punti)[number]) => [a + dx * SPORGE * 0.75, b + dy * SPORGE * 0.75] as const;
	sagoma.moveTo(...punta(punti[0]));
	punti.forEach((da, i) => {
		const a = punti[(i + 1) % punti.length];
		const [[px, py], [qx, qy]] = [punta(da), punta(a)];
		// verso il centro, di lato ai punti tirati
		const [mx, my] = [(px + qx) / 2, (py + qy) / 2];
		const orizzontale = Math.abs(px - qx) > Math.abs(py - qy);
		sagoma.quadraticCurveTo(mx - (orizzontale ? 0 : Math.sign(mx) * 1.15), my - (orizzontale ? Math.sign(my) * 1.15 : 0), qx, qy);
	});
	sagoma.closePath();
	x.save();
	x.clip(sagoma);
	x.fillStyle = '#fdf6e4';
	x.fillRect(-W / 2, -H / 2, W, H);
	// più scura ai bordi, dove la pelle è più spessa
	x.lineJoin = 'round';
	for (const [largo, alfa] of [[3.4, 0.05], [2.2, 0.06], [1.1, 0.09], [0.45, 0.16]]) {
		x.strokeStyle = `rgba(150,104,56,${alfa})`;
		x.lineWidth = largo;
		x.stroke(sagoma);
	}

	// le linee di costruzione, appena accennate
	const linea = (alfa: number, spessa: number) => {
		x.strokeStyle = `rgba(76,40,22,${alfa})`;
		x.lineWidth = spessa;
	};
	const cerchio = (X: number, Y: number, r: number, da = 0, a = GIRO) => {
		x.beginPath();
		x.arc(X, Y, r, da, a);
		x.stroke();
	};
	const segmento = (a: number, b: number, p: number, q: number) => {
		x.beginPath();
		x.moveTo(a, b);
		x.lineTo(p, q);
		x.stroke();
	};
	const largo = w / 2 - 1.6;
	linea(0.2, 0.045);
	segmento(0, h / 2 - 0.8, 0, -h / 2 + 0.8);
	segmento(-largo, 2.2, largo, 2.2);
	for (const s of [-1, 1]) {
		for (const r of [4, 8, 12]) if (r < largo) cerchio(s * 0.85, 2.2, r, s > 0 ? -1.15 : Math.PI - 0.75, s > 0 ? 0.75 : Math.PI + 1.15);
		for (const a of [0.5, 0.12, -0.3, -0.75]) segmento(s * 0.85, 2.2, s * (0.85 + Math.cos(a) * (largo - 1.4)), 2.2 + Math.sin(a) * (largo - 1.4) * 0.8);
	}
	linea(0.4, 0.05);
	for (let i = -Math.floor(largo); i <= largo; i++) segmento(i, 2.2 - (i % 4 ? 0.16 : 0.34), i, 2.2 + (i % 4 ? 0.16 : 0.34));
	for (const s of [-1, 1]) {
		linea(0.85, 0.075);
		cerchio(s * 1.25, 2.6, 0.34);
		cerchio(s * 1.25, 2.6, 0.08);
	}
	x.restore();

	pianta(telaCorpo.image as HTMLCanvasElement, R, m, pergamena, rumore, W, H);

	// il numero della carta, in alto a destra come nei codici
	x.save();
	x.translate(w / 2 - 1.5, h / 2 - 2.6);
	x.scale(1 / DENSITA, -1 / DENSITA);
	x.fillStyle = x.strokeStyle = '#7c2f17';
	x.font = `${1.9 * DENSITA}px ${mano}`;
	x.textAlign = 'right';
	x.lineWidth = 1.6;
	x.fillText('1120', 0, 0);
	x.strokeText('1120', 0, 0);
	x.restore();
	for (const t of [tela, telaCorpo]) {
		t.dispose(); // le misure sono cambiate: la scheda grafica deve rifarsi l'immagine
		t.needsUpdate = true;
	}
}
