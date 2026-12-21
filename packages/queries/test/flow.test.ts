import { describe, expect, it } from 'vite-plus/test';
import { printQuery } from '../src/display';
import { checkFlow } from '../src/flow/check';
import {
  joinChoices,
  nextSteps,
  operatorsFor,
  summaryChoices,
} from '../src/flow/choices';
import { columnsAt } from '../src/flow/columns';
import {
  addJoin,
  addStep,
  removeStep,
  removeSummary,
  startFlow,
} from '../src/flow/edit';
import {
  filterList,
  isListFlow,
  limitList,
  listLimit,
  sortList,
} from '../src/flow/list';
import { flowOf } from '../src/flow/read';
import { flowSql, stepSql } from '../src/flow/sql';
import type { Flow } from '../src/flow/types';
import { resultWords, stepWords } from '../src/flow/words';
import { parseQuery } from '../src/parse';
import { collections, ids } from './fixtures';

function parse(sql: string) {
  const parsed = parseQuery(sql, collections);

  if (!parsed.query) {
    throw new Error(parsed.problem.message);
  }

  return parsed.query;
}

function flowOfSql(sql: string) {
  return flowOf(parse(sql), collections);
}

function column(source: string, id: string) {
  return { type: 'column' as const, source, column: id };
}

const posts = startFlow(ids.posts);

/** Posts by their Author, kept without one, filtered, grouped and sorted. */
const full: Flow = {
  source: { key: 's1', collectionId: ids.posts, alias: 'p' },
  joins: [
    {
      key: 's2',
      collectionId: ids.authors,
      alias: 'a',
      to: 's1',
      field: ids.author,
      direction: 'out',
      keepUnmatched: true,
    },
  ],
  filter: {
    match: 'any',
    conditions: [
      {
        reference: column('s1', ids.title),
        operator: 'contains',
        value: { type: 'parameter', name: 'q' },
      },
      {
        reference: column('s1', ids.price),
        operator: '>=',
        value: { type: 'value', value: 10 },
      },
    ],
  },
  group: {
    by: [column('s2', ids.name)],
    summaries: [
      { function: 'count', column: null, name: 'posts' },
      { function: 'avg', column: column('s1', ids.price), name: 'average' },
    ],
  },
  groupFilter: {
    match: 'all',
    conditions: [
      {
        reference: { type: 'summary', index: 0 },
        operator: '>',
        value: { type: 'value', value: 1 },
      },
    ],
  },
  sort: [{ reference: { type: 'summary', index: 1 }, direction: 'desc' }],
  columns: [
    { type: 'reference', reference: column('s2', ids.name), name: 'writer' },
    { type: 'reference', reference: { type: 'summary', index: 1 }, name: null },
  ],
  limit: {
    count: { type: 'value', value: 10 },
    skip: { type: 'parameter', name: 'skip' },
  },
};

