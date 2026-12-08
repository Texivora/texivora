import { useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';

export function RetryPage({ onRetry }: { onRetry?: (() => void) | undefined }) {
  const router = useRouter();

  return (
    <Button
      variant='link'
      onClick={() => {
        if (onRetry) {
          onRetry();

          return;
        }

        void router.invalidate();
      }}
    >
      Try again
    </Button>
  );
}
