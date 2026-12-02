import { BrandMark } from './brand-mark';

export function Brand() {
  return (
    <span className='inline-flex items-center gap-2'>
      <BrandMark />
      <span>Texivora</span>
    </span>
  );
}
