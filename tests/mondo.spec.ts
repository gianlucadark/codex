import { test, expect, type Page } from '@playwright/test';
import { TAPPE } from '../src/mondo/tappe';
import { alMondo, annotaViste, colpo, daLeggere, documento, errori, fermiA, giaEntrato, html, pesanti, PRONTO, vista } from './aiuto';

const QUANTE = TAPPE.length;

test('un colpo di rotella, una tappa: giro completo in avanti e ritorno', async ({ page }) => {
	const rotti = errori(page);
	await alMondo(page);
	for (let i = 1; i <= QUANTE; i++) {
		await colpo(page);
		await fermiA(page, i % QUANTE);
	}
	// dalla prima, indietro, si arriva all'ultima
	for (const attesa of [QUANTE - 1, QUANTE - 2]) {
		await colpo(page, -1);
		await fermiA(page, attesa);
	}
	expect(rotti).toEqual([]);
});

/** differenza media fra due fotogrammi, da 0 a 255: in valore assoluto, e col segno (cioè di luce) */
const confronta = (page: Page, a: [number, number], b: [number, number]) =>
	page.evaluate(([a, b]) => {
		const { mondo } = window.codex;
		mondo.ferma();
		const tela = document.querySelector<HTMLCanvasElement>('[data-tela]')!;
		const c = new OffscreenCanvas(480, 270);
		const x = c.getContext('2d', { willReadFrequently: true })!;
		const scatta = ([s, ora]: number[]) => {
			mondo.ritrai(s, ora);
			x.drawImage(tela, 0, 0, c.width, c.height);
			return x.getImageData(0, 0, c.width, c.height).data;
		};
		const [p, q] = [scatta(a), scatta(b)];
		let somma = 0;
		let luce = 0;
		for (let i = 0; i < p.length; i += 4) {
			somma += Math.abs(p[i] - q[i]);
			luce += p[i] - q[i];
		}
		return { media: (somma * 4) / p.length, luce: Math.abs(luce * 4) / p.length };
	}, [a, b] as const);

