/** An image attached to a note, downscaled and re-encoded as a JPEG data URL so it fits in storage. */
export type FeedbackImage = {
  id: string;
  src: string;
  name: string;
  width: number;
  height: number;
};

export type FeedbackAnnotation = {
  id: string;
  /** CSS selectors, separated by commas, that find the annotated elements again. */
  selector: string;
  /** Short human-readable description of the element, e.g. `h2 "The Voyage"`. */
  label: string;
  note: string;
  /** Missing on annotations saved before images were supported. */
  images?: FeedbackImage[] | undefined;
  createdAt: number;
  updatedAt: number;
};

export type PageFeedback = {
  path: string;
  notes: string;
  /** Images attached to the page notes; missing on pages saved before images were supported. */
  images?: FeedbackImage[] | undefined;
  annotations: FeedbackAnnotation[];
  updatedAt: number;
};

export type FeedbackPages = Record<string, PageFeedback>;

/** An element's box in CSS pixels, relative to the top-left of the captured page. */
export type FeedbackRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Where each annotated element sat when the page screenshot was taken. */
export type PageLayout = {
  /** Size of the captured page in CSS pixels; the screenshot is this, downscaled. */
  width: number;
  height: number;
  /** Keyed by annotation id; missing when no element could be found. */
  rects: Record<string, FeedbackRect[]>;
};

export type FeedbackNotesDraft = {
  kind: 'notes';
  path: string;
  text: string;
  images?: FeedbackImage[] | undefined;
};

export type FeedbackAnnotationDraft = {
  kind: 'annotation';
  path: string;
  /** `null` while the annotation hasn't been saved yet. */
  annotationId: string | null;
  selector: string;
  label: string;
  createdAt: number | null;
  text: string;
  images?: FeedbackImage[] | undefined;
};

/** What the inline annotation editor is open on. */
export type AnnotationDraft = {
  /** Stays the same while elements are added, so the open editor keeps its focus. */
  editorKey: string;
  path: string;
  /** `null` while creating a new annotation. */
  annotationId: string | null;
  selector: string;
  label: string;
  note: string;
  createdAt: number | null;
  /** Document coordinates the editor is anchored to. */
  top: number;
  left: number;
};

/** Typed but not yet saved feedback, kept in storage so it survives navigation and reloads. */
export type FeedbackDraft = FeedbackNotesDraft | FeedbackAnnotationDraft;

export type FeedbackDrafts = Record<string, FeedbackDraft>;

export type FeedbackStatus = {
  tone: 'info' | 'success' | 'error';
  message: string;
  /** Shown after the message, e.g. the issues that were opened. */
  links?: { href: string; label: string }[];
};
