import '@tanstack/react-start/server-only';
import type { parseEnvironment } from './environment';

export function createMailer(config: ReturnType<typeof parseEnvironment>) {
  if (config.EMAIL_DELIVERY === 'mailpit' && config.MAILPIT_URL) {
    return createLocalMailer(config.MAILPIT_URL);
  }

  if (
    config.EMAIL_DELIVERY === 'cloudflare' &&
    config.EMAIL &&
    config.EMAIL_FROM
  ) {
    const binding = config.EMAIL;
    const from = config.EMAIL_FROM;

    return async function sendEmail(to: string, subject: string, text: string) {
      try {
        await binding.send({
          from: { email: from, name: 'Texivora' },
          to,
          subject,
          text,
        });
      } catch {
        throw new Error('Email delivery failed. Please try again.');
      }
    };
  }

  return async function sendEmail(
    _to: string,
    _subject: string,
    _text: string,
  ) {
    throw new Error('Email delivery is not configured.');
  };
}

export function createLocalMailer(baseUrl: string) {
  return async function sendEmail(to: string, subject: string, text: string) {
    const response = await fetch(new URL('/api/v1/send', baseUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        From: { Email: 'studio@example.test', Name: 'Texivora' },
        To: [{ Email: to }],
        Subject: subject,
        Text: text,
      }),
    });

    if (!response.ok) {
      throw new Error('Email delivery failed. Please try again.');
    }
  };
}
