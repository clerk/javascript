import { act, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { render } from '@/test/utils';

import { VerifyDomainForm } from '../VerifyDomainForm';
import { createFakeDomain } from './utils';

const { createFixtures } = bindCreateFixtures('OrganizationProfile');

describe('VerifyDomainForm', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends and resends to the full address even when the local part matches the organization name', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withOrganizations();
      f.withUser({
        email_addresses: ['test@example.com'],
        organization_memberships: [{ name: 'alice', role: 'admin' }],
      });
    });
    const domain = createFakeDomain({
      id: 'dom_1',
      organizationId: fixtures.clerk.organization!.id,
      name: 'example.com',
    });
    vi.mocked(domain.prepareAffiliationVerification).mockResolvedValue(domain);
    fixtures.clerk.organization!.getDomain.mockResolvedValue(domain);
    const { findByRole, getByRole, userEvent } = render(
      <VerifyDomainForm
        domainId={domain.id}
        skipToVerified={false}
        onReset={vi.fn()}
        onSuccess={vi.fn()}
      />,
      { wrapper },
    );

    const input = await findByRole('textbox');
    const save = getByRole('button', { name: /save/i });
    expect(save).toBeDisabled();
    await userEvent.type(input, '   ');
    expect(save).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, 'alice');
    expect(save).toBeEnabled();
    await userEvent.type(input, ' ');
    expect(save).toBeEnabled();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await userEvent.click(save);
    const resend = await findByRole('button', { name: /resend/i });
    expect(domain.prepareAffiliationVerification).toHaveBeenNthCalledWith(1, {
      affiliationEmailAddress: 'alice@example.com',
    });
    act(() => {
      vi.advanceTimersByTime(30000);
    });
    fireEvent.click(resend);
    expect(domain.prepareAffiliationVerification).toHaveBeenNthCalledWith(2, {
      affiliationEmailAddress: 'alice@example.com',
    });
  });
});
