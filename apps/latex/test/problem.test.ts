import { expect, it } from 'vite-plus/test';
import { problemIn } from '../src/problem';

it.each([
  [
    './document.tex:3: Undefined control sequence.\nl.3 Hello \\nothing\n               here',
    'Line 3: LaTeX does not know \\nothing.',
  ],
  [
    "! LaTeX Error: File `nothing.sty' not found.\n\nEnter file name:\n./document.tex:3: Emergency stop.",
    'There is no file or package nothing.sty.',
  ],
  [
    './document.tex:1: LaTeX Error: Missing \\begin{document}.',
    'Line 1: LaTeX Error: Missing \\begin{document}.',
  ],
  ['Some text\n! Emergency stop.\n<*> document.tex', 'Emergency stop.'],
  ['', 'LaTeX could not make a PDF of it.'],
])('says what is wrong and where', (log, problem) => {
  expect(problemIn(log)).toBe(problem);
});
