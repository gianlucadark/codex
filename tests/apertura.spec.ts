import { test, expect } from '@playwright/test';
import { alMondo, alTavolo, annotaViste, colpo, documento, errori, fermiA, giaVista, html, PRONTO, scena, tempo, vista } from './aiuto';

const CODICE = '**/_astro/pagina.*.js';
const FILM = '**/_astro/apertura.*.js';

for (const [nome, viewport] of [
	['desktop', { width: 1440, height: 900 }],
	['telefono', { width: 390, height: 844 }],
] as const) {
	test(`${nome}: la penna scrive, la camera entra e il mondo si usa`, async ({ page }) => {
		await page.setViewportSize(viewport);
		const rotti = errori(page);
		await page.goto('/?prova');
		await vista(page, 'apertura');
		await scena(page, 'film');
		await expect(page.locator('main')).toHaveAttribute('inert');
		await expect(page.locator('video')).toHaveCount(0);
		// parte da sola: nessuno tocca niente
		await vista(page, 'mondo');
		await expect(page.locator('main')).not.toHaveAttribute('inert');
		await expect(page.locator('h1')).toHaveCount(1);
		await expect(page.locator('h1')).toBeFocused();
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
		await page.waitForTimeout(600);
		await colpo(page);
		await fermiA(page, 1);
		await expect(page).toHaveURL(/#chi-sono$/);
		expect(rotti).toEqual([]);
	});
}

test('Salta porta al titolo, e nella stessa visita l’apertura non si ripete', async ({ page }) => {
	await annotaViste(page);
	await page.goto('/?prova');
	await vista(page, 'apertura');
	await page.getByRole('button', { name: /Salta/ }).click();
	await vista(page, 'mondo');
	await expect(page.locator('h1')).toBeFocused();

	await page.reload();
	await vista(page, 'mondo');
	expect(await page.evaluate(() => window.viste)).not.toContain('apertura');
	// chiesta apposta torna, e aspetta sul tavolo
	await page.goto('/?intro=1&prova');
	await scena(page, 'da-scrivere');
});

test('un altro giorno si riparte dal tavolo, senza rivedere il film', async ({ page }) => {
	await alTavolo(page);
	await page.waitForTimeout(1500);
	await expect(html(page)).toHaveAttribute('data-scena', 'da-scrivere');
	expect(await tempo(page)).toBe(0);
});

test('con movimento ridotto si vede subito la pagina e non si scarica il mondo', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const pesanti: string[] = [];
	page.on('request', (r) => {
		if (/\/_astro\/(pagina\.|apertura\.|tavolo)/.test(r.url())) pesanti.push(r.url());
	});
	await page.goto('/');
	await documento(page);
	await page.waitForLoadState('networkidle');
	expect(pesanti).toEqual([]);
	await expect(page.locator('[data-attraversa]')).toBeVisible();
});

test('un link diretto a una sezione salta l’apertura', async ({ page }) => {
	await annotaViste(page);
	await page.goto('/?prova#progetti');
	await vista(page, 'mondo');
	await expect(html(page)).toHaveAttribute('data-qui', 'orbit');
	await expect(page.locator('[data-tappa="orbit"]')).toBeInViewport();
	expect(await page.evaluate(() => window.viste)).not.toContain('apertura');
});

test('se il mondo non si scarica resta la pagina', async ({ page }) => {
	await page.route(CODICE, (r) => r.abort());
	await page.goto('/');
	await documento(page);
	await expect(page.locator('[data-attraversa]')).toBeHidden();
	await page.getByRole('link', { name: 'Progetti', exact: true }).first().click();
	await expect(page.locator('#progetti')).toBeInViewport();
});

test('se manca solo l’apertura si comincia dal mondo', async ({ page }) => {
	await page.route(FILM, (r) => r.abort());
	await page.goto('/?prova');
	await vista(page, 'mondo');
	await expect(page.locator('main')).not.toHaveAttribute('inert');
	await fermiA(page, 0);
});

