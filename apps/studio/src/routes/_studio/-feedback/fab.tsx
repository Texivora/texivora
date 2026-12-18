import { formatForDisplay, useHotkey } from '@tanstack/react-hotkeys';
import { Button } from '@texivora/ui/components/button';
import { FocusScope } from '@texivora/ui/components/focus-scope';
import { Kbd } from '@texivora/ui/components/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import { MessageSquare, MousePointer2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useFeedback } from './context';
import { countFeedbackItems } from './lib/stats';
import { FeedbackPanel } from './panel';

/**
 * Bottom-right feedback button that morphs into the feedback panel. One layout
 * container animates its size, position and corner radius; its contents
 * cross-fade on top (`layout="position"` keeps them from stretching). While
 * collapsed it also carries a quick Annotate toggle that leaves the panel shut.
 * Mod+Shift+F toggles the panel and Mod+Shift+A toggles annotate mode.
 */
export function FeedbackFab() {
  const {
    pathname,
    pages,
    panelOpen,
    setPanelOpen,
    reviewOpen,
    annotating,
    setAnnotating,
  } = useFeedback();
  const reduceMotion = useReducedMotion();
  const count = countFeedbackItems(pages);
  const morph = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, bounce: 0, visualDuration: 0.4 };
  const fadeIn = reduceMotion
    ? { duration: 0 }
    : { delay: 0.16, duration: 0.2 };
  const fadeOut = reduceMotion ? { duration: 0 } : { duration: 0.08 };

  useHotkey('Mod+Shift+F', () => setPanelOpen(!panelOpen));
  useHotkey('Mod+Shift+A', () => setAnnotating(!annotating));

  // The review is itself a dialog, so nothing may cover it.
  if (reviewOpen) {
    return null;
  }

  return (
    <div
      data-feedback-ui
      data-above-dialogs
      className={cn(
        'pointer-events-auto fixed right-4 bottom-4 z-90 flex flex-col items-end sm:right-6 sm:bottom-6',
        // Above a table's pagination, which fills the bottom edge.
        'in-[body:has([data-slot=items-pagination])]:bottom-16 sm:in-[body:has([data-slot=items-pagination])]:bottom-16',
        // Clear of a drawer's or sheet's actions, which fill its top and bottom edges.
        !panelOpen &&
          'in-[body:has(:is([data-vaul-drawer],[data-slot=sheet-content])[data-state=open])]:right-2 in-[body:has(:is([data-vaul-drawer],[data-slot=sheet-content])[data-state=open])]:bottom-1/2',
      )}
    >
      <motion.div
        layout
        initial={false}
        animate={{ borderRadius: panelOpen ? 12 : 22 }}
        transition={morph}
        className={cn(
          'relative overflow-hidden border shadow-2xl transition-colors duration-300',
          panelOpen
            ? 'border-border bg-popover text-popover-foreground backdrop-blur-md'
            : 'border-transparent bg-primary shadow-lg',
        )}
      >
        <AnimatePresence initial={false} mode='popLayout'>
          {panelOpen ? (
            <motion.section
              key='panel'
              layout='position'
              aria-label='Feedback'
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: fadeIn }}
              exit={{ opacity: 0, transition: fadeOut }}
              className='w-[min(22rem,calc(100vw-2rem))]'
            >
              <FocusScope
                asChild
                onMountAutoFocus={(event) => event.preventDefault()}
                onUnmountAutoFocus={(event) => event.preventDefault()}
              >
                <div>
                  <FeedbackPanel key={pathname} />
                </div>
              </FocusScope>
            </motion.section>
          ) : (
            <motion.div
              key='fab'
              layout='position'
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: fadeIn }}
              exit={{ opacity: 0, transition: fadeOut }}
              className='flex items-center'
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    size='icon-lg'
                    className={cn(
                      'size-11 rounded-full',
                      annotating &&
                        'bg-orange-400 text-stone-950 hover:bg-orange-300',
                    )}
                    aria-label={
                      annotating ? 'Stop annotating' : 'Annotate this page'
                    }
                    aria-pressed={annotating}
                    onClick={() => setAnnotating(!annotating)}
                  >
                    <MousePointer2 />
                  </Button>
                </TooltipTrigger>
                <TooltipContent data-feedback-ui side='top' className='z-120'>
                  {annotating ? 'Stop annotating' : 'Annotate'}
                  <Kbd>{formatForDisplay('Mod+Shift+A')}</Kbd>
                  {annotating ? <Kbd>{formatForDisplay('Escape')}</Kbd> : null}
                </TooltipContent>
              </Tooltip>
              <span
                className='h-5 w-px bg-primary-foreground/20 in-[body:has(:is([data-vaul-drawer],[data-slot=sheet-content])[data-state=open])]:hidden'
                aria-hidden
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    size='lg'
                    className='h-11 gap-2 rounded-full pr-4 pl-3 text-sm in-[body:has(:is([data-vaul-drawer],[data-slot=sheet-content])[data-state=open])]:hidden'
                    aria-label={
                      count > 0
                        ? `Open feedback (${count} saved)`
                        : 'Open feedback'
                    }
                    onClick={() => setPanelOpen(true)}
                  >
                    <MessageSquare />
                    Feedback
                    {count > 0 ? (
                      <span className='rounded-full bg-primary-foreground/15 px-1.5 text-[0.65rem] tabular-nums'>
                        {count}
                      </span>
                    ) : null}
                  </Button>
                </TooltipTrigger>
                <TooltipContent data-feedback-ui side='top' className='z-120'>
                  Open feedback
                  <Kbd>{formatForDisplay('Mod+Shift+F')}</Kbd>
                </TooltipContent>
              </Tooltip>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
