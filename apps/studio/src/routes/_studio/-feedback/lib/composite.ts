import { fitText, wrapText } from './canvas-text';
import type {
  FeedbackAnnotation,
  FeedbackRect,
  PageFeedback,
  PageLayout,
} from './types';

const PAD = 32;
const GUTTER = 36;
const COLUMN_WIDTH = 440;
/** Used for the note column when there's no screenshot to sit beside. */
const WIDE_COLUMN_WIDTH = 900;
const CARD_PAD = 14;
const CARD_GAP = 12;
const BADGE_RADIUS = 15;
const PIN_RADIUS = 17;
/** The page's own pins sit at least this far from the edge, in CSS pixels. */
const PIN_EDGE = 12;
const NOTE_LINES = 10;
const PAGE_NOTE_LINES = 8;
const FONT = 'Helvetica, Arial, sans-serif';
/** Sized for reading once the image is shrunk to fit an A4 page. */
const TEXT = { title: 34, note: 24, noteLine: 31, small: 17, smallLine: 24 };
const COLORS = {
  paper: '#ffffff',
  card: '#f6f3ee',
  ink: '#1b232b',
  muted: '#6b7680',
  accent: '#c2410c',
};

type Callout = {
  annotation: FeedbackAnnotation;
  number: number;
  lines: string[];
  label: string;
  extra: string | null;
  height: number;
};

type PlacedCallout = Callout & {
  x: number;
  y: number;
  width: number;
  /** One per annotated element; empty when none was on the screenshot. */
  pins: { x: number; y: number }[];
  boxes: FeedbackRect[];
};

/**
 * Draws one page's feedback as a single image: the screenshot with numbered pins
 * and element outlines, and the notes in a column beside it, each joined to its
 * pin by a leader line. Annotations whose element wasn't on the screenshot are
 * listed underneath.
 */
export function composePageImage({
  page,
  screenshot,
  layout,
}: {
  page: PageFeedback;
  screenshot: HTMLImageElement | null;
  layout: PageLayout | null;
}) {
  const measure = createContext(1, 1);
  const shotWidth = screenshot?.naturalWidth ?? 0;
  const shotHeight = screenshot?.naturalHeight ?? 0;
  const columnWidth = screenshot ? COLUMN_WIDTH : WIDE_COLUMN_WIDTH;
  const width = PAD * 2 + (screenshot ? shotWidth + GUTTER : 0) + columnWidth;
  const header = measureHeader(
    measure,
    page,
    width - PAD * 2,
    screenshot !== null,
  );
  const shotTop = header.height;
  const ratio = layout ? shotWidth / layout.width : 0;
  const columnX = PAD + (screenshot ? shotWidth + GUTTER : 0);
  const placed: PlacedCallout[] = [];
  const unplaced: PlacedCallout[] = [];
  let cursor = shotTop;

  const pinned = page.annotations
    .map((annotation, index) => {
      const rects = screenshot ? (layout?.rects[annotation.id] ?? []) : [];

      return {
        annotation,
        number: index + 1,
        rects: [...rects].sort((a, b) => a.y - b.y),
      };
    })
    .filter((item) => item.rects.length > 0)
    .sort(
      (a, b) =>
        Math.max(a.rects[0]?.y ?? 0, PIN_EDGE) -
        Math.max(b.rects[0]?.y ?? 0, PIN_EDGE),
    );

  // Notes follow their pins down the page, pushed lower only as far as needed to not overlap.
  for (const { annotation, number, rects } of pinned) {
    const callout = measureCallout(measure, annotation, number, columnWidth);
    const pins = rects.map((rect) => ({
      x: PAD + Math.max(rect.x, PIN_EDGE) * ratio,
      y: shotTop + Math.max(rect.y, PIN_EDGE) * ratio,
    }));
    const y = Math.max(
      (pins[0]?.y ?? shotTop) - CARD_PAD - BADGE_RADIUS,
      cursor,
    );

    placed.push({
      ...callout,
      x: columnX,
      y,
      width: columnWidth,
      pins,
      boxes: rects.map((rect) => ({
        x: PAD + rect.x * ratio,
        y: shotTop + rect.y * ratio,
        width: rect.width * ratio,
        height: rect.height * ratio,
      })),
    });
    cursor = y + callout.height + CARD_GAP;
  }

  const located = new Set(placed.map((callout) => callout.annotation.id));
  const missing = page.annotations
    .map((annotation, index) => ({ annotation, number: index + 1 }))
    .filter(({ annotation }) => !located.has(annotation.id));
  let bottom = Math.max(shotTop + shotHeight, cursor - CARD_GAP);
  const missingTop = bottom + (missing.length > 0 ? PAD : 0);

  if (missing.length > 0) {
    cursor = missingTop + (screenshot ? 68 : 0);

    for (const { annotation, number } of missing) {
      const callout = measureCallout(
        measure,
        annotation,
        number,
        width - PAD * 2,
      );

      unplaced.push({
        ...callout,
        x: PAD,
        y: cursor,
        width: width - PAD * 2,
        pins: [],
        boxes: [],
      });
      cursor += callout.height + CARD_GAP;
    }

    bottom = cursor - CARD_GAP;
  }

  const height = Math.ceil(bottom + PAD);
  const context = createContext(Math.ceil(width), height);

  context.fillStyle = COLORS.paper;
  context.fillRect(0, 0, width, height);
  drawHeader(context, header);

  if (screenshot) {
    context.drawImage(screenshot, PAD, shotTop);
  }

  for (const callout of placed) {
    drawLeader(context, callout);
  }

  for (const callout of [...placed, ...unplaced]) {
    drawCallout(context, callout);
  }

  for (const callout of placed) {
    drawPin(context, callout);
  }

  if (missing.length > 0 && screenshot) {
    drawMissingHeading(context, missingTop);
  }

  return context.canvas;
}