test('saltare a metà del passaggio lascia la pagina intera e il menu funzionante', async ({ page }) => {
	await alTavolo(page);
	await page.keyboard.press('End');
	await scena(page, 'entra');
	await page.locator('[data-salta]').click();
	await vista(page, 'mondo');
	await expect(page.locator('body > main')).toHaveCount(1);
	await expect(page.locator('body > [data-codex-nav]')).toHaveCount(1);
	await page.getByRole('link', { name: 'Progetti', exact: true }).first().click();
	await fermiA(page, 2);
	await expect(page).toHaveURL(/#orbit$/);
});

test('senza WebGL resta la pagina, senza immagini sostitutive', async ({ page }) => {
	await page.addInitScript(() => {
		const originale = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, opzioni?: unknown) {
			return tipo.startsWith('webgl') ? null : originale.call(this, tipo as '2d', opzioni);
		} as typeof originale;
	});
	const pesanti: string[] = [];
	page.on('request', (r) => {
		if (/\/_astro\/(pagina|apertura)\./.test(r.url())) pesanti.push(r.url());
	});
	await page.goto('/');
	await documento(page);
	await expect(page.locator('[data-attraversa]')).toBeHidden();
	await expect(page.locator('.mondo [role="status"]')).toBeEmpty();
	expect(pesanti).toEqual([]);
});

test('nell’apertura la tastiera non finisce sotto il foglio, ed Esc entra', async ({ page }) => {
	await alTavolo(page, '&lang=en');
	await expect(page.getByRole('button', { name: 'Enter' })).toBeVisible();
	for (let i = 0; i < 6; i++) {
		await page.keyboard.press('Tab');
		expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(false);
	}
	await page.keyboard.press('Escape');
	await vista(page, 'mondo');
	await expect(page.locator('h1')).toBeFocused();
});

test('dal menu si torna al tavolo e si rientra, senza ricaricare', async ({ page }) => {
	const rotti = errori(page);
	await alMondo(page, 'lightship');
	await fermiA(page, 3);
	await page.evaluate(() => Object.assign(window, { stessa: true }));

	await page.locator('[data-codex-return]').click();
	await vista(page, 'apertura');
	await scena(page, 'da-scrivere');
	// si ferma sul tavolo e non rientra da sola
	await page.waitForTimeout(2500);
	await expect(html(page)).toHaveAttribute('data-scena', 'da-scrivere');
	await expect(page.locator('body > main')).toHaveCount(1);
	await expect(page.locator('body > [data-codex-nav]')).toHaveCount(1);

	await page.getByRole('button', { name: 'Entra' }).click();
	await vista(page, 'mondo');
	await fermiA(page, 0);
	expect(await page.evaluate(() => 'stessa' in window)).toBe(true);
	expect(rotti).toEqual([]);
});

test('Esc durante il ritorno lascia nel mondo', async ({ page }) => {
	await alMondo(page);
	await page.locator('[data-codex-return]').click();
	await scena(page, 'ritorno');
	await page.waitForTimeout(300);
	await page.keyboard.press('Escape');
	await vista(page, 'mondo');
	await expect(page.locator('main')).not.toHaveAttribute('inert');
	await expect(page.locator('h1')).toBeVisible();
	await page.waitForTimeout(1200);
	await expect(html(page)).toHaveAttribute('data-vista', 'mondo');
});

test('dalla pagina di un progetto, "Torna all’apertura" è un link vero', async ({ page }) => {
	await giaVista(page);
	await page.goto('/progetti/creta/?intro=0');
	const ritorno = page.locator('[data-codex-return]');
	await expect(ritorno).toHaveAttribute('href', '/?intro=1');
	await ritorno.click();
	await expect(page).toHaveURL(/\/\?intro=1$/);
	await scena(page, 'da-scrivere');
});

test('senza JavaScript si legge tutto', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('http://localhost:4329/');
	await expect(html(page)).not.toHaveAttribute('data-vista');
	await expect(page.locator('.mondo .tela')).toBeHidden();
	await expect(page.locator('h1')).toBeVisible();
	for (const id of ['chi-sono', 'progetti', 'competenze', 'font', 'riconoscimenti', 'contatti']) {
		await expect(page.locator(`#${id}`)).toBeVisible();
	}
	await context.close();
});

test('mentre si carica c’è il foglio con il nome, mai uno schermo nero, anche se ci vuole molto', async ({ page }) => {
	let via!: () => void;
	const fermo = new Promise<void>((ok) => (via = ok));
	await page.route(CODICE, async (r) => {
		await fermo;
		await r.continue();
	});
	await giaVista(page);
	await page.goto('/?intro=1&prova');
	await vista(page, 'attesa');
	await expect(page.locator('h1')).toBeVisible();
	await expect(page.getByRole('button', { name: /Salta/ })).toBeVisible();
	// chi ha chiesto l'apertura la aspetta anche oltre gli otto secondi
	await page.waitForTimeout(9000);
	await expect(html(page)).toHaveAttribute('data-vista', 'attesa');
	const chiaro = await page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number));
	expect(Math.min(...chiaro)).toBeGreaterThan(150);
	via();
	await scena(page, 'da-scrivere');
});

