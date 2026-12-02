import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useState } from 'react';
import { useFeedback } from './context';
import {
  getIssueNumber,
  type IssueAssignments,
  KEEP_FOR_LATER,
  listFeedbackItems,
  listIssueNumbers,
  selectIssuePages,
  suggestIssueTitle,
} from './lib/issues';
import { type IssueDetails, sendIssue } from './lib/send';
import { FeedbackStatusMessage } from './status-message';

// The choices in .github/ISSUE_TEMPLATE/feedback.yml.
const ISSUE_TYPES = [
  'Bug',
  'Idea',
  'Design or text change',
  'Question',
  'Other',
];

/** Everything goes into one issue unless items are moved to another. */
export function FeedbackReview() {
  const {
    pages,
    reviewOpen,
    setReviewOpen,
    setPanelOpen,
    sending,
    startSending,
    finishSending,
    recordSent,
    setStatus,
  } = useFeedback();
  const [assignments, setAssignments] = useState<IssueAssignments>({});
  const [details, setDetails] = useState<Record<number, Partial<IssueDetails>>>(
    {},
  );
  const items = listFeedbackItems(pages);
  const numbers = listIssueNumbers(items, assignments);
  const choices = [...numbers, Math.max(0, ...numbers) + 1];

  function getDetails(number: number): IssueDetails {
    const issueItems = items.filter(
      (item) => getIssueNumber(assignments, item.key) === number,
    );

    return {
      title: details[number]?.title ?? suggestIssueTitle(issueItems),
      type: details[number]?.type ?? 'Other',
    };
  }

  function updateDetails(number: number, change: Partial<IssueDetails>) {
    setDetails((current) => ({
      ...current,
      [number]: { ...current[number], ...change },
    }));
  }

  async function handleSend() {
    if (!startSending()) {
      return;
    }

    const links: { href: string; label: string }[] = [];
    setStatus({ tone: 'info', message: 'Opening GitHub issues...' });

    try {
      for (const number of numbers) {
        const issuePages = selectIssuePages(pages, assignments, number);
        const issue = await sendIssue(issuePages, getDetails(number));
        links.push({ href: issue.url, label: `#${issue.number}` });
        // Cleared one by one, so a later failure never sends this one again.
        recordSent(issuePages);
      }

      setAssignments({});
      setDetails({});
      setStatus({ tone: 'success', message: 'Opened', links });
      setPanelOpen(true);
    } catch (error) {
      setStatus({
        tone: 'error',
        message: `${error instanceof Error ? error.message : 'Sending failed.'}${links.length > 0 ? ' Already opened:' : ''}`,
        links,
      });
    } finally {
      finishSending();
    }
  }

  return (
    <ResponsiveDialog
      open={reviewOpen}
      onOpenChange={(open) => {
        if (!sending) {
          setReviewOpen(open);
        }
      }}
    >
      <ResponsiveDialogContent
        data-feedback-ui
        className={{ dialog: 'z-100 sm:max-w-2xl', drawer: 'z-100' }}
      >
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Send feedback to GitHub</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Everything goes into one issue. Move items to split them up or keep
            them for later.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody className='flex flex-col gap-5'>
          {items.length === 0 ? <p>No saved feedback.</p> : null}
          <ul className='flex flex-col gap-2'>
            {items.map((item) => (
              <li
                key={item.key}
                className='flex items-center justify-between gap-3 rounded-md border p-3'
              >
                <div className='min-w-0 text-sm'>
                  <p className='truncate font-medium'>{item.text}</p>
                  <p className='truncate text-muted-foreground'>
                    {item.path}: {item.label}
                  </p>
                </div>
                <Select
                  disabled={sending}
                  value={String(getIssueNumber(assignments, item.key))}
                  onValueChange={(value) =>
                    setAssignments((current) => ({
                      ...current,
                      [item.key]: Number(value),
                    }))
                  }
                >
                  <SelectTrigger
                    size='sm'
                    className='w-36 shrink-0'
                    aria-label={`Issue for ${item.text}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent data-feedback-ui className='z-110'>
                    {choices.map((number) => (
                      <SelectItem key={number} value={String(number)}>
                        {numbers.includes(number)
                          ? `Issue ${number}`
                          : 'New issue'}
                      </SelectItem>
                    ))}
                    <SelectItem value={String(KEEP_FOR_LATER)}>
                      Keep for later
                    </SelectItem>
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
          {numbers.map((number) => (
            <fieldset
              key={number}
              disabled={sending}
              className='flex flex-col gap-2 rounded-md border p-3'
            >
              <legend className='px-1 text-sm font-medium'>
                Issue {number}
              </legend>
              <Label htmlFor={`feedback-title-${number}`}>Title</Label>
              <Input
                id={`feedback-title-${number}`}
                maxLength={200}
                value={getDetails(number).title}
                onChange={(event) =>
                  updateDetails(number, { title: event.target.value })
                }
              />
              <Label htmlFor={`feedback-type-${number}`}>Type</Label>
              <Select
                disabled={sending}
                value={getDetails(number).type}
                onValueChange={(type) => updateDetails(number, { type })}
              >
                <SelectTrigger
                  id={`feedback-type-${number}`}
                  className='w-full'
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent data-feedback-ui className='z-110'>
                  {ISSUE_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </fieldset>
          ))}
          <FeedbackStatusMessage />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button
            variant='outline'
            disabled={sending}
            onClick={() => setReviewOpen(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={
              sending ||
              numbers.length === 0 ||
              numbers.some((number) => !getDetails(number).title.trim())
            }
            onClick={handleSend}
          >
            {sending
              ? 'Opening...'
              : `Open ${numbers.length} ${numbers.length === 1 ? 'issue' : 'issues'}`}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
