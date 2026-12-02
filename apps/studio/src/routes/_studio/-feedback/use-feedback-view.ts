import { useNavigate, useSearch } from '@tanstack/react-router';

/** Which feedback view is open, kept in the URL. */
export function useFeedbackView() {
  const { feedback } = useSearch({ from: '/_studio' });
  const navigate = useNavigate();

  function setView(view: 'panel' | 'review' | undefined) {
    void navigate({
      to: '.',
      search: (previous) => ({ ...previous, feedback: view }),
      resetScroll: false,
    });
  }

  return {
    panelOpen: feedback !== undefined,
    setPanelOpen: (open: boolean) => setView(open ? 'panel' : undefined),
    reviewOpen: feedback === 'review',
    setReviewOpen: (open: boolean) => setView(open ? 'review' : 'panel'),
  };
}
