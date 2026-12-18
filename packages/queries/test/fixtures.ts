import type { QueryCollection } from '../src/collections';

export const ids = {
  posts: '00000000-0000-4000-8000-000000000001',
  authors: '00000000-0000-4000-8000-000000000002',
  comments: '00000000-0000-4000-8000-000000000003',
  title: '00000000-0000-4000-8000-000000000011',
  price: '00000000-0000-4000-8000-000000000012',
  published: '00000000-0000-4000-8000-000000000013',
  publishedOn: '00000000-0000-4000-8000-000000000014',
  status: '00000000-0000-4000-8000-000000000015',
  author: '00000000-0000-4000-8000-000000000016',
  link: '00000000-0000-4000-8000-000000000017',
  name: '00000000-0000-4000-8000-000000000021',
  post: '00000000-0000-4000-8000-000000000031',
  body: '00000000-0000-4000-8000-000000000032',
  elsewhere: '00000000-0000-4000-8000-000000000099',
};

export const posts: QueryCollection = {
  id: ids.posts,
  name: 'Posts',
  slug: 'posts',
  fields: [
    { id: ids.title, name: 'Title', type: 'text', required: false },
    { id: ids.price, name: 'Price', type: 'number', required: false },
    { id: ids.published, name: 'Published', type: 'boolean', required: false },
    {
      id: ids.publishedOn,
      name: 'Published on',
      type: 'date',
      required: false,
    },
    {
      id: ids.status,
      name: 'Status',
      type: 'choice',
      options: ['draft', 'live'],
      required: false,
    },
    {
      id: ids.author,
      name: 'Author',
      type: 'reference',
      collectionId: ids.authors,
      required: false,
    },
    { id: ids.link, name: 'Link', type: 'link', required: false },
  ],
};

export const authors: QueryCollection = {
  id: ids.authors,
  name: 'Authors',
  slug: 'authors',
  fields: [{ id: ids.name, name: 'Name', type: 'text', required: false }],
};

export const comments: QueryCollection = {
  id: ids.comments,
  name: 'Blog comments',
  slug: 'blog-comments',
  fields: [
    {
      id: ids.post,
      name: 'Post',
      type: 'reference',
      collectionId: ids.posts,
      required: false,
    },
    { id: ids.body, name: 'Body', type: 'long-text', required: false },
  ],
};

export const collections = [posts, authors, comments];
