import type { PageNode } from '@texivora/kernel';
import {
  declarations,
  hoverPaint,
  hoverQuery,
  hoverSelectors,
  hoverStyle,
} from '@texivora/page-renderer';

function elementSelector(id: string) {
  return `[data-prop-target="${id}"]`;
}

/**
 * An element's hover design in Preview, as the CSS its published page has.
 * `linked` is the closest element around it that opens something.
 */
export function HoverRules({
  node,
  linked,
}: {
  node: PageNode;
  linked: string | undefined;
}) {
  const { pointer, keyboard } = hoverSelectors(
    elementSelector(node.id),
    linked === undefined ? undefined : elementSelector(linked),
  );
  const combined = node.type === 'rectangle' && node.operation !== undefined;

  function rules(selector: string) {
    const box = `${selector}{${declarations(hoverStyle(node), { important: true })}}`;

    return combined
      ? `${box}${selector}>[data-shape-outline] path{${declarations(hoverPaint(node))}}`
      : box;
  }

  return <style>{`${hoverQuery}{${rules(pointer)}}${rules(keyboard)}`}</style>;
}
