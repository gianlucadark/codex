/**
 * L'apertura: la penna scrive il nome, la camera la segue, sale, e il foglio diventa una finestra sul mondo.
 *
 * Il trucco è geometrico, non una dissolvenza. Il foglio mostra il mondo visto da 62 unità dietro la prima
 * tappa. Finché si scrive è un disegno piatto; poi l'occhio del mondo si aggancia a quello di chi guarda
 * ("profondo" da 0 a 1) e il disegno prende profondità vera. Da lì in poi avvicinarsi al foglio e avanzare
 * nel mondo sono lo stesso movimento: si attraversa la carta senza cambiare immagine.
 */
import {
	Euler,
	Matrix4,
	Mesh,
	PerspectiveCamera,
	Quaternion,
	Scene,
	Texture,
	Vector2,
	Vector3,
	Vector4,
	MirroredRepeatWrapping,
	WebGLRenderTarget,
	type Group,
	type WebGLRenderer,
} from 'three';
import { TARGA, targa } from '../disegni';
import { limita, misto, sfuma } from '../numeri';
import { doppia, stampabile } from '../resa/disegno';
import { vedeTutto, type Paesaggio } from '../scena/paesaggio';
import { carta } from './carta';
import { pianoDiLavoro } from './foglio';
import { fronde } from './fronde';
import { Guida } from './guida';
import { inchiostro, type Inchiostro } from './inchiostro';
import { Obiettivo } from './obiettivo';
import { penna } from './penna';
import { Regia, type Gesto, type Inquadratura } from './regia';
import { SOLE_STANZA, type Uniformi } from './stanza';

/** quello che serve del mondo: chi disegna, il paesaggio e il punto della prima tappa */
export interface Dintorni {
	R: WebGLRenderer;
	paesaggio: Paesaggio;
	/** l'immagine di lavoro del mondo, grande come lo schermo */
	misure: WebGLRenderTarget;
	stretto: boolean;
	calmo: boolean;
	campo: number;
	occhio: Vector3;
	verso: Quaternion;
	mano: string;
	rumore: Texture;
	pergamena: Texture;
	tavolo: { lastra: HTMLImageElement; altezze: HTMLImageElement };
}

/** una pagina disegnata: le misure del mondo e il disegno a inchiostro che se ne ricava */
interface Pagina {
	misure: WebGLRenderTarget;
	disegno: WebGLRenderTarget;
}

/** da quanto indietro il foglio guarda la prima tappa, e a che distanza sta la sua finestra */
const ARRETRA = 62;
const DISTANZA = 30;
/** il foglio è alto 9 unità; il disegno è un po' più largo della finestra, così il bordo sfuma fuori */
const MEZZO = 4.5;
const MARGINE = 1.25;
/** risoluzioni del foglio vivo: se un fotogramma arriva tardi si passa alla più piccola, senza aspettare */
const PASSI = { pieno: [1, 0.75, 0.55], ridotto: [1, 0.82, 0.68] } as const;
/** millisecondi che la salita, il momento più pesante, può costare */
const SPESA = 12;
const GRADI = Math.PI / 180;

/** nel mondo la targa sta appesa qui: altezza, z, larghezza, alta (vedi Paesaggio.finale) */
const APPESA = { largo: [80, -150, 176, 35.2], stretto: [92, -150, 96, 48] } as const;
/** quanto tavolo copre la lastra, da che quota è stata ripresa, e dove si posa la penna */
const LASTRA = {
	largo: { campo: [42, (42 * 1506) / 2560], quota: 21.6, verso: [0.07, 0.03, -1] },
	stretto: { campo: [14, (14 * 1216) / 868], quota: 15.5, verso: [0.47, 0.03, -0.88] },
} as const;

export class Apertura {
	readonly guida: Guida;
	private readonly regia: Regia;
	private readonly forma: 'largo' | 'stretto';

	// la stanza
	private readonly u: Uniformi;
	private readonly scena = new Scene();
	private readonly camera = new PerspectiveCamera(30, 1, 0.05, 240);
	private readonly penna: Group;
	private readonly obiettivo: Obiettivo;
	private readonly fibre: WebGLRenderTarget;
	private readonly inchiostro: Inchiostro;
	private readonly fronde = fronde();
	private readonly lastre: Texture[];
	private readonly riposo = { p: new Vector3(), q: new Quaternion() };

