import { Button } from '@texivora/ui/components/button';
import { Upload } from 'lucide-react';
import { useState } from 'react';
import { useThemeFormContext } from './editor';
import { ThemeImportWizard } from './import-wizard';

/** Opens the steps that bring in a theme from elsewhere. */
export function ThemeImportButton() {
  const { saving } = useThemeFormContext();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={saving}
        className='cursor-pointer'
        onClick={() => setOpen(true)}
      >
        <Upload />
        Import
      </Button>
      {open && <ThemeImportWizard onClose={() => setOpen(false)} />}
    </>
  );
}