describe('flows and SQL', () => {
  it.each([
    'SELECT * FROM posts',
    'SELECT title, price FROM posts WHERE price > 10 ORDER BY price DESC LIMIT 5',
    "SELECT title FROM posts WHERE title LIKE '%a%' AND status = 'draft'",
    "SELECT title FROM posts WHERE title LIKE :q || '%' OR price <= :most",
    'SELECT title FROM posts WHERE author IS NULL AND link IS NOT NULL',
    'SELECT p.title, a.name FROM posts AS p LEFT JOIN authors AS a ON a.id = p.author',
    'SELECT * FROM posts JOIN "blog-comments" AS c ON c.post = posts.id',
    'SELECT posts.* FROM posts JOIN authors ON authors.id = posts.author',
    'SELECT status, count(*) AS total FROM posts GROUP BY status HAVING total > 1 ORDER BY total DESC',
    'SELECT count(*) FROM posts',
    'SELECT status, sum(price) AS revenue FROM posts GROUP BY status ORDER BY status',
    'SELECT status FROM posts GROUP BY status HAVING count(*) > 2',
    'SELECT title FROM posts WHERE "Published on" > :since LIMIT :size OFFSET :skip',
    'SELECT title AS headline FROM posts ORDER BY created_at DESC LIMIT 1',
    'SELECT * FROM posts WHERE "Published on" > CURRENT_DATE',
  ])('opens %s as a flow that writes it again', (sql) => {
    const query = parse(sql);
    const flow = flowOf(query, collections);

    expect(flow).not.toBeNull();
    expect(flowSql(flow!, collections)).toBe(printQuery(query, collections));
  });

  it.each([
    'SELECT DISTINCT title FROM posts',
    'SELECT upper(title) FROM posts',
    'SELECT title FROM posts WHERE NOT (price > 1)',
    'SELECT title FROM posts WHERE price > 1 AND (title = :a OR title = :b)',
    "SELECT title FROM posts WHERE title LIKE 'a%b'",
    'SELECT title FROM posts WHERE price IN (1, 2)',
    'SELECT title FROM posts WHERE author IN (SELECT id FROM authors)',
    'SELECT p.title FROM posts AS p JOIN authors AS a ON a.name = p.title',
    'SELECT p.title FROM posts AS p JOIN authors AS a ON a.id = p.title',
    'SELECT p.title FROM posts AS p, authors AS a',
    'SELECT t.title FROM (SELECT title FROM posts) AS t',
    'SELECT status, count(DISTINCT title) FROM posts GROUP BY status',
    'SELECT status, title FROM posts GROUP BY status',
    'SELECT status, max(price) + 1 FROM posts GROUP BY status',
    'SELECT title FROM posts ORDER BY price * 2',
  ])('opens %s in code', (sql) => {
    expect(flowOfSql(sql)).toBeNull();
  });

  it('writes a flow as SQL that opens as the same flow', () => {
    const sql = flowSql(full, collections);

    expect(sql).toBe(
      `SELECT a.Name AS writer, avg(p.Price) AS average FROM posts AS p LEFT JOIN authors AS a ON a.id = p.Author WHERE p.Title LIKE '%' || :q || '%' OR p.Price >= 10 GROUP BY a.Name HAVING count(*) > 1 ORDER BY average DESC LIMIT 10 OFFSET :skip`,
    );
    expect(flowOfSql(sql)).toEqual({
      ...full,
      // Summaries not shown keep no name, and the shown one is named by it.
      group: {
        by: full.group!.by,
        summaries: [
          { function: 'avg', column: column('s1', ids.price), name: 'average' },
          { function: 'count', column: null, name: null },
        ],
      },
      groupFilter: {
        match: 'all',
        conditions: [
          {
            ...full.groupFilter!.conditions[0],
            reference: { type: 'summary', index: 1 },
          },
        ],
      },
      sort: [{ reference: { type: 'summary', index: 0 }, direction: 'desc' }],
      columns: [
        full.columns![0],
        {
          type: 'reference',
          reference: { type: 'summary', index: 0 },
          name: null,
        },
      ],
    });
  });

  it('writes flows built step by step and opens them unchanged', () => {
    let flow = addJoin(posts, collections, joinChoices(posts, collections)[0]!);
    flow = addStep(flow, collections, 'filter');
    flow = {
      ...flow,
      filter: {
        match: 'all',
        conditions: [
          {
            reference: column('s1', ids.publishedOn),
            operator: '>',
            value: { type: 'value', value: '2026-01-01' },
          },
          {
            reference: column('s2', ids.name),
            operator: 'starts',
            value: { type: 'value', value: 'A' },
          },
        ],
      },
    };
    flow = addStep(flow, collections, 'group');
    flow = {
      ...flow,
      group: { ...flow.group!, by: [column('s1', ids.status)] },
    };
    flow = addStep(flow, collections, 'sort');
    flow = {
      ...flow,
      sort: [{ reference: column('s1', ids.status), direction: 'asc' }],
    };
    flow = addStep(flow, collections, 'limit');

    expect(checkFlow(flow, collections)).toEqual([]);
    expect(flowOfSql(flowSql(flow, collections))).toEqual(flow);
  });

  it('gives each step the SQL of the rows that reach it', () => {
    const steps = stepSql(full, collections);

    expect(steps).toHaveLength(8);
    expect(steps[0]).toBe('SELECT * FROM posts AS p');
    expect(steps[2]).toBe(
      `SELECT * FROM posts AS p LEFT JOIN authors AS a ON a.id = p.Author WHERE p.Title LIKE '%' || :q || '%' OR p.Price >= 10`,
    );

    for (const sql of steps) {
      expect(parseQuery(sql, collections).problem).toBeNull();
    }
  });
});

