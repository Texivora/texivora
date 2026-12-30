import { defineViews } from '@texivora/plugin-sdk-react';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { branding } from './index';

function Title() {
  return (
    <div className='flex items-center gap-3'>
      <BrandMark className='size-10' />
      <h1 className='text-2xl font-semibold tracking-tight'>Texivora Studio</h1>
    </div>
  );
}

export const views = defineViews(branding, { title: Title });
