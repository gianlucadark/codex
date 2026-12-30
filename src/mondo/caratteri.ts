/** I caratteri del sito, per scrivere sulle tele. Astro ne cambia il nome a ogni build: si legge dal CSS. */
export interface Caratteri {
	mano: string;
	stampa: string;
}

export async function caratteri(): Promise<Caratteri> {
	const stile = getComputedStyle(document.documentElement);
	const nomi: Caratteri = {
		mano: stile.getPropertyValue('--font-hand').trim() || 'cursive',
		stampa: stile.getPropertyValue('--font-garamond').trim() || 'serif',
	};
	await Promise.all([
		document.fonts.load(`80px ${nomi.mano}`),
		document.fonts.load(`40px ${nomi.stampa}`),
	]);
	return nomi;
}
