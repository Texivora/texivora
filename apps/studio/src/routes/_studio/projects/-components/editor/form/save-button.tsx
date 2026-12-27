import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Save } from 'lucide-react';
import { studioKeys } from '../../../../-utils/keybindings';
import { Shortcut } from '../shortcut';
import { useEditor } from './editor';

/** Saves the page by hand, for people who turned autosave off. */
export function SaveButton() {
  const {
    kind,
    state: { formId, submitting },
    unsaved,
    canSave,
  } = useEditor();

  function describe(whenUnsaved: string) {
    if (submitting) {
      return 'Saving…';
    }

    return unsaved ? whenUnsaved : 'Saved';
  }

  return (
    <>
      {/* Announced to screen readers; the button shows the state. */}
      <span role='status' className='sr-only'>
        {describe('Unsaved changes')}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            form={formId}
            type='submit'
            size='icon-sm'
            aria-label={kind === 'component' ? 'Save component' : 'Save page'}
            disabled={!canSave}
            className='cursor-pointer'
          >
            <Save />
          </Button>
        </TooltipTrigger>
        <TooltipContent className='flex items-center gap-2'>
          {describe('Save')}
          <Shortcut hotkey={studioKeys.save} />
        </TooltipContent>
      </Tooltip>
    </>
  );
}
