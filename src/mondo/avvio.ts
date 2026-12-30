/**
 * Decide se mostrare il mondo o la pagina da leggere. Sta nella pagina, quindi è piccolo: tutto il
 * resto si scarica dopo il foglio col nome, e se qualcosa va storto resta la pagina com'è.
 */
import { fuocoSulTitolo } from './fuoco';
import type { Pagina } from './pagina';
import { TAPPE, tappaDaAncora } from './tappe';

const html = document.documentElement;
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** se il mondo tarda più di così si mostra la pagina, e nel mondo ci si va con un pulsante */
const PAZIENZA = 8000;

/** le scelte ricordate; senza permesso di salvarle si va avanti lo stesso */
const memoria = {
	leggi(dove: () => Storage, chiave: string) {
		try {
			return dove().getItem(chiave);
		} catch {
			return null;
		}
	},
	scrivi(dove: () => Storage, chiave: string, valore: string | null) {
		try {
			if (valore === null) dove().removeItem(chiave);
			else dove().setItem(chiave, valore);
		} catch {}
	},
};
const sempre = () => localStorage;
const oggi = () => sessionStorage;

export function avvia() {
	const attraversa = document.querySelector<HTMLButtonElement>('[data-attraversa]')!;
	const documento = document.querySelector<HTMLButtonElement>('[data-documento]')!;
	const inAttesa = () => html.dataset.vista === 'attesa';
	// le prove automatiche raggiungono il mondo da `window.codex`, e lo aspettano quanto serve
	const prova = new URLSearchParams(location.search).has('prova');
	html.dataset.avviato = '';

	/** resta la pagina. `perSempre`: su questo dispositivo il mondo non si può disegnare */
	const pagina = (perSempre = false) => {
		if (inAttesa()) delete html.dataset.vista;
		attraversa.hidden = perSempre;
	};
	if (!disegnabile()) return pagina(true);

	const inizio = daDove();
	let mondo: Promise<Pagina> | null = null;
	const prepara = (apertura = false) =>
		(mondo ??= import('./pagina').then(async ({ Pagina }) => {
			const p = await Pagina.prepara(calmo, apertura);
			p.alGuasto = () => {
				pagina(true);
				fuocoSulTitolo();
			};
			p.allArrivo = () => {
				memoria.scrivi(oggi, 'codex-entered-v1', '1');
				memoria.scrivi(sempre, 'codex-apertura', 'vista');
			};
			if (prova) Object.assign(window, { codex: p });
			return p;
		}));
	const guasto = (errore: unknown) => {
		console.error('[codex] il mondo non si apre:', errore);
		pagina(true);
	};
	const entra = (p: Pagina, dove: Inizio) => {
		memoria.scrivi(sempre, 'codex-vista', null);
		attraversa.hidden = true;
		if (typeof dove === 'string') return p.apri(dove === 'tavolo');
		memoria.scrivi(oggi, 'codex-entered-v1', '1');
		p.entra(dove);
	};

	attraversa.addEventListener('click', async () => {
		attraversa.setAttribute('aria-busy', 'true');
		await prepara().then((p) => entra(p, tappaInVista()), guasto);
		attraversa.removeAttribute('aria-busy');
	});
	documento.addEventListener('click', async () => {
		memoria.scrivi(sempre, 'codex-vista', 'documento');
		(await prepara()).esci();
		attraversa.hidden = false;
	});
	const salta = () => {
		if (!inAttesa()) return;
		memoria.scrivi(oggi, 'codex-entered-v1', '1');
		pagina();
		fuocoSulTitolo();
	};
	document.querySelector('[data-salta]')!.addEventListener('click', salta);
	addEventListener('keydown', (e) => e.key === 'Escape' && salta());

	if (!inAttesa()) return pagina();
	if (chiesto() !== '1' && !prova) setTimeout(() => inAttesa() && pagina(), PAZIENZA);
	prepara(typeof inizio === 'string').then((p) => inAttesa() && entra(p, inizio), guasto);
}

/** il numero di una tappa, o l'apertura: da sola la prima volta, ferma sul tavolo dopo */
type Inizio = number | 'film' | 'tavolo';

const chiesto = () => new URLSearchParams(location.search).get('intro');

/** un link a una sezione salta sempre l'apertura; nella stessa visita non si ripete, se non la si chiede */
function daDove(): Inizio {
	const apertura = memoria.leggi(sempre, 'codex-apertura') ? 'tavolo' : 'film';
	if (chiesto() === '1') return apertura;
	const tappa = tappaDaAncora(location.hash);
	if (tappa >= 0) return tappa;
	return chiesto() === '0' || memoria.leggi(oggi, 'codex-entered-v1') ? 0 : apertura;
}

function disegnabile() {
	try {
		const gl = document.createElement('canvas').getContext('webgl2');
		gl?.getExtension('WEBGL_lose_context')?.loseContext();
		return !!gl;
	} catch {
		return false;
	}
}

/** la tappa della sezione che si sta leggendo */
function tappaInVista(): number {
	let qui = 0;
	TAPPE.forEach((t, i) => {
		if (t.progetto && TAPPE[qui].progetto) return;
		const sezione = document.getElementById(t.progetto ? 'progetti' : t.ancora);
		if (sezione?.getClientRects().length && sezione.getBoundingClientRect().top < innerHeight * 0.4) qui = i;
	});
	return qui;
}
