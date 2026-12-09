import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { axe } from '../test-utils/axe';
import { Popover } from './index';

afterEach(() => {
  cleanup();
});

function renderPopover(props: Partial<React.ComponentProps<typeof Popover.Root>> = {}) {
  return render(
    <Popover.Root {...props}>
      <Popover.Trigger>Open popover</Popover.Trigger>
      <Popover.Positioner data-testid='popover-positioner'>
        <Popover.Popup data-testid='popover-popup'>
          <Popover.Title data-testid='popover-title'>Popover Title</Popover.Title>
          <Popover.Description data-testid='popover-description'>Some description</Popover.Description>
          <p>Popover content</p>
          <Popover.Close data-testid='popover-close'>Close</Popover.Close>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Root>,
  );
}

describe('Popover', () => {
  describe('open/close', () => {
    it('opens on trigger click', async () => {
      const user = userEvent.setup();
      renderPopover();

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      await user.click(trigger);

      expect(trigger).toHaveAttribute('data-open', '');
      expect(document.querySelector('[data-testid="popover-popup"]')).toBeInTheDocument();
    });

    it('closes on trigger click when open', async () => {
      const user = userEvent.setup();
      renderPopover();

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      await user.click(trigger);
      await user.click(trigger);

      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('closes on Escape', async () => {
      const user = userEvent.setup();
      renderPopover({ defaultOpen: true });

      await user.keyboard('{Escape}');

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('closes via Close button', async () => {
      const user = userEvent.setup();
      renderPopover({ defaultOpen: true });

      const closeBtn = screen.getByRole('button', { name: 'Close' });
      await user.click(closeBtn);

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      const user = userEvent.setup();
      renderPopover({ onOpenChange });

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      await user.click(trigger);

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });

    it('closes on outside click', async () => {
      const user = userEvent.setup();
      renderPopover({ defaultOpen: true });

      expect(document.querySelector('[data-testid="popover-popup"]')).toBeInTheDocument();

      await user.click(document.body);

      expect(document.querySelector('[data-testid="popover-popup"]')).not.toBeInTheDocument();
    });
  });

  describe('controlled open', () => {
    it('respects controlled open prop', () => {
      renderPopover({ open: true });

      expect(document.querySelector('[data-testid="popover-positioner"]')).toBeInTheDocument();
    });

    it('does not open when controlled open is false', async () => {
      const user = userEvent.setup();
      renderPopover({ open: false });

      await user.click(screen.getByRole('button', { name: 'Open popover' }));

      expect(document.querySelector('[data-testid="popover-positioner"]')).not.toBeInTheDocument();
    });
  });

  describe('ARIA attributes', () => {
    it('positioner has aria-labelledby linked to title', () => {
      renderPopover({ defaultOpen: true });

      const title = document.querySelector('[data-testid="popover-title"]');
      const positioner = document.querySelector('[data-testid="popover-positioner"]');

      expect(title).toHaveAttribute('id');
      expect(positioner).toHaveAttribute('aria-labelledby', title?.getAttribute('id'));
    });

    it('positioner has aria-describedby linked to description', () => {
      renderPopover({ defaultOpen: true });

      const desc = document.querySelector('[data-testid="popover-description"]');
      const positioner = document.querySelector('[data-testid="popover-positioner"]');

      expect(desc).toHaveAttribute('id');
      expect(positioner).toHaveAttribute('aria-describedby', desc?.getAttribute('id'));
    });

    it('trigger has role=button', () => {
      renderPopover();
      expect(screen.getByRole('button', { name: 'Open popover' })).toBeInTheDocument();
    });

    it('keeps positioner aria-labelledby/aria-describedby wired to the correct elements', () => {
      renderPopover({ defaultOpen: true });

      const title = document.querySelector('[data-testid="popover-title"]');
      const desc = document.querySelector('[data-testid="popover-description"]');
      const positioner = document.querySelector('[data-testid="popover-positioner"]');

      expect(positioner).toHaveAttribute('aria-labelledby', title?.getAttribute('id'));
      expect(positioner).toHaveAttribute('aria-describedby', desc?.getAttribute('id'));
      expect(title).toHaveTextContent('Popover Title');
      expect(desc).toHaveTextContent('Some description');
    });

    it('omits aria-labelledby and aria-describedby when no Title or Description is rendered', () => {
      render(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Positioner data-testid='popover-positioner'>
            <Popover.Popup>
              <p>Popover content</p>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>,
      );

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).not.toHaveAttribute('aria-labelledby');
      expect(positioner).not.toHaveAttribute('aria-describedby');
    });

    it('sets only aria-labelledby when a Title is rendered without a Description', () => {
      render(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Positioner data-testid='popover-positioner'>
            <Popover.Popup>
              <Popover.Title data-testid='popover-title'>Popover Title</Popover.Title>
              <p>Popover content</p>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>,
      );

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      const title = document.querySelector('[data-testid="popover-title"]');
      expect(positioner).toHaveAttribute('aria-labelledby', title?.getAttribute('id'));
      expect(positioner).not.toHaveAttribute('aria-describedby');
    });
  });

  describe('animation lifecycle', () => {
    it('positioner is not rendered when closed', () => {
      renderPopover();
      expect(document.querySelector('[data-testid="popover-positioner"]')).not.toBeInTheDocument();
    });

    it('applies data-open on popup when open', async () => {
      const user = userEvent.setup();
      renderPopover();

      await user.click(screen.getByRole('button', { name: 'Open popover' }));

      const popup = document.querySelector('[data-testid="popover-popup"]');
      expect(popup).toHaveAttribute('data-open', '');
    });

    it('positioner has data-side', async () => {
      const user = userEvent.setup();
      renderPopover();

      await user.click(screen.getByRole('button', { name: 'Open popover' }));

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).toHaveAttribute('data-side');
    });
  });

  describe('content rendering', () => {
    it('renders children content when open', async () => {
      const user = userEvent.setup();
      renderPopover();

      await user.click(screen.getByRole('button', { name: 'Open popover' }));

      expect(screen.getByText('Popover content')).toBeInTheDocument();
      expect(screen.getByText('Popover Title')).toBeInTheDocument();
      expect(screen.getByText('Some description')).toBeInTheDocument();
    });
  });

  describe('placement', () => {
    it('accepts custom placement', () => {
      renderPopover({ defaultOpen: true, placement: 'top-start' });

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).toHaveAttribute('data-side', 'top');
    });

    it('defaults to bottom placement', () => {
      renderPopover({ defaultOpen: true });

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).toHaveAttribute('data-side', 'bottom');
    });

    // jsdom's zero-sized viewport leaves `shift` no room, which would hide the offset.
    async function transformWithViewport(props: Partial<React.ComponentProps<typeof Popover.Root>>) {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);

      renderPopover({ defaultOpen: true, ...props });
      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      await waitFor(() => expect(positioner).toHaveStyle({ position: 'absolute' }));
      return positioner instanceof HTMLElement ? positioner.style.transform : null;
    }

    it('nudges along the alignment axis by alignOffset', async () => {
      const transform = await transformWithViewport({ placement: 'bottom-start', alignOffset: 24 });

      expect(transform).toBe('translate(24px, 4px)');
    });

    it('keeps alignOffset off the side axis, which stays sideOffset', async () => {
      const transform = await transformWithViewport({ placement: 'bottom-start', alignOffset: 24, sideOffset: 10 });

      expect(transform).toBe('translate(24px, 10px)');
    });
  });

  describe('focus management', () => {
    it('moves focus into popover on open', async () => {
      const user = userEvent.setup();
      renderPopover();

      await user.click(screen.getByRole('button', { name: 'Open popover' }));
      await new Promise(r => requestAnimationFrame(r));

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner?.contains(document.activeElement)).toBe(true);
    });

    it('focuses the popup itself, not a control inside it, when opened with a pointer', async () => {
      const user = userEvent.setup();
      renderPopover();

      await user.click(screen.getByRole('button', { name: 'Open popover' }));
      await new Promise(r => requestAnimationFrame(r));

      expect(document.activeElement).toBe(document.querySelector('[data-testid="popover-positioner"]'));
    });

    it('focuses the first tabbable element when opened with the keyboard', async () => {
      renderPopover();

      // userEvent stamps keyboard clicks with a pointerType; browsers send `detail: 0` and none.
      fireEvent.click(screen.getByRole('button', { name: 'Open popover' }), { detail: 0 });
      await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus());
    });

    it('focuses the first tabbable element on pointer open when initialFocus is "first"', async () => {
      const user = userEvent.setup();
      renderPopover({ initialFocus: 'first' });

      await user.click(screen.getByRole('button', { name: 'Open popover' }));
      await new Promise(r => requestAnimationFrame(r));

      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    });

    it('focuses the popup on touch open when initialFocus is "first"', async () => {
      const user = userEvent.setup();
      renderPopover({ initialFocus: 'first' });

      await user.pointer({ keys: '[TouchA]', target: screen.getByRole('button', { name: 'Open popover' }) });
      await new Promise(r => requestAnimationFrame(r));

      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
      expect(document.activeElement).toBe(document.querySelector('[data-testid="popover-positioner"]'));
    });

    it('focuses the first tabbable element on a screen reader tap when initialFocus is "first"', async () => {
      renderPopover({ initialFocus: 'first' });
      const trigger = screen.getByRole('button', { name: 'Open popover' });

      fireEvent.pointerDown(trigger, { pointerType: 'touch', width: 0, height: 0, pressure: 0, detail: 0 });
      fireEvent.click(trigger);

      await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus());
    });

    it('returns focus to trigger on close via Escape', async () => {
      const user = userEvent.setup();
      renderPopover();

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      await user.click(trigger);
      await user.keyboard('{Escape}');

      expect(document.activeElement).toBe(trigger);
    });

    it('returns focus to trigger on close via Close button', async () => {
      const user = userEvent.setup();
      renderPopover();

      const trigger = screen.getByRole('button', { name: 'Open popover' });
      await user.click(trigger);

      await user.click(screen.getByRole('button', { name: 'Close' }));

      expect(document.activeElement).toBe(trigger);
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = renderPopover();
      expect(await axe(container)).toHaveNoViolations();
    });

    it('has no violations when open', async () => {
      renderPopover({ defaultOpen: true });
      expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
    });
  });

  describe('consumer ref forwarding', () => {
    it('forwards a consumer ref on Trigger (host button shape)', () => {
      const ref = createRef<HTMLButtonElement>();
      render(
        <Popover.Root>
          <Popover.Trigger ref={ref}>Open popover</Popover.Trigger>
        </Popover.Root>,
      );

      expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    });
  });

  describe('Arrow ref', () => {
    it('merges a consumer ref with the internal arrow ref', () => {
      const ref = createRef<SVGSVGElement>();
      render(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Positioner>
            <Popover.Popup>
              <Popover.Arrow ref={ref} />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>,
      );

      expect(ref.current).not.toBeNull();
      expect(ref.current).toHaveAttribute('data-side');
    });
  });

  it('forwards refs to the title, description and close button', () => {
    const refs = {
      title: createRef<HTMLHeadingElement>(),
      description: createRef<HTMLParagraphElement>(),
      close: createRef<HTMLButtonElement>(),
    };
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open popover</Popover.Trigger>
        <Popover.Positioner>
          <Popover.Popup>
            <Popover.Title ref={refs.title}>Popover Title</Popover.Title>
            <Popover.Description ref={refs.description}>Some description</Popover.Description>
            <Popover.Close ref={refs.close}>Close</Popover.Close>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Root>,
    );
    expect(refs.title.current).toBe(screen.getByText('Popover Title'));
    expect(refs.description.current).toBe(screen.getByText('Some description'));
    expect(refs.close.current).toBe(screen.getByRole('button', { name: 'Close' }));
  });
});
