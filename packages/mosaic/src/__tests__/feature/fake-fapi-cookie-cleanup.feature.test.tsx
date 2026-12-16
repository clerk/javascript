import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { serveFapi } from './fake-fapi';
import { fapiClient, fapiSession, fapiUser } from './fapi';
import { renderWithClerk } from './render';

describe('fake FAPI cookie cleanup in a disposable browser page', () => {
  it('clears authentication cookies when the test iframe leaves the page', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    await renderWithClerk(<div />, { loadOptions: { standardBrowser: true } });
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(document.cookie).toContain('__session='));

    window.dispatchEvent(new PageTransitionEvent('pagehide'));

    expect(document.cookie).toBe('');
  });
});
