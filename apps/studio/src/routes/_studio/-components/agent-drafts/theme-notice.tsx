import { Link } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { Sparkles } from 'lucide-react';
import {
  draftLink,
  draftTitle,
  useThemeProposals,
} from '../../-utils/agent-drafts';
import { DiscardDraft } from './discard';
import { DraftSummary } from './summary';

/** The theme changes that agents proposed for a project, above its theme. */
export function ThemeProposalNotices({ projectId }: { projectId: string }) {
  const proposals = useThemeProposals(projectId);

  return proposals.map((draft) => (
    <Alert key={draft.id} variant='info' role='status'>
      <Sparkles />
      <AlertTitle>{draftTitle(draft)}</AlertTitle>
      <AlertDescription className='mt-1 w-full justify-items-stretch gap-3'>
        <DraftSummary draft={draft} />
        <div className='flex justify-end gap-2'>
          <DiscardDraft draft={draft} />
          <Button size='sm' asChild>
            <Link {...draftLink(draft)}>Review</Link>
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  ));
}
