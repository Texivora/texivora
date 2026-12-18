/** Safe scheduling metadata only; never retain the provider response. */
export class SampleRateLimit extends Error {
  constructor(
    readonly retryAfterMs: number,
    readonly requestsPerMinute?: number,
  ) {
    super('Sample provider rate limited the request.');
  }
}

export function sampleRateLimit(headers: Headers, now = Date.now()) {
  const retry = headers.get('retry-after');
  const seconds = Number(retry);
  const wait =
    retry && Number.isFinite(seconds)
      ? seconds * 1000
      : retry
        ? Date.parse(retry) - now
        : 60000;
  const reset = Number(headers.get('x-ratelimit-reset'));
  const rpm = Number(headers.get('x-ratelimit-limit'));

  return new SampleRateLimit(
    Math.max(
      1000,
      Number.isFinite(wait) ? wait : 60000,
      Number.isFinite(reset) ? reset - now : 0,
    ),
    Number.isInteger(rpm) && rpm > 0 ? rpm : undefined,
  );
}
