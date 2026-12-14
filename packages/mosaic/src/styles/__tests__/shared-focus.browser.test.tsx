import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { Badge } from '../../components/badge';
import { Dialog } from '../../components/dialog';
import { Switcher } from '../../components/switcher';
import { useToastManager } from '../../components/toast/use-toast-manager';
import { UserProfileSolanaWalletView } from '../../features/user-profile/user-profile-web3-wallets-section/user-profile-solana-wallet.view';
import { MosaicProvider } from '../../mosaic-provider';

afterEach(() => {
  cleanup();
  document.documentElement.style.removeProperty('--cl-focus-outline-width');
  document.documentElement.style.removeProperty('--cl-focus-outline-style');
});

function AddToast({ anchored }: { anchored: boolean }) {
  const toast = useToastManager();
  return (
    <button
      type='button'
      onClick={event =>
        toast.add({
          label: 'Saved',
          timeout: 0,
          positionerProps: anchored ? { anchor: event.currentTarget } : undefined,
        })
      }
    >
      Save
    </button>
  );
}

it('uses the themed keyboard ring on a linked badge', async () => {
  document.documentElement.style.setProperty('--cl-focus-outline-width', '4px');
  document.documentElement.style.setProperty('--cl-focus-outline-style', 'dashed');
  render(<Badge render={<a href='#billing' />}>Billing</Badge>);
  await userEvent.keyboard('{Tab}');
  const link = screen.getByRole('link', { name: 'Billing' });
  expect(document.activeElement).toBe(link);
  expect(getComputedStyle(link).outlineWidth).toBe('4px');
  expect(getComputedStyle(link).outlineStyle).toBe('dashed');
});

it.each([false, true])('uses the themed keyboard ring on a toast (anchored: %s)', async anchored => {
  document.documentElement.style.setProperty('--cl-focus-outline-width', '4px');
  document.documentElement.style.setProperty('--cl-focus-outline-style', 'dashed');
  render(
    <MosaicProvider>
      <AddToast anchored={anchored} />
    </MosaicProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await userEvent.keyboard('{Tab}');
  const toast = screen.getByRole('dialog', { name: 'Saved' });
  expect(document.activeElement).toBe(toast);
  expect(getComputedStyle(toast).outlineWidth).toBe('4px');
  expect(getComputedStyle(toast).outlineStyle).toBe('dashed');
});

it('uses the themed keyboard ring on the Solana discovery link', async () => {
  document.documentElement.style.setProperty('--cl-focus-outline-width', '4px');
  document.documentElement.style.setProperty('--cl-focus-outline-style', 'dashed');
  render(
    <MosaicProvider>
      <Dialog.Root>
        <UserProfileSolanaWalletView
          discovery={{ status: 'ready', wallets: [] }}
          onConnect={() => {}}
        />
      </Dialog.Root>
    </MosaicProvider>,
  );
  await userEvent.keyboard('{Tab}');
  const link = screen.getByRole('link');
  expect(document.activeElement).toBe(link);
  expect(link.getAttribute('href')).toBe('https://solana.com/solana-wallets');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noreferrer');
  expect(getComputedStyle(link).outlineWidth).toBe('4px');
  expect(getComputedStyle(link).outlineStyle).toBe('dashed');
});

it.each([false, true])('uses the themed ancestor ring on a switcher avatar (badged: %s)', async badged => {
  document.documentElement.style.setProperty('--cl-focus-outline-width', '4px');
  document.documentElement.style.setProperty('--cl-focus-outline-style', 'dashed');
  render(
    <Switcher.Trigger
      aria-label='Open account menu'
      shape='circle'
      avatar={
        badged ? (
          <Switcher.BadgedAvatar
            name='Acme'
            badge={{ name: 'Alice' }}
            size='sm'
            focusRing
          />
        ) : (
          <Switcher.Avatar
            name='Alice'
            shape='circle'
            size='sm'
            focusRing
          />
        )
      }
    />,
  );
  const trigger = screen.getByRole('button', { name: 'Open account menu' });
  const descendants = Array.from(trigger.querySelectorAll('*'));
  await userEvent.click(trigger);
  expect(descendants.some(element => getComputedStyle(element).outlineStyle === 'dashed')).toBe(false);
  trigger.blur();
  await userEvent.keyboard('{Tab}');
  expect(document.activeElement).toBe(trigger);
  const rings = descendants.filter(element => getComputedStyle(element).outlineStyle === 'dashed');
  expect(rings).toHaveLength(1);
  expect(getComputedStyle(rings[0]).outlineWidth).toBe('4px');
});
