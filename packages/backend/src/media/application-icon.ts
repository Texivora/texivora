import type { applications } from '@texivora/database/schema';

type IconRecord = Pick<
  typeof applications.$inferSelect,
  | 'id'
  | 'externalUrl'
  | 'iconSource'
  | 'iconKey'
  | 'faviconKey'
  | 'faviconUrl'
  | 'monogramColor'
>;

export function applicationIcon(record: IconRecord) {
  const keys = {
    upload: record.iconKey,
    // A favicon belongs to the address it came from.
    favicon:
      record.externalUrl && record.faviconUrl === record.externalUrl
        ? record.faviconKey
        : null,
    monogram: null,
  };

  function keyFor(source: string | null) {
    return source === 'upload' || source === 'favicon'
      ? keys[source]
      : keys[record.iconSource];
  }

  function urlFor(source: 'upload' | 'favicon') {
    const key = keys[source];

    return key
      ? `/api/applications/${encodeURIComponent(record.id)}/icon?source=${source}&v=${encodeURIComponent(key.split('/').at(-1) ?? '')}`
      : null;
  }

  function present() {
    const uploadUrl = urlFor('upload');
    const faviconUrl = urlFor('favicon');
    const urls = { upload: uploadUrl, favicon: faviconUrl, monogram: null };

    return {
      source: record.iconSource,
      uploadUrl,
      faviconUrl,
      url: urls[record.iconSource],
      monogramColor: record.monogramColor,
    };
  }

  return { keyFor, present };
}
