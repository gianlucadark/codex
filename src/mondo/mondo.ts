/**
 * Il mondo disegnato, tutto insieme: tiene la tela, il viaggio e il tempo. Non sa niente della pagina:
 * chi lo usa gli dice dove andare e ascolta `alFotogramma`.
 */
import { PerspectiveCamera, Raycaster, Vector2, type Ray, type Texture, type WebGLRenderTarget } from 'three';
import { caratteri, type Caratteri } from './caratteri';
import { stampe, type Immagini } from './disegni';
import { Tavole } from './lingua';
import type { Apertura } from './apertura/apertura';
import type { Guida } from './apertura/guida';
import { insegue, misto, sfuma } from './numeri';
import { CAMPO, dallaGiuntura, Percorso } from './percorso';
import { doppia, stampabile } from './resa/disegno';
import { finestraStretta, Palco } from './resa/palco';
import { rumore } from './resa/rumore';
import { FOGLI_AL_SECONDO, Paesaggio, vedeTutto } from './scena/paesaggio';
import { QUANTE, type IdProgetto } from './tappe';
import type { DatiMondo, IndirizziImmagini, Lingua } from './tipi';
import { Viaggio } from './viaggio';

export interface Opzioni {
	lingua: Lingua;
	/** chi ha chiesto meno movimento */
	calmo: boolean;
	/** si comincia dall'apertura: il suo codice e le sue immagini si scaricano insieme al resto */
	apertura: boolean;
}

/** ferma, la scena vive lo stesso ma si ridisegna di rado: meno calore e meno batteria */
const AL_SECONDO_DA_FERMI = 20;
/** oltre questa distanza un'immagine non si può cliccare */
const A_PORTATA = 75;
/** la pagina gigante si vede solo dalle ultime tappe */
const PAGINA_VISTA = QUANTE - 1.8;
/** il disegno sulla pagina è un po' più largo della finestra: il bordo sfuma fuori */
const PAGINA_CAMPO = 1.25;

/** tutto ciò che dipende dalla forma della finestra */
interface Allestimento {
	stretto: boolean;
	paesaggio: Paesaggio;
	percorso: Percorso;
	tavole: Tavole;
	camera: PerspectiveCamera;
	pergamena: Texture;
}

export class Mondo {
	readonly viaggio: Viaggio;
	/** dopo ogni fotogramma: è il momento di aggiornare la pagina */
	alFotogramma: () => void = () => {};
	/** la scheda grafica si è arresa */
	alGuasto: () => void = () => {};
	/** l'immagine sotto il mouse (indice della tappa), -1 se nessuna */
	sotto = -1;

	private readonly palco: Palco;
	private readonly rumore: Texture = rumore();
	private pagina: { misure: WebGLRenderTarget; foglio: WebGLRenderTarget } | null = null;
	private a!: Allestimento;

	/** l'apertura con la penna: sta in un file a parte, e si monta solo se serve */
	private film: Apertura | null = null;
	private nelFilm = false;
	private sfogliato = false;
	/** l'apertura si sta rifacendo: per un attimo non si disegna */
	private inCantiere = false;

	private ora = 0;
	private ultimo = 0;
	private disegnato = 0;
	private giro = 0;
	private pari = false;
	private tremolio = '';
	private readonly mouse = new Vector2();
	private readonly testa = { x: 0, y: 0 };
	private readonly raggio = new Raycaster();
	private readonly mirino = new Raycaster();

	private constructor(
		tela: HTMLCanvasElement,
		private readonly dati: DatiMondo,
		private readonly opzioni: Opzioni,
		readonly immagini: Immagini,
		readonly font: Caratteri,
	) {
		this.viaggio = new Viaggio(QUANTE, opzioni.calmo);
		this.palco = new Palco(tela);
		this.raggio.layers.enableAll();
		this.raggio.far = A_PORTATA;
		tela.addEventListener('webglcontextlost', this.guasto);
	}

