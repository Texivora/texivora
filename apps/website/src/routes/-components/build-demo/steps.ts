export const steps = [
  {
    title: 'Design it on the page',
    description:
      'Draw, stack and align elements directly on a canvas. Turn the ones you repeat into components.',
  },
  {
    title: 'Give it your look',
    description:
      'Set your colors, type and corners once, and every page follows. You can import a theme from a CSS file, a design token file or your current website.',
    hint: 'Try another theme below the page.',
  },
  {
    title: 'Fill it with your content',
    description:
      'Keep classes, posts or products in collections with the fields you choose. Design one card, and it repeats for every item.',
    hint: 'Rename a class in the table.',
  },
  {
    title: 'Publish it',
    description:
      'Your site goes live on texivora.app and adapts to every screen. Each publish is kept as a release you can download and host somewhere else.',
    hint: 'Drag the edge of the page.',
  },
] as const;

/** How far through the demo a step has finished playing, from 0 to 1. */
export function stepEnd(step: number) {
  return (step + 0.9) / steps.length;
}