test('chi arriva senza chiederla non aspetta più di otto secondi', async ({ page }) => {
	await page.route(CODICE, () => {});
	await page.goto('/');
	await vista(page, 'attesa');
	await documento(page);
	await expect(page.locator('[data-attraversa]')).toBeVisible();
});

test('Salta funziona anche con lo scaricamento fermo', async ({ page }) => {
	await page.route(CODICE, () => {});
	await page.goto('/');
	await vista(page, 'attesa');
	await page.getByRole('button', { name: /Salta/ }).click();
	await documento(page);
	await expect(page.locator('h1')).toBeFocused();
});

test('se la scheda grafica si arrende durante l’apertura, resta la pagina', async ({ page }) => {
	await alTavolo(page);
	await page.locator('[data-tela]').evaluate((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
	await documento(page);
	await expect(page.locator('body > main')).toHaveCount(1);
	await expect(page.locator('h1')).toBeFocused();
	await expect(page.locator('[data-attraversa]')).toBeHidden();
});

test('sul tavolo la rotella scrive e cancella, si ferma col nome finito e poi entra', async ({ page }) => {
	await alTavolo(page);
	await expect(page.locator('[data-guida] .primo')).toBeVisible();
	for (let i = 0; i < 4; i++) {
		await colpo(page);
		await page.waitForTimeout(80);
	}
	await page.waitForTimeout(900);
	const scritto = await tempo(page);
	expect(scritto).toBeGreaterThan(0.4);
	await colpo(page, -1);
	await colpo(page, -1);
	await page.waitForTimeout(900);
	expect(await tempo(page)).toBeLessThan(scritto - 0.1);

	const cima = await page.evaluate(() => window.codex.mondo.guida.cima);
	for (let i = 0; i < 80 && (await tempo(page)) < cima - 0.02; i++) {
		await colpo(page);
		await page.waitForTimeout(110);
	}
	await scena(page, 'scritto');
	await expect(page.locator('[data-guida] .dopo')).toBeVisible();
	await page.waitForTimeout(1200);
	await expect(html(page)).toHaveAttribute('data-scena', 'scritto');
	await colpo(page);
	await vista(page, 'mondo');
	await page.waitForTimeout(1500);
	await fermiA(page, 0);
});

test('sul tavolo anche la tastiera scrive e cancella', async ({ page }) => {
	await alTavolo(page);
	await page.keyboard.press('ArrowDown');
	await expect.poll(() => tempo(page)).toBeGreaterThan(0);
	await page.keyboard.press('PageDown');
	await scena(page, 'scritto');
	await page.keyboard.press('PageUp');
	await scena(page, 'da-scrivere');
});

test('sul telefono scrive il dito', async ({ browser }) => {
	const context = await browser.newContext({ baseURL: 'http://localhost:4329', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
	const page = await context.newPage();
	await alTavolo(page);
	const cdp = await context.newCDPSession(page);
	const tocca = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
	await tocca('touchStart', 640);
	for (let y = 640; y >= 260; y -= 30) {
		await tocca('touchMove', y);
		await page.waitForTimeout(16);
	}
	await tocca('touchEnd');
	await expect.poll(() => tempo(page)).toBeGreaterThan(0.4);
	await context.close();
});

test('girando il telefono durante l’apertura si resta sul tavolo', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await alTavolo(page);
	for (const [width, height, stretto] of [[844, 390, false], [390, 844, true]] as const) {
		await page.setViewportSize({ width, height });
		await expect.poll(() => page.evaluate(() => window.codex.mondo.stretto), { timeout: PRONTO }).toBe(stretto);
		await scena(page, 'da-scrivere');
		expect(await tempo(page)).toBe(0);
	}
});

test('entrati nel mondo, l’apertura restituisce la memoria', async ({ page }) => {
	await alTavolo(page);
	const immagini = () => page.evaluate(() => window.codex.mondo.palco.R.info.memory.textures as number);
	const conFilm = await immagini();
	const entraDaCapo = async () => {
		await page.keyboard.press('Escape');
		await vista(page, 'mondo');
		await page.waitForTimeout(500);
		return immagini();
	};
	const dopo = await entraDaCapo();
	expect(dopo).toBeLessThan(conFilm);
	await page.locator('[data-codex-return]').click();
	await scena(page, 'da-scrivere');
	expect(await entraDaCapo()).toBeLessThanOrEqual(dopo);
});
