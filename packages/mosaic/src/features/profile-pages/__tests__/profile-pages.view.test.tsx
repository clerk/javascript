import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';

import { Panel } from '../../../components/panel';
import { Profile } from '../../../components/profile';
import { MosaicProvider } from '../../../mosaic-provider';
import { ProfilePagesView } from '../profile-pages.view';

function Security() {
  const { onSubPageChange } = Profile.useSubPages();
  return (
    <>
      <Profile.SubPage value={null}>
        <Panel.Root>
          <Panel.Title>Security</Panel.Title>
          <button
            type='button'
            onClick={() => onSubPageChange('passkeys')}
          >
            Manage passkeys
          </button>
        </Panel.Root>
      </Profile.SubPage>
      <Profile.SubPage value='passkeys'>
        <Panel.Root>
          <Panel.Title>Passkeys</Panel.Title>
        </Panel.Root>
      </Profile.SubPage>
    </>
  );
}

function Pages() {
  const [activePage, setActivePage] = useState('security');
  return (
    <ProfilePagesView
      label='Account'
      activePage={activePage}
      onPageChange={setActivePage}
      groups={[
        {
          pages: [
            { id: 'account', label: 'Account', icon: null, content: <p>Account content</p> },
            { id: 'security', label: 'Security', icon: null, content: <Security />, subPages: true },
          ],
        },
      ]}
    />
  );
}

it('opens a sub-page from page content, and shows the page itself again after leaving it', async () => {
  render(
    <MosaicProvider>
      <Pages />
    </MosaicProvider>,
  );
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Manage passkeys' }));
  expect(await screen.findByRole('heading', { name: 'Passkeys' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Back to Security' }));
  expect(await screen.findByRole('heading', { name: 'Security' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Manage passkeys' }));
  await screen.findByRole('heading', { name: 'Passkeys' });
  await user.click(screen.getByRole('tab', { name: 'Account' }));
  await user.click(screen.getByRole('tab', { name: 'Security' }));
  expect(await screen.findByRole('heading', { name: 'Security' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Passkeys' })).not.toBeInTheDocument();
});
