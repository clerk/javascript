import * as stylex from '@stylexjs/stylex';
import { describe, expect, it } from 'vitest';

import { click, query, render, waitFor } from '../../../__tests__/testing';
import { MosaicProvider } from '../../../mosaic-provider';
import { Dialog } from '../../dialog';
import { Drawer } from '..';

function Sheet({ defaultOpen = true }: { defaultOpen?: boolean }) {
  return (
    <Drawer.Root defaultOpen={defaultOpen}>
      <Drawer.Trigger>Open</Drawer.Trigger>
      <Drawer.Popup data-testid='popup'>
        <Drawer.Title>Filters</Drawer.Title>
        <Drawer.Description>Narrow the list.</Drawer.Description>
        <Drawer.Close>Done</Drawer.Close>
      </Drawer.Popup>
    </Drawer.Root>
  );
}

const callerStyles = stylex.create({
  trigger: { marginBlockStart: 8 },
  title: { textAlign: 'center' },
});

describe('Drawer', () => {
  it('composes caller xstyle onto the passthrough parts', async () => {
    await render(
      <MosaicProvider>
        <Drawer.Root defaultOpen>
          <Drawer.Trigger xstyle={callerStyles.trigger}>Open</Drawer.Trigger>
          <Drawer.Popup>
            <Drawer.Title xstyle={callerStyles.title}>Filters</Drawer.Title>
          </Drawer.Popup>
        </Drawer.Root>
      </MosaicProvider>,
    );

    // The open sheet hides the trigger from the accessibility tree, so query it by text.
    expect(query.text('Open')).toHaveClass(stylex.props(callerStyles.trigger).className ?? '');
    expect(query.text('Filters')).toHaveClass(stylex.props(callerStyles.title).className ?? '');
  });

  it('renders a named, described sheet with a grip, over a scrim', async () => {
    await render(
      <MosaicProvider>
        <Sheet />
      </MosaicProvider>,
    );

    const sheet = query.dialog('Filters');
    expect(sheet).toHaveAccessibleDescription('Narrow the list.');
    expect(sheet).toHaveClass('cl-drawer-popup');
    expect(sheet.querySelector('[data-drawer-handle]')).toHaveClass('cl-drawer-handle');
    expect(sheet.querySelector('.cl-drawer-grip')).toBeInTheDocument();
    expect(document.querySelector('.cl-drawer-backdrop')).not.toHaveAttribute('data-nested');
    expect(document.querySelector('.cl-drawer-viewport')).toContainElement(sheet);
  });

  it('opens from its trigger and closes from inside', async () => {
    await render(
      <MosaicProvider>
        <Sheet defaultOpen={false} />
      </MosaicProvider>,
    );

    expect(query.dialog.maybe()).toBeNull();
    await click(query.button('Open'));
    expect(query.dialog('Filters')).toBeInTheDocument();

    await click(query.button('Done'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  // A sheet opened from inside a profile dialog is the same relationship as a prompt opened there,
  // and takes the same, nested scrim.
  it('takes the nested scrim inside a dialog, and the base one standalone', async () => {
    const inDialog = await render(
      <MosaicProvider>
        <Dialog.Root defaultOpen>
          <Dialog.Popup
            variant='profile'
            aria-label='Profile'
          >
            <Sheet />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );
    expect(document.querySelector('.cl-drawer-backdrop')).toHaveAttribute('data-nested');
    inDialog.unmount();

    await render(
      <MosaicProvider>
        <Sheet />
      </MosaicProvider>,
    );
    expect(document.querySelector('.cl-drawer-backdrop')).not.toHaveAttribute('data-nested');
  });
});
