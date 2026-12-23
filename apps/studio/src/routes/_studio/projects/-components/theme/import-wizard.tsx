import type { ImportedTheme } from '@texivora/theme-import';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
} from '@texivora/ui/components/responsive-dialog';
import { useState } from 'react';
import { ThemeImportMatch } from './import-match';
import { ThemeImportSource } from './import-source';

export type ThemeSource = {
  imported: ImportedTheme;
  /** The website it was read from and the address typed, unless it is a file. */
  website?: { site: string; address: string };
};

/**
 * Imports a theme in two steps: where it comes from, then what it replaces.
 * One dialog stays open for both.
 */
export function ThemeImportWizard({ onClose }: { onClose: () => void }) {
  const [source, setSource] = useState<ThemeSource>();
  const [matching, setMatching] = useState(false);

  return (
    <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent className={{ dialog: 'sm:max-w-xl' }}>
        {source && matching ? (
          <ThemeImportMatch
            source={source}
            onBack={() => setMatching(false)}
            onClose={onClose}
          />
        ) : (
          <ThemeImportSource
            address={source?.website?.address ?? ''}
            onRead={(next) => {
              setSource(next);
              setMatching(true);
            }}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
