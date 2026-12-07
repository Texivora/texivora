import { useLocation } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export function FormActions({ children }: { children: ReactNode }) {
  const isSettings = useLocation({
    select: (location) => location.pathname.startsWith('/settings'),
  });
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTarget(
      document.getElementById(
        isSettings ? 'settings-form-actions' : 'dialog-form-actions',
      ),
    );
  }, [isSettings]);

  if (!target) {
    return null;
  }

  return createPortal(
    isSettings ? (
      <div className='flex w-full justify-end gap-3 max-md:*:flex-1'>
        {children}
      </div>
    ) : (
      children
    ),
    target,
  );
}
