import { useMutation } from '@tanstack/react-query';
import { Button } from '@texivora/button-ui-plugin';
import type { OpenFileProps } from '@texivora/files-plugin';
import { isPluginError } from '@texivora/plugin-sdk';
import { Textarea } from '@texivora/ui/components/textarea';
import {
  Viewer,
  ViewerArea,
  ViewerBar,
  ViewerLoading,
  ViewerProblem,
  ViewerStatus,
} from '@texivora/viewer-ui-plugin';
import { useEffect, useState } from 'react';
import { useFileContent } from './use-file-content';

type ReadText = {
  text: string;
  /** How its lines end, which an editor in a browser would change. */
  lineEnd: '\n' | '\r\n';
  /** Whether saving it would keep every character. */
  canEdit: boolean;
};

async function readText(content: Blob): Promise<ReadText> {
  const bytes = await content.arrayBuffer();

  try {
    const text = new TextDecoder('utf-8', {
      fatal: true,
      // It stays in the text, so that it is still there once that is saved.
      ignoreBOM: true,
    }).decode(bytes);

    return {
      text: text.replaceAll('\r\n', '\n'),
      lineEnd: text.includes('\r\n') ? '\r\n' : '\n',
      canEdit: true,
    };
  } catch {
    // The usual one of older files. Every byte is a character in it.
    return {
      text: new TextDecoder('windows-1252').decode(bytes),
      lineEnd: '\n',
      canEdit: false,
    };
  }
}

const asText = ['text', readText] as const;

function statusOf({ isEdited, text }: { isEdited: boolean; text: string }) {
  if (isEdited) {
    return 'Not saved yet';
  }

  const lines = text.split('\n').length;

  return lines === 1 ? '1 line' : `${lines} lines`;
}

function TextEditor({
  name,
  read: { text, lineEnd, canEdit },
  save,
  onEdited,
}: {
  name: string;
  read: ReadText;
} & Pick<OpenFileProps, 'save' | 'onEdited'>) {
  const [draft, setDraft] = useState<{
    saved: string;
    value: string;
    /** What is being saved, while someone can go on typing. */
    sent?: string;
  }>({ saved: text, value: text });
  const saving = useMutation({
    // Its type is known from its name.
    mutationFn: async (value: string) =>
      save?.(new Blob([value.replaceAll('\n', lineEnd)])),
  });

  // Something new was saved, here or elsewhere. What someone typed since stays.
  if (draft.saved !== text) {
    const isUntouched =
      draft.value === draft.saved &&
      // They went back to what was there after they saved this.
      draft.sent !== text;
    setDraft({ saved: text, value: isUntouched ? text : draft.value });
  }

  const { value } = draft;
  const isEdited = value !== text;

  useEffect(() => {
    onEdited?.(isEdited);

    // What was typed is gone with the editor.
    return () => onEdited?.(false);
  }, [isEdited, onEdited]);

  const problem =
    saving.isError &&
    ((isPluginError(saving.error) && saving.error.reason) ||
      'That was not saved. Please try again.');

  return (
    <Viewer>
      <ViewerBar>
        <ViewerStatus
          message={
            canEdit
              ? statusOf({ isEdited, text })
              : 'This text is not UTF-8, so it can only be read here.'
          }
        />
        {problem && (
          <p role='alert' className='text-destructive'>
            {problem}
          </p>
        )}
        {save && canEdit && (
          <Button
            size='small'
            label={saving.isPending ? 'Saving…' : 'Save'}
            isDisabled={!isEdited || value === '' || saving.isPending}
            onPress={() => {
              setDraft({ ...draft, sent: value });
              saving.mutate(value);
            }}
          />
        )}
      </ViewerBar>
      <Textarea
        aria-label={name}
        value={value}
        readOnly={!save || !canEdit}
        spellCheck={false}
        className='min-h-0 flex-1 resize-none rounded-none border-0 p-4 font-mono text-sm shadow-none focus-visible:ring-0'
        onChange={({ target }) => setDraft({ ...draft, value: target.value })}
      />
    </Viewer>
  );
}

export function TextViewer({ file, load, save, onEdited }: OpenFileProps) {
  const read = useFileContent(file, load, asText);

  if (read.isError) {
    return (
      <ViewerProblem message='This file can’t be read right now. Please try again.' />
    );
  }

  return read.data ? (
    <TextEditor
      name={file.name}
      read={read.data}
      save={save}
      onEdited={onEdited}
    />
  ) : (
    <Viewer>
      <ViewerBar>
        <ViewerStatus message='' />
        {save && <Button size='small' label='Save' isDisabled />}
      </ViewerBar>
      <ViewerArea label={file.name}>
        <ViewerLoading />
      </ViewerArea>
    </Viewer>
  );
}
