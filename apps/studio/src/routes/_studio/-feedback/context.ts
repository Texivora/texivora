import { createContext, useContext } from 'react';
import type { useFeedbackState } from './use-feedback-state';

type FeedbackContextValue = ReturnType<typeof useFeedbackState>;

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

function useFeedback() {
  const context = useContext(FeedbackContext);

  if (!context) {
    throw new Error('useFeedback must be used inside <FeedbackProvider>.');
  }

  return context;
}

export { FeedbackContext, useFeedback };
