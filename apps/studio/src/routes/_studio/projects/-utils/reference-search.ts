/**
 * The items a reference picker offers for what is typed: only the results of
 * that very search. Results of an earlier search, kept while the next one
 * waits out the typing pause or loads, are never offered, so Enter cannot
 * choose an item that no longer matches what is typed.
 */
export function offeredItems<Item>(
  typed: string,
  searched: string,
  result: { data: { items: Item[] } | undefined; isPlaceholderData: boolean },
) {
  if (typed.trim() !== searched || result.isPlaceholderData) {
    return [];
  }

  return result.data?.items ?? [];
}
