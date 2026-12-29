import { useMutation } from '@tanstack/react-query';
import { type AgentAccess, agentAccess } from '@texivora/kernel';
import {
  FieldContent,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';

const accessTexts: Record<AgentAccess, { label: string; about: string }> = {
  draft: {
    label: 'Always make drafts',
    about:
      'What an agent makes waits for you, whatever you ask it to do. It can’t add plugins.',
  },
  ask: {
    label: 'Make drafts, unless I say otherwise',
    about:
      'What an agent makes waits for you, unless it tells Texivora that you asked it to save it. It can add plugins that its work needs, such as icons.',
  },
  direct: {
    label: 'Work directly',
    about:
      'An agent saves what it makes, and adds plugins. What it deletes from the project, and what visitors would see at once, still waits for you.',
  },
};

// A Select value cannot be empty, so "inherit" stands for no choice of its own.
const inherit = 'inherit';

/**
 * Chooses how much an agent does by itself. With `inherited`, it can also
 * follow the level above, which saves null.
 */
export function AgentAccessSetting({
  id,
  value,
  inherited,
  onSave,
}: {
  id: string;
  value: AgentAccess | null;
  /** Offers following the level above, under this name. */
  inherited?: { label: string; about: string };
  onSave: (value: AgentAccess | null) => Promise<unknown>;
}) {
  const save = useMutation({ mutationFn: onSave });
  const about = value ? accessTexts[value].about : inherited?.about;

  return (
    <SettingsGroup>
      <SettingsRow>
        <FieldContent>
          <FieldLabel htmlFor={id}>How agents work</FieldLabel>
          <FieldDescription>{about}</FieldDescription>
        </FieldContent>
        <div className='space-y-2'>
          <Select
            value={value ?? inherit}
            disabled={save.isPending}
            onValueChange={(next) =>
              save.mutate(next === inherit ? null : agentAccess.parse(next))
            }
          >
            <SelectTrigger id={id} className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {inherited && (
                <SelectItem value={inherit}>{inherited.label}</SelectItem>
              )}
              {agentAccess.options.map((option) => (
                <SelectItem key={option} value={option}>
                  {accessTexts[option].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {save.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Unable to save how agents work. Choose it again to retry.
            </p>
          )}
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
}
