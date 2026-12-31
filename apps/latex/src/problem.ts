/**
 * What LaTeX said is wrong, from the end of its log. It names the line in the
 * document, such as `Line 12: Undefined control sequence.`
 */
export function problemIn(log: string) {
  const lines = log.split(/\r?\n/);
  // It asks for another name first, and nobody is there to give one.
  const missing = /Error: File `([^']+)' not found/.exec(log)?.[1];

  if (missing) {
    return `There is no file or package ${missing}.`;
  }

  for (const [index, line] of lines.entries()) {
    const [, number, message] = /^\S*?\.tex:(\d+): (.+)$/.exec(line) ?? [];

    if (number && message) {
      // TeX shows the line up to what it did not know, which its message leaves
      // out.
      const unknown = message.startsWith('Undefined control sequence')
        ? /(\\[A-Za-z@]+|\\.)\s*$/.exec(lines[index + 1] ?? '')?.[1]
        : undefined;

      return unknown
        ? `Line ${number}: LaTeX does not know ${unknown}.`
        : `Line ${number}: ${message}`;
    }
  }

  // Such as an error in a package, which is not at a line of the document.
  return (
    lines.find((line) => line.startsWith('! '))?.slice(2) ??
    lines.map((line) => /^\S+:\d+: (.+)$/.exec(line)?.[1]).find(Boolean) ??
    'LaTeX could not make a PDF of it.'
  );
}
