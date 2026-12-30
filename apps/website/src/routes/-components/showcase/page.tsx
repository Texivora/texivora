import type { CSSProperties } from 'react';
import type { PotteryClass } from './classes';
import { Drawn } from './drawn';
import { Vessel } from './vessel';

/** The small site the demo builds, made of real elements. */
export function DemoPage({ classes }: { classes: PotteryClass[] }) {
  return (
    <div className='space-y-5 p-5 @lg:space-y-7 @lg:p-8'>
      <Drawn at={0}>
        <div className='flex items-center justify-between gap-4 text-xs'>
          <span className='demo-heading text-sm font-semibold'>
            Fernhill Pottery
          </span>
          <span className='flex gap-3 text-(--soft-ink)'>
            <span>Classes</span>
            <span>Visit</span>
          </span>
        </div>
      </Drawn>
      <div className='grid items-center gap-5 @lg:grid-cols-[1.25fr_1fr]'>
        <div className='space-y-3'>
          <Drawn at={0.14}>
            <p className='demo-heading text-2xl leading-tight font-semibold text-balance @lg:text-4xl'>
              Make something with your hands
            </p>
          </Drawn>
          <Drawn at={0.28}>
            <p className='text-xs leading-relaxed @lg:text-sm text-(--soft-ink)'>
              Small weekend classes at the wheel, for first-timers and old
              hands.
            </p>
          </Drawn>
          <Drawn at={0.42} className='w-fit'>
            <span className='block rounded-(--corner) bg-(--brand) px-4 py-2 text-xs font-semibold text-(--on-brand)'>
              See the classes
            </span>
          </Drawn>
        </div>
        <Drawn at={0.56}>
          <Vessel shape='vase' className='h-32 rounded-(--corner) @lg:h-48' />
        </Drawn>
      </div>
      <Drawn at={0.8}>
        <div className='grid gap-3 @lg:grid-cols-3'>
          {classes.map((item, index) => (
            <div
              key={item.id}
              className='overflow-hidden rounded-(--corner) border border-(--line)'
              style={{ '--at': index * 0.3 } as CSSProperties}
            >
              <div className='demo-value overflow-hidden'>
                <div data-placeholder='' className='bg-(--tint)' />
                <Vessel
                  data-filled=''
                  shape={item.id}
                  className='h-20 @lg:h-28'
                />
              </div>
              <div className='demo-value px-3 py-2.5'>
                <div data-placeholder='' className='space-y-1.5'>
                  <p className='demo-heading text-sm font-semibold'>Title</p>
                  <p className='text-[0.6875rem] text-(--soft-ink)'>
                    Date · Price
                  </p>
                </div>
                <div data-filled='' className='space-y-1.5'>
                  <p className='demo-heading truncate text-sm font-semibold'>
                    {item.title || 'Untitled'}
                  </p>
                  <p className='text-[0.6875rem] text-(--soft-ink)'>
                    {item.date} · {item.price}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Drawn>
    </div>
  );
}
