import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Skeleton } from '@texivora/ui/components/skeleton';
import type { Role } from './index';
import { useRoles, useSummary } from './use-roles';

function RoleOption({ role }: { role: Role }) {
  const summary = useSummary(role);

  return (
    <SelectItem value={role.id}>
      <div>
        <p>{role.name}</p>
        <p className='max-w-72 text-xs text-wrap text-muted-foreground'>
          {summary}
        </p>
      </div>
    </SelectItem>
  );
}

/** Chooses the role of one person, and says what each one allows. */
export function RoleChoice({
  workspaceId,
  label,
  role,
  isDisabled,
  onChange,
}: {
  workspaceId: string;
  label: string;
  role?: string | undefined;
  isDisabled: boolean;
  onChange: (role: string) => void;
}) {
  const { data: roles, isPending } = useRoles(workspaceId);

  if (isPending) {
    return <Skeleton className='h-9 w-36' />;
  }

  const chosen = roles?.find(({ id }) => id === role);

  return (
    <Select
      value={chosen?.id ?? ''}
      disabled={isDisabled || !roles}
      onValueChange={onChange}
    >
      <SelectTrigger aria-label={label} className='w-36'>
        <SelectValue placeholder={role ? 'No role' : 'Choose a role'}>
          <span className='truncate'>{chosen?.name}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent align='end'>
        {roles?.map((option) => (
          <RoleOption key={option.id} role={option} />
        ))}
      </SelectContent>
    </Select>
  );
}

type RoleProps = { workspaceId: string; role: string };

export function RoleName({ workspaceId, role }: RoleProps) {
  const { data: roles, isPending } = useRoles(workspaceId);

  if (isPending) {
    return <Skeleton className='inline-block h-3 w-14 align-middle' />;
  }

  return roles?.find(({ id }) => id === role)?.name ?? 'No role';
}

export function RoleSummary({ workspaceId, role: id }: RoleProps) {
  const { data: roles, isPending } = useRoles(workspaceId);
  const role = roles?.find((candidate) => candidate.id === id);
  const summary = useSummary(role);

  if (isPending || (role && !summary)) {
    return (
      <Skeleton className='inline-block h-3 w-56 max-w-full align-middle' />
    );
  }

  return summary ?? 'Can’t open the project until they get another role.';
}
