import type { ComponentProps } from 'react';
import { cn } from '@texivora/ui/lib/utils';
import { withRenderIf } from '../lib/render-if';

export const Page = withRenderIf(function Page({
  className,
  ...props
}: ComponentProps<'section'>) {
  return (
    <section
      data-slot='page'
      className={cn('mx-auto w-full max-w-7xl p-6 md:p-10', className)}
      {...props}
    />
  );
});

export const PageHeader = withRenderIf(function PageHeader({
  className,
  ...props
}: ComponentProps<'header'>) {
  return (
    <header
      data-slot='page-header'
      className={cn(
        'mb-8 flex flex-wrap items-start justify-between gap-5',
        className,
      )}
      {...props}
    />
  );
});

export const PageHeading = withRenderIf(function PageHeading({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot='page-heading'
      className={cn('min-w-0 space-y-2', className)}
      {...props}
    />
  );
});

export const PageTitle = withRenderIf(function PageTitle({
  className,
  ...props
}: ComponentProps<'h1'>) {
  return (
    <h1
      data-slot='page-title'
      className={cn('text-3xl font-semibold tracking-tight', className)}
      {...props}
    />
  );
});

export const PageDescription = withRenderIf(function PageDescription({
  className,
  ...props
}: ComponentProps<'p'>) {
  return (
    <p
      data-slot='page-description'
      className={cn('text-sm leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  );
});

export const PageActions = withRenderIf(function PageActions({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot='page-actions'
      className={cn('flex flex-wrap items-center gap-2', className)}
      {...props}
    />
  );
});

export const PageContent = withRenderIf(function PageContent({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot='page-content'
      className={cn('space-y-6', className)}
      {...props}
    />
  );
});
