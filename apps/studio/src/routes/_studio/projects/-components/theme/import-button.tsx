import { useMutation } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { Upload } from 'lucide-react';
import { useRef } from 'react';
import { notify } from '../../../-utils/notify';
import { useThemeFormContext } from './editor';
import { ThemeImportDialog } from './import-dialog';

/** Reads a theme file in the browser. The reader loads when first needed. */
async function readFile(file: File) {
  const { maximumThemeFile, readThemeFile, ThemeFileError } = await import(
    '@texivora/theme-import/file'
  );

  if (file.size > maximumThemeFile) {
    throw new ThemeFileError('Choose a file of at most 1 MB.');
  }

  return readThemeFile(await file.text());
}

/** Picks a theme file, then compares it to the theme before it is used. */
export function ThemeImportButton() {
  const { saving } = useThemeFormContext();
  const input = useRef<HTMLInputElement>(null);
  const read = useMutation({
    mutationFn: readFile,
    onError: (cause) => notify.error('Theme not imported', cause.message),
  });

  return (
    <>
      <Input
        ref={input}
        type='file'
        className='hidden'
        accept='.json,.css,.tokens,application/json,text/css'
        aria-label='Theme file'
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';

          if (file) {
            read.mutate(file);
          }
        }}
      />
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={saving || read.isPending}
        className='cursor-pointer'
        title='From a Texivora theme, design tokens or a CSS file'
        onClick={() => input.current?.click()}
      >
        {read.isPending ? <Spinner /> : <Upload />}
        Import
      </Button>
      {read.data && (
        <ThemeImportDialog imported={read.data} onClose={read.reset} />
      )}
    </>
  );
}
