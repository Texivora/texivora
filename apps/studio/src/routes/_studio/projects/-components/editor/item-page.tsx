import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { createVariable, type PageDocument } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { useId } from 'react';
import { useBackendPart } from '../../-hooks/backend-part';
import { useCollectionSamples } from '../../-hooks/collection-samples';
import { useCollections } from '../../-hooks/collections';
import { useProjectPermission } from '../../-hooks/project-access';
import { useSaveVariables, useVariables } from '../../-hooks/variables';
import {
  currentItemSource,
  currentItemVariable,
  itemSample,
  sampleItems,
  sampleItemsOptions,
  withItemSample,
} from '../../-utils/item-pages';
import { variableNameFrom } from '../../-utils/variables';
import { InspectorSelectTrigger } from './inspector-select-trigger';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);
const onePage = 'one';

/**
 * Whether a page is published once, or once for each item of a collection,
 * and which development item the canvas shows it for.
 */
export function ItemPageControls({
  itemsOf,
  onChange,
}: {
  itemsOf: PageDocument['itemsOf'];
  onChange: (itemsOf: PageDocument['itemsOf']) => void;
}) {
  const { projectId, pageId } = pageRoute.useParams();
  const id = useId();
  const queryClient = useQueryClient();
  const backend = useBackendPart();
  const collections = useCollections();
  const { document } = useVariables();
  const saveVariables = useSaveVariables();
  const canEditData = useProjectPermission('editor.editData');
  const collection = collections.find(({ id }) => id === itemsOf);
  const samples = useCollectionSamples(collection);
  const current =
    itemsOf && currentItemVariable(document.variables, pageId, itemsOf);

  // The page reads its item from a variable like any other, made for it.
  const choose = useMutation({
    mutationFn: async (id: string) => {
      const chosen = collections.find((item) => item.id === id);

      if (!chosen || currentItemVariable(document.variables, pageId, id)) {
        return id;
      }

      const items = await queryClient.fetchQuery(
        sampleItemsOptions(projectId, backend?.id ?? '', chosen.slug),
      );
      const source = currentItemSource(
        chosen,
        sampleItems(chosen, items)[0]?.slug ?? '',
      );

      if (source) {
        await saveVariables.mutateAsync((saved) => ({
          ...saved,
          variables: [
            ...saved.variables,
            createVariable(
              saved,
              variableNameFrom(`current_${chosen.slug}`),
              source,
              pageId,
            ),
          ],
        }));
      }

      return id;
    },
    onSuccess: onChange,
  });

  function showItem(slug: string) {
    if (!current) {
      return;
    }

    saveVariables.mutate((saved) => ({
      ...saved,
      variables: saved.variables.map((variable) =>
        variable.id === current.id
          ? { ...variable, source: withItemSample(variable.source, slug) }
          : variable,
      ),
    }));
  }

  // Its item comes from a variable, which this makes and changes.
  if (!canEditData || (collections.length === 0 && !itemsOf)) {
    return null;
  }

  return (
    <>
      <ActionRow isSmall>
        <ActionRowTitle controlId={`${id}-publish`}>Publish as</ActionRowTitle>
        <ActionRowAction>
          <Select
            value={itemsOf ?? onePage}
            disabled={choose.isPending}
            onValueChange={(value) => {
              if (value === onePage) {
                onChange(undefined);
              } else {
                choose.mutate(value);
              }
            }}
          >
            <InspectorSelectTrigger id={`${id}-publish`}>
              <SelectValue placeholder='Missing collection' />
            </InspectorSelectTrigger>
            <SelectContent>
              <SelectItem value={onePage}>One page</SelectItem>
              {collections.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  A page for each of {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ActionRowAction>
      </ActionRow>
      {current && samples.length > 0 && (
        <ActionRow isSmall>
          <ActionRowTitle controlId={`${id}-showing`}>Showing</ActionRowTitle>
          <ActionRowAction>
            <Select value={itemSample(current.source)} onValueChange={showItem}>
              <InspectorSelectTrigger id={`${id}-showing`}>
                <SelectValue placeholder='Choose an item' />
              </InspectorSelectTrigger>
              <SelectContent>
                {samples.map((item) => (
                  <SelectItem key={item.slug} value={item.slug}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ActionRowAction>
        </ActionRow>
      )}
    </>
  );
}
