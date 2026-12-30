import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useContributions } from '@texivora/plugin-sdk-react';
import { theme } from '@texivora/theme-plugin';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectValue,
} from '@texivora/ui/components/select';
import { FontItems } from '../fonts';
import { InspectorSelectTrigger } from './inspector-select-trigger';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
// No font has a name that starts like this.
const more = '#more';

/** The font of some text. Those of the project are where the theme is. */
export function FontSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (family: string) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const hasOwn = useContributions(theme, 'sections').length > 0;

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next === more) {
          void navigate({
            to: '/projects/$projectId/$screen',
            params: { projectId, screen: 'theme' },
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
        <FontItems current={value} />
        {hasOwn && (
          <>
            <SelectSeparator />
            <SelectItem value={more} className='cursor-pointer'>
              See the project’s fonts…
            </SelectItem>
          </>
        )}
      </SelectContent>
    </Select>
  );
}
