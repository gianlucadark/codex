/** Il banco dove si preparano le immagini dell'apertura: una passata alla volta, fuori dallo schermo. */
import {
	Camera,
	Color,
	Mesh,
	PlaneGeometry,
	Scene,
	type BufferGeometry,
	type ShaderMaterial,
	type WebGLRenderTarget,
	type WebGLRenderer,
} from 'three';

/** esegue `lavoro` e rimette il renderer com'era. `passa` disegna una geometria (o tutto il quadro) con un materiale */
export function banco(
	R: WebGLRenderer,
	lavoro: (passa: (m: ShaderMaterial, a: WebGLRenderTarget, g?: BufferGeometry) => void) => void,
) {
	const scena = new Scene();
	const camera = new Camera();
	const quadro = new PlaneGeometry(2, 2);
	const colore = R.getClearColor(new Color());
	const alfa = R.getClearAlpha();
	lavoro((m, a, g = quadro) => {
		const pezzo = new Mesh(g, m);
		pezzo.frustumCulled = false;
		scena.clear();
		scena.add(pezzo);
		R.setRenderTarget(a);
		R.clear();
		R.render(scena, camera);
	});
	R.setRenderTarget(null);
	R.setClearColor(colore, alfa);
	quadro.dispose();
}
