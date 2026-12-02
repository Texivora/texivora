import type { FeedbackReport } from './report';

const emptySection = '_No response_';

export const maximumIssueLength = 65_000;

export function feedbackMarker(id: string) {
  return `<!-- texivora-feedback:${id} -->`;
}

// Page text becomes a code span, so it cannot add links or mentions.
function code(value: string) {
  return `\`${value.replace(/[`\s]+/g, ' ').trim()}\``;
}

/** Writes the sections of .github/ISSUE_TEMPLATE/feedback.yml, in its order. */
export function createIssue(report: FeedbackReport, origin: string) {
  const isSinglePage = report.pages.length === 1;

  function heading(path: string) {
    return isSinglePage ? [] : [`#### ${code(path)}`];
  }

  function link(name: string, label: string) {
    return `[${label}](${origin}/api/feedback-files/${report.id}/${name})`;
  }

  const notes = report.pages.flatMap((page) =>
    page.notes.trim() ? [...heading(page.path), page.notes.trim()] : [],
  );
  const elementNotes = report.pages.flatMap((page) =>
    page.annotations.length > 0
      ? [
          ...heading(page.path),
          page.annotations
            .map((annotation, index) => {
              const note = annotation.note.trim() || '(no note)';
              const links = annotation.files.map((name, file) =>
                link(name, `image ${file + 1}`),
              );

              return `${index + 1}. ${[code(annotation.label), ...note.split('\n'), ...links].join('\n   ')}`;
            })
            .join('\n'),
        ]
      : [],
  );
  const screenshots = report.pages.flatMap((page) => [
    ...(page.pageImage
      ? [`- ${code(page.path)}: ${link(page.pageImage, 'annotated page')}`]
      : []),
    ...page.files.map(
      (name, index) =>
        `- ${code(page.path)}: ${link(name, `image ${index + 1}`)}`,
    ),
  ]);
  const sections: [string, string][] = [
    ['Feedback type', report.type],
    ['Pages', report.pages.map((page) => code(page.path)).join('\n')],
    ['Feedback', notes.join('\n\n') || 'See the element notes.'],
    ['Element notes', elementNotes.join('\n\n')],
    ['Steps to reproduce', ''],
    ['Screenshots and files', screenshots.join('\n')],
    [
      'Environment',
      [
        '- App: Studio',
        `- Address: ${origin}`,
        `- Browser: ${code(report.browser)}`,
        `- Screen size: ${code(report.screen)}`,
      ].join('\n'),
    ],
  ];
  const body = sections
    .map(([label, value]) => `### ${label}\n\n${value || emptySection}`)
    .join('\n\n');

  return {
    title: `[Feedback]: ${report.title}`,
    body: `${body}\n\n${feedbackMarker(report.id)}`,
    labels: ['feedback'],
  };
}
