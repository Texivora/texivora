import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectValue,
} from '@texivora/ui/components/select';
import { FontItems } from '../fonts';
import { useThemeSections } from '../theme/plugin-sections';
import { InspectorSelectTrigger } from './inspector-select-trigger';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
// No font has a name that starts like this.
const more = '#more';

/** The font of some text. Others are added where the theme is. */
export function FontSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (family: string) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const canAdd = useThemeSections(projectId).length > 0;

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next === more) {
          void navigate({
            to: '/projects/$projectId/theme',
            params: { projectId },
          });
        } else {
          onChange(next);
        }
      }}
    >
      <InspectorSelectTrigger aria-label='Font family'>
        <SelectValue />
      </InspectorSelectTrigger>
      <SelectContent className='z-100'>
        <FontItems projectId={projectId} current={value} />
        {canAdd && (
          <>
            <SelectSeparator />
            <SelectItem value={more} className='cursor-pointer'>
              Add more fonts…
            </SelectItem>
          </>
        )}
      </SelectContent>
    </Select>
  );
}
