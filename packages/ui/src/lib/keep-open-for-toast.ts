// Pressing a toast must not close the dialog behind it.
export function keepOpenForToast(
  event: CustomEvent<{ originalEvent: PointerEvent }>,
) {
  const { target } = event.detail.originalEvent;

  if (target instanceof Element && target.closest('[data-sonner-toaster]')) {
    event.preventDefault();
  }
}
