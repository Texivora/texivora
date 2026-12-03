// Pressing a toast or a tool shown above a dialog must not close the dialog.
export function keepOpenOnPress(
  event: CustomEvent<{ originalEvent: PointerEvent }>,
) {
  const { target } = event.detail.originalEvent;

  if (
    target instanceof Element &&
    target.closest('[data-sonner-toaster], [data-above-dialogs]')
  ) {
    event.preventDefault();
  }
}

// Escape belongs to an active tool first. The next press closes the dialog.
export function keepOpenOnEscape(event: KeyboardEvent) {
  if (document.querySelector('[data-above-dialogs="active"]')) {
    event.preventDefault();
  }
}