	// la finestra sul mondo: h0 = distanza da cui il foglio riempie lo schermo, k = unità del mondo per unità del foglio
	private readonly occhio = vedeTutto(new PerspectiveCamera());
	private readonly h0: number;
	private readonly k: number;
	private readonly avanti: Vector3;
	private readonly destra: Vector3;
	private readonly sopra: Vector3;
	private readonly dietro: Vector3;

	/** il foglio fermo (fitto, disegnato una volta), quello vivo (a misura di schermo) e lo schermo intero */
	private ferma: Pagina | null = null;
	private vive: Pagina[] = [];
	private schermo: Pagina | null = null;
	private asciutta = false;

	private larga = 1;
	private alta = 1;
	private aspetto = 1;
	/** quota di risoluzione mentre la camera sale: la decide scalda() */
	private scala = 1;
	private passo = 0;
	private ritardo = 0;
	private salita = false;
	/** secondi da quando la scena è accesa: muove foglie e grana */
	private orologio = 0;

	constructor(private readonly m: Dintorni) {
		const { stretto, R } = m;
		this.forma = stretto ? 'stretto' : 'largo';
		this.h0 = MEZZO / Math.tan((m.campo * GRADI) / 2);
		this.k = DISTANZA / this.h0;
		const verso = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(m.verso);
		this.avanti = verso(0, 0, -1);
		this.destra = verso(1, 0, 0);
		this.sopra = verso(0, 1, 0);
		this.dietro = m.occhio.clone().addScaledVector(this.avanti, -ARRETRA);

		// dalla targa nel cielo al punto del foglio che la copre
		const appesa = APPESA[this.forma];
		const inverso = m.verso.clone().invert();
		const posa = (u: number, v: number) => {
			const p = new Vector3((u - 0.5) * appesa[2], appesa[0] + (0.5 - v) * appesa[3], appesa[1]);
			p.sub(this.dietro).applyQuaternion(inverso);
			return [(p.x / -p.z) * this.h0, (p.y / p.z) * this.h0] as const;
		};
		this.regia = new Regia(stretto, posa, this.h0, m.campo, this.h0 - ARRETRA / this.k);
		this.guida = new Guida(this.regia, m.calmo);
		this.inchiostro = inchiostro(R, this.scritta(), this.regia.traccia);
		this.fibre = carta(R, stretto ? 1536 : 2048, m.rumore, SOLE_STANZA);
		this.lastre = [m.tavolo.lastra, m.tavolo.altezze].map((i) => {
			const t = new Texture(i);
			t.wrapS = t.wrapT = MirroredRepeatWrapping;
			t.anisotropy = 8;
			t.needsUpdate = true;
			return t;
		});

		const n = (value: unknown = null) => ({ value });
		this.u = {
			uSole: n(SOLE_STANZA.clone()),
			uOcchio: n(new Vector3()),
			uVista: n(new Vector3()),
			uOra: n(0),
			uFuoco: n(new Vector2(3, 0)),
			tRumore: n(m.rumore),
			tFronde: n(this.fronde),
			uPunta: n(new Vector3()),
			uAsse: n(new Vector3(0, 1, 0)),
			uLato: n(new Vector3(1, 0, 0)),
			uFlette: n(new Vector2()),
			uPiumino: n(1),
			tCarta: n(this.fibre.texture),
			tPergamena: n(m.pergamena),
			tDisegno: n(),
			tMisure: n(),
			tForma: n(this.inchiostro.forma.texture),
			tQuando: n(this.inchiostro.quando.texture),
			uPunti: n(new Vector2()),
			uMeta: n(new Vector2()),
			uAspetto: n(1),
			uPiatto: n(0),
			uSchermo: n(0),
			uPasso: n(0),
			uDurata: n(this.regia.traccia.durata),
			uTocca: n(0),
			uMatita: n(0),
			uMondo: n(new Vector3()),
			uCentro: n(this.dietro.clone().addScaledVector(this.avanti, DISTANZA)),
			uDestra: n(this.destra.clone().multiplyScalar(this.k)),
			uSopra: n(this.sopra.clone().multiplyScalar(this.k)),
			uTarga: n(new Vector4(...appesa)),
		};
		const { campo, quota } = LASTRA[this.forma];
		const piani = pianoDiLavoro(this.u, this.lastre[0], this.lastre[1], new Vector2(...campo), quota);
		this.penna = penna(this.u);
		this.scena.add(piani.tavolo, piani.carta, this.penna);
		this.obiettivo = new Obiettivo(R);
		this.misura();
	}

