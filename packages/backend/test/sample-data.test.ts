import { type CollectionFields } from '@texivora/kernel';
import { describe, expect, it, vi } from 'vite-plus/test';
import { generateSampleValues } from '../src/services/sample-data';
import {
  SampleRateLimit,
  sampleRateLimit,
} from '../src/services/sample-rate-limit';
import { sampleReply as reply } from './sample-reply';

const textId = crypto.randomUUID();
const choiceId = crypto.randomUUID();
const imageId = crypto.randomUUID();
const referenceId = crypto.randomUUID();
const fields: CollectionFields = [
  { id: textId, name: 'Product', type: 'text', required: false },
  {
    id: choiceId,
    name: 'Category',
    type: 'choice',
    options: ['Tent', 'Bag'],
    required: false,
  },
  { id: imageId, name: 'Photo', type: 'image', required: false },
  {
    id: referenceId,
    name: 'Supplier',
    type: 'reference',
    collectionId: crypto.randomUUID(),
    required: false,
  },
];

describe('OpenRouter development samples', () => {
  it('honors the provider reset even with a malformed Retry-After value', () => {
    const now = Date.UTC(2026, 11, 18);
    const limit = sampleRateLimit(
      new Headers({
        'Retry-After': 'invalid',
        'X-RateLimit-Reset': String(now + 120000),
        'X-RateLimit-Limit': '5',
      }),
      now,
    );
    expect(limit.retryAfterMs).toBe(120000);
    expect(limit.requestsPerMinute).toBe(5);
  });

  it('retains only safe retry timing from a rate-limited response', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('private provider details', {
        status: 429,
        headers: { 'Retry-After': '42' },
      }),
    );
    await expect(
      generateSampleValues({
        apiKey: 'test-key',
        fields,
        count: 1,
        name: 'Products',
        request,
      }),
    ).rejects.toMatchObject({ retryAfterMs: 42000 });
    await expect(
      generateSampleValues({
        apiKey: 'test-key',
        fields,
        count: 1,
        name: 'Products',
        request,
      }),
    ).rejects.toBeInstanceOf(SampleRateLimit);
  });

  it('preserves provider rate limits returned as an SSE error after HTTP 200', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          'data: {"error":{"code":429},"choices":[{"finish_reason":"error"}]}\n\n',
          { headers: { 'content-type': 'text/event-stream' } },
        ),
      );
    await expect(
      generateSampleValues({
        apiKey: 'test-key',
        fields,
        count: 1,
        name: 'Products',
        request,
      }),
    ).rejects.toBeInstanceOf(SampleRateLimit);
  });

  it('uses only free models, sends schema metadata only and validates every field', async () => {
    const rows = [{ [textId]: 'Alpine shelter', [choiceId]: 'Tent' }];
    const request = vi.fn<typeof fetch>().mockResolvedValue(reply(rows));
    const values = await generateSampleValues({
      apiKey: 'private-test-key',
      fields,
      count: 1,
      name: 'Products',
      prompt: 'Camping gear',
      request,
    });
    const [address, init] = request.mock.calls[0]!;
    const sent = new Request(address, init);
    const body = await sent.json();

    expect(values).toEqual(rows);
    expect(sent.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(body).toMatchObject({
      model: 'google/gemma-4-31b-it:free',
      models: [
        'nvidia/nemotron-3.5-super-vl:free',
        'google/gemma-4-26b-a4b-it:free',
      ],
      response_format: { type: 'json_object' },
    });
    expect(JSON.stringify(body)).toContain('Camping gear');
    expect(JSON.stringify(body)).not.toContain(imageId);
    expect(JSON.stringify(body)).not.toContain(referenceId);
    expect(JSON.stringify(body)).not.toContain('private-test-key');
    expect(sent.signal).toBeInstanceOf(AbortSignal);
  });

  it('rejects wrong counts, types, choices and invented asset references', async () => {
    for (const rows of [
      [],
      [{ [textId]: 5, [choiceId]: 'Tent' }],
      [{ [textId]: 'Pack', [choiceId]: 'Unknown' }],
      [{ [textId]: 'Pack', [choiceId]: 'Bag', [imageId]: crypto.randomUUID() }],
    ]) {
      await expect(
        generateSampleValues({
          apiKey: 'key',
          fields,
          count: 1,
          name: 'Products',
          request: vi.fn<typeof fetch>().mockResolvedValue(reply(rows)),
        }),
      ).rejects.toThrow();
    }
  });

  it('rejects provider failures, malformed and oversized responses', async () => {
    for (const response of [
      new Response('rate limited', { status: 429 }),
      Response.json({ choices: [] }),
      reply('not rows'),
      new Response('x'.repeat(524289)),
    ]) {
      await expect(
        generateSampleValues({
          apiKey: 'key',
          fields,
          count: 1,
          name: 'Products',
          request: vi.fn<typeof fetch>().mockResolvedValue(response),
        }),
      ).rejects.toThrow();
    }
  });
});
