import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { createIssue } from '../src/feedback/issue';
import { type FeedbackReport, feedbackTypes } from '../src/feedback/report';

const template = readFileSync(
  new URL('../../../.github/ISSUE_TEMPLATE/feedback.yml', import.meta.url),
  'utf8',
).replaceAll('\r', '');
const report: FeedbackReport = {
  id: 'a'.repeat(64),
  title: 'Move the button',
  type: 'Bug',
  browser: 'Test',
  screen: '1 x 1',
  pages: [
    {
      path: '/applications',
      notes: 'Too small',
      files: [],
      pageImage: 'page-1.jpg',
      annotations: [
        { label: 'button "`@someone`\nGo"', note: 'Bigger', files: ['a.jpg'] },
      ],
    },
  ],
};

describe('feedback issue', () => {
  const issue = createIssue(report, 'https://studio.example');

  it('uses the headings of the issue template in order', () => {
    const labels = [...template.matchAll(/^ {6}label: (.+)$/gm)].map(
      (match) => match[1],
    );
    const headings = [...issue.body.matchAll(/^### (.+)$/gm)].map(
      (match) => match[1],
    );

    expect(labels.length).toBeGreaterThan(0);
    expect(headings).toEqual(labels);
  });

  it('uses the types, title prefix and label of the template', () => {
    const options = [...template.matchAll(/^ {8}- (.+)$/gm)]
      .map((match) => match[1])
      .slice(0, feedbackTypes.length);

    expect(options).toEqual([...feedbackTypes]);
    expect(template).toContain('title: "[Feedback]: "');
    expect(issue.title).toBe('[Feedback]: Move the button');
    expect(template).toContain('labels:\n  - feedback\n');
    expect(issue.labels).toEqual(['feedback']);
  });

  it('keeps page text inside code and links private files', () => {
    expect(issue.body).toContain('1. `button " @someone Go"`\n   Bigger');
    expect(issue.body).toContain(
      `https://studio.example/api/feedback-files/${report.id}/page-1.jpg`,
    );
  });
});