	/** l'ora del mondo dentro il foglio */
	get ora() {
		return this.regia.vita(this.guida.tempo) + this.guida.attesa;
	}

	/** segue la finestra. Dentro il mondo le immagini sono state liberate: si ricreano */
	misura(misure = this.m.misure, scala = this.scala) {
		const { width: w, height: h } = misure;
		const aspetto = innerWidth / innerHeight;
		this.m.misure = misure;
		if (this.ferma && w === this.larga && h === this.alta && aspetto === this.aspetto && scala === this.scala) return;
		this.sgombra();
		Object.assign(this, { larga: w, alta: h, aspetto, scala });

		const pagina = (alta: number): Pagina => {
			const larga = Math.round((alta * aspetto) / 2) * 2;
			return { misure: doppia(larga, alta), disegno: stampabile(larga, alta) };
		};
		const fitta = aspetto > 1 ? 1296 : 1500;
		const viva = Math.min(fitta, h * 1.22 * scala);
		this.ferma = pagina(fitta);
		this.vive = PASSI[scala < 1 ? 'ridotto' : 'pieno'].map((q) => pagina(Math.round(viva * q)));
		const tuffo = Math.min(1, scala + 0.15);
		const [sw, sh] = [Math.round(w * tuffo), Math.round(h * tuffo)];
		this.schermo = { misure: tuffo < 1 ? doppia(sw, sh) : misure, disegno: new WebGLRenderTarget(sw, sh, { depthBuffer: false }) };
		this.obiettivo.misura(w, h, scala < 0.95 ? 0 : 4, tuffo);

		const { stretto } = this.m;
		this.camera.aspect = this.u.uAspetto.value = aspetto;
		const meta = this.u.uMeta.value.set(MEZZO * aspetto * MARGINE, MEZZO * MARGINE);
		const [carta] = this.scena.children.filter((c) => c.renderOrder === 1);
		carta.scale.set(meta.x * 2 + 0.4, 1, meta.y * 2 + 0.4);
		this.regia.sosta.distanza = this.h0 * (stretto ? Math.min(2.02, 13.2 / (9 * aspetto)) : Math.min(2.12, 38 / (9 * aspetto)));

		// la penna a riposo: sul tavolo, accanto al foglio
		const lungo = new Vector3(...LASTRA[this.forma].verso).normalize();
		const sotto = new Vector3(0, -1, 0).addScaledVector(lungo, lungo.y).normalize();
		if (stretto) this.riposo.p.set(1.15, 0.23, 7);
		else this.riposo.p.set(meta.x + 1.35, 0.23, 3.1);
		this.riposo.q.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(lungo, sotto), lungo, sotto));
	}

	/** prima di partire: un fotogramma per ogni momento, così la scheda grafica prepara tutto e poi non inciampa */
	async scalda() {
		const { guida, regia } = this;
		const { R } = this.m;
		// i programmi si preparano senza bloccare la pagina
		R.setRenderTarget(this.obiettivo.ripresa);
		await Promise.all([R.compileAsync(this.scena, this.camera), this.obiettivo.compila()]);

		const { fine, durata } = regia;
		const t = guida.tempo;
		const gl = R.getContext();
		const punto = new Uint8Array(4);
		const scatto = (x: number) => {
			const da = performance.now();
			guida.tempo = x;
			this.disegna({ x: 0, y: 0 });
			gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, punto); // aspetta che abbia finito davvero
			return performance.now() - da;
		};
		for (const x of [t, fine + 1.9, durata, fine + 1]) scatto(x);
		// la salita costa circa in proporzione ai punti disegnati: si sceglie la misura che sta nella spesa
		const ms = Math.min(...[1, 2, 3, 4].map((i) => scatto(fine + 1 + i * 0.01)));
		if (ms > SPESA) this.misura(this.m.misure, Math.max(0.55, Math.sqrt((SPESA - 1.5) / (ms - 1.5))));
		for (this.passo = 2; this.passo > 0; this.passo--) scatto(fine + 1);
		for (const x of [fine + 1, fine + 1.9, t]) scatto(x);
		guida.tempo = t;
	}

	avanza(dt: number) {
		// mentre la camera sale: se in media i fotogrammi arrivano in ritardo, il foglio si disegna più piccolo.
		// La volta dopo si riparte da una misura sola sopra quella trovata, non dalla più grande
		const { guida, regia } = this;
		this.orologio += dt;
		if (guida.tempo > regia.fine) {
			this.ritardo = this.ritardo * 0.7 + Math.max(-1, dt * 1000 - 16.7) * 0.3;
			if (this.ritardo > 1.1 && this.passo < this.vive.length - 1) {
				this.passo++;
				this.ritardo = 0;
			}
		} else if (guida.tempo < regia.fine - 0.5) {
			if (this.salita && this.passo) this.passo--;
			this.ritardo = 0;
		}
		this.salita = guida.tempo > regia.fine - 0.5;
		guida.avanti(dt);
	}

	/** qualcosa nel disegno è cambiato (la lingua): il foglio fermo va ridisegnato */
	rinfresca() {
		this.asciutta = false;
	}

	/** dentro il mondo le immagini del film non servono: si libera la memoria, i programmi restano pronti */
	sgombra() {
		for (const p of [this.ferma, ...this.vive, this.schermo]) {
			if (p && p.misure !== this.m.misure) p.misure.dispose();
			p?.disegno.dispose();
		}
		this.obiettivo.sgombra();
		this.ferma = this.schermo = null;
		this.vive = [];
		this.asciutta = false;
	}

	libera() {
		this.sgombra();
		this.obiettivo.libera();
		this.scena.traverse((o) => {
			if (!(o instanceof Mesh)) return;
			o.geometry.dispose();
			o.material.dispose();
		});
		for (const x of [this.fibre, this.inchiostro.forma, this.inchiostro.quando, this.fronde, ...this.lastre]) x.dispose();
	}

	/** un fotogramma. testa: il mouse, da -1 a 1 */
	disegna(testa: { x: number; y: number }) {
		const { u, regia, guida, h0, orologio: ora } = this;
		const t = guida.tempo;
		const dopo = t > regia.fine;
		const q = regia.solleva(regia.inquadra(t), guida.alto);
		const entra = dopo ? 1 - sfuma(h0 * 0.1, h0 * 0.92, q.distanza) : 0;
		// da qui in giù il foglio copre tutto: basta il mondo, disegnato a misura di schermo
		const schermo = dopo && q.distanza < h0 * 1.04 && q.alzo > 89.9 && q.profondo > 0.997;

		this.posaCamera(q, testa, schermo, dopo);
		const sole = u.uSole.value.copy(SOLE_STANZA).applyAxisAngle(new Vector3(0, 1, 0), -testa.x * 0.2 * (1 - entra));
		sole.y -= testa.y * 0.05;
		sole.normalize();
		if (schermo ? this.disegnaSchermo(q, entra) : this.disegnaFoglio(q)) return;

		this.posaPenna(regia.gesto(t), q);
		u.uOra.value = ora;
		u.uPiumino.value = 1 - sfuma(h0 * 0.62, h0 * 1.15, q.distanza);
		u.uPiatto.value = entra;
		u.uSchermo.value = schermo ? 1 : 0;
		u.uMatita.value = guida.matita;

		const { R } = this.m;
		const pellicola = schermo ? this.obiettivo.semplice : this.obiettivo.ripresa;
		R.setRenderTarget(pellicola);
		R.clear();
		R.render(this.scena, this.camera);
		const raggio = Math.min(58, ((q.apertura * this.alta) / 1080) * 1.1);
		this.obiettivo.sviluppa(pellicola, 1 - sfuma(0, 1, entra), raggio, Math.floor(ora * 24) % 61);
	}

	/** il mouse sposta la testa: da vicino gira attorno alla penna, da lontano scivola sul tavolo */
	private posaCamera(q: Inquadratura, testa: { x: number; y: number }, schermo: boolean, dopo: boolean) {
		const { camera, h0, u } = this;
		const vicino = 1 - sfuma(0.35 * h0, 0.9 * h0, q.distanza);
		const lontano = dopo ? sfuma(h0 * 1.06, h0 * 1.36, q.distanza) : sfuma(0.5 * h0, h0, q.distanza);
		camera.fov = q.campo;
		if (schermo) {
			camera.position.set(0, Math.max(0.02, q.distanza), 0);
			camera.rotation.set(-90 * GRADI, 0, 0, 'YXZ');
		} else {
			// la camera non si sporge mai oltre il tavolo che la lastra copre
			const [tx, tz] = LASTRA[this.forma].campo;
			const mezza = (MEZZO * q.distanza) / h0;
			const { alto } = this.guida;
			const giroX = limita(tx / 2 - mezza * this.aspetto, 0, 1.5 + 1.1 * alto);
			const giroZ = limita(tz / 2 - mezza - Math.abs(q.z), 0, 1.1 + 0.5 * alto);
			camera.rotation.set(-(q.alzo - testa.y * 4.5 * vicino) * GRADI, (q.giro + testa.x * 7 * vicino) * GRADI, q.rollio * GRADI, 'YXZ');
			camera.position.set(0, 0, q.distanza).applyEuler(camera.rotation);
			camera.position.x += q.x + testa.x * giroX * lontano;
			camera.position.z += q.z + testa.y * giroZ * lontano;
		}
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
		u.uOcchio.value.copy(camera.position);
		u.uVista.value.set(0, 0, -1).applyQuaternion(camera.quaternion);
	}

	/** il mondo sul foglio: fermo finché è un disegno, vivo da quando prende profondità */
	private disegnaFoglio(q: Inquadratura): false {
		const { u, k, h0, occhio } = this;
		const { x, y, z } = this.camera.position;
		const p = q.profondo;
		occhio.position
			.copy(this.dietro)
			.addScaledVector(this.destra, p * k * x)
			.addScaledVector(this.sopra, -p * k * z)
			.addScaledVector(this.avanti, p * k * (h0 - y));
		occhio.quaternion.copy(this.m.verso);
		u.uMondo.value.copy(occhio.position);

		const ferma = p <= 0.0005;
		const pagina = ferma ? this.ferma! : this.vive[this.passo];
		if (!ferma || !this.asciutta) {
			const { x: mx, y: my } = u.uMeta.value;
			const n = 0.5 / (DISTANZA - p * k * (h0 - y));
			const [dx, dy] = [-p * k * x, p * k * z];
			this.proietta((dx - k * mx) * n, (dx + k * mx) * n, (dy - k * my) * n, (dy + k * my) * n);
			const f = pagina.misure.height / 1440;
			this.riprendi(pagina.misure, pagina.disegno, { fitto: 9 * f, penna: 1.7 * f, avanza: 0, nomeSbiadito: 1, margine: 1, crudo: 1 });
			this.asciutta = ferma;
		}
		u.tDisegno.value = pagina.disegno.texture;
		u.tMisure.value = pagina.misure.textures[1];
		return false;
	}

	/** dentro il disegno: un tuffo sulla valle, poi si risale all'altezza della tappa. Vero se è già tutto sullo schermo */
	private disegnaSchermo(q: Inquadratura, entra: number): boolean {
		const { u, k, h0, occhio, m } = this;
		const avanza = k * (h0 - q.distanza);
		const e = Math.min(1, avanza / ARRETRA);
		const onda = Math.sin(Math.PI * e) ** 2;
		const giu = Math.sin(2 * Math.PI * e) * Math.sin(Math.PI * e);
		occhio.position.copy(this.dietro).addScaledVector(this.avanti, avanza);
		occhio.position.y -= 16 * onda;
		occhio.position.x += 3.2 * giu;
		occhio.quaternion.copy(m.verso).multiply(new Quaternion().setFromEuler(new Euler(-0.075 * giu, -0.03 * giu, -0.045 * giu)));
		const y = 0.5 * Math.tan((m.campo * GRADI) / 2);
		this.proietta(-y * this.aspetto, y * this.aspetto, -y, y);

		const solo = entra >= 1;
		const { disegno, misure } = this.schermo!;
		const a = solo ? m.misure : misure;
		const f = a.height / 1080;
		const l = sfuma(0, 1, entra);
		const r = {
			fitto: f * (m.stretto ? 0.8 : 1) * misto(8.44, 7.2, l),
			penna: Math.max(0.9, f * misto(1.594, 1.25, l)),
			avanza,
			corsa: 0.35 * Math.sin(Math.PI * e),
		};
		this.riprendi(a, solo ? null : disegno, solo ? r : { ...r, crudo: 1 });
		u.uPunti.value.set(misure.width, misure.height);
		u.tDisegno.value = disegno.texture;
		u.tMisure.value = misure.textures[1];
		return solo;
	}

	private riprendi(
		misure: WebGLRenderTarget,
		a: WebGLRenderTarget | null,
		{ avanza, ...r }: { fitto: number; penna: number; avanza: number; nomeSbiadito?: number; margine?: number; crudo?: number; corsa?: number },
	) {
		const { paesaggio, R } = this.m;
		paesaggio.riprendi(R, this.occhio, misure, a, {
			...r,
			ora: this.ora,
			velo: 430 + Math.max(0, ARRETRA - avanza),
			aspetto: this.aspetto,
		});
	}

	private proietta(sinistra: number, destra: number, sotto: number, sopra: number) {
		const { occhio } = this;
		occhio.updateMatrixWorld();
		occhio.projectionMatrix.makePerspective(sinistra, destra, sopra, sotto, 0.5, 620);
		occhio.projectionMatrixInverse.copy(occhio.projectionMatrix).invert();
	}

	/** inclinata come in una mano destra, la piuma arriva sempre un attimo dopo. Finito il nome si posa sul tavolo */
	private posaPenna(g: Gesto, q: Inquadratura) {
		const { u, guida, riposo } = this;
		const a: Vector3 = u.uAsse.value;
		const x: Vector3 = u.uLato.value;
		const punta: Vector3 = u.uPunta.value.set(g.x, g.y + 0.012, g.z);
		a.set(0.52 - g.posa * 0.1 + g.lx * 1.1, 0.78 + g.posa * 0.06, 0.34 - g.posa * 0.5 + g.lz * 1.1).normalize();
		x.set(0.34, 0, -0.52)
			.addScaledVector(a, -(0.34 * a.x - 0.52 * a.z))
			.normalize()
			.applyAxisAngle(a, 0.16 - g.posa * 1.35);
		const z = new Vector3().crossVectors(x, a);
		const base = new Matrix4().makeBasis(x, a, z);

		const via = Math.max(g.via, guida.posata);
		if (via > 0) {
			// un arco: su dal foglio, giù accanto
			const s = sfuma(0, 1, via);
			const i = 1 - s;
			const su = punta.clone().add(new Vector3(1.1, 2.7, -0.7));
			const giu = riposo.p.clone().add(new Vector3(0.5, 2.3, -1));
			punta
				.multiplyScalar(i ** 3)
				.addScaledVector(su, 3 * i * i * s)
				.addScaledVector(giu, 3 * i * s * s)
				.addScaledVector(riposo.p, s ** 3);
			const giro = new Quaternion().setFromRotationMatrix(base).slerp(riposo.q, sfuma(0.04, 0.96, via));
			base.makeRotationFromQuaternion(giro).extractBasis(x, a, z);
		}
		this.penna.matrix.copy(base).setPosition(punta);
		this.penna.matrixWorldNeedsUpdate = true;
		u.uFlette.value.set(g.lx * x.x + g.lz * x.z, g.lx * z.x + g.lz * z.z).multiplyScalar(2.2);

		// a fuoco sulla punta, poi sul foglio intero
		const fuoco = punta.clone().multiplyScalar(1 - sfuma(0, 0.5, via)).sub(this.camera.position).dot(u.uVista.value);
		u.uFuoco.value.set(fuoco, ((q.apertura * this.alta) / 1080) * (this.m.stretto ? 0.8 : 1));
		const dopo = guida.tempo - this.regia.fine;
		u.uPasso.value = dopo > 0 ? 1 + dopo / this.regia.traccia.durata : g.passo;
		u.uTocca.value = g.tocca * Math.max(0, 1 - guida.posata * 30);
	}

	/** il nome come lo scrive il mondo: stesso testo, stessi spessori */
	private scritta(): HTMLCanvasElement {
		const { stretto, mano } = this.m;
		const [w, h] = TARGA[this.forma];
		const nitida = stretto ? 1 : 2;
		const c = document.createElement('canvas');
		c.width = w * nitida;
		c.height = h * nitida;
		const x = c.getContext('2d')!;
		x.scale(nitida, nitida);
		targa(x, mano, stretto);
		return c;
	}
}
