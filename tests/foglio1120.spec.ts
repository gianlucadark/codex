import { test, expect, type Page } from '@playwright/test';
import { TAPPE } from '../src/mondo/tappe';
import { alMondo, colpo, documento, errori, fermiA, PRONTO, vista } from './aiuto';

const QUI = TAPPE.findIndex((t) => t.id === 'foglio-1120');
type Punto = [x: number, y: number];

const stato = (page: Page) => page.evaluate(() => window.codex.mondo.officina.stato as string);
const eStato = (page: Page, s: string | RegExp) => expect.poll(() => stato(page), { timeout: PRONTO }).toMatch(s);
const ricordo = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('codex-1120') ?? 'null'));
const sezione = (page: Page) => page.locator('[data-tappa="foglio-1120"]');

/** davanti al foglio, fermi */
async function alFoglio(page: Page, altro = '') {
	await alMondo(page, 'foglio-1120', altro);
	await fermiA(page, QUI);
	await expect(sezione(page)).toHaveAttribute('data-davanti');
}
/** manda avanti il tempo del mondo senza aspettarlo: decollo e volo durano una decina di secondi */
const passano = (page: Page, secondi: number) =>
	page.evaluate((secondi) => {
		const { mondo } = window.codex;
		for (let t = 0; t < secondi; t += 0.5) mondo.ritrai(mondo.viaggio.nelGiro, mondo.ora + 0.5);
	}, secondi);
/** dalle misure del foglio ai punti della finestra */
const inFinestra = (page: Page, punti: Punto[]) =>
	page.evaluate((punti) => {
		const { a, officina } = window.codex.mondo;
		return punti.map(([x, y]): [number, number] => {
			const p = officina.gruppo.localToWorld(officina.centro.clone().set(x, y, 0)).project(a.camera);
			return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
		});
	}, punti);
/** un'ala qualunque, dalla spalla alla punta e ritorno */
const ALA: Punto[] = Array.from({ length: 24 }, (_, i) => {
	const t = i / 23;
	return t < 0.5 ? [1.2 + 19 * t, 3 + 3.4 * Math.sin(t * 5)] : [10.7 - 19 * (t - 0.5), 5 - 15 * (t - 0.5)];
});

test('si disegna un’ala, la macchina vola e si ritrova dopo la ricarica; poi se ne disegna un’altra', async ({ page }) => {
	const rotti = errori(page);
	await alFoglio(page);
	await expect(sezione(page)).toContainText('Traccia il contorno');
	const punti = await inFinestra(page, ALA);
	await page.mouse.move(...punti[0]);
	await expect.poll(() => page.locator('[data-tela]').evaluate((t) => t.style.cursor)).toBe('none');
	await page.mouse.down();
	for (const p of punti.slice(1)) await page.mouse.move(...p);
	// con la penna sul foglio la rotella non porta via
	await page.mouse.wheel(0, 300);
	expect(await stato(page)).toBe('disegna');
	await page.mouse.up();
	expect(await stato(page)).toBe('chiude');
	await fermiA(page, QUI);
	await passano(page, 4);
	expect(await stato(page)).toBe('vola');
	const ala = await ricordo(page);
	expect(ala).toMatchObject({ v: 1, d: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
	expect(ala.c).toHaveLength(120);
	await passano(page, 14);
	expect(await stato(page)).toBe('fatto');
	await expect(sezione(page)).toContainText('la ritrovi al prossimo giro');

	await page.reload();
	await vista(page, 'mondo');
	await fermiA(page, QUI);
	expect(await stato(page)).toBe('fatto');
	expect(await ricordo(page)).toEqual(ala);
	await page.getByRole('button', { name: 'Disegnane un’altra' }).click();
	await eStato(page, 'vuoto');
	await page.getByRole('button', { name: 'Disegnala per me' }).click();
	await passano(page, 8);
	expect((await ricordo(page)).c).not.toEqual(ala.c);
	expect(rotti).toEqual([]);
});

test('un segno troppo corto non parte, e lo si dice', async ({ page }) => {
	await alFoglio(page);
	const [a, b] = await inFinestra(page, [[4, 2], [4.3, 2]]);
	await page.mouse.move(...a);
	await page.mouse.down();
	await page.mouse.move(...b);
	await page.mouse.up();
	expect(await stato(page)).toBe('vuoto');
	await expect(sezione(page).getByText('Un segno più lungo')).toBeVisible();
	await expect(sezione(page).getByText('Traccia il contorno')).toBeHidden();
	expect(await ricordo(page)).toBeNull();
});

test('tutto con la tastiera, e il fuoco non riporta indietro chi è andato avanti', async ({ page }) => {
	await alFoglio(page);
	const fuoco = () => page.evaluate(() => (document.activeElement as HTMLElement).innerText.trim());
	await page.getByRole('button', { name: 'Disegnala per me' }).focus();
	await page.keyboard.press('Enter');
	await eStato(page, 'disegna');
	await passano(page, 22);
	expect(await stato(page)).toBe('fatto');
	expect(await fuoco()).toBe('Ritrovala all’inizio');
	await page.getByRole('button', { name: 'Disegnane un’altra' }).focus();
	await page.keyboard.press('Enter');
	await expect.poll(fuoco).toBe('Disegnala per me');

	// questa volta si va avanti mentre vola
	await page.keyboard.press('Enter');
	await passano(page, 7);
	await colpo(page);
	await fermiA(page, QUI + 1);
	await passano(page, 16);
	expect(await stato(page)).toBe('fatto');
	await page.waitForTimeout(300);
	await fermiA(page, QUI + 1);
	await colpo(page, -1);
	await fermiA(page, QUI);
	await page.getByRole('link', { name: 'Ritrovala all’inizio' }).click();
	await fermiA(page, 0);
});

test('il dito disegna sul foglio e fuori fa scorrere', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
	const page = await context.newPage();
	await alFoglio(page);
	const cdp = await context.newCDPSession(page);
	const dito = async (punti: Punto[]) => {
		const tocca = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: Punto) =>
			cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
		await tocca('touchStart', punti[0]);
		for (const p of punti.slice(1)) await tocca('touchMove', p);
		await tocca('touchEnd');
	};
	await dito(await inFinestra(page, ALA));
	await eStato(page, /chiude|liscia|nasce/);
	await fermiA(page, QUI);
	await dito(Array.from({ length: 14 }, (_, i): Punto => [150, 230 - i * 12]));
	await fermiA(page, QUI + 1);
	await context.close();
});

