import { expect, type Page } from '@playwright/test';

/** La pagina espone il mondo alle prove soltanto quando l'indirizzo contiene `?prova`. */
declare global {
	interface Window {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		codex: any;
		viste: string[];
	}
}

/** quanto può metterci il mondo a comparire. Dove i test girano senza scheda grafica disegna il processore, e ci vuole di più */
export const PRONTO = process.env.CI ? 120_000 : 30_000;

/** i file del mondo e dell'apertura. Il compilatore può dividere il codice del mondo in uno o due file */
export const CODICE = /\/_astro\/(pagina|paesaggio)\.[\w-]+\.js$/;
export const FILM = /\/_astro\/apertura\.[\w-]+\.js$/;
/** tutto ciò che chi legge la pagina non deve scaricare. Riempie la lista man mano */
export function pesanti(page: Page) {
	const lista: string[] = [];
	page.on('request', (r) => {
		if (CODICE.test(r.url()) || FILM.test(r.url()) || /\/_astro\/(tavolo|pergamena)/.test(r.url())) lista.push(r.url());
	});
	return lista;
}

export const html = (page: Page) => page.locator('html');
export const vista = (page: Page, quale: 'attesa' | 'apertura' | 'mondo') =>
	expect(html(page)).toHaveAttribute('data-vista', quale, { timeout: PRONTO });
export const scena = (page: Page, quale: string | RegExp) =>
	expect(html(page)).toHaveAttribute('data-scena', quale, { timeout: PRONTO });
/** resta la pagina da leggere: niente mondo, niente coperto, titolo e testi al loro posto */
export async function documento(page: Page) {
	await expect(html(page)).not.toHaveAttribute('data-vista', { timeout: PRONTO });
	await expect(page.locator('main')).not.toHaveAttribute('inert');
	await expect(page.locator('h1')).toBeVisible();
	await expect(page.locator('#contatti')).toBeAttached();
}

/** fermi a una tappa, con il viaggio finito */
export const fermiA = (page: Page, tappa: number) =>
	expect
		.poll(() => page.evaluate(() => {
			const v = window.codex.mondo.viaggio;
			return v.arrivato ? v.tappa : -1;
		}), { timeout: PRONTO })
		.toBe(tappa);

/** gli errori non gestiti della pagina, da confrontare con [] alla fine */
export function errori(page: Page) {
	const lista: string[] = [];
	page.on('pageerror', (e) => lista.push(e.message));
	return lista;
}

/** come chi l'apertura l'ha già vista un altro giorno: si comincia dal tavolo */
export const giaVista = (page: Page) => page.addInitScript(() => localStorage.setItem('codex-apertura', 'vista'));
/** come chi in questa visita è già entrato: si comincia dal mondo */
export const giaEntrato = (page: Page) => page.addInitScript(() => sessionStorage.setItem('codex-entered-v1', '1'));
/** come chi preferisce leggere la pagina */
export const daLeggere = (page: Page) => page.addInitScript(() => localStorage.setItem('codex-vista', 'documento'));
/** ricorda in `viste` tutte le viste attraversate, comprese quelle di un attimo */
export const annotaViste = (page: Page) =>
	page.addInitScript(() => {
		window.viste = [];
		new MutationObserver(() => window.viste.push(document.documentElement?.dataset.vista ?? 'documento')).observe(document, {
			subtree: true,
			attributes: true,
			attributeFilter: ['data-vista'],
		});
	});

/** nel mondo, fermi a una tappa */
export async function alMondo(page: Page, ancora = '', altro = '') {
	await giaEntrato(page);
	await page.goto(`/?prova${altro}${ancora && `#${ancora}`}`);
	await vista(page, 'mondo');
}
/** sul tavolo, con il foglio ancora da scrivere */
export async function alTavolo(page: Page, altro = '') {
	await giaVista(page);
	await page.goto(`/?prova${altro}`);
	await scena(page, 'da-scrivere');
}

export const tempo = (page: Page) => page.evaluate(() => window.codex.mondo.guida?.tempo ?? -1);

/** un gesto di rotella da mouse: un colpo solo */
export async function colpo(page: Page, verso = 1) {
	await page.mouse.move(200, 200);
	await page.mouse.wheel(0, 100 * verso);
}
