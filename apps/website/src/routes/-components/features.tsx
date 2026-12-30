import {
  Heading,
  Icon,
  type IconName,
  Surface,
  Text,
} from '@texivora/base-ui-plugin';
import { ProductHost } from './showcase/product-host';

const features: { icon: IconName; title: string; description: string }[] = [
  {
    icon: 'phone',
    title: 'Every screen size',
    description:
      'Pages adapt to tablets and phones on their own, and you can change any size by hand.',
  },
  {
    icon: 'component',
    title: 'Reusable components',
    description:
      'Turn a design into a component, use it across pages and give each copy its own text and images.',
  },
  {
    icon: 'file',
    title: 'A page for each item',
    description:
      'Design one page for a collection and publish it for every item in it, each at its own address.',
  },
  {
    icon: 'bot',
    title: 'Your own AI agent',
    description:
      'Connect the agent you already use and let it draft themes, pages and whole sites. You decide what is kept.',
  },
  {
    icon: 'puzzle',
    title: 'Plugins and icon packs',
    description:
      'Install any of hundreds of open icon packs or upload your own, and add plugins to what a project can do.',
  },
  {
    icon: 'folder',
    title: 'Yours to take away',
    description:
      'Export your theme, and download any release of your site as plain files.',
  },
];

/** What else there is, on the cards that Studio has. */
export function Features() {
  return (
    <ProductHost>
      <ul className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
        {features.map(({ icon, title, description }) => (
          <li key={title}>
            <Surface
              look='outlined'
              css={{
                root: 'display: grid; align-content: start; gap: 0.75rem; height: 100%; padding: 1.5rem; background: var(--card);',
              }}
            >
              <Icon
                name={icon}
                css={{ root: 'width: 1.5rem; height: 1.5rem;' }}
              />
              <Heading
                level='3'
                content={title}
                css={{ root: 'font-size: 1.125rem; line-height: 1.75rem;' }}
              />
              <Text
                tone='muted'
                content={description}
                css={{ root: 'font-size: 1rem; line-height: 1.625rem;' }}
              />
            </Surface>
          </li>
        ))}
      </ul>
    </ProductHost>
  );
}
