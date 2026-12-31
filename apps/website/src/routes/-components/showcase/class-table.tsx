import type { CSSProperties } from 'react';
import type { PotteryClass } from './classes';

/** The collection behind the demo page's cards. Editing a name edits its card. */
export function ClassTable({
  classes,
  onRename,
}: {
  classes: PotteryClass[];
  onRename: (id: string, title: string) => void;
}) {
  return (
    <table className='w-full max-w-lg table-fixed text-left text-xs sm:text-sm'>
      <caption className='sr-only'>Classes</caption>
      <thead className='text-muted-foreground'>
        <tr>
          <th className='w-1/2 px-3 py-1 font-medium'>Title</th>
          <th className='px-3 py-1 font-medium'>Date</th>
          <th className='px-3 py-1 font-medium'>Price</th>
        </tr>
      </thead>
      <tbody>
        {classes.map((item, index) => (
          <tr
            key={item.id}
            className='demo-row border-t'
            style={{ '--at': index * 0.3 } as CSSProperties}
          >
            <td className='p-0'>
              <input
                aria-label={`Title of class ${index + 1}`}
                value={item.title}
                maxLength={40}
                onChange={(event) => onRename(item.id, event.target.value)}
                className='w-full bg-transparent px-3 py-1.5 text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:text-sm'
              />
            </td>
            <td className='px-3 py-1.5'>{item.date}</td>
            <td className='px-3 py-1.5'>{item.price}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
