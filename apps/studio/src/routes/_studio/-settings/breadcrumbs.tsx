import { Link } from '@tanstack/react-router';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@texivora/ui/components/breadcrumb';
import { useSettings } from './use-settings';

export function SettingsBreadcrumbs() {
  const { section, isDetail, isNew, selected, application } = useSettings();
  const label =
    section === 'appearance'
      ? 'Appearance'
      : section === 'workspaces'
        ? 'Workspaces'
        : 'Projects';
  const destination =
    section === 'workspaces'
      ? '/settings/workspaces'
      : '/settings/applications';
  const name = section === 'workspaces' ? selected?.name : application?.name;
  let detail = null;
  let sectionCrumb = <BreadcrumbPage>{label}</BreadcrumbPage>;

  if (isDetail || isNew) {
    sectionCrumb = (
      <BreadcrumbLink asChild>
        <Link to={destination}>{label}</Link>
      </BreadcrumbLink>
    );
    detail = (
      <>
        <BreadcrumbSeparator />
        <BreadcrumbItem className='min-w-0'>
          <BreadcrumbPage className='truncate font-medium'>
            {isNew ? 'Connect existing site' : (name ?? 'Unavailable')}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </>
    );
  }

  return (
    <Breadcrumb aria-label='Settings breadcrumb' className='min-w-0'>
      <BreadcrumbList className='flex-nowrap'>
        <BreadcrumbItem className='hidden sm:inline-flex'>
          <BreadcrumbLink asChild>
            <Link to='/settings'>Settings</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className='hidden sm:block' />
        <BreadcrumbItem>{sectionCrumb}</BreadcrumbItem>
        {detail}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
