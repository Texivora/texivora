import { expect, it } from 'vite-plus/test';
import { pageVisit, type RequestPages } from './request-pages';

const list: RequestPages = {
  version: 1,
  data: 'one',
  pages: [
    { id: 'home', slug: '', items: false, parameters: ['q'], clock: false },
    { id: 'events', slug: 'events', items: false, parameters: [], clock: true },
    {
      id: 'post',
      slug: 'posts/:slug',
      items: true,
      parameters: ['tab'],
      clock: false,
      taken: ['archive'],
    },
    {
      id: 'note',
      slug: 'work/notes/:slug',
      items: true,
      parameters: ['tab'],
      clock: false,
    },
  ],
};

function visit(file: string, search = '') {
  return pageVisit(list, file, new URLSearchParams(search));
}

it('renders a page only for parameters it reads', () => {
  expect(visit('index.html', 'q=tea&utm_source=mail')).toEqual({
    pageId: 'home',
    search: new Map([['q', 'tea']]),
  });
  expect(visit('index.html')).toBeUndefined();
  expect(visit('index.html', 'q=')).toBeUndefined();
  expect(visit('index.html', 'utm_source=mail')).toBeUndefined();
});

it('renders a page that reads the time on every visit', () => {
  expect(visit('events/index.html')?.pageId).toBe('events');
});

it('tells an item’s page from the page of the same name', () => {
  expect(visit('posts/hello/index.html', 'tab=all')).toMatchObject({
    pageId: 'post',
    item: 'hello',
  });
  expect(visit('posts/index.html', 'tab=all')).toBeUndefined();
  expect(visit('_site/index.css', 'q=tea')).toBeUndefined();
});

it('finds an item’s page below any address, unless another page is there', () => {
  expect(visit('work/notes/hello/index.html', 'tab=all')).toMatchObject({
    pageId: 'note',
    item: 'hello',
  });
  expect(visit('work/hello/index.html', 'tab=all')).toBeUndefined();
  expect(visit('posts/archive/index.html', 'tab=all')).toBeUndefined();
});