describe('choices', () => {
  it('joins only along reference fields, either way, each link once', () => {
    expect(joinChoices(posts, collections)).toEqual([
      {
        to: 's1',
        field: ids.author,
        direction: 'out',
        collectionId: ids.authors,
        name: 'Authors, by Author',
      },
      {
        to: 's1',
        field: ids.post,
        direction: 'in',
        collectionId: ids.comments,
        name: 'Blog comments, by Post',
      },
    ]);

    const joined = addJoin(
      posts,
      collections,
      joinChoices(posts, collections)[0]!,
    );

    expect(
      joinChoices(joined, collections).map((choice) => choice.name),
    ).toEqual(['Blog comments, by Post (Posts)', 'Posts, by Author (Authors)']);
  });

  it('names a collection the flow already reads anew', () => {
    const comments = startFlow(ids.comments);
    const withPost = addJoin(
      comments,
      collections,
      joinChoices(comments, collections)[0]!,
    );
    const again = addJoin(
      withPost,
      collections,
      joinChoices(withPost, collections).find(
        (choice) => choice.collectionId === ids.comments,
      )!,
    );

    expect(again.joins[1]).toMatchObject({
      key: 's3',
      alias: 'blog-comments_2',
      direction: 'in',
    });
    expect(flowOfSql(flowSql(again, collections))).toEqual(again);
  });

  it('offers the columns that reach each step', () => {
    const joined = addJoin(
      posts,
      collections,
      joinChoices(posts, collections)[0]!,
    );
    const names = columnsAt(joined, collections, { kind: 'filter' }).map(
      (choice) => choice.name,
    );

    expect(columnsAt(posts, collections, { kind: 'filter' })).toHaveLength(11);
    expect(names).toContain('Posts › Title');
    expect(names).toContain('Authors › Name');
    expect(names).toContain('Authors › Created');

    const grouped: Flow = {
      ...joined,
      group: {
        by: [column('s1', ids.status)],
        summaries: [
          { function: 'sum', column: column('s1', ids.price), name: null },
        ],
      },
    };

    expect(
      columnsAt(grouped, collections, { kind: 'sort' }).map((choice) => [
        choice.name,
        choice.type,
      ]),
    ).toEqual([
      ['Posts › Status', 'choice'],
      ['Total Posts › Price', 'number'],
    ]);
    // Steps before the group still see every column.
    expect(columnsAt(grouped, collections, { kind: 'filter' })).toHaveLength(
      names.length,
    );
  });

  it('offers only the steps that fit after each one', () => {
    expect(nextSteps(posts, collections, { kind: 'source' })).toEqual([
      'join',
      'filter',
      'group',
      'sort',
      'columns',
      'limit',
    ]);
    expect(nextSteps(full, collections, { kind: 'group' })).toEqual([]);
    expect(nextSteps(full, collections, { kind: 'limit' })).toEqual([]);

    const grouped = addStep(posts, collections, 'group');

    expect(nextSteps(grouped, collections, { kind: 'group' })).toEqual([
      'groupFilter',
      'sort',
      'columns',
      'limit',
    ]);
    expect(nextSteps(grouped, collections, { kind: 'source' })).toEqual([
      'join',
      'filter',
    ]);
    // Posts point at Authors, so they can join them.
    expect(
      nextSteps(startFlow(ids.authors), collections, { kind: 'source' }),
    ).toContain('join');
  });

  it('compares each type as it allows', () => {
    expect(operatorsFor('text')).toContain('contains');
    expect(operatorsFor('number')).toContain('>');
    expect(operatorsFor('date')).toContain('<=');
    expect(operatorsFor('boolean')).toEqual(['=', '!=', 'empty', 'filled']);
    expect(operatorsFor('choice')).not.toContain('contains');
    expect(operatorsFor('image')).toEqual(['empty', 'filled']);
  });

  it('sums and averages only numbers', () => {
    const choices = summaryChoices(
      columnsAt(posts, collections, { kind: 'group' }),
    );
    const of = (id: string) =>
      choices
        .filter((choice) => choice.column?.column === id)
        .map((choice) => choice.function);

    expect(choices[0]).toEqual({ function: 'count', column: null });
    expect(of(ids.price)).toEqual(['count', 'sum', 'avg', 'min', 'max']);
    expect(of(ids.publishedOn)).toEqual(['count', 'min', 'max']);
    expect(of(ids.title)).toEqual(['count']);
  });
});

