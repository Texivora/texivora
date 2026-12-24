/**
 * Scrolls Preview to a section, below the page's headers that stay in view.
 * `headers` are the elements directly in the page.
 */
export function scrollToSection(
  surface: Element | null,
  sectionId: string,
  headers: string[],
) {
  const element = (id: string) =>
    surface?.querySelector<HTMLElement>(`[data-element-id="${id}"]`);
  const viewport = surface?.closest<HTMLElement>('[data-canvas-viewport]');

  if (!viewport) {
    return;
  }

  const zoom = Number(viewport.dataset.zoom) || 1;
  const covered = headers.map((id) => {
    const header = element(id);
    const style = header && getComputedStyle(header);

    return style?.position === 'sticky'
      ? Number.parseFloat(style.top) * zoom +
          header!.getBoundingClientRect().height
      : 0;
  });

  // Where to stop is worked out when the scroll starts, so the padding does
  // not have to stay.
  viewport.style.scrollPaddingTop = `${Math.max(0, ...covered.filter((height) => height < viewport.clientHeight / 2))}px`;
  element(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  viewport.style.scrollPaddingTop = '';
}
