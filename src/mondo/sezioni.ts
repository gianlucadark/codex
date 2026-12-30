/** Dove si legge, nella pagina, quello che nel mondo è una tappa. */
import { TAPPE } from './tappe';

/** la sezione di una tappa. Il foglio 1120 c'è solo nel mondo: vale quella appena prima. `null` per l'inizio */
export function sezioneDi(tappa: number): HTMLElement | null {
	for (let i = tappa; i > 0; i--) {
		const sezione = document.getElementById(TAPPE[i].progetto ? 'progetti' : TAPPE[i].ancora);
		if (sezione?.getClientRects().length) return sezione;
	}
	return null;
}
