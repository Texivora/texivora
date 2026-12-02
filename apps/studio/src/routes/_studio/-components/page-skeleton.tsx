import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@texivora/ui/components/card';
import { Skeleton } from '@texivora/ui/components/skeleton';
import type { ReactNode } from 'react';

export function ApplicationCardSkeleton() {
  return (
    <Card aria-hidden='true' className='gap-4 shadow-none'>
      <CardHeader>
        <div className='mb-3 flex items-center justify-between'>
          <Skeleton className='size-10 rounded-lg' />
          <Skeleton className='h-5 w-24 rounded-full' />
        </div>
        <Skeleton className='h-5 w-40' />
        <Skeleton className='mt-2 h-4 w-full' />
      </CardHeader>
      <CardContent>
        <Skeleton className='h-3 w-28' />
      </CardContent>
      <CardFooter className='mt-auto border-t pt-4'>
        <Skeleton className='h-9 w-full' />
      </CardFooter>
    </Card>
  );
}

export function WorkspaceCardSkeleton() {
  return (
    <Card aria-hidden='true' className='shadow-none'>
      <CardHeader>
        <Skeleton className='mb-4 size-12 rounded-xl' />
        <Skeleton className='h-5 w-36' />
        <Skeleton className='mt-2 h-4 w-52' />
      </CardHeader>
      <CardFooter>
        <Skeleton className='h-9 w-full' />
      </CardFooter>
    </Card>
  );
}

export function CardGridSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>{children}</div>
  );
}

export function ApplicationDetailSkeleton() {
  return (
    <Card aria-hidden='true' className='max-w-2xl shadow-none'>
      <CardHeader>
        <Skeleton className='h-5 w-40' />
        <Skeleton className='mt-2 h-4 w-48' />
      </CardHeader>
      <CardContent className='space-y-5'>
        <Skeleton className='h-9 w-56' />
        <Skeleton className='h-4 w-40' />
      </CardContent>
    </Card>
  );
}

export function DetailTitleSkeleton() {
  return <Skeleton className='h-5 w-48' />;
}

export function DetailDescriptionSkeleton() {
  return <Skeleton className='h-4 w-64' />;
}

export function DetailActionsSkeleton() {
  return (
    <>
      <Skeleton className='size-9 rounded-md sm:h-9 sm:w-36' />
      <Skeleton className='size-9 rounded-md sm:h-9 sm:w-44' />
    </>
  );
}