	static async crea(tela: HTMLCanvasElement, dati: DatiMondo, opzioni: Opzioni): Promise<Mondo> {
		const indirizzi = dati.immagini[finestraStretta() ? 'stretto' : 'largo'];
		if (opzioni.apertura) scarica(indirizzi).catch(() => {}); // intanto; chi ne ha bisogno se ne accorge
		const [font, immagini] = await Promise.all([caratteri(), carica(indirizzi)]);
		const m = new Mondo(tela, dati, opzioni, immagini, font);
		m.palco.impagina();
		m.a = await m.allestisci(finestraStretta());
		m.adatta();
		// se manca solo l'apertura, si comincia dal mondo
		if (opzioni.apertura) await m.montaFilm().catch((errore) => console.error('[codex] l’apertura non si apre:', errore));
		return m;
	}

	get stretto() {
		return this.a.stretto;
	}
	/** la tappa dove si disegna. Se la finestra cambia forma si rifà: va chiesta ogni volta */
	get officina() {
		return this.a.paesaggio.officina;
	}
	/** chi manda avanti l'apertura; `null` quando si è nel mondo */
	get guida(): Guida | null {
		return this.nelFilm ? this.film!.guida : null;
	}
	/** velocità, da 0 (fermi) a 1 (in corsa) */
	get corsa() {
		return sfuma(0.35, 2.2, this.viaggio.velocita);
	}

	avvia() {
		if (this.giro) return;
		this.ultimo = performance.now();
		const passo = (ms: number) => {
			this.giro = requestAnimationFrame(passo);
			const dt = ms - this.ultimo;
			this.ultimo = ms;
			this.fotogramma(dt);
		};
		this.giro = requestAnimationFrame(passo);
	}
	ferma() {
		cancelAnimationFrame(this.giro);
		this.giro = 0;
	}

	/** in scena l'apertura: la prima volta va da sola, poi aspetta sul tavolo */
	apri(tavolo: boolean) {
		if (!this.film) return;
		if (tavolo) this.film.guida.tavolo();
		this.nelFilm = true;
	}
	/** dalla prima tappa di nuovo al tavolo, senza stacchi */
	async riavvolgi() {
		await this.montaFilm();
		this.film!.misura(this.palco.misure);
		this.film!.guida.torna(this.ora);
		this.nelFilm = true;
	}
	/** comincia a scaricare l'apertura, se non c'è già */
	prepara() {
		if (!this.film) scarica(this.indirizzi).catch(() => {});
	}
	/** nel mondo, alla prima tappa: ciò che si muoveva dentro il foglio continua da dov'era */
	entra() {
		if (!this.nelFilm) return;
		this.nelFilm = false;
		this.ora = this.film!.ora;
		this.film!.sgombra();
		this.viaggio.posizione = this.viaggio.meta = 0;
		this.adatta();
	}

	/** mouse o dito, in punti della finestra */
	indica(x: number, y: number) {
		this.mouse.set((x / this.palco.larga) * 2 - 1, 1 - (y / this.palco.alta) * 2);
	}

	/** dall'occhio verso un punto della finestra */
	mira(x: number, y: number): Ray {
		const { larga, alta } = this.palco;
		this.mirino.setFromCamera(new Vector2((x / larga) * 2 - 1, 1 - (y / alta) * 2), this.a.camera);
		return this.mirino.ray;
	}

	/** la tappa dell'immagine in un punto della finestra, -1 se non c'è niente da aprire */
	cosaCe(x: number, y: number): number {
		this.indica(x, y);
		this.guarda();
		return this.sotto;
	}

	cambiaLingua(lingua: Lingua) {
		this.opzioni.lingua = lingua;
		this.a.tavole.cambia(lingua);
		this.officina.parla = lingua;
	}

	/** la finestra ha cambiato misura. Se è cambiata anche la forma, il mondo si rimonta nello stesso punto */
	async impagina() {
		this.palco.impagina();
		const stretto = finestraStretta();
		if (stretto !== this.a.stretto) {
			const nuovo = await this.allestisci(stretto);
			if (finestraStretta() !== stretto) return this.libera(nuovo);
			nuovo.paesaggio.officina.riprendi(this.officina);
			this.libera(this.a);
			this.a = nuovo;
			await this.rimontaFilm();
		}
		this.adatta();
		if (this.nelFilm) this.film!.misura(this.palco.misure);
	}

