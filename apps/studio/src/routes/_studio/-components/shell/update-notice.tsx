import { toast } from '@texivora/ui/components/sonner';
import { useEffect } from 'react';
import { useNewVersion } from '../../../-hooks/use-new-version';

export function UpdateNotice() {
  const { newVersion } = useNewVersion();

  useEffect(() => {
    if (!newVersion) {
      return;
    }

    const id = toast('Studio is out of date', {
      description: `Refresh to use version ${newVersion}. Save your changes first.`,
      duration: Number.POSITIVE_INFINITY,
      action: { label: 'Refresh', onClick: () => window.location.reload() },
    });

    return () => {
      toast.dismiss(id);
    };
  }, [newVersion]);

  return null;
}
