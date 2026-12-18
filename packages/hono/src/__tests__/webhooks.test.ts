import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { verifyWebhook } from '../webhooks';

const signingSecret = `whsec_${btoa('clerk-hono-webhook-test-secret')}`;
const payload = JSON.stringify({ type: 'user.created', data: { id: 'user_123' }, object: 'event' });

const signedRequest = async () => {
  const id = 'msg_123';
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const keyBytes = Uint8Array.from(atob(signingSecret.replace('whsec_', '')), ch => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${payload}`));
  const signature = btoa(String.fromCharCode(...new Uint8Array(digest)));

  return new Request('http://localhost/webhooks', {
    method: 'POST',
    body: payload,
    headers: {
      'svix-id': id,
      'svix-timestamp': timestamp,
      'svix-signature': `v1,${signature}`,
    },
  });
};

const createApp = () => {
  const app = new Hono();
  app.post('/webhooks', async c => {
    try {
      const evt = await verifyWebhook(c);
      return c.json({ type: evt.type });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 400);
    }
  });
  return app;
};

describe('verifyWebhook()', () => {
  beforeEach(() => {
    vi.stubEnv('CLERK_WEBHOOK_SIGNING_SECRET', undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test('reads the signing secret from process.env', async () => {
    vi.stubEnv('CLERK_WEBHOOK_SIGNING_SECRET', signingSecret);

    const response = await createApp().request(await signedRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ type: 'user.created' });
  });

  test('reads the signing secret from Cloudflare Workers bindings', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' });

    const response = await createApp().request(await signedRequest(), undefined, {
      CLERK_WEBHOOK_SIGNING_SECRET: signingSecret,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ type: 'user.created' });
  });
});