	distruggi() {
		this.ferma();
		this.palco.tela.removeEventListener('webglcontextlost', this.guasto);
		this.film?.libera();
		this.libera(this.a);
		this.liberaPagina();
		this.rumore.dispose();
		this.palco.libera();
	}

	/** disegna un istante preciso: serve alle prove */
	ritrai(posizione: number, ora: number) {
		this.viaggio.posizione = this.viaggio.meta = posizione;
		this.testa.x = this.testa.y = 0;
		this.ora = ora;
		this.tremolio = '';
		this.pari = false;
		this.disegna(0);
		this.alFotogramma();
	}

	// ── un fotogramma ─────────────────────────────────────────────────────────

	private fotogramma(ms: number) {
		if (this.inCantiere) return;
		const dt = Math.min(0.05, ms / 1000);
		const { viaggio, testa, mouse } = this;
		testa.x = insegue(testa.x, mouse.x, 3, dt);
		testa.y = insegue(testa.y, -mouse.y, 3, dt);
		if (this.nelFilm) return this.proietta(dt);

		if (this.palco.osserva(ms)) this.palco.impagina(), this.adatta();
		this.ora += dt;
		viaggio.avanza(dt);
		const cambiata = this.a.tavole.passo(viaggio.tappa);

		const mosso =
			viaggio.velocita > 0.002 ||
			this.officina.viva ||
			Math.abs(testa.x - mouse.x) + Math.abs(testa.y + mouse.y) > 0.01 ||
			cambiata;
		if (mosso || this.ora - this.disegnato > 1 / AL_SECONDO_DA_FERMI - 0.004) {
			this.disegnato = this.ora;
			this.disegna(this.corsa);
			this.guarda();
		}
		this.alFotogramma();
	}

	/** un fotogramma dell'apertura */
	private proietta(dt: number) {
		const film = this.film!;
		// il foglio fermo si ridisegna una volta sola, quando tutte le tavole parlano la lingua nuova
		const cambia = this.a.tavole.passo(0);
		if (this.sfogliato && !cambia) film.rinfresca();
		this.sfogliato = cambia;
		film.avanza(dt);
		this.palco.R.info.reset();
		if (film.guida.finito) {
			this.entra();
			this.disegna(0);
		} else film.disegna(this.testa);
		this.alFotogramma();
	}

	private disegna(corsa: number) {
		const { palco, viaggio, ora } = this;
		const { paesaggio, percorso, camera, stretto } = this.a;
		const s = viaggio.nelGiro;
		const pagina = s > PAGINA_VISTA;
		const rifatta = pagina && this.disegnaPagina(s);

		percorso.posa(camera, s, this.testa);
		paesaggio.officina.guarda(camera, s, ora);
		const lontano = dallaGiuntura(s);
		const h = palco.misure.height / 1080;
		// le ombre si rifanno un fotogramma sì e uno no: a sessanta al secondo non si nota
		this.pari = !this.pari;
		palco.R.info.reset();
		paesaggio.riprendi(palco.R, camera, palco.misure, null, {
			ora,
			fitto: 7.2 * h * (stretto ? 0.8 : 1),
			penna: Math.max(0.9, h * 1.25),
			velo: 430 - 150 * sfuma(0.05, 0.6, lontano),
			aspetto: palco.aspetto,
			nomeSbiadito: sfuma(0.3, 0.62, Math.min(s, QUANTE - s)),
			uomoSbiadito: 1 - sfuma(QUANTE - 1.85, QUANTE - 1.55, s),
			pagina,
			corsa: corsa * sfuma(0.03, 0.3, lontano),
			ombre: this.pari || rifatta || corsa > 0.5,
		});
	}

