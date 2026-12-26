import { getResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { clerkHandlers, setClerkState } from './request-handlers';

describe('client GET handlers', () => {
  beforeEach(() => {
    setClerkState({});
  });

  it('serves client state with query parameters', async () => {
    const response = await getResponse(clerkHandlers, new Request('https://example.com/v1/client?test=1'));

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ response: { object: 'client' } });
  });

  it.each(['sessions/missing', 'sessions/missing/tasks'])('returns a missing session for %s', async path => {
    const response = await getResponse(clerkHandlers, new Request(`https://example.com/v1/client/${path}`));

    expect(response?.status).toBe(404);
    expect(await response?.json()).toEqual({ error: 'Session not found' });
  });

  it.each(['sign_ups', 'sign_ups/missing', 'sign_ins'])('serves the current attempt for %s', async path => {
    const response = await getResponse(clerkHandlers, new Request(`https://example.com/v1/client/${path}`));

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ client: { object: 'client' }, response: null });
  });
});
