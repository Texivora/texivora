import { useQueries } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { editor } from '@texivora/editor-plugin';
import {
  giveFrom,
  type SourceQuestion,
  sourceOf,
} from '@texivora/editor-plugin/sources';
import { useContributions } from '@texivora/plugin-sdk-react';
import { useMemo, useState } from 'react';
import { askValueSource } from '../../../../server/functions';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Every value that plugins give, with the plugin that does. */
export function useValueSources() {
  const contributions = useContributions(editor, 'values');

  return useMemo(
    () =>
      contributions.map(({ id, key, plugin, value }) => ({
        ...sourceOf(plugin, key, value),
        id,
        plugin,
      })),
    [contributions],
  );
}

function questionKey({ source, question }: SourceQuestion) {
  return JSON.stringify([source.author, source.plugin, source.key, question]);
}

/** Draws with what is known, and says what it asked for that. */
function drawWith<Drawn>(
  draw: (give: ReturnType<typeof giveFrom>) => Drawn,
  sources: ReturnType<typeof useValueSources>,
  answers: ReadonlyMap<string, unknown>,
) {
  const questions = new Map<string, SourceQuestion>();
  const drawn = draw(
    giveFrom(sources, (asked) => {
      const key = questionKey(asked);
      questions.set(key, asked);

      return answers.get(key);
    }),
  );

  return { drawn, questions };
}

/**
 * Draws with the values that plugins give, as when a site is made. It draws
 * again once the server found out what they asked.
 */
export function useGiven<Drawn>(
  draw: (give: ReturnType<typeof giveFrom>) => Drawn,
) {
  const { projectId } = projectRoute.useParams();
  const sources = useValueSources();
  const [asked, setAsked] = useState<readonly SourceQuestion[]>([]);
  const results = useQueries({
    queries: asked.map((question) => ({
      queryKey: ['value-source', projectId, questionKey(question)],
      queryFn: () => askValueSource({ data: { projectId, ...question } }),
      staleTime: 60 * 60 * 1000,
    })),
  });
  const answers = new Map(
    asked.map((question, index) => [
      questionKey(question),
      results[index]?.data?.answer,
    ]),
  );
  const { drawn, questions } = drawWith(draw, sources, answers);
  const unasked = [...questions].filter(([key]) => !answers.has(key));

  // One answer can lead to another question, so earlier ones stay.
  if (unasked.length > 0) {
    setAsked([...asked, ...unasked.map(([, question]) => question)]);
  }

  return drawn;
}