test('dove il giro ricomincia non si vede stacco', async ({ browser, baseURL }) => {
	// a piena risoluzione anche dove gli altri test la dimezzano: qui si misura il disegno
	const page = await browser.newPage({ baseURL, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	await alMondo(page);
	await fermiA(page, 0);
	const giuntura = await confronta(page, [QUANTE - 0.0005, 4], [0, 4]);
	// il metro: quanto cambia da sola la stessa inquadratura, quando la mano ripassa il tratto
	const tremolio = await confronta(page, [0, 4], [0, 4.13]);
	const altrove = await confronta(page, [1, 4], [2, 4]);
	expect(altrove.media).toBeGreaterThan(tremolio.media * 4);
	expect(giuntura.media).toBeLessThan(tremolio.media * 1.3);
	expect(giuntura.luce).toBeLessThan(1.5);
	await page.close();
});

test('ogni ancora porta alla sua tappa, e l’indirizzo resta quello', async ({ page }) => {
	await alMondo(page, 'progetti');
	await fermiA(page, 2);
	for (let i = 1; i < QUANTE; i++) {
		await page.goto(`/?prova&giro=${i}#${TAPPE[i].ancora}`);
		await vista(page, 'mondo');
		await fermiA(page, i);
		await expect(page).toHaveURL(new RegExp(`#${TAPPE[i].ancora}$`));
		await expect(page.locator(`[data-tappa="${TAPPE[i].id}"]`)).toBeInViewport();
	}
});

test('menu, tacche e tastiera portano alle tappe, e la voce le annuncia', async ({ page }) => {
	await alMondo(page);
	await page.getByRole('link', { name: 'Riconoscimenti', exact: true }).first().click();
	await fermiA(page, 10);
	await page.locator('[data-tacca]').nth(3).click();
	await fermiA(page, 3);
	await expect(page.locator('[data-tacca]').nth(3)).toHaveAttribute('aria-current', 'step');
	await page.keyboard.press('ArrowUp');
	await fermiA(page, 2);
	await expect(page.locator('[data-annuncio]')).toHaveText(`Tappa 3 di ${QUANTE}, Orbit`);
	await page.keyboard.press('End');
	await fermiA(page, QUANTE - 1);
	await page.keyboard.press('Home');
	await fermiA(page, 0);
});

test('Tab legge la carta davanti e poi porta alla tappa dopo', async ({ page }) => {
	await alMondo(page, 'orbit');
	await fermiA(page, 2);
	await page.locator('[data-tappa="orbit"] a').last().focus();
	await page.keyboard.press('Tab');
	await fermiA(page, 3);
	expect(await page.evaluate(() => document.activeElement?.closest<HTMLElement>('[data-tappa]')?.dataset.tappa)).toBe('lightship');
});

test('la lingua cambia sul posto, in pagina e dentro le immagini', async ({ page }) => {
	await alMondo(page, 'portfolio-3d');
	await fermiA(page, 6);
	const carta = page.locator('[data-tappa="portfolio-3d"]');
	await expect(carta).toContainText('Apri il progetto');
	const lingue = () => page.evaluate(() => [...new Set(window.codex.mondo.a.tavole.bilingui.map((t: { lingua: string }) => t.lingua))]);
	expect(await lingue()).toEqual(['it']);
	await page.locator('header [data-lang-btn="en"], nav [data-lang-btn="en"]').first().click();
	await expect(html(page)).toHaveAttribute('data-lang', 'en');
	await expect(carta.getByText('Open the project').first()).toBeVisible();
	await expect(carta.getByText('Apri il progetto').first()).toBeHidden();
	await expect.poll(lingue).toEqual(['en']);
	await fermiA(page, 6);
	await expect(page).toHaveURL(/lang=en.*#portfolio-3d$/);
});

for (const [nome, viewport] of [
	['computer', { width: 1440, height: 810 }],
	['computer basso', { width: 1180, height: 620 }],
	['telefono', { width: 390, height: 844 }],
	['telefono piccolo', { width: 360, height: 640 }],
	['telefono girato', { width: 844, height: 390 }],
] as const) {
	test(`${nome}: nelle due lingue nessun testo esce dalla carta, e la carta dallo schermo`, async ({ page }) => {
		await page.setViewportSize(viewport);
		for (const lingua of ['it', 'en']) {
			await alMondo(page, '', `&lang=${lingua}`);
			for (let i = 1; i < QUANTE; i++) {
				const fuori = await page.evaluate(([i, id]) => {
					window.codex.mondo.viaggio.vaiA(i, true);
					window.codex.aggiorna();
					const carta = document.querySelector<HTMLElement>(`[data-tappa="${id}"]`)!;
					const c = carta.getBoundingClientRect();
					const male: string[] = [];
					if (c.left < 0 || c.right > innerWidth || c.bottom > innerHeight + 1 || c.top < 40) male.push(`carta ${[c.left, c.top, c.right, c.bottom].map(Math.round)}`);
					const giro = document.createTreeWalker(carta, NodeFilter.SHOW_TEXT);
					while (giro.nextNode()) {
						const testo = giro.currentNode as Text;
						if (!testo.data.trim() || !testo.parentElement!.checkVisibility({ visibilityProperty: true })) continue;
						if (testo.parentElement!.closest('[class*="solo-lettori"], .sr-only, .visually-hidden')) continue;
						const r = document.createRange();
						r.selectNodeContents(testo);
						const b = r.getBoundingClientRect();
						if (b.width < 2 || b.height < 2) continue;
						if (b.left < c.left - 1 || b.right > c.right + 1 || b.top < c.top - 1 || b.bottom > c.bottom + 1) male.push(testo.data.trim().slice(0, 40));
					}
					return male;
				}, [i, TAPPE[i].id] as const);
				expect(fuori, `${TAPPE[i].id} (${lingua})`).toEqual([]);
			}
		}
	});
}

test('un progetto si apre sopra il mondo, e Indietro riporta alla stessa tappa', async ({ page }) => {
	await alMondo(page, 'creta');
	await fermiA(page, 7);
	await page.evaluate(() => Object.assign(window, { stessa: true }));
	await page.locator('[data-tappa="creta"] a[href*="/progetti/creta"]').first().click();
	const foglio = page.locator('[data-foglio]');
	await expect(foglio).toBeVisible();
	await expect(foglio.locator('article h1, article h2').first()).toContainText('Creta');
	await expect(page).toHaveURL(/\/progetti\/creta/);
	await expect(page).toHaveTitle(/Creta/);

	await page.goBack();
	await expect(foglio).toBeHidden();
	await expect(page).toHaveURL(/#creta$/);
	await fermiA(page, 7);

	await page.goForward();
	await expect(foglio).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(foglio).toBeHidden();
	await expect(page).toHaveURL(/#creta$/);
	expect(await page.evaluate(() => 'stessa' in window)).toBe(true);
});

test('chiudere un progetto fa un passo indietro solo, anche se l’avviso di chiusura arriva due volte', async ({ page }) => {
	await alMondo(page, 'orbit');
	await fermiA(page, 2);
	await page.locator('[data-tappa="orbit"] a[href*="/progetti/orbit"]').first().click();
	const foglio = page.locator('[data-foglio]');
	await expect(foglio).toBeVisible();
	// succede con Indietro, Avanti ed Esc in rapida successione su un computer sotto sforzo
	const passi = await foglio.evaluate(async (f: HTMLDialogElement) => {
		let passi = 0;
		const indietro = history.back.bind(history);
		history.back = () => {
			passi++;
			indietro();
		};
		f.close();
		f.dispatchEvent(new Event('close'));
		await new Promise((ok) => setTimeout(ok, 500));
		return passi;
	});
	expect(passi).toBe(1);
	await expect(page).toHaveURL(/#orbit$/);
	// e il giro dopo funziona come il primo
	await page.goForward();
	await expect(foglio).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/#orbit$/);
});

test('"Leggi tutto" apre la sezione intera e la rimette al suo posto', async ({ page }) => {
	await alMondo(page, 'chi-sono');
	await fermiA(page, 1);
	const ordine = () => page.evaluate(() => [...document.querySelectorAll('main > section, main > * > section')].map((s) => s.id).join());
	const prima = await ordine();
	await page.locator('[data-tappa="autore"] [data-leggi]').click();
	await expect(page.locator('[data-foglio] #chi-sono')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-foglio]')).toBeHidden();
	await expect.poll(ordine).toBe(prima);
	await fermiA(page, 1);
});

test('finestra stretta e telefono girato: stessa tappa, stessa lingua, carta sullo schermo', async ({ page }) => {
	await alMondo(page, 'uxability', '&lang=en');
	await fermiA(page, 4);
	for (const [width, height, stretto] of [[390, 844, true], [844, 390, false], [1280, 720, false]] as const) {
		await page.setViewportSize({ width, height });
		await expect.poll(() => page.evaluate(() => window.codex.mondo.stretto), { timeout: PRONTO }).toBe(stretto);
		await fermiA(page, 4);
		await expect(html(page)).toHaveAttribute('data-lang', 'en');
		const r = (await page.locator('[data-tappa="uxability"]').boundingBox())!;
		expect(r.x).toBeGreaterThanOrEqual(0);
		expect(r.x + r.width).toBeLessThanOrEqual(width);
		expect(r.y + r.height).toBeLessThanOrEqual(height + 1);
	}
});

test('il cielo resta carta pulita, in tutti i formati', async ({ page }) => {
	await alMondo(page);
	for (const [width, height] of [[1440, 810], [2100, 900], [844, 390], [390, 844], [768, 1024]]) {
		await page.setViewportSize({ width, height });
		await page.waitForTimeout(400);
		await expect.poll(() => page.evaluate(() => window.codex.mondo.stretto === window.codex.mondo.palco.aspetto < 1), { timeout: PRONTO }).toBe(true);
		const sporche = await page.evaluate((quante) => {
			const { mondo } = window.codex;
			mondo.ferma();
			const { R, misure } = mondo.palco;
			const { width: w, height: h } = misure;
			const colore = new Uint8Array(w * h * 4);
			const fondo = new Uint16Array(w * h * 4);
			const CIELO = 0x6308; // 900 in mezza precisione: dove non c'è niente
			const male: string[] = [];
			for (let s = 0; s < quante; s += 0.5) {
				mondo.ritrai(s, 5);
				R.readRenderTargetPixels(misure, 0, 0, w, h, colore, undefined, 0);
				R.readRenderTargetPixels(misure, 0, 0, w, h, fondo, undefined, 1);
				let cielo = 0;
				let segni = 0;
				for (let i = 0; i < colore.length; i += 4) {
					if (fondo[i + 3] !== CIELO) continue;
					cielo++;
					if (colore[i] < 243) segni++; // 5% d'inchiostro
				}
				if (segni > cielo * 0.0002) male.push(`${s}: ${segni} su ${cielo}`);
			}
			mondo.avvia();
			return male;
		}, QUANTE);
		expect(sporche, `${width}×${height}`).toEqual([]);
	}
});

test('a scheda nascosta il disegno si ferma, e poi riprende', async ({ page }) => {
	await alMondo(page);
	const fotogrammi = () => page.evaluate(() => window.codex.mondo.palco.R.info.render.frame as number);
	const nascondi = (si: boolean) =>
		page.evaluate((si) => {
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => si });
			document.dispatchEvent(new Event('visibilitychange'));
		}, si);
	await nascondi(true);
	const fermo = await fotogrammi();
	await page.waitForTimeout(600);
	expect(await fotogrammi()).toBe(fermo);
	await nascondi(false);
	await expect.poll(fotogrammi).toBeGreaterThan(fermo);
});

test('la vista documento è una scelta che resta, e dal documento si rientra', async ({ page }) => {
	await alMondo(page, 'contatti');
	await page.locator('[data-documento]').click();
	await documento(page);
	await expect(page.locator('#contatti')).toBeInViewport();
	await page.goto('/?prova&poi');
	await documento(page);
	await page.locator('[data-attraversa]').click();
	await vista(page, 'mondo');
});

test('con movimento ridotto il mondo si attraversa senza voli', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await annotaViste(page);
	await page.goto('/?prova');
	await documento(page);
	await page.locator('[data-attraversa]').click();
	await vista(page, 'mondo');
	await page.keyboard.press('ArrowDown');
	const [posizione, meta] = await page.evaluate(() => {
		const { posizione, meta } = window.codex.mondo.viaggio;
		return [posizione, meta];
	});
	expect(posizione).toBe(meta);
	expect(meta).toBe(1);
	expect(await page.evaluate(() => window.viste)).not.toContain('apertura');
});

test('se la scheda grafica si arrende nel mondo, si resta sulla stessa sezione della pagina', async ({ page }) => {
	await giaEntrato(page);
	await page.goto('/?prova#competenze');
	await vista(page, 'mondo');
	await fermiA(page, 8);
	await page.locator('[data-tela]').evaluate((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
	await documento(page);
	await expect(page.locator('#competenze')).toBeInViewport();
});

test('la pagina da leggere scorre e non scarica il mondo', async ({ page }) => {
	const scaricati = pesanti(page);
	await daLeggere(page);
	await page.goto('/');
	await documento(page);
	await page.mouse.move(200, 200);
	await page.mouse.wheel(0, 700);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
	expect(scaricati).toEqual([]);
});