	/** nella pagina gigante c'è la prima tappa, disegnata dal vero: arrivandoci si ricomincia il giro */
	private disegnaPagina(s: number): boolean {
		const { palco, ora } = this;
		const { paesaggio, percorso, camera, stretto } = this.a;
		const foglia = `${Math.floor(ora * (s > QUANTE - 0.8 ? FOGLI_AL_SECONDO : 2))}`;
		if (foglia === this.tremolio) return false;
		this.tremolio = foglia;

		const h = Math.min(1440, Math.round(palco.misure.height * PAGINA_CAMPO));
		const w = Math.round((h * palco.aspetto) / 2) * 2;
		if (this.pagina?.foglio.width !== w || this.pagina.foglio.height !== h) {
			this.liberaPagina();
			this.pagina = { misure: doppia(w, h), foglio: stampabile(w, h) };
			paesaggio.pagina = this.pagina.foglio.texture;
		}
		const { misure, foglio } = this.pagina;

		percorso.posa(camera, 0, { x: 0, y: 0 });
		const campo = camera.fov;
		camera.fov = (Math.atan(Math.tan((campo * Math.PI) / 360) * PAGINA_CAMPO) * 360) / Math.PI;
		camera.updateProjectionMatrix();
		// avvicinandosi, il tratto prende la misura esatta che avrà di là: la giuntura non si vede
		const k = sfuma(QUANTE - 0.7, QUANTE - 0.05, s);
		const f = h / 1440;
		paesaggio.riprendi(palco.R, camera, misure, foglio, {
			ora,
			fitto: misto(9, 7.68 * (stretto ? 0.8 : 1), k) * f,
			penna: misto(1.7, 1.333, k) * f,
			velo: 430,
			aspetto: palco.aspetto,
			margine: 1,
			crudo: 1,
		});
		camera.fov = campo;
		camera.updateProjectionMatrix();
		return true;
	}

	/** cosa c'è sotto il mouse */
	private guarda() {
		const { raggio, viaggio } = this;
		const { paesaggio, camera } = this.a;
		raggio.setFromCamera(this.mouse, camera);
		const colpito = viaggio.velocita < 1 ? raggio.intersectObjects([...paesaggio.bersagli.keys()], false)[0] : undefined;
		this.sotto = colpito ? paesaggio.bersagli.get(colpito.object as never)! : -1;
		paesaggio.punta(this.sotto, colpito?.uv, this.ora);
	}

	// ── montaggio ─────────────────────────────────────────────────────────────

	private get indirizzi() {
		return this.dati.immagini[this.a.stretto ? 'stretto' : 'largo'];
	}

	private async montaFilm() {
		this.film ??= await this.creaFilm();
	}

	private async creaFilm(): Promise<Apertura> {
		const { Apertura, tavolo } = await scarica(this.indirizzi);
		const { palco, a, opzioni } = this;
		const film = new Apertura({
			R: palco.R,
			paesaggio: a.paesaggio,
			misure: palco.misure,
			stretto: a.stretto,
			calmo: opzioni.calmo,
			campo: a.camera.fov,
			occhio: a.paesaggio.luoghi[0].occhio,
			verso: a.percorso.primoSguardo,
			mano: this.font.mano,
			rumore: this.rumore,
			pergamena: a.pergamena,
			tavolo,
		});
		await film.scalda();
		this.disegnato = 0; // le prove hanno sporcato lo schermo
		return film;
	}

	/** il mondo si è rimontato: l'apertura, se c'era, si rifà e riprende da dov'era */
	private async rimontaFilm() {
		const { film } = this;
		if (!film) return;
		film.libera();
		this.film = null;
		if (!this.nelFilm) return;
		this.film = film; // chi comanda, comanda ancora
		this.inCantiere = true;
		const nuovo = await this.creaFilm();
		nuovo.guida.riprendi(film.guida);
		this.film = nuovo;
		this.inCantiere = false;
	}

