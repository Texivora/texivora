import type { PageDocument, PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';

const gaps = { small: 'gap-2', medium: 'gap-4', large: 'gap-8' };
const padding = { small: 'p-3', medium: 'p-6', large: 'p-10' };

export function PageCanvas({
  document,
  selectedId,
  preview,
  onSelect,
}: {
  document: PageDocument;
  selectedId: string;
  preview: boolean;
  onSelect: (id: string) => void;
}) {
  const root = document.nodes.find((node) => node.parentId === null)!;

  function renderNode(node: PageNode) {
    const children = document.nodes.filter((item) => item.parentId === node.id);

    return (
      <div
        key={node.id}
        data-element-id={node.id}
        className={cn(
          'relative min-w-0',
          node.type === 'container' && 'min-h-24 flex-1',
          !preview &&
            'rounded-sm outline outline-1 outline-dashed outline-border',
          !preview &&
            selectedId === node.id &&
            'outline-2 outline-solid outline-primary',
        )}
        onClick={
          preview
            ? undefined
            : (event) => {
                event.stopPropagation();
                onSelect(node.id);
              }
        }
      >
        {!preview && (
          <Button
            type='button'
            variant='secondary'
            size='xs'
            aria-label={`Select ${node.type}`}
            className='absolute -top-3 left-2 z-10 h-5 cursor-pointer px-1 text-[10px] capitalize'
            onClick={(event) => {
              event.stopPropagation();
              onSelect(node.id);
            }}
          >
            {node.type}
          </Button>
        )}
        {node.type === 'container' ? (
          <div
            className={cn(
              'flex min-h-24',
              node.layout === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
              gaps[node.gap],
              padding[node.padding],
            )}
          >
            {children.map(renderNode)}
            {children.length === 0 && !preview && (
              <p className='py-12 text-center text-sm text-muted-foreground'>
                Add an element to this container
              </p>
            )}
          </div>
        ) : node.type === 'text' ? (
          node.variant === 'heading' ? (
            <h2 className='whitespace-pre-wrap p-2 text-3xl font-semibold break-words'>
              {node.text || 'Heading'}
            </h2>
          ) : (
            <p className='whitespace-pre-wrap p-2 leading-relaxed break-words'>
              {node.text || 'Text'}
            </p>
          )
        ) : (
          <div className='p-2'>
            <Button
              type='button'
              className='cursor-pointer'
              onClick={(event) => {
                event.preventDefault();

                if (!preview) {
                  onSelect(node.id);
                }
              }}
            >
              {node.label || 'Button'}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      aria-label='Page canvas'
      className='min-h-full overflow-auto bg-muted/40 p-6 pb-36 md:p-10 md:pb-36'
    >
      <div className='mx-auto min-h-96 max-w-5xl bg-background shadow-sm'>
        {renderNode(root)}
      </div>
    </div>
  );
}
