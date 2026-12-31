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
  { source: { plugin, author, key } }: PlacedSource,
) {
  return offers.find(
    ({ source }) =>
      source.key === key &&
      source.plugin === plugin &&
      source.author === author,
  );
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

/**
 * Asks these plugins for values. There is no answer for one that is gone, or
 * whose settings its plugin doesn't take anymore.
 */
export function giveFrom(offers: readonly ValueSourceOffer[]) {
  return (
    placed: PlacedSource,
    read: (name: string) => SourceCell | undefined,
  ) => {
    const offer = findSource(offers, placed);

    return offer && !sourceProblem(offers, placed)
      ? { cell: offer.give({ settings: placed.settings, read }) }
      : undefined;
  };
}