describe('checks', () => {
  it('marks steps that no longer fit after an earlier change', () => {
    const removed = removeStep(full, { kind: 'join', index: 0 });

    expect(checkFlow(removed, collections)).toEqual([
      { step: { kind: 'group' }, message: 'A column this step uses is gone.' },
      {
        step: { kind: 'columns' },
        message: 'A column this step uses is gone.',
      },
    ]);

    const sorted: Flow = {
      ...posts,
      sort: [{ reference: column('s1', ids.title), direction: 'asc' }],
    };

    expect(
      checkFlow(addStep(sorted, collections, 'group'), collections),
    ).toEqual([
      { step: { kind: 'sort' }, message: 'Title does not reach this step.' },
    ]);
  });

  it('keeps later steps on their summaries when one is removed', () => {
    const grouped = flowOfSql(
      'SELECT status, sum(price) AS total, count(title) AS titled, max(price) AS top FROM posts GROUP BY status HAVING top > 2 ORDER BY total, titled',
    );

    if (!grouped) {
      throw new Error('The query should open as a flow.');
    }

    const removed = removeSummary(grouped, 0);

    // The filter still reads Top, and the sort Titled; the sort on the
    // removed Total is marked, not moved onto another summary.
    expect(removed.groupFilter?.conditions[0]?.reference).toEqual({
      type: 'summary',
      index: 1,
    });
    expect(removed.sort?.map((ordering) => ordering.reference)).toEqual([
      { type: 'summary', index: -1 },
      { type: 'summary', index: 0 },
    ]);
    expect(checkFlow(removed, collections)).toEqual([
      { step: { kind: 'sort' }, message: 'A column this step uses is gone.' },
    ]);
    expect(
      checkFlow(
        { ...removed, sort: removed.sort?.slice(1) ?? null },
        collections,
      ),
    ).toEqual([]);
    expect(
      flowSql(
        { ...removed, sort: removed.sort?.slice(1) ?? null },
        collections,
      ),
    ).toBe(
      'SELECT Status, count(Title) AS titled, max(Price) AS top FROM posts GROUP BY Status HAVING top > 2 ORDER BY titled',
    );
  });

  it('says what is left to fill in', () => {
    let flow = addStep(posts, collections, 'filter');
    flow = addStep(flow, collections, 'sort');
    flow = { ...flow, columns: [] };

    expect(
      checkFlow(flow, collections).map((problem) => problem.message),
    ).toEqual([
      'Add a condition.',
      'Choose a column to sort by.',
      'Choose the columns to keep.',
    ]);
  });

  it('checks values, operators and names against the columns', () => {
    const flow: Flow = {
      ...posts,
      filter: {
        match: 'all',
        conditions: [
          {
            reference: column('s1', ids.status),
            operator: '=',
            value: { type: 'value', value: 'archived' },
          },
        ],
      },
      columns: [
        { type: 'reference', reference: column('s1', ids.title), name: 'x' },
        { type: 'reference', reference: column('s1', ids.price), name: 'X' },
      ],
      limit: { count: { type: 'value', value: 2.5 }, skip: null },
    };

    expect(
      checkFlow(flow, collections).map((problem) => problem.message),
    ).toEqual([
      'archived is not an option of Status.',
      'Two columns are called X. Rename one.',
      'Use a whole number of rows.',
    ]);
    expect(
      checkFlow(
        {
          ...posts,
          filter: {
            match: 'all',
            conditions: [
              {
                reference: column('s1', ids.price),
                operator: 'contains',
                value: { type: 'value', value: '1' },
              },
            ],
          },
        },
        collections,
      ),
    ).toEqual([
      { step: { kind: 'filter' }, message: 'Price cannot contain text.' },
    ]);
  });

  it('marks a deleted collection and a link that is gone', () => {
    const withoutAuthors = collections.filter(
      (collection) => collection.id !== ids.authors,
    );

    expect(
      checkFlow(full, withoutAuthors).map((problem) => problem.step),
    ).toEqual([
      { kind: 'join', index: 0 },
      { kind: 'group' },
      { kind: 'columns' },
    ]);
    expect(checkFlow(startFlow(ids.elsewhere), collections)[0]?.message).toBe(
      'This collection was deleted. Choose another.',
    );
  });
});

