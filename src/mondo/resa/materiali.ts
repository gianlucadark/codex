/** I materiali del mondo: condividono luce, tremito e fittezza del tratto, cambiano tono e disegno. */
import {
	DoubleSide,
	GLSL3,
	Matrix4,
	ShaderMaterial,
	Vector3,
	Vector4,
	type IUniform,
	type Texture,
} from 'three';
import * as tratto from './tratto';

export type Uniformi = Record<string, IUniform>;

/** da dove viene il sole del mondo */
export const SOLE = new Vector3(-0.62, 0.62, 0.48).normalize();

export class Materiali {
	readonly comuni: Uniformi;
	/** superfici, dalla più chiara alla più scura */
	readonly chiaro: ShaderMaterial;
	readonly medio: ShaderMaterial;
	readonly scuro: ShaderMaterial;
	readonly nero: ShaderMaterial;
	readonly terra: ShaderMaterial;

	private readonly fusi = new Map<ShaderMaterial, ShaderMaterial>();
	private readonly tutti: ShaderMaterial[] = [];

	constructor(rumore: Texture) {
		this.comuni = {
			tRumore: { value: rumore },
			tOmbra: { value: null },
			uLuce: { value: new Matrix4() },
			uSole: { value: SOLE },
			uFitto: { value: 6.5 },
			uTremito: { value: 0 },
			uVelo: { value: 400 },
		};
		this.chiaro = this.superficie(-0.12);
		this.medio = this.superficie(0);
		this.scuro = this.superficie(0.16);
		this.nero = this.superficie(0.6);
		this.terra = this.superficie(0.1);
	}

	acqua = () => this.crea(tratto.acqua);
	scritta = (mappa: Texture) => this.crea(tratto.scritta, mappa);
	/** curva: stoffe e superfici tonde, che si ombreggiano piegandosi */
	immagine = (mappa: Texture, curva = false) =>
		this.crea(tratto.immagine, mappa, curva ? { CURVA: '' } : {});
	portale = () => this.crea(tratto.portale);
	lente(mappa: Texture) {
		const m = this.crea(tratto.lente, mappa);
		m.uniforms.uLente = { value: new Vector4() };
		return m;
	}

	/** il foglio 1120: pelle, corpo della macchina e segni di chi disegna, uno sopra l'altro */
	pelle(fondo: Texture, corpo: Texture, segni: Texture, uCorpo: IUniform<number>) {
		const m = this.crea(tratto.pelle, fondo);
		Object.assign(m.uniforms, { tCorpo: { value: corpo }, tSegni: { value: segni }, uCorpo });
		return m;
	}
	/** superficie che compare allargandosi; `uNasce` è il raggio già visibile */
	nascente(tono: number, uNasce: IUniform<number>) {
		const m = this.crea(tratto.nascente, null, { FUSO: '' });
		m.uniforms.uTono.value = tono;
		m.uniforms.uNasce = uNasce;
		return m;
	}

	/** lo stesso materiale per i pezzi uniti in una geometria sola (vedi Cantiere) */
	fuso(m: ShaderMaterial): ShaderMaterial {
		let f = this.fusi.get(m);
		if (!f) {
			f = this.crea(m.fragmentShader, null, { FUSO: '' });
			f.uniforms.uTono = m.uniforms.uTono;
			this.fusi.set(m, f);
		}
		return f;
	}

	libera() {
		for (const m of this.tutti) m.dispose();
	}

	private superficie(tono: number) {
		const m = this.crea(tratto.superficie);
		m.uniforms.uTono.value = tono;
		return m;
	}

	private crea(fragmentShader: string, mappa: Texture | null = null, defines: Record<string, string> = {}) {
		const m = new ShaderMaterial({
			glslVersion: GLSL3,
			vertexShader: tratto.vertice,
			fragmentShader,
			defines,
			side: DoubleSide,
			uniforms: { ...this.comuni, uTono: { value: 0 }, tMappa: { value: mappa } },
		});
		this.tutti.push(m);
		return m;
	}
}
