import type { PageNode } from '@texivora/kernel';
import { Label } from '@texivora/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { InspectorSection, InspectorSectionTitle } from '../inspector-section';
import { ValueDisplayInput } from './display';
import { LinkedTextInput } from './text';
import { ValueSelect } from './value-select';

/** Links values without changing the element's placeholder content. */
export function LinksInspector({
  node,
  onChange,
}: {
  node: PageNode;
  onChange: (node: PageNode) => void;
}) {
  const variables = useLinkableVariables();

  if (
    node.type === 'circle' ||
    node.parentId === null ||
    (node.type === 'rectangle' && node.operation)
  ) {
    return null;
  }

  return (
    <InspectorSection>
      <InspectorSectionTitle>Data links</InspectorSectionTitle>
      {node.type === 'image' ? (
        <div className='grid gap-3'>
          <Label className='grid gap-1 text-xs'>
            Image
            <ValueSelect
              label='Linked image'
              image
              value={node.links?.image}
              onChange={(image) =>
                onChange({ ...node, links: { ...node.links, image } })
              }
            />
          </Label>
          <Label className='grid gap-1 text-xs'>
            Description
            <ValueSelect
              label='Linked image description'
              value={node.links?.alt}
              onChange={(alt) =>
                onChange({ ...node, links: { ...node.links, alt } })
              }
            />
          </Label>
          {node.links?.alt && (
            <ValueDisplayInput
              value={node.links.alt.display}
              onChange={(display) =>
                onChange({
                  ...node,
                  links: {
                    ...node.links,
                    alt: { ...node.links!.alt!, display },
                  },
                })
              }
            />
          )}
        </div>
      ) : (
        <LinkedTextInput
          value={node.links?.text}
          onChange={(text) =>
            onChange({ ...node, links: { ...node.links, text } })
          }
        />
      )}
      {node.type === 'rectangle' && !node.isGroup && (
        <Label className='mt-3 grid gap-1 text-xs'>
          Repeat contents for
          <Select
            value={node.links?.list?.variable ?? 'none'}
            onValueChange={(next) =>
              onChange({
                ...node,
                links: {
                  ...node.links,
                  list: next !== 'none' ? { variable: next } : undefined,
                },
              })
            }
          >
            <SelectTrigger aria-label='Repeat contents for'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='none'>Do not repeat</SelectItem>
              {node.links?.list &&
                !variables.some(
                  (item) => item.variable.id === node.links?.list?.variable,
                ) && (
                  <SelectItem value={node.links.list.variable}>
                    Missing variable
                  </SelectItem>
                )}
              {variables
                .filter((item) => item.shape === 'list')
                .map(({ variable }) => (
                  <SelectItem key={variable.id} value={variable.id}>
                    {variable.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Label>
      )}
      <p className='mt-2 text-xs text-muted-foreground'>
        Unlinked or unavailable values use the element’s own content.
        Placeholders shows that content while designing.
      </p>
    </InspectorSection>
  );
}
