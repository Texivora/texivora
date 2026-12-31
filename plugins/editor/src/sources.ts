import { contributionsTo, type FeaturePlugin } from '@texivora/plugin-sdk';
import type { z } from 'zod';
import { editor, type SourceCell, type valueSourcePlace } from './index';

/** What a page keeps of a value that a plugin gives. */
export type PlacedSource = {
  source: { plugin: string; author: string; key: string };
  inputs: Readonly<Record<string, object>>;
  settings?: unknown;
};

function authorOf({ author }: Pick<FeaturePlugin, 'author'>) {
  return typeof author === 'string' ? author : (author?.['plugin'] ?? '');
}

/** One of the values that a plugin gives, with the name a page keeps of it. */
export function sourceOf(
  plugin: FeaturePlugin,
  key: string,
  place: z.infer<typeof valueSourcePlace>,
) {
  return {
    ...place,
    source: { plugin: plugin.name, author: authorOf(plugin), key },
  };
}

export type ValueSourceOffer = ReturnType<typeof sourceOf>;

/** Every value that these plugins give. */
export function sourcesOf(plugins: readonly FeaturePlugin[]) {
  return plugins.flatMap((plugin) =>
    contributionsTo(plugin, editor, 'values').map(({ key, value }) =>
      sourceOf(plugin, key, value),
    ),
  );
}

export function findSource<Offer extends Pick<ValueSourceOffer, 'source'>>(
  offers: readonly Offer[],
  { source: { plugin, author, key } }: Pick<PlacedSource, 'source'>,
) {
  return offers.find(
    ({ source }) =>
      source.key === key &&
      source.plugin === plugin &&
      source.author === author,
  );
}

/**
 * What can show in the place of a value: itself, or what the plugin that gives
 * it passes on. What a plugin only looks at is left out.
 */
export function shownInputs(
  offers: readonly ValueSourceOffer[],
  from: object,
): object[] {
  if (!('source' in from)) {
    return [from];
  }

  const placed = from as PlacedSource;
  const names = findSource(offers, placed)?.passes?.(placed.settings) ?? [];

  return names.flatMap((name) => {
    const input = placed.inputs[name];

    return input ? shownInputs(offers, input) : [];
  });
}

/** What is wrong with a value that a plugin gives, for whoever changed it. */
export function sourceProblem(
  offers: readonly ValueSourceOffer[],
  placed: PlacedSource,
) {
  const offer = findSource(offers, placed);

  if (!offer) {
    return `No plugin gives a value called ${placed.source.key}.`;
  }

  const issue = offer.settings.safeParse(placed.settings).error?.issues[0];

  return (
    issue &&
    `${offer.label} can’t have these settings: ${[issue.path.join('.'), issue.message].filter(Boolean).join(': ')}`
  );
}

/** What someone asked a plugin, and what names it among all questions. */
export type SourceQuestion = Pick<PlacedSource, 'source'> & {
  question: string;
};

/**
 * Asks these plugins for values. There is no answer for one that is gone, or
 * whose settings its plugin doesn't take anymore. `answerTo` has what only a
 * server finds out, and nothing for what isn't known yet.
 */
export function giveFrom(
  offers: readonly ValueSourceOffer[],
  answerTo: (asked: SourceQuestion) => unknown = () => undefined,
) {
  return (
    placed: PlacedSource,
    read: (name: string) => SourceCell | undefined,
  ) => {
    const offer = findSource(offers, placed);

    return offer && !sourceProblem(offers, placed)
      ? {
          cell: offer.give({
            settings: placed.settings,
            read,
            ask: (question) => answerTo({ source: offer.source, question }),
          }),
        }
      : undefined;
  };
}