test('se la finestra cambia forma, macchina e lingua restano', async ({ page }) => {
	await alFoglio(page);
	await page.getByRole('button', { name: 'Disegnala per me' }).click();
	await passano(page, 8);
	const { c } = await ricordo(page);
	await page.locator('header [data-lang-btn="en"], nav [data-lang-btn="en"]').first().click();
	await page.setViewportSize({ width: 390, height: 844 });
	await expect.poll(() => page.evaluate(() => window.codex.mondo.stretto), { timeout: PRONTO }).toBe(true);
	await eStato(page, 'fatto');
	const dopo = await page.evaluate(() => {
		const { ali, lingua } = window.codex.mondo.officina;
		return { lingua, primo: ali.contorno[0].map((n: number) => +n.toFixed(2)) };
	});
	expect(dopo).toEqual({ lingua: 'en', primo: c[0] });
	await expect(sezione(page).getByText('Your machine stays in the air')).toBeVisible();
});

test('una memoria rovinata non rompe niente', async ({ page }) => {
	const rotti = errori(page);
	for (const [i, r] of ['{', '{"v":1,"c":[[1,2]],"d":"2026-12-30"}', '{"v":1,"c":"x","d":5}'].entries()) {
		await page.addInitScript((r) => localStorage.setItem('codex-1120', r), r);
		await alFoglio(page, `&giro=${i}`);
		expect(await stato(page)).toBe('vuoto');
	}
	expect(rotti).toEqual([]);
});

test('con movimento ridotto l’ala nasce ma niente decollo', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/?prova');
	await documento(page);
	await page.locator('[data-attraversa]').click();
	await vista(page, 'mondo');
	await page.locator('[data-tacca]').nth(QUI).click();
	await fermiA(page, QUI);
	await page.getByRole('button', { name: 'Disegnala per me' }).click();
	await passano(page, 7);
	expect(await stato(page)).toBe('fatto');
});

test('nella pagina da leggere il foglio non c’è: si resta alla sezione prima, e in cima si riparte dall’inizio', async ({ page }) => {
	await alFoglio(page);
	await page.locator('[data-documento]').click();
	await documento(page);
	await expect(sezione(page)).toBeHidden();
	await expect(page.locator('#riconoscimenti')).toBeInViewport();
	await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
	await page.locator('[data-attraversa]').click();
	await vista(page, 'mondo');
	await fermiA(page, 0);
});
