import { useMutation } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { FileUp, Globe, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { notify } from '../../../-utils/notify';
import { useThemeFormContext } from './editor';
import { ThemeImportDialog } from './import-dialog';
import { ThemeWebsiteDialog } from './import-website';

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

/**
 * Reads a theme from a file or a website, then compares it to the project's
 * before it is used.
 */
export function ThemeImportButton() {
  const { saving } = useThemeFormContext();
  const input = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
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
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={saving || read.isPending}
            className='cursor-pointer'
          >
            {read.isPending ? <Spinner /> : <Upload />}
            Import
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuItem
            className='cursor-pointer'
            title='A Texivora theme, design tokens or a CSS file'
            onSelect={() => input.current?.click()}
          >
            <FileUp />
            From a file
          </DropdownMenuItem>
          <DropdownMenuItem
            className='cursor-pointer'
            onSelect={() => setAsking(true)}
          >
            <Globe />
            From a website
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {asking && <ThemeWebsiteDialog onClose={() => setAsking(false)} />}
      {read.data && (
        <ThemeImportDialog imported={read.data} onClose={read.reset} />
      )}
    </>
  );
}
