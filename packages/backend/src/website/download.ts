import { isPublicName, isWebAddress, type Send } from './address';

const maximumRedirects = 5;
const maximumPage = 2_000_000;
const maximumStylesheet = 1_000_000;
const maximumStyles = 3_000_000;
const maximumStylesheets = 12;
/** For the page and all its stylesheets together. */
const timeLimit = 15_000;

type Kind = keyof typeof kinds;

/** The content each request may bring back, and how much of it is read. */
const kinds = {
  page: { accept: 'text/html', size: maximumPage },
  stylesheet: { accept: 'text/css', size: maximumStylesheet },
};

/**
 * The start of a response as text, without loading more than `size` bytes, or
 * than what is left of the bytes it shares with other responses.
 */
async function readText(
  response: Response,
  size: number,
  shared: { left: number },
) {
  const charset = /charset=["']?([\w-]+)/i.exec(
    response.headers.get('content-type') ?? '',
  )?.[1];
  let decoder = new TextDecoder();

  try {
    decoder = new TextDecoder(charset);
  } catch {
    // An unknown name; design values read the same as UTF-8.
  }

  const reader = response.body?.getReader();
  let text = '';
  let left = size;

  while (reader && left > 0 && shared.left > 0) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    const bytes = value.subarray(0, Math.min(left, shared.left));
    text += decoder.decode(bytes, { stream: true });
    left -= bytes.byteLength;
    shared.left -= bytes.byteLength;
  }

  await reader?.cancel();

  return text;
}

/**
 * Downloads a page and its stylesheets from the public internet, as text.
 * Every address is checked, including those a site redirects to.
 */
export function createDownloader(send: Send) {
  const signal = AbortSignal.timeout(timeLimit);
  const names = new Map<string, Promise<boolean>>();
  const allowed = {
    page: { left: maximumPage },
    stylesheet: { left: maximumStyles },
  };
  let stylesheetsLeft = maximumStylesheets;

  function isPublic(address: URL) {
    const known =
      names.get(address.hostname) ??
      isPublicName(address.hostname, send, signal);
    names.set(address.hostname, known);

    return known;
  }

  async function download(from: string, kind: Kind) {
    const { accept, size } = kinds[kind];
    let address = new URL(from);

    for (let step = 0; step <= maximumRedirects; step += 1) {
      if (!isWebAddress(address) || !(await isPublic(address))) {
        throw new Error('This address is not on the public internet.');
      }

      const response = await send(address.href, {
        redirect: 'manual',
        signal,
        headers: {
          accept,
          'user-agent': 'Mozilla/5.0 (compatible; TexivoraThemeImport/1.0)',
        },
      });
      const next = response.headers.get('location');

      if (response.status >= 300 && response.status < 400 && next) {
        await response.body?.cancel();
        address = new URL(next, address);
        continue;
      }

      if (
        !response.ok ||
        !response.headers.get('content-type')?.toLowerCase().includes(accept)
      ) {
        await response.body?.cancel();

        throw new Error('This address has something else.');
      }

      return { address, text: await readText(response, size, allowed[kind]) };
    }

    throw new Error('This address redirects too often.');
  }

  /** A stylesheet, or nothing when it cannot be read or is one too many. */
  async function stylesheet(from: string) {
    if (stylesheetsLeft === 0 || allowed.stylesheet.left === 0) {
      return undefined;
    }

    stylesheetsLeft -= 1;

    try {
      const { address, text } = await download(from, 'stylesheet');

      return { address, css: text };
    } catch {
      // The rest of the site can still say enough.
      return undefined;
    }
  }

  return { page: (from: string) => download(from, 'page'), stylesheet };
}
