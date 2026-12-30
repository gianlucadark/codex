/** Il costruttore dell'oggetto di ogni progetto. */
import type { Stampe } from '../disegni';
import type { IdProgetto } from '../tappe';
import { faro } from './faro';
import { finestra } from './finestra';
import { pagina } from './pagina';
import { ruota } from './ruota';
import { stendardo } from './stendardo';
import type { Bottega, Oggetto } from './tipi';
import { vaso } from './vaso';

export const OGGETTI: Record<IdProgetto, (b: Bottega, s: Stampe) => Oggetto> = {
	orbit: (b, s) => ruota(b, s.formati),
	lightship: (b, s) => faro(b, s.vela),
	uxability: (b, s) => stendardo(b, s.stendardo.mappa, s.stendardo.proporzione),
	'uxability-extension': (b, s) => pagina(b, s.pagina.mappa, s.pagina.proporzione),
	'portfolio-3d': finestra,
	creta: vaso,
};
