import { HotkeysProvider } from '@tanstack/react-hotkeys';
import { TooltipProvider } from '@texivora/ui/components/tooltip';
import { FeedbackAnnotations } from './annotation-layer';
import { FeedbackContext } from './context';
import { FeedbackFab } from './fab';
import { FeedbackReview } from './review';
import { useFeedbackState } from './use-feedback-state';

export default function FeedbackTools() {
  const value = useFeedbackState();

  if (!value.ready) {
    return null;
  }

  return (
    <FeedbackContext value={value}>
      <TooltipProvider>
        <HotkeysProvider scope='feedback'>
          <FeedbackAnnotations />
        </HotkeysProvider>
        <FeedbackFab />
        <FeedbackReview />
      </TooltipProvider>
    </FeedbackContext>
  );
}
