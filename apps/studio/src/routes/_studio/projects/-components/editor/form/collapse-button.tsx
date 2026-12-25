import { Button } from '@texivora/ui/components/button';
import { PanelBottomClose, PanelRight } from 'lucide-react';

export function CollapseButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-xs'
      aria-label='Collapse inspector'
      title='Collapse inspector'
      className='cursor-pointer'
      onClick={onClick}
    >
      {/* Under the canvas on tablets, it drops down out of view. */}
      <PanelBottomClose className='pane-wide:hidden' />
      <PanelRight className='pane-narrow:hidden' />
    </Button>
  );
}
