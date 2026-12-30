/** Dove si ferma la camera a ogni tappa e dove sta l'oggetto che guarda. */
import { Vector3 } from 'three';
import { INGOMBRI } from '../oggetti/ingombri';
import { misure } from '../officina/misure';
import { PAGINA_Z, TAPPE, type IdProgetto, type Tappa } from '../tappe';
import { fiume, rilievo, type Baia, type Quota } from './rilievo';

export interface Posa {
	centro: Vector3;
	scala: number;
	/** distanza dalla camera lungo la direzione di marcia */
	avanti: number;
	/** di quanto la camera si scosta per passargli accanto */
	scarto: number;
}

export interface Luogo {
	tappa: Tappa;
	occhio: Vector3;
	/** direzione di marcia e sua destra, in piano */
	avanti: Vector3;
	destra: Vector3;
	sguardo: Vector3;
	posa: Posa | null;
}

/** un cerchio in cui non cresce nessun albero */
export type Riguardo = readonly [x: number, z: number, raggio: number];

/** misure del ritratto sul cavalletto */
export const RITRATTO = { larghezza: 17.5, altezza: 23 } as const;

const lungo = (da: Vector3, avanti: Vector3, a: number, destra: Vector3, b: number) =>
	da.clone().addScaledVector(avanti, a).addScaledVector(destra, b);

export function luoghi(stretto: boolean): { luoghi: Luogo[]; quota: Quota; riguardi: Riguardo[] } {
	const baie: Baia[] = [];
	const quota = rilievo(baie);
	const riguardi: Riguardo[] = [];
	/** la vista fra la camera e l'oggetto resta libera */
	const libera = (da: Vector3, a: Vector3, parti: number, raggio: number) => {
		for (let k = 1; k < parti; k++) {
			const t = k / parti;
			riguardi.push([da.x + (a.x - da.x) * t, da.z + (a.z - da.z) * t, raggio]);
		}
	};

	const tutti = TAPPE.map((tappa, i): Luogo => {
		const occhio = new Vector3(fiume(tappa.z) + tappa.dx, tappa.y, tappa.z);
		const oltre = tappa.z - 60;
		const avanti = i
			? new Vector3(fiume(oltre) - occhio.x, 0, oltre - occhio.z).normalize()
			: new Vector3(0, 0, -1);
		const destra = new Vector3(-avanti.z, 0, avanti.x);
		const luogo: Luogo = { tappa, occhio, avanti, destra, sguardo: sguardoDi(), posa: null };

		if (tappa.progetto) {
			const ingombro = INGOMBRI[tappa.id as IdProgetto];
			const scala = stretto ? 0.78 : 1;
			const distanza = stretto ? 49 : ingombro.distanza;
			const angolo = stretto ? 0.012 : 0.3;
			const inAvanti = Math.cos(angolo) * distanza;
			const diLato = Math.sin(angolo) * distanza;
			const centro = lungo(occhio, avanti, inAvanti, destra, diLato * tappa.lato);
			centro.y = occhio.y + (stretto ? ingombro.altezzaStretta : ingombro.altezza);
			const scarto = Math.min(diLato - scala * ingombro.mezzo - 5, -7);
			luogo.posa = { centro, scala, avanti: inAvanti, scarto };
			if (ingombro.baia) baie.push({ x: centro.x, z: centro.z });

			riguardi.push([centro.x, centro.z, ingombro.mezzo * scala + 5]);
			libera(occhio, centro, 5, 11);
			const passo = lungo(occhio, avanti, inAvanti, destra, tappa.lato * scarto);
			riguardi.push([passo.x, passo.z, 9]);
			for (const k of [14, -14]) riguardi.push([passo.x + avanti.x * k, passo.z + avanti.z * k, 8]);
		} else if (tappa.id === 'autore') {
			const distanza = stretto ? 42 : 37;
			const angolo = stretto ? 0 : 0.27;
			const diLato = Math.sin(angolo) * distanza * tappa.lato;
			const centro = lungo(occhio, avanti, Math.cos(angolo) * distanza, destra, diLato);
			centro.y = Math.max(
				occhio.y + (stretto ? 9 : 1.5),
				quota(centro.x, centro.z) + RITRATTO.altezza / 2 + 1.5,
			);
			luogo.posa = { centro, scala: 1, avanti: distanza, scarto: 0 };
			riguardi.push([centro.x, centro.z, RITRATTO.larghezza * 0.7]);
			libera(occhio, centro, 4, 9);
		} else if (tappa.id === 'foglio-1120') {
			const m = misure(stretto);
			const centro = lungo(occhio, avanti, m.distanza, destra, 0);
			centro.y = occhio.y + m.altezza;
			luogo.posa = { centro, scala: m.scala, avanti: m.distanza, scarto: 0 };
			for (const k of [-16, 0, 16]) riguardi.push([centro.x + destra.x * k, centro.z + destra.z * k, 13]);
			libera(occhio, centro, 5, 15);
		}
		return luogo;

		function sguardoDi() {
			if (!i) return new Vector3(0, 16, -170);
			if (tappa.id === 'contatti') return new Vector3(stretto ? -50 : -17, stretto ? 12 : 24, PAGINA_Z + 105);
			const su = tappa.id === 'foglio-1120' ? misure(stretto).sguardo : tappa.carta !== 'basso' ? 1.5 : tappa.id === 'font' ? 4 : 6.5;
			return occhio.clone().addScaledVector(avanti, 40).add(new Vector3(0, su, 0));
		}
	});
	return { luoghi: tutti, quota, riguardi };
}
