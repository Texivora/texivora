import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { ConversionNotice } from './conversion-notice';
import { useEditor } from './editor';
import { SizeClassNotice } from './size-class-notice';

/** What the editor has to say about the page, above the canvas. */
export function EditorNotices() {
  const { initialPage, preview, sizes, state, autosave, reload } = useEditor();
  // Undoing the edits that failed leaves nothing to report.
  const failure = state.dirty ? autosave.failure : null;
  const problem =
    state.error ||
    (failure && failure.kind !== 'offline' ? failure.message : '');

  return (
    <>
      <ConversionNotice notes={initialPage.conversionNotes} />
      {sizes.previewing && !preview && <SizeClassNotice />}
      {problem && (
        <Alert variant='destructive' className='shrink-0 rounded-none'>
          <AlertDescription>
            {problem} <span>Reloading replaces your unsaved changes.</span>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={state.disabled || autosave.saving}
              className='cursor-pointer'
              onClick={() => void reload()}
            >
              Reload saved page
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
