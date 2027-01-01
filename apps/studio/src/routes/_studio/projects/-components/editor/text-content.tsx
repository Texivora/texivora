import { isValueLink, isValueSource, type PageNode } from '@texivora/kernel';
import { Textarea } from '@texivora/ui/components/textarea';
import {
  editedTemplate,
  retypeTemplate,
  templateSource,
  type WordedNode,
  withTemplate,
} from '../../-utils/text-template';
import { useComponentProps } from './components/use-component-props';

/**
 * A text's words. In a component, `{Name}` in them is the prop of that name.
 * Texts with linked values keep their own words here, for Placeholders.
 */
export function TextContent({
  node,
  onChange,
}: {
  node: WordedNode;
  onChange: (node: PageNode) => void;
}) {
  const { props } = useComponentProps();
  const template = editedTemplate(node);
  const linked = template.some(
    (part) => isValueLink(part) || isValueSource(part),
  );

  return (
    <Textarea
      aria-label={node.type === 'text' ? 'Text content' : 'Shape text'}
      value={linked ? node.text : templateSource(template, props)}
      maxLength={2000}
      className='mt-1 min-h-20 text-sm'
      onChange={(event) => {
        const words = event.target.value;

        onChange(
          linked
            ? { ...node, text: words }
            : withTemplate(
                node,
                retypeTemplate(
                  template,
                  words,
                  event.target.selectionEnd,
                  props,
                ),
              ),
        );
      }}
    />
  );
}
