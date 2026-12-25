/** The IDs of what a page gets from us and gives back, in its markup. */
export const settingsId = 'screenshot-settings';
export const reportId = 'screenshot-report';

/**
 * Runs in the page that is photographed, which has no other script. It fills in
 * the images, looks for problems, leaves only the part that was asked for, and
 * then adds its report, which the screenshot waits for. The report has numbers
 * and no text of the page. It is a string because the bundler would change a
 * function in ways that only work inside our own code.
 */
export const screenshotScript = String.raw`(async () => {
  const mostProblems = 200;
  // Rounding and thin overhangs nobody sees.
  const slack = 2;
  const problems = [];

  function report(value) {
    const element = document.createElement('script');
    element.type = 'application/json';
    element.id = '${reportId}';
    element.textContent = JSON.stringify(value);
    document.body.append(element);
  }

  try {
    const stored = document.getElementById('${settingsId}');
    const { images, from, most, needs, needsLarge } = JSON.parse(stored.textContent);
    stored.remove();

    const sources = new Map(Object.entries(images).map(([id, { type, data }]) => [
      id,
      URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], { type })),
    ]));
    const gray = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' preserveAspectRatio='none'%3E%3Crect width='1' height='1' fill='%23cbd5e1'/%3E%3C/svg%3E";

    await Promise.all([...document.images].map((image) => {
      image.loading = 'eager';
      image.src = sources.get(image.getAttribute('src').slice(1)) ?? gray;

      return image.decode().catch(() => {});
    }));
    await document.fonts.ready;

    const root = document.documentElement;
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

    // The part of some text that the elements around it do not hide.
    function visibleBox(text) {
      let { left, top, right, bottom } = boxes.get(text);

      for (let around = text.parentElement; around !== document.body; around = around.parentElement) {
        const style = styles.get(around);

        if (clips(style) || scrolls(style)) {
          const box = boxes.get(around);
          left = Math.max(left, box.left);
          top = Math.max(top, box.top);
          right = Math.min(right, box.right);
          bottom = Math.min(bottom, box.bottom);
        }
      }

      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }

    // Text over other text.
    const checked = texts.slice(0, 1000).map((text) => [text, visibleBox(text)]);

    checked.forEach(([text, one], index) => {
      for (const [other, two] of checked.slice(index + 1)) {
        const left = Math.max(one.left, two.left);
        const top = Math.max(one.top, two.top);
        const across = Math.min(one.right, two.right) - left;
        const down = Math.min(one.bottom, two.bottom) - top;

        if (across <= 4 || down <= 4 || across * down < 0.1 * Math.min(one.width * one.height, two.width * two.height)) {
          continue;
        }

        const covered = painted.some(({ box, order, alpha, picture }) =>
          order > orders.get(text) && order < orders.get(other) && (picture || alpha > 0.99) &&
          holds(box, left + across / 2, top + down / 2));

        if (!covered) {
          add('overlap', { element: indexOf(text), other: indexOf(other) });
        }
      }
    });

    // Only the part that was asked for.
    const height = root.scrollHeight;
    const start = Math.min(from, Math.max(0, height - innerHeight));
    const end = Math.min(height, start + most);

    if (start > 0 || end < height) {
      root.style.overflow = 'hidden';
      document.body.style.height = (end - start) + 'px';
      document.body.style.overflow = 'hidden';
      document.body.scrollTop = start;
    }

    report({ width, fullWidth, height, from: start, to: end, problems });
  } catch {
    report(null);
  }
})()`;