function createContext(width: number, height: number) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  canvas.width = width;
  canvas.height = height;

  if (!context) {
    throw new Error('Canvas 2D is not available.');
  }

  return context;
}

function measureHeader(
  context: CanvasRenderingContext2D,
  page: PageFeedback,
  width: number,
  hasScreenshot: boolean,
) {
  const imageCount = page.images?.length ?? 0;
  const count = page.annotations.length;
  const meta = [
    `${count} ${count === 1 ? 'annotation' : 'annotations'}`,
    imageCount > 0
      ? `${imageCount} image(s) on the page notes, linked in the issue`
      : null,
    hasScreenshot ? null : 'no screenshot saved for this page',
  ]
    .filter((item) => item !== null)
    .join(' - ');

  context.font = `${TEXT.note}px ${FONT}`;
  const notes = page.notes.trim()
    ? wrapText(context, page.notes.trim(), width, PAGE_NOTE_LINES)
    : [];
  const height =
    PAD +
    TEXT.title +
    30 +
    (notes.length > 0 ? 14 + notes.length * TEXT.noteLine + 12 : 0) +
    22;

  return { path: page.path, meta, notes, width, height };
}

function drawHeader(
  context: CanvasRenderingContext2D,
  header: ReturnType<typeof measureHeader>,
) {
  let y = PAD + TEXT.title - 4;

  context.textBaseline = 'alphabetic';
  context.fillStyle = COLORS.ink;
  context.font = `bold ${TEXT.title}px ${FONT}`;
  context.fillText(fitText(context, header.path, header.width), PAD, y);
  y += 30;
  context.fillStyle = COLORS.muted;
  context.font = `${TEXT.small}px ${FONT}`;
  context.fillText(header.meta, PAD, y);

  if (header.notes.length === 0) {
    return;
  }

  y += 14;
  context.fillStyle = COLORS.card;
  context.fillRect(
    PAD,
    y,
    header.width,
    header.notes.length * TEXT.noteLine + 12,
  );
  context.fillStyle = COLORS.accent;
  context.fillRect(PAD, y, 4, header.notes.length * TEXT.noteLine + 12);
  context.fillStyle = COLORS.ink;
  context.font = `${TEXT.note}px ${FONT}`;
  header.notes.forEach((line, index) => {
    context.fillText(line, PAD + 16, y + 6 + TEXT.note + index * TEXT.noteLine);
  });
}

