import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@texivora/button-ui-plugin';
import { core } from '@texivora/core-plugin';
import { type FileToolProps, filesKey } from '@texivora/files-plugin';
import { isPluginError } from '@texivora/plugin-sdk';
import { defineViews, usePlugin } from '@texivora/plugin-sdk-react';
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
        make.mutate(undefined, { onSuccess: ({ id }) => onOpen(id) })
      }
    />
  ) : null;
}

export const views = defineViews(latex, { makeButton: MakeButton });
