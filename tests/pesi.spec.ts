import { gzipSync } from 'node:zlib';
import { test, expect, type Page } from '@playwright/test';
import { giaEntrato, giaVista, scena, vista } from './aiuto';

/** Limiti concordati, in KB. Il testo conta compresso, come viaggia. */
const LIMITI = { primaSchermata: 250, codiceMondo: 200, immaginiMondo: { computer: 900, telefono: 500 }, codiceApertura: 25, immaginiApertura: { computer: 120, telefono: 40 } };

interface Peso {
	nome: string;
	immagine: boolean;
	kb: number;
}

/** ciò che viaggia: aspetta la fine dei trasferimenti in corso e restituisce i pesi */
function bilancia(page: Page) {
	const pesi: Promise<Peso | null>[] = [];
	page.on('response', (r) =>
		pesi.push(
			r.body().then(
				(b) => {
					const tipo = r.headers()['content-type'] ?? '';
					const testo = /text|javascript|json|svg/.test(tipo);
					return { nome: new URL(r.url()).pathname, immagine: tipo.startsWith('image/'), kb: (testo ? gzipSync(b).length : b.length) / 1024 };
				},
				() => null,
			),
		),
	);
	return async () => (await Promise.all(pesi)).filter((p) => p !== null);
}
const somma = (pesi: Peso[]) => Math.round(pesi.reduce((s, p) => s + p.kb, 0) * 10) / 10;
const elenco = (pesi: Peso[]) => pesi.map((p) => `${p.nome} ${p.kb.toFixed(1)}`).join('\n');

for (const [nome, viewport] of [
	['computer', { width: 1440, height: 810 }],
	['telefono', { width: 390, height: 844 }],
] as const) {
	test(`${nome}: pesi dentro i limiti`, async ({ browser }, info) => {
		const apri = async (memoria: (p: Page) => Promise<unknown>, blocca?: string) => {
			const context = await browser.newContext({ viewport, baseURL: 'http://localhost:4329' });
			const page = await context.newPage();
			if (blocca) await page.route(blocca, () => {});
			await memoria(page);
			return { page, pesa: bilancia(page), chiudi: () => context.close() };
		};
		const nota = (cosa: string, kb: number) => {
			info.annotations.push({ type: cosa, description: `${kb} KB` });
			console.log(`${nome} · ${cosa}: ${kb} KB`);
		};

		// la prima schermata: tutto quello che arriva prima del codice del mondo
		const prima = await apri(giaEntrato, '**/_astro/pagina.*.js');
		await prima.page.goto('/');
		await vista(prima.page, 'attesa');
		await prima.page.waitForTimeout(1200);
		const base = await prima.pesa();
		await prima.chiudi();
		nota('prima schermata', somma(base));
		expect(somma(base), elenco(base)).toBeLessThan(LIMITI.primaSchermata);

		const mondo = await apri(giaEntrato);
		await mondo.page.goto('/?prova');
		await vista(mondo.page, 'mondo');
		await mondo.page.waitForTimeout(800);
		const gia = new Set(base.map((p) => p.nome));
		const nel = (await mondo.pesa()).filter((p) => !gia.has(p.nome));
		await mondo.chiudi();
		const [foto, codice] = [nel.filter((p) => p.immagine), nel.filter((p) => p.nome.endsWith('.js'))];
		nota('codice del mondo', somma(codice));
		nota('immagini del mondo', somma(foto));
		expect(somma(codice), elenco(codice)).toBeLessThan(LIMITI.codiceMondo);
		expect(somma(foto), elenco(foto)).toBeLessThan(LIMITI.immaginiMondo[nome]);

		const film = await apri(giaVista);
		await film.page.goto('/?prova');
		await scena(film.page, 'da-scrivere');
		const visti = new Set([...gia, ...nel.map((p) => p.nome)]);
		const solo = (await film.pesa()).filter((p) => !visti.has(p.nome));
		await film.chiudi();
		const [tavolo, regia] = [solo.filter((p) => p.immagine), solo.filter((p) => p.nome.endsWith('.js'))];
		nota('codice dell’apertura', somma(regia));
		nota('immagini dell’apertura', somma(tavolo));
		expect(tavolo.length).toBeGreaterThan(0);
		expect(somma(regia), elenco(regia)).toBeLessThan(LIMITI.codiceApertura);
		expect(somma(tavolo), elenco(tavolo)).toBeLessThan(LIMITI.immaginiApertura[nome]);
	});
}
