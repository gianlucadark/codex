/** Le ombre del sole: una mappa sola, che segue la camera. */
import {
	DepthTexture,
	DoubleSide,
	MeshBasicMaterial,
	OrthographicCamera,
	Vector3,
	WebGLRenderTarget,
	type Camera,
	type Scene,
	type WebGLRenderer,
} from 'three';
import { SOLE, type Materiali } from './materiali';

/** le scritte e i fogli sottili stanno su questo livello: si vedono ma non fanno ombra */
export const SENZA_OMBRA = 1;

/** metà del quadrato di terreno coperto */
const RAGGIO = 85;

export class Ombre {
	private mappa!: WebGLRenderTarget;
	private readonly luce = new OrthographicCamera(-RAGGIO, RAGGIO, RAGGIO, -RAGGIO, 1, 420);
	private readonly sagoma = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
	private readonly centro = new Vector3();
	private readonly avanti = new Vector3();

	constructor(
		private readonly materiali: Materiali,
		lato: number,
	) {
		this.misura(lato);
	}

	misura(lato: number) {
		if (this.mappa?.width === lato) return;
		this.mappa?.dispose();
		this.mappa = new WebGLRenderTarget(lato, lato, { depthTexture: new DepthTexture(lato, lato) });
		this.materiali.comuni.tOmbra.value = this.mappa.depthTexture;
	}

	aggiorna(R: WebGLRenderer, scena: Scene, camera: Camera) {
		const { luce, centro, avanti } = this;
		avanti.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
		centro.copy(camera.position).addScaledVector(avanti, 62).setY(10);
		luce.position.copy(centro).addScaledVector(SOLE, 210);
		luce.lookAt(centro);
		luce.updateMatrixWorld();
		luce.updateProjectionMatrix();
		this.materiali.comuni.uLuce.value.multiplyMatrices(luce.projectionMatrix, luce.matrixWorldInverse);

		scena.overrideMaterial = this.sagoma;
		R.setRenderTarget(this.mappa);
		R.clear();
		R.render(scena, luce);
		scena.overrideMaterial = null;
	}

	libera() {
		this.mappa.dispose();
		this.mappa.depthTexture?.dispose();
		this.sagoma.dispose();
	}
}
