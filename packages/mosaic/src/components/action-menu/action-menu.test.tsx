import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { advance, click, press, query, render, waitFor } from '../../__tests__/testing';
import { Pen } from '../../icons/glyphs/pen';
import { MosaicProvider } from '../../mosaic-provider';
import { ActionMenu } from './action-menu';

async function renderMenu(actions: Parameters<typeof ActionMenu>[0]['actions']) {
  return render(
    <MosaicProvider>
      <ActionMenu
        label='Manage passkey'
        actions={actions}
      />
    </MosaicProvider>,
  );
}

function AsyncMenu({ onRemove = () => undefined }: { onRemove?: () => void }) {
  const [status, setStatus] = useState<'idle' | 'pending'>('idle');
  return (
    <MosaicProvider>
      <ActionMenu
        label='Manage passkey'
        actions={[
          { label: 'Regenerate', status, onClick: () => setStatus('pending') },
          { label: 'Remove', onClick: onRemove },
        ]}
      />
      <button
        type='button'
        onClick={() => setStatus('idle')}
      >
        Finish request
      </button>
    </MosaicProvider>
  );
}

describe('Mosaic ActionMenu', () => {
  it('renders nothing when there are no actions', async () => {
    await renderMenu([]);

    expect(query.button.maybe()).toBeNull();
  });

  it('names its trigger and runs the action picked from it', async () => {
    const onClick = vi.fn();
    await renderMenu([
      { label: 'Rename', icon: Pen, onClick },
      { label: 'Remove', color: 'negative', onClick: vi.fn() },
    ]);

    await click(query.button('Manage passkey'));
    await click(await query.menuitem.wait('Rename'));

    expect(onClick).toHaveBeenCalledOnce();
  });
  it('closes after an action that does not report pending', async () => {
    const onClick = vi.fn();
    await renderMenu([{ label: 'Make default', onClick }]);

    await click(query.button('Manage passkey'));
    await click(await query.menuitem.wait('Make default'));

    expect(onClick).toHaveBeenCalledOnce();
    await waitFor(() => expect(query.menu.maybe()).toBeNull());
  });

  it('keeps an opted-in action open while pending and closes immediately when it settles', async () => {
    const onRemove = vi.fn();
    await render(<AsyncMenu onRemove={onRemove} />);
    await click(query.button('Manage passkey'));
    await click(await query.menuitem.wait('Regenerate'));
    const menu = query.menu();
    expect(query.within(menu).menuitem('Regenerate')).toHaveAttribute('aria-busy', 'true');
    expect(query.within(menu).menuitem('Remove')).toHaveAttribute('aria-disabled', 'true');
    await click(query.within(menu).menuitem('Remove'));
    expect(onRemove).not.toHaveBeenCalled();
    await press.Escape();
    expect(query.menu()).toBeInTheDocument();
    await click(document.body);
    expect(query.menu()).toBeInTheDocument();
    await click(query.button('Finish request'));
    await waitFor(() => expect(query.menu.maybe()).toBeNull());
  });

  it('reserves a trailing media column immediately and delays its named spinner', async () => {
    await render(<AsyncMenu />);
    await click(query.button('Manage passkey'));
    const item = await query.menuitem.wait('Regenerate');
    expect(item.lastElementChild).toHaveClass('cl-menu-item-media');
    expect(item.lastElementChild).toBeEmptyDOMElement();
    expect(query.menuitem('Remove').querySelector('.cl-menu-item-media')).toBeNull();
    vi.useFakeTimers();
    try {
      await click(item);
      expect(query.progressbar.maybe('Regenerate')).toBeNull();
      await advance(149);
      expect(query.progressbar.maybe('Regenerate')).toBeNull();
      await advance(1);
      expect(query.progressbar('Regenerate')).toBeInTheDocument();
      await click(query.button('Finish request'));
      expect(query.menu.maybe()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes an opted-in action that hands off before becoming pending', async () => {
    await renderMenu([{ label: 'Open dialog', status: 'idle', onClick: () => undefined }]);
    await click(query.button('Manage passkey'));
    await click(await query.menuitem.wait('Open dialog'));
    await waitFor(() => expect(query.menu.maybe()).toBeNull());
  });

  it('keeps a disabled trigger focusable without allowing pointer or keyboard activation', async () => {
    const onClick = vi.fn();
    await render(
      <MosaicProvider>
        <ActionMenu
          label='Manage wallet'
          actions={[{ label: 'Remove', onClick }]}
          disabled
          focusableWhenDisabled
        />
      </MosaicProvider>,
    );
    const trigger = query.button('Manage wallet');
    await press.Tab();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    await click(trigger);
    expect(query.menu.maybe()).toBeNull();
    await press.Enter();
    await press.Space();
    await press.ArrowDown();
    expect(query.menu.maybe()).toBeNull();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('disables both the trigger and existing menu items while busy', async () => {
    const onClick = vi.fn();
    const actions = [{ label: 'Remove', onClick }];
    const view = await render(
      <MosaicProvider>
        <ActionMenu
          label='Manage wallet'
          actions={actions}
        />
      </MosaicProvider>,
    );
    await click(query.button('Manage wallet'));
    expect(await query.menuitem.wait('Remove')).toBeInTheDocument();

    await view.rerender(
      <MosaicProvider>
        <ActionMenu
          label='Manage wallet'
          actions={actions}
          disabled
        />
      </MosaicProvider>,
    );

    expect(query.button('Manage wallet')).toBeDisabled();
    const remove = query.menuitem('Remove');
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    await click(remove);
    expect(onClick).not.toHaveBeenCalled();
  });
});
