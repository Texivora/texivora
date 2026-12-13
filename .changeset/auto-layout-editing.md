---
"@texivora/studio": minor
---

Dragging an element onto a stack on the canvas now places it in the stack's flow, at the line that shows where it goes, instead of turning the stack into a free container. Dragging within a stack reorders it, and elements moved into a free container keep their place on the page. The Layout section sets a stack's alignment from a grid, spaces its children out or stretches them, wraps horizontal stacks and sets padding per side. Absolute position takes a stack's child out of its flow, so it can be pinned, such as a badge in a card's corner. Switching a free container to a stack lines its children up in the order they sit on the page, and elements drawn in a stack go where they are drawn and fit across it. The arrow keys along a stack move the selected element one place. Fill is offered only inside stacks and Hug only for elements with content, and resizing one side of an element no longer turns the other side's Fill or Hug into a fixed size.
