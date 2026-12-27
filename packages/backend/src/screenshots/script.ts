/**
 * Gives a page that is photographed the functions of `screenshots`. It has no
 * other script. This is a string because the bundler would change a function
 * in ways that only work inside our own code.
 */
export const pageScript = String.raw`(() => {
  const mostProblems = 200;
  // Rounding and thin overhangs nobody sees.
  const slack = 2;
  const root = document.documentElement;
  const sources = new Map();
  const gray = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' preserveAspectRatio='none'%3E%3Crect width='1' height='1' fill='%23cbd5e1'/%3E%3C/svg%3E";

  // Another screen changes the page at once, so nothing is halfway there.
  document.head.append(Object.assign(document.createElement('style'), {
    textContent: '*, ::before, ::after { transition: none !important; animation: none !important; }',
  }));

  /** Keeps an image for every place that shows it. */
  function addImage({ id, type, data }) {
    const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
    sources.set(id, URL.createObjectURL(new Blob([bytes], { type })));
  }

  /** Shows the images, with a gray box for each that was not added. */
  async function showImages() {
    await Promise.all([...document.images].map((image) => {
      image.loading = 'eager';
      image.src = sources.get(image.getAttribute('src').slice(1)) ?? gray;

      return image.decode().catch(() => {});
    }));
    await document.fonts.ready;
  }

  /** Looks for problems on this screen, and says so in numbers, not text. */
  function findProblems({ needs, needsLarge }) {
    const problems = [];
    const all = [...document.body.querySelectorAll('*')];
    const orders = new Map(all.map((element, order) => [element, order]));
    const styles = new Map(all.map((element) => [element, getComputedStyle(element)]));
    const boxes = new Map(all.map((element) => [element, element.getBoundingClientRect()]));
    const opacities = new Map();
    const isElement = (element) => element.matches('div[class^="e"]');
    const indexOf = (element) => Number(element.closest('div[class^="e"]').className.match(/^e(\d+)/)[1]);

    // Parents come before what they hold, so theirs is known.
    for (const element of all) {
      opacities.set(element, (opacities.get(element.parentElement) ?? 1) * Number(styles.get(element).opacity));
    }

    const isShown = (element) => element.getClientRects().length > 0 && opacities.get(element) > 0.05;
    const scrolls = (style) => /auto|scroll/.test(style.overflowX + style.overflowY);
    const clips = (style) => /hidden|clip/.test(style.overflowX + style.overflowY);
    const isOutside = (inner, outer) =>
      inner.left < outer.left - slack || inner.right > outer.right + slack ||
      inner.top < outer.top - slack || inner.bottom > outer.bottom + slack;
    const holds = (box, x, y) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

    function add(kind, problem) {
      if (problems.filter((item) => item.kind === kind).length < mostProblems) {
        problems.push({ kind, ...problem });
      }
    }

    // Wider than the screen.
    const width = root.clientWidth;
    const fullWidth = root.scrollWidth;

    if (fullWidth > width + 1) {
      const wide = new Set(all.filter((element) => {
        if (!isElement(element) || element.matches('.page') || !isShown(element) || boxes.get(element).right <= width + 1) {
          return false;
        }

        // What an element around it hides or scrolls does not widen the page.
        for (let around = element.parentElement; around !== document.body; around = around.parentElement) {
          if (styles.get(around).overflowX !== 'visible' && boxes.get(around).right <= width + 1) {
            return false;
          }
        }

        return true;
      }));

      for (const element of wide) {
        if (!wide.has(element.parentElement.closest('div[class^="e"]'))) {
          add('wide', { element: indexOf(element) });
        }
      }
    }

    // Text that does not fit.
    const texts = all.filter((element) => element.matches('.text, .label') && element.textContent.trim() && isShown(element));

    function fit(text) {
      const box = boxes.get(text);
      let spills = false;
      let placed = false;

      if (box.left < -slack) {
        return 'cut';
      }

      // Tall letters can stick out of a line a little, which is not another line.
      const more = Number.parseFloat(styles.get(text).fontSize) / 2;

      if (text.scrollHeight > text.clientHeight + more || text.scrollWidth > text.clientWidth + more) {
        if (clips(styles.get(text))) {
          return 'cut';
        }

        spills = !scrolls(styles.get(text));
      }

      for (let around = text.parentElement; !around.matches('.page'); around = around.parentElement) {
        const style = styles.get(around);
        const outside = isOutside(box, boxes.get(around));

        if (scrolls(style)) {
          break;
        }

        if (clips(style) && outside) {
          return 'cut';
        }

        if (isElement(around) && !placed) {
          spills ||= outside;
          // Where it was placed by hand is not for the box around it to say.
          placed = style.position === 'absolute';
        }
      }

      return spills ? 'spill' : undefined;
    }

    for (const text of texts) {
      const kind = fit(text);

      if (kind) {
        add(kind, { element: indexOf(text) });
      }
    }

    // What is drawn behind words, from the back to the front.
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const colors = new Map();

    function colorOf(value) {
      if (!colors.has(value)) {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = value;
        canvas.fillRect(0, 0, 1, 1);
        const [red, green, blue, alpha] = canvas.getImageData(0, 0, 1, 1).data;
        colors.set(value, { rgb: [red, green, blue], alpha: alpha / 255 });
      }

      return colors.get(value);
    }

    const painted = all.flatMap((element) => {
      const style = styles.get(element);
      const picture = element.matches('img, path') || style.backgroundImage !== 'none';
      const color = colorOf(style.backgroundColor);
      const alpha = color.alpha * opacities.get(element);

      return isShown(element) && (picture || alpha > 0)
        ? [{ box: boxes.get(element), order: orders.get(element), rgb: color.rgb, alpha, picture }]
        : [];
    });
    const mix = (back, front, alpha) => back.map((value, index) => value + (front[index] - value) * alpha);

    function luminance(rgb) {
      const [red, green, blue] = rgb.map((value) => {
        const part = value / 255;

        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });

      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    }

    for (const text of texts) {
      const range = document.createRange();
      range.selectNodeContents(text);
      // The middle of the first line, as its box can be wider than the words.
      const line = range.getClientRects()[0];

      if (!line) {
        continue;
      }

      const x = line.left + line.width / 2;
      const y = line.top + line.height / 2;
      let behind = colorOf(getComputedStyle(document.body).backgroundColor).rgb;
      let known = true;

      for (const { box, order, rgb, alpha, picture } of painted) {
        if (order > orders.get(text) || !holds(box, x, y)) {
          continue;
        }

        if (picture) {
          known = false;
        } else {
          known ||= alpha > 0.99;
          behind = mix(behind, rgb, alpha);
        }
      }

      // An image or a gradient can be any color there.
      if (!known) {
        continue;
      }

      const style = styles.get(text);
      const color = colorOf(style.color);
      const front = mix(behind, color.rgb, color.alpha * opacities.get(text));
      const [light, dark] = [luminance(front), luminance(behind)].sort((a, b) => b - a);
      const ratio = (light + 0.05) / (dark + 0.05);
      const size = Number.parseFloat(style.fontSize);
      const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const needed = isLarge ? needsLarge : needs;

      if (ratio < needed) {
        add('contrast', { element: indexOf(text), ratio, needed });
      }
    }

    // Where the words of some text are, line by line, without what is hidden.
    function wordsOf(text) {
      const range = document.createRange();
      range.selectNodeContents(text);
      const hiding = [text];

      for (let around = text.parentElement; around !== document.body; around = around.parentElement) {
        if (clips(styles.get(around)) || scrolls(styles.get(around))) {
          hiding.push(around);
        }
      }

      const limits = hiding.map((element) => boxes.get(element));

      return [...range.getClientRects()].slice(0, 100).flatMap((line) => {
        const left = Math.max(line.left, ...limits.map((box) => box.left));
        const top = Math.max(line.top, ...limits.map((box) => box.top));
        const width = Math.min(line.right, ...limits.map((box) => box.right)) - left;
        const height = Math.min(line.bottom, ...limits.map((box) => box.bottom)) - top;

        return width > 0 && height > 0 ? [{ left, top, right: left + width, bottom: top + height, size: width * height }] : [];
      });
    }

    // Text over other text.
    const checked = texts.slice(0, 1000).map((text) => [text, wordsOf(text)]);

    function overlap([text, lines], [other, otherLines]) {
      return lines.some((one) => otherLines.some((two) => {
        const left = Math.max(one.left, two.left);
        const top = Math.max(one.top, two.top);
        const across = Math.min(one.right, two.right) - left;
        const down = Math.min(one.bottom, two.bottom) - top;

        if (across <= 4 || down <= 4 || across * down < 0.1 * Math.min(one.size, two.size)) {
          return false;
        }

        // Something between them can cover the one at the back.
        return !painted.some(({ box, order, alpha, picture }) =>
          order > orders.get(text) && order < orders.get(other) && (picture || alpha > 0.99) &&
          holds(box, left + across / 2, top + down / 2));
      }));
    }

    checked.forEach((one, index) => {
      const [text] = one;
      const box = boxes.get(text);

      for (const two of checked.slice(index + 1)) {
        const [other] = two;
        const otherBox = boxes.get(other);
        const apart = box.right <= otherBox.left || otherBox.right <= box.left ||
          box.bottom <= otherBox.top || otherBox.bottom <= box.top;

        if (!apart && overlap(one, two)) {
          add('overlap', { element: indexOf(text), other: indexOf(other) });
        }
      }
    });

    return { width, fullWidth, problems };
  }

  /** Leaves only the part that was asked for, no wider than the screen. */
  function showPart({ from, most }) {
    const height = root.scrollHeight;
    const start = Math.min(from, Math.max(0, height - innerHeight));
    const end = Math.min(height, start + most);
    root.style.overflow = 'hidden';
    document.body.style.height = (end - start) + 'px';
    document.body.style.overflow = 'hidden';
    document.body.scrollTop = start;

    return { height, from: start, to: end };
  }

  /** Has the whole page back, for the next screen. */
  function showAll() {
    document.body.scrollTop = 0;
    document.body.style.removeProperty('height');
    document.body.style.removeProperty('overflow');
    root.style.removeProperty('overflow');
  }

  /** Gets the page ready for a picture on this screen, and reports on it. */
  function prepare(options) {
    showAll();
    const found = findProblems(options);

    return { ...found, ...showPart(options) };
  }

  globalThis.screenshots = { addImage, showImages, prepare };
})()`;
