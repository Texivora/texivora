import { Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { ArrowUpRight } from 'lucide-react';
import type { listApplications } from '../../../server/functions';
import { ApplicationIcon } from './application-icon';

export function ApplicationCard({
  application,
  canManage,
}: {
  application: Awaited<ReturnType<typeof listApplications>>[number];
  canManage: boolean;
}) {
  return (
    <Card role='article' className='gap-4 shadow-none'>
      <CardHeader>
        <div className='mb-3 flex items-center justify-between'>
          <ApplicationIcon
            name={application.name}
            url={application.icon.url}
            monogramColor={application.icon.monogramColor}
            className='size-10'
          />
          <Badge variant='secondary'>
            {canManage ? 'Managed' : 'Shared with you'}
          </Badge>
        </div>
        <CardTitle>
          <h2>{application.name}</h2>
        </CardTitle>
        <CardDescription className='line-clamp-2'>
          {application.description || 'An application in your workspace.'}
        </CardDescription>
      </CardHeader>
      <CardContent className='text-xs text-muted-foreground'>
        {application.externalUrl
          ? new URL(application.externalUrl).hostname
          : 'No external URL'}
      </CardContent>
      <CardFooter className='mt-auto border-t pt-4'>
        <Button variant='ghost' className='w-full justify-between' asChild>
          <Link
            to='/applications/$applicationId'
            params={{ applicationId: application.id }}
          >
            Open application
            <ArrowUpRight className='size-4' />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
