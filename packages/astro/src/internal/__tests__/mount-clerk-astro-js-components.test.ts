import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetClerk = vi.fn();

vi.mock('../../stores/internal', () => ({
  $clerk: { get: () => mockGetClerk() },
}));

describe('mountAllClerkAstroJSComponents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    window.__astro_clerk_component_props = new Map();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts oauth-consent components with mountOAuthConsent', async () => {
    const mountOAuthConsent = vi.fn();
    mockGetClerk.mockReturnValue({ mountOAuthConsent });

    const el = document.createElement('div');
    el.setAttribute('data-clerk-id', 'clerk-oauth-consent-123');
    document.body.appendChild(el);

    const props = { enableOrgCreation: true };
    window.__astro_clerk_component_props.set('oauth-consent', new Map([['clerk-oauth-consent-123', props]]));

    const { mountAllClerkAstroJSComponents } = await import('../mount-clerk-astro-js-components');
    mountAllClerkAstroJSComponents();

    expect(mountOAuthConsent).toHaveBeenCalledWith(el, props);
  });
});
