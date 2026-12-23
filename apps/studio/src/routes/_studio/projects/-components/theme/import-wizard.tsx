import type { ImportedTheme } from '@texivora/theme-import';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ThemeImportMatch } from './import-match';
import { ThemeImportSource } from './import-source';

export type ThemeSource = {
  imported: ImportedTheme;
  /** The website it was read from and the address typed, unless it is a file. */
  website?: { site: string; address: string };
};

/**
 * The two steps of an import, inside its dialog: where the theme comes from,
 * then what it replaces.
 */
export function ThemeImportWizard({ onClose }: { onClose: () => void }) {
  const [source, setSource] = useState<ThemeSource>();
  const [matching, setMatching] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  /** Shows a step, and tells people who use a keyboard or screen reader. */
  function show(change: () => void) {
    flushSync(change);
    title.current?.focus();
  }

  if (source && matching) {
    return (
      <ThemeImportMatch
        source={source}
        titleRef={title}
        onBack={() => show(() => setMatching(false))}
        onClose={onClose}
      />
    );
  }

  return (
    <ThemeImportSource
      address={source?.website?.address ?? ''}
      titleRef={title}
      onRead={(next) =>
        show(() => {
          setSource(next);
          setMatching(true);
        })
      }
    />
  );
}
