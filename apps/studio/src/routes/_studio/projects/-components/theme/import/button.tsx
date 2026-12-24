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

/** Opens the steps that bring in a theme from elsewhere. */
export function ThemeImportButton() {
  const { saving } = useThemeFormContext();
  const [open, setOpen] = useState(false);

  function changeOpen(next: boolean) {
    if (next) {
      resetThemeImport();
    }

    setOpen(next);
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={changeOpen}>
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
        <ThemeImportWizard onClose={() => setOpen(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
