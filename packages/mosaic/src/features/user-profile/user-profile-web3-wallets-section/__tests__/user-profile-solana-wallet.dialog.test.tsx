import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { UserProfileSolanaWalletDialog } from '../user-profile-solana-wallet.dialog';

afterEach(() => {
  vi.doUnmock('@wallet-standard/core');
});

describe('Solana wallet discovery failures', () => {
  it('asks for a page refresh after a failed import and lets the user cancel', async () => {
    vi.doMock('@wallet-standard/core', () => {
      throw new Error('Failed to fetch wallet registry');
    });
    const onOpenChange = vi.fn();
    await render(
      <MosaicProvider>
        <UserProfileSolanaWalletDialog
          open
          onOpenChange={onOpenChange}
          onConnect={vi.fn()}
        />
      </MosaicProvider>,
    );
    await waitFor(() =>
      expect(query.alert()).toHaveTextContent('Wallets could not be loaded. Please refresh the page and try again.'),
    );
    expect(query.text.maybe('No Solana wallets are available.')).toBeNull();
    expect(query.button.maybe(/Retry|Try again/)).toBeNull();
    await click(query.button('Cancel'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
