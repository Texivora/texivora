import { useLocation } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export function FormActions({ children }: { children: ReactNode }) {
  const isSettings = useLocation({
    select: (location) => location.pathname.startsWith('/studio/settings'),
  });
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTarget(document.getElementById('settings-form-actions'));
  }, []);
  const actions = <div className='flex justify-end gap-3'>{children}</div>;

  if (isSettings) {
    return target ? createPortal(actions, target) : null;
  }

  return actions;
}
