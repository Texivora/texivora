import '@tanstack/react-start/server-only';

export function createLocalMailer(baseUrl: string) {
  return async function sendEmail(to: string, subject: string, text: string) {
    const response = await fetch(new URL('/api/v1/send', baseUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ From: { Email: 'studio@example.test', Name: 'Studio' }, To: [{ Email: to }], Subject: subject, Text: text }),
    });

    if (!response.ok) {
      throw new Error('Email delivery failed. Please try again.');
    }
  };
}
