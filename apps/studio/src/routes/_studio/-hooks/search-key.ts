import { useHotkey } from '@tanstack/react-hotkeys';
import { useRef } from 'react';
import { hasOpenDialog, studioKeys } from '../-utils/keybindings';

/** Lets the find keys focus a screen's own search; its input takes the ref. */
export function useSearchKey() {
  const input = useRef<HTMLInputElement>(null);

  useHotkey(
    studioKeys.find,
    (event) => {
      if (!input.current || hasOpenDialog()) {
        return;
      }

      event.preventDefault();
      input.current.focus();
      input.current.select();
    },
    // The browser keeps its own find where there is nothing to focus.
    { ignoreInputs: false, preventDefault: false },
  );

  return input;
}
