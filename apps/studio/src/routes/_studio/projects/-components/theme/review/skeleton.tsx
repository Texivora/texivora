import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useThemeFormContext } from '../editor';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionTitle,
} from '../token-section';
import { ThemeComparison, ThemeReviewLayout } from './layout';

/**
 * The review while what an agent proposed loads. Most proposals change a few
 * colors, so those stand for the changes. The theme as it is is known.
 */
export function ThemeChangesSkeleton() {
  const { form } = useThemeFormContext();

  return (
    <>
      <ResponsiveDialogBody role='status' aria-label='Loading the changes'>
        <ThemeReviewLayout>
          <div className='space-y-4'>
            <div className='flex items-center gap-2 text-sm leading-none font-medium'>
              <Checkbox checked disabled aria-label='All changes' />
              All changes
            </div>
            <TokenSection>
              <TokenSectionTitle>Colors</TokenSectionTitle>
              <TokenList>
                {['first', 'second', 'third'].map((row) => (
                  <TokenRow key={row} className='flex-col items-stretch p-3'>
                    <div className='flex items-center gap-2'>
                      <Skeleton className='size-4' />
                      <Skeleton className='h-3.5 w-24' />
                    </div>
                    <div className='grid gap-1 pl-6'>
                      <Skeleton className='h-4 w-52' />
                      <Skeleton className='h-4 w-52' />
                    </div>
                  </TokenRow>
                ))}
              </TokenList>
            </TokenSection>
          </div>
          <ThemeComparison before={form.state.values} after={undefined} />
        </ThemeReviewLayout>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button type='button' size='sm' variant='ghost' disabled>
          Discard
        </Button>
        <Button type='button' size='sm' disabled>
          Accept all
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
