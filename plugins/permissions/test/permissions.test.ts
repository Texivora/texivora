import { describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { allowedActions, roleInput } from '../src/index';

const offered = ['look', 'write', 'publish'] as const;

describe('roles', () => {
  it('starts with everything or nothing, and its rules are the exceptions', () => {
    expect(
      allowedActions(
        {
          startsWith: 'everything',
          rules: [{ action: 'publish', allows: false }],
        },
        offered,
      ),
    ).toEqual(['look', 'write']);
    expect(
      allowedActions(
        {
          startsWith: 'nothing',
          rules: [
            { action: 'look', allows: true },
            // Something that was offered before, and no longer is.
            { action: 'fly', allows: true },
          ],
        },
        offered,
      ),
    ).toEqual(['look']);
  });

  it('refuses two rules for one action', () => {
    const input = roleInput(z.enum(offered));
    const rules = [
      { action: 'look', allows: true },
      { action: 'look', allows: false },
    ];

    expect(
      input.safeParse({ name: 'Client', startsWith: 'nothing', rules }).success,
    ).toBe(false);
  });
});