	private async allestisci(stretto: boolean): Promise<Allestimento> {
		const { palco, opzioni, dati, immagini, font } = this;
		const tavole = new Tavole(opzioni.lingua, stretto ? 0.6 : 1);
		const disegnate = await conRespiro(stampe(dati, immagini, font, tavole, stretto));
		const paesaggio = new Paesaggio(this.rumore, disegnate, stretto, palco.ombra);
		await conRespiro(paesaggio.monta());
		const camera = vedeTutto(new PerspectiveCamera(stretto ? CAMPO.stretto : CAMPO.largo, 1, 0.5, 470));

		// si prepara tutto prima di mostrarlo: programmi e immagini, senza bloccare la pagina
		palco.R.setRenderTarget(palco.misure);
		await palco.R.compileAsync(paesaggio.scena, camera);
		for (const t of tavole.tutte) {
			palco.R.initTexture(t);
			await respiro();
		}
		const { officina } = paesaggio;
		officina.calmo = opzioni.calmo;
		officina.prepara(palco.R, font.mano, font.stampa, opzioni.lingua);
		for (const t of officina.immagini) {
			await respiro();
			palco.R.initTexture(t);
		}
		// se intanto la lingua è cambiata, le tavole si rimettono in pari da sole
		tavole.cambia(opzioni.lingua);
		officina.parla = opzioni.lingua;
		const percorso = new Percorso(paesaggio.luoghi, stretto);
		return { stretto, paesaggio, percorso, tavole, camera, pergamena: disegnate.pergamena };
	}

	private adatta() {
		const { palco } = this;
		const { camera, paesaggio } = this.a;
		camera.aspect = palco.aspetto;
		camera.updateProjectionMatrix();
		paesaggio.impagina(palco.aspetto);
		paesaggio.latoOmbra(palco.ombra);
		if (this.pagina) paesaggio.pagina = this.pagina.foglio.texture;
		this.tremolio = '';
		this.pari = false;
		this.disegnato = 0;
	}

	private libera(a: Allestimento) {
		a.paesaggio.libera();
		a.tavole.libera();
	}
	private liberaPagina() {
		this.pagina?.misure.dispose();
		this.pagina?.foglio.dispose();
		this.pagina = null;
	}

	private guasto = (e: Event) => {
		e.preventDefault();
		this.ferma();
		this.alGuasto();
	};
}

/** il codice dell'apertura e il tavolo. Una volta sola per ogni forma della finestra */
const scaricate = new Map<string, ReturnType<typeof scaricaFilm>>();
async function scaricaFilm({ tavolo }: IndirizziImmagini) {
	const [{ Apertura }, lastra, altezze] = await Promise.all([
		import('./apertura/apertura'),
		immagine(tavolo.lastra),
		immagine(tavolo.altezze),
	]);
	return { Apertura, tavolo: { lastra, altezze } };
}
function scarica(i: IndirizziImmagini) {
	let s = scaricate.get(i.tavolo.lastra);
	if (!s) {
		s = scaricaFilm(i);
		scaricate.set(i.tavolo.lastra, s);
		s.catch(() => scaricate.delete(i.tavolo.lastra)); // la prossima volta si riprova
	}
	return s;
}

async function carica({ pergamena, ritratto, uomo, copertine }: IndirizziImmagini): Promise<Immagini> {
	const nomi = Object.keys(copertine) as IdProgetto[];
	const [carta, viso, figura, ...foto] = await Promise.all(
		[pergamena, ritratto, uomo, ...nomi.map((id) => copertine[id])].map(immagine),
	);
	return {
		pergamena: carta,
		ritratto: viso,
		uomo: figura,
		copertine: Object.fromEntries(nomi.map((id, i) => [id, foto[i]])) as Immagini['copertine'],
	};
}

export async function immagine(indirizzo: string): Promise<HTMLImageElement> {
	const i = new Image();
	i.src = indirizzo;
	await i.decode();
	return i;
}

const respiro = () => new Promise<void>((ok) => setTimeout(ok));

/** esegue un lavoro lungo a pezzi, ridando la mano alla pagina ogni pochi millisecondi */
async function conRespiro<T>(lavoro: Generator<void, T>): Promise<T> {
	let da = performance.now();
	for (;;) {
		const { done, value } = lavoro.next();
		if (done) return value;
		if (performance.now() - da < 8) continue;
		await respiro();
		da = performance.now();
	}
}
