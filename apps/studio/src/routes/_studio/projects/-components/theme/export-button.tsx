import { projectTheme } from '@texivora/kernel';
import { exportTheme } from '@texivora/theme-import';
import { Button } from '@texivora/ui/components/button';
import { Download } from 'lucide-react';
import { notify } from '../../../-utils/notify';
import { useThemeFormContext } from './editor';

/** Downloads the theme as it is shown, unsaved changes included. */
export function ThemeExportButton() {
  const { form } = useThemeFormContext();

  function download() {
    const theme = projectTheme.safeParse(form.state.values);

    if (!theme.success) {
      notify.error(
        'Theme not exported',
        theme.error.issues[0]?.message ?? 'Check the tokens and try again.',
      );

      return;
    }

    const url = URL.createObjectURL(
      new Blob([exportTheme(theme.data)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'texivora-theme.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button
      type='button'
      variant='outline'
      size='sm'
      className='cursor-pointer'
      onClick={download}
    >
      <Download />
      Export
    </Button>
  );
}
