import { describe, expect, it, vi } from 'vitest';

import { click, query, render, waitFor } from '../../__tests__/testing';
import { CopyButton } from './copy-button';

describe('Mosaic CopyButton', () => {
  it('writes the value to the clipboard', async () => {
    await render(<CopyButton value='acme-inc' />);

    await click(query.button('Copy'));

    await expect(navigator.clipboard.readText()).resolves.toBe('acme-inc');
  });

  it('confirms the copy in a toast and keeps the button named', async () => {
    await render(<CopyButton value='acme-inc' />);

    expect(query.dialog.maybe()).toBeNull();

    await click(query.button('Copy'));

    const toast = await query.dialog.wait('Copied');
    expect(toast.querySelector('.cl-icon')).toBeInTheDocument();
    expect(query.button('Copy')).toBeInTheDocument();
  });

  it('announces the copy from the region the button names', async () => {
    await render(
      <CopyButton
        value='acme-inc'
        label='Copy slug'
      />,
    );

    await click(query.button('Copy slug'));

    expect(await query.region.wait('Copy slug')).toBeInTheDocument();
    await waitFor(() => expect(query.status()).toHaveTextContent('Copied'));
  });

  it('takes the confirmation text from copiedLabel', async () => {
    await render(
      <CopyButton
        value='acme-inc'
        copiedLabel='Slug copied'
      />,
    );

    await click(query.button('Copy'));

    expect(await query.dialog.wait('Slug copied')).toBeInTheDocument();
  });

  it('settles back after the confirmation expires', async () => {
    await render(
      <CopyButton
        value='acme-inc'
        resetAfter={200}
      />,
    );

    await click(query.button('Copy'));
    await query.dialog.wait();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('shows one confirmation when the value is copied twice', async () => {
    await render(<CopyButton value='acme-inc' />);

    await click(query.button('Copy'));
    await query.dialog.wait();
    await click(query.button('Copy'));

    await waitFor(() => expect(query.dialog.all()).toHaveLength(1));
  });

  it('copies through onCopy when one is given', async () => {
    const onCopy = vi.fn();
    await render(
      <CopyButton
        value='acme-inc'
        onCopy={onCopy}
      />,
    );
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');

    await click(query.button('Copy'));

    expect(onCopy).toHaveBeenCalledWith('acme-inc');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('confirms nothing when the copy fails, and hands the caller the reason', async () => {
    const onCopyError = vi.fn();
    const denied = new Error('denied');
    await render(
      <CopyButton
        value='acme-inc'
        onCopy={() => Promise.reject(denied)}
        onCopyError={onCopyError}
      />,
    );

    await click(query.button('Copy'));

    await waitFor(() => expect(onCopyError).toHaveBeenCalledWith(denied));
    expect(query.dialog.maybe()).toBeNull();
  });
});