describe('words', () => {
  it('says what each step does', () => {
    const flow: Flow = {
      ...posts,
      filter: {
        match: 'all',
        conditions: [
          {
            reference: column('s1', ids.price),
            operator: '>',
            value: { type: 'value', value: 10 },
          },
          {
            reference: column('s1', ids.publishedOn),
            operator: '>',
            value: { type: 'value', value: '2026-01-01' },
          },
          {
            reference: column('s1', ids.published),
            operator: '=',
            value: { type: 'value', value: true },
          },
          {
            reference: column('s1', ids.title),
            operator: 'filled',
            value: null,
          },
        ],
      },
      sort: [{ reference: column('s1', 'created_at'), direction: 'desc' }],
      limit: { count: { type: 'value', value: 1 }, skip: null },
    };

    expect(stepWords(flow, collections, { kind: 'source' })).toBe('Posts');
    expect(stepWords(flow, collections, { kind: 'filter' })).toBe(
      'Price is more than 10 and Published on is after January 1, 2026 and Published is yes and Title is not empty',
    );
    expect(stepWords(flow, collections, { kind: 'sort' })).toBe('Newest first');
    expect(stepWords(flow, collections, { kind: 'limit' })).toBe('First row');
    expect(resultWords(flow, collections)).toBe('One Post');
    expect(resultWords(posts, collections)).toBe('List of Posts, 11 columns');
  });

  it('says what a joined, grouped flow does', () => {
    expect(stepWords(full, collections, { kind: 'join', index: 0 })).toBe(
      'Authors, by Author, keeping Posts without one',
    );
    expect(stepWords(full, collections, { kind: 'filter' })).toBe(
      'Posts › Title contains :q or Posts › Price is at least 10',
    );
    expect(stepWords(full, collections, { kind: 'group' })).toBe(
      'By Authors › Name, with posts and average',
    );
    expect(stepWords(full, collections, { kind: 'groupFilter' })).toBe(
      'posts is more than 1',
    );
    expect(stepWords(full, collections, { kind: 'sort' })).toBe(
      'average, highest first',
    );
    expect(stepWords(full, collections, { kind: 'columns' })).toBe(
      'Authors › Name as writer and average',
    );
    expect(stepWords(full, collections, { kind: 'limit' })).toBe(
      'First 10 rows after :skip',
    );
    expect(resultWords(full, collections)).toBe('List of Posts, 2 columns');
  });
});

describe('list flows', () => {
  it('sorts, filters and limits a list, and clears each again', () => {
    const published = {
      reference: column('s1', ids.published),
      operator: '=' as const,
      value: { type: 'value' as const, value: true },
    };
    const upcoming = {
      reference: column('s1', ids.publishedOn),
      operator: '>' as const,
      value: { type: 'today' as const },
    };
    const edited = limitList(
      filterList(
        sortList(posts, {
          reference: column('s1', ids.publishedOn),
          direction: 'desc',
        }),
        [published, upcoming],
      ),
      3,
    );

    expect(isListFlow(edited)).toBe(true);
    expect(listLimit(edited)).toBe(3);
    expect(flowSql(edited, collections)).toBe(
      'SELECT * FROM posts WHERE Published = TRUE AND "Published on" > CURRENT_DATE ORDER BY "Published on" DESC LIMIT 3',
    );
    expect(stepWords(edited, collections, { kind: 'filter' })).toBe(
      'Published is yes and Published on is after today',
    );

    const cleared = limitList(filterList(sortList(edited, null), []), null);

    expect(cleared).toEqual(posts);
    expect(listLimit(cleared)).toBeNull();
  });

  it('leaves flows with joins, groups or skipped rows to the Data page', () => {
    expect(isListFlow(posts)).toBe(true);
    expect(isListFlow(full)).toBe(false);
    expect(isListFlow(flowOfSql('SELECT * FROM posts LIMIT 5 OFFSET 5')!)).toBe(
      false,
    );
    expect(isListFlow(flowOfSql('SELECT title FROM posts')!)).toBe(false);
    expect(
      isListFlow(
        flowOfSql('SELECT * FROM posts WHERE price > 1 OR price < 0')!,
      ),
    ).toBe(false);
  });
});
