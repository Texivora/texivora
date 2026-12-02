import { domToJpeg } from 'modern-screenshot';

const MAX_WIDTH = 1000;
const MAX_PIXELS = 3_000_000;
/** Keeps a single screenshot comfortably inside the ~5 MB localStorage budget. */
const MAX_DATA_URL_LENGTH = 900_000;
const QUALITY_STEPS = [0.7, 0.55, 0.4];

/**
 * Captures the full page as a downscaled JPEG data URL. All feedback UI, pins included, is
 * filtered out: pins are drawn on top from the saved layout, so they always match the current
 * annotations even after one is deleted.
 */
async function capturePageScreenshot() {
  const target = document.body;
  const width = target.scrollWidth;
  const height = target.scrollHeight;
  const scale = Math.min(
    1,
    MAX_WIDTH / width,
    Math.sqrt(MAX_PIXELS / (width * height)),
  );
  let dataUrl = '';

  for (const quality of QUALITY_STEPS) {
    dataUrl = await domToJpeg(target, {
      width,
      height,
      scale,
      quality,
      backgroundColor: '#ffffff',
      filter: keepInScreenshot,
    });

    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return dataUrl;
    }
  }

  return dataUrl;
}

function keepInScreenshot(node: Node) {
  if (!(node instanceof Element)) {
    return true;
  }

  return !node.hasAttribute('data-feedback-ui');
}

export { capturePageScreenshot };
