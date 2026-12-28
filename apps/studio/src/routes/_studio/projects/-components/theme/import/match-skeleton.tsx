import { Button } from '@texivora/ui/components/button';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { ArrowRight } from 'lucide-react';
import { useThemeFormContext } from '../editor';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionTitle,
} from '../token-section';
import { ImportValue } from './value';

/**
 * The second step while what an agent proposed loads. The theme's own tokens
 * are known. Which of them it changes is not, so the colors stand for all.
 */
export function ThemeMatchSkeleton({
  onBack,
}: {
  onBack: (() => void) | undefined;
}) {
  const { form } = useThemeFormContext();
  const { colors } = form.state.values;

  return (
    <>
      <ResponsiveDialogBody
        role='status'
        aria-label='Loading the proposal'
        className='space-y-4'
      >
        <TokenSection>
          <TokenSectionTitle>Colors</TokenSectionTitle>
          <TokenList>
            {colors.map((token) => (
              <TokenRow key={token.id} className='flex-nowrap'>
                <span className='w-28 shrink-0 truncate text-sm'>
                  {token.name}
                </span>
                <span className='flex w-20 shrink-0 justify-end truncate text-xs'>
                  <ImportValue value={token} />
                </span>
                <ArrowRight
                  aria-hidden
                  className='size-3.5 shrink-0 text-muted-foreground'
                />
                <Skeleton className='h-8 min-w-0 flex-1' />
              </TokenRow>
            ))}
          </TokenList>
        </TokenSection>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        {onBack && (
          <Button
            type='button'
            variant='outline'
            className='cursor-pointer'
            onClick={onBack}
          >
            Back
          </Button>
        )}
        <Button type='button' disabled>
          Apply to draft
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
