import diff from 'fast-diff';

/** How much of what stays the same is shown beside a change. */
const context = 40;
/** Longer texts are compared line by line, since each word takes too long. */
const maximumWords = 10_000;
const words = /\s+|\S+/g;
const lines = /[^\n]*\n|[^\n]+/g;

type TextPart = { kind: 'ins' | 'del' | 'span'; text: string };

/**
 * Compares two texts by whole words. The library compares characters, so each
 * different word stands in as one character.
 */
function compared(before: string, after: string): diff.Diff[] {
  const unit = before.length + after.length > maximumWords ? lines : words;
  const units: string[] = [];
  const codes = new Map<string, string>();

  function encoded(text: string) {
    return (text.match(unit) ?? [])
      .map((part) => {
        const code = codes.get(part) ?? String.fromCharCode(units.length);

        if (!codes.has(part)) {
          codes.set(part, code);
          units.push(part);
        }

        return code;
      })
      .join('');
  }

  return diff(encoded(before), encoded(after), undefined, true).map(
    ([kind, text]) => [
      kind,
      Array.from(
        { length: text.length },
        (_, index) => units[text.charCodeAt(index)],
      ).join(''),
    ],
  );
}

function shortened(text: string, isFirst: boolean, isLast: boolean) {
  const head = isFirst ? '' : text.slice(0, context);
  const tail = isLast ? '' : text.slice(-context);

  return text.length > head.length + tail.length ? `${head}…${tail}` : text;
}

/** What changed from one text to another, without most of what did not. */
export function textChanges(before: string, after: string): TextPart[] {
  const parts = compared(before, after);

  return parts
    .map(([kind, text], index): TextPart => {
      switch (kind) {
        case diff.INSERT:
          return { kind: 'ins', text };
        case diff.DELETE:
          return { kind: 'del', text };
        default:
          return {
            kind: 'span',
            text: shortened(text, index === 0, index === parts.length - 1),
          };
      }
    })
    .filter(({ text }) => text);
}
