/** Reads a response that holds one JSON value on each line, as they arrive. */
export async function* readJsonLines<Value>(response: Response) {
  if (!response.ok || !response.body) {
    throw new Error(`The stream did not open: ${response.status}`);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) {
        return;
      }

      const lines = `${text}${value}`.split('\n');
      text = lines.pop() ?? '';

      for (const line of lines) {
        yield JSON.parse(line) as Value;
      }
    }
  } finally {
    // Leaving early also ends the request.
    await reader.cancel().catch(() => undefined);
  }
}
