import { Button } from '@texivora/ui/components/button';

export function ResizeHandles() {
  return ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((handle) => (
    <Button
      key={handle}
      type='button'
      aria-label={`Resize ${handle}`}
      data-resize={handle}
      size='icon-xs'
      variant='outline'
      className='absolute z-10 size-2.5 rounded-none border border-primary bg-background p-0'
      style={{
        left: handle.includes('w')
          ? -5
          : handle.includes('e')
            ? 'calc(100% - 5px)'
            : 'calc(50% - 5px)',
        top: handle.includes('n')
          ? -5
          : handle.includes('s')
            ? 'calc(100% - 5px)'
            : 'calc(50% - 5px)',
        cursor: `${handle}-resize`,
      }}
    />
  ));
}
