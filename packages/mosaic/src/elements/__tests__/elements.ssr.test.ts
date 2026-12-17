// @vitest-environment node
import { describe, expect, it } from 'vitest';

describe('elements on the server', () => {
  it('imports, and defining them does nothing, without a DOM', async () => {
    const { defineElements } = await import('..');

    expect(() => defineElements()).not.toThrow();
  });
});
