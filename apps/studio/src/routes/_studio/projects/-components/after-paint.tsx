import { type ReactNode, useDeferredValue } from 'react';

/**
 * Shows `fallback` at once and builds its children right after, in pieces the
 * browser can interrupt. What surrounds them appears without waiting for them.
 */
export function AfterPaint({
  fallback,
  children,
}: {
  fallback: ReactNode;
  children: ReactNode;
}) {
  const painted = useDeferredValue(true, false);

  return painted ? children : fallback;
}
