/** Chi usa la tastiera o ascolta la pagina riparte dal titolo. */
export function fuocoSulTitolo() {
	const h1 = document.querySelector<HTMLElement>('main h1');
	if (!h1) return;
	h1.tabIndex = -1;
	h1.focus({ preventScroll: true });
}
