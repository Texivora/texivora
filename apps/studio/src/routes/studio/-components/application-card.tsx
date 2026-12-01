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
import { AppWindow, ArrowUpRight } from 'lucide-react';
import type { listApplications } from '../../../server/functions';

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
          <span className='flex size-10 items-center justify-center rounded-lg border bg-background text-primary'>
            <AppWindow className='size-5' />
          </span>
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
            to='/studio/applications/$applicationId'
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
