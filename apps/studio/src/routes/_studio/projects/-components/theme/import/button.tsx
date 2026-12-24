import { useNavigate, useSearch } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogTrigger,
} from '@texivora/ui/components/responsive-dialog';
import { Upload } from 'lucide-react';
import { useState } from 'react';
import { useThemeFormContext } from '../editor';
import { resetThemeImport } from './form';
import { ThemeImportWizard } from './wizard';

/**
 * Opens the steps that bring in a theme from elsewhere. The address of an
 * agent's proposal opens them too.
 */
export function ThemeImportButton() {
  const { saving } = useThemeFormContext();
  const proposal = useSearch({
    strict: false,
    select: (search) => search.proposal,
  });
  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);

  function changeOpen(next: boolean) {
    if (next) {
      resetThemeImport();
    }

    setChoosing(next);

    if (!next && proposal) {
      void navigate({
        to: '.',
        replace: true,
        resetScroll: false,
        search: (previous) => ({ ...previous, proposal: undefined }),
      });
    }
  }

  return (
    <ResponsiveDialog
      open={choosing || proposal !== undefined}
      onOpenChange={changeOpen}
    >
      <ResponsiveDialogTrigger asChild>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={saving}
          className='cursor-pointer'
        >
          <Upload />
          Import
        </Button>
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent className={{ dialog: 'sm:max-w-xl' }}>
        <ThemeImportWizard onClose={() => changeOpen(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
