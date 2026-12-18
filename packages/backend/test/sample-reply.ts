/** OpenRouter's streamed wire format, also used by non-streaming TanStack AI calls. */
export function sampleReply(items: unknown) {
  const base = {
    id: 'sample-test',
    object: 'chat.completion.chunk',
    created: 1,
    model: 'google/gemma-4-31b-it:free',
    system_fingerprint: null,
  };
  const content = {
    ...base,
    choices: [
      {
        index: 0,
        finish_reason: null,
        delta: { role: 'assistant', content: JSON.stringify({ items }) },
      },
    ],
  };
  const finished = {
    ...base,
    choices: [{ index: 0, finish_reason: 'stop', delta: {} }],
  };

  return new Response(
    `data: ${JSON.stringify(content)}\n\ndata: ${JSON.stringify(finished)}\n\ndata: [DONE]\n\n`,
    { headers: { 'content-type': 'text/event-stream' } },
  );
}
