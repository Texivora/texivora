import { type ReactNode, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HeaderContext, type HeaderSlot } from './header-context';

/** Puts a screen's controls in a part of the Studio header. */
export function StudioHeaderSlot({
  name,
  children,
}: {
  name: HeaderSlot;
  children: ReactNode;
}) {
  const { slots } = useContext(HeaderContext);
  const target = slots[name];

  return target ? createPortal(children, target) : null;
}

/**
 * Says that the screen fills the header from here on, so the header no
 * longer shows it as loading. Every screen of a project calls this, its loading and
 * error states included.
 */
export function useFillsHeader(fills = true) {
  const { setFilled } = useContext(HeaderContext);

  useEffect(() => {
    if (fills) {
      setFilled?.(true);
    }
  }, [fills, setFilled]);
}
