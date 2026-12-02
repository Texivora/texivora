/**
 * Splits text into lines that fit `maxWidth` with the context's current font,
 * keeping the writer's own line breaks. Cuts to `maxLines`, ending with an ellipsis.
 */
export function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
) {
  const lines: string[] = [];

  for (const paragraph of text.split('\n')) {
    let line = '';

    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;

      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;

        continue;
      }

      if (line) {
        lines.push(line);
      }

      line = fitText(context, word, maxWidth);
    }

    lines.push(line);
  }

  if (lines.length <= maxLines) {
    return lines;
  }

  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fitText(context, `${kept[maxLines - 1]}...`, maxWidth);

  return kept;
}

/** Shortens one line to `maxWidth`, ending with an ellipsis when it had to cut. */
export function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  if (context.measureText(text).width <= maxWidth) {
    return text;
  }

  let end = text.length;

  while (
    end > 0 &&
    context.measureText(`${text.slice(0, end)}...`).width > maxWidth
  ) {
    end--;
  }

  return `${text.slice(0, end)}...`;
}
