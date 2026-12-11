import type { parseEnvironment } from '../config/environment';

export function createMailer(config: ReturnType<typeof parseEnvironment>) {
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