function measureCallout(
  context: CanvasRenderingContext2D,
  annotation: FeedbackAnnotation,
  number: number,
  width: number,
): Callout {
  const textWidth = width - CARD_PAD * 2 - BADGE_RADIUS * 2 - 10;
  const imageCount = annotation.images?.length ?? 0;

  context.font = `${TEXT.note}px ${FONT}`;
  const lines = annotation.note
    ? wrapText(context, annotation.note, textWidth, NOTE_LINES)
    : [];
  context.font = `${TEXT.small}px ${FONT}`;
  const label = fitText(context, annotation.label, textWidth);
  const extra =
    imageCount > 0
      ? `+ ${imageCount} attached image(s), linked in the issue`
      : null;
  const textHeight =
    lines.length * TEXT.noteLine +
    TEXT.smallLine +
    (extra ? TEXT.smallLine : 0);

  return {
    annotation,
    number,
    lines,
    label,
    extra,
    height: Math.max(textHeight, BADGE_RADIUS * 2) + CARD_PAD * 2,
  };
}

function drawCallout(
  context: CanvasRenderingContext2D,
  callout: PlacedCallout,
) {
  const textX = callout.x + CARD_PAD + BADGE_RADIUS * 2 + 10;
  let y = callout.y + CARD_PAD;

  context.fillStyle = COLORS.card;
  context.fillRect(callout.x, callout.y, callout.width, callout.height);
  context.fillStyle = COLORS.accent;
  context.fillRect(callout.x, callout.y, 4, callout.height);
  drawBadge(
    context,
    callout.x + CARD_PAD + BADGE_RADIUS,
    y + BADGE_RADIUS,
    BADGE_RADIUS,
    callout.number,
  );
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillStyle = COLORS.ink;
  context.font = `${TEXT.note}px ${FONT}`;

  for (const line of callout.lines) {
    context.fillText(line, textX, y + TEXT.note);
    y += TEXT.noteLine;
  }

  context.fillStyle = COLORS.muted;
  context.font = `${TEXT.small}px ${FONT}`;
  context.fillText(callout.label, textX, y + TEXT.small + 2);
  y += TEXT.smallLine;

  if (callout.extra) {
    context.fillStyle = COLORS.accent;
    context.fillText(callout.extra, textX, y + TEXT.small + 2);
  }
}

function drawLeader(context: CanvasRenderingContext2D, callout: PlacedCallout) {
  context.save();
  context.strokeStyle = 'rgba(251, 146, 60, 0.9)';
  context.lineWidth = 2;
  context.setLineDash([6, 4]);

  for (const box of callout.boxes) {
    context.strokeRect(box.x, box.y, box.width, box.height);
  }

  context.setLineDash([]);
  context.strokeStyle = COLORS.accent;

  for (const pin of callout.pins) {
    context.beginPath();
    context.moveTo(pin.x, pin.y);
    context.lineTo(callout.x - 10, callout.y + CARD_PAD + BADGE_RADIUS);
    context.lineTo(callout.x, callout.y + CARD_PAD + BADGE_RADIUS);
    context.stroke();
  }

  context.restore();
}

function drawPin(context: CanvasRenderingContext2D, callout: PlacedCallout) {
  for (const pin of callout.pins) {
    drawBadge(context, pin.x, pin.y, PIN_RADIUS, callout.number, true);
  }
}

function drawBadge(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  number: number,
  outlined = false,
) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = COLORS.accent;
  context.fill();

  if (outlined) {
    context.lineWidth = 3;
    context.strokeStyle = '#ffffff';
    context.stroke();
  }

  context.fillStyle = '#ffffff';
  context.font = `bold ${Math.round(radius * 1.05)}px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(number), x, y + 1);
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

function drawMissingHeading(context: CanvasRenderingContext2D, top: number) {
  context.fillStyle = COLORS.ink;
  context.font = `bold ${TEXT.note}px ${FONT}`;
  context.fillText('Not on the screenshot', PAD, top + TEXT.note);
  context.fillStyle = COLORS.muted;
  context.font = `${TEXT.small}px ${FONT}`;
  context.fillText(
    "These elements couldn't be found when the screenshot was taken, so they have no pin.",
    PAD,
    top + TEXT.note + TEXT.smallLine + 4,
  );
}
