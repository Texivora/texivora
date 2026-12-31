import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@texivora/button-ui-plugin';
import { core } from '@texivora/core-plugin';
import { type FileToolProps, filesKey } from '@texivora/files-plugin';
import { isPluginError } from '@texivora/plugin-sdk';
import { defineViews, usePlugin } from '@texivora/plugin-sdk-react';
import { useEffect, useRef } from 'react';
import { latex } from './index';

/** Makes the PDF of an open document, and shows it. */
function MakeButton({
  projectId,
  file,
  save,
  isEdited,
  onOpen,
}: FileToolProps) {
  const { action } = usePlugin(latex);
  const { action: tell } = usePlugin(core);
  const queryClient = useQueryClient();
  // People can go on typing while the PDF is made.
  const hasNewText = useRef(isEdited);

  useEffect(() => {
    hasNewText.current = isEdited;
  }, [isEdited]);

  const make = useMutation({
    mutationFn: () => action('savePdf', { id: file.id }),
    onError: (error) =>
      tell('notify', {
        type: 'error',
        title: `${file.name} could not be made into a PDF`,
        description:
          (isPluginError(error) ? error.reason : undefined) ??
          'Please try again.',
      }),
    // Also after a failure, as someone else may have changed the files.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: filesKey(projectId) }),
  });

  // An older version is only there to look at.
  return save ? (
    <Button
      size='small'
      look='outline'
      label={make.isPending ? 'Making the PDF…' : 'Make PDF'}
      // It is made of what is saved, and then shown instead of the document.
      isDisabled={isEdited || make.isPending}
      onPress={() =>
        // Not for someone who has left the file by then.
        make.mutate(undefined, {
          onSuccess: ({ id, name }) =>
            // Another file would open in its place, and lose what they typed.
            hasNewText.current
              ? tell('notify', {
                  type: 'success',
                  title: `${name} is ready`,
                  description:
                    'It doesn’t have what you typed since. It is in Files.',
                })
              : onOpen(id),
        })
      }
    />
  ) : null;
}

export const views = defineViews(latex, { makeButton: MakeButton });
