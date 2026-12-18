import { cleanup } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, expectAccessible, focus, press, query, render } from '../../__tests__/testing';
import { Popover } from './index';

afterEach(() => {
  cleanup();
});

async function renderPopover(props: Partial<React.ComponentProps<typeof Popover.Root>> = {}) {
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
      await renderPopover();

      const trigger = query.button('Open popover');
      await click(trigger);

      expect(trigger).toHaveAttribute('data-open', '');
      expect(document.querySelector('[data-testid="popover-popup"]')).toBeInTheDocument();
    });

    it('closes on trigger click when open', async () => {
      await renderPopover();

      const trigger = query.button('Open popover');
      await click(trigger);
      await click(trigger);

      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('closes on Escape', async () => {
      await renderPopover({ defaultOpen: true });

      await press.Escape();

      const trigger = query.button('Open popover');
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('closes via Close button', async () => {
      await renderPopover({ defaultOpen: true });

      const closeBtn = query.button('Close');
      await click(closeBtn);

      const trigger = query.button('Open popover');
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      await renderPopover({ onOpenChange });

      const trigger = query.button('Open popover');
      await click(trigger);

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });

    it('closes on outside click', async () => {
      await renderPopover({ defaultOpen: true });

      expect(document.querySelector('[data-testid="popover-popup"]')).toBeInTheDocument();

      await click(document.body);

      expect(document.querySelector('[data-testid="popover-popup"]')).not.toBeInTheDocument();
    });
  });

  describe('controlled open', () => {
    it('respects controlled open prop', async () => {
      await renderPopover({ open: true });

      expect(document.querySelector('[data-testid="popover-positioner"]')).toBeInTheDocument();
    });

    it('does not open when controlled open is false', async () => {
      await renderPopover({ open: false });

      await click(query.button('Open popover'));

      expect(document.querySelector('[data-testid="popover-positioner"]')).not.toBeInTheDocument();
    });
  });

  describe('ARIA attributes', () => {
    it('positioner has aria-labelledby linked to title', async () => {
      await renderPopover({ defaultOpen: true });

      const title = document.querySelector('[data-testid="popover-title"]');
      const positioner = document.querySelector('[data-testid="popover-positioner"]');

      expect(title).toHaveAttribute('id');
      expect(positioner).toHaveAttribute('aria-labelledby', title?.getAttribute('id'));
    });

    it('positioner has aria-describedby linked to description', async () => {
      await renderPopover({ defaultOpen: true });

      const desc = document.querySelector('[data-testid="popover-description"]');
      const positioner = document.querySelector('[data-testid="popover-positioner"]');

      expect(desc).toHaveAttribute('id');
      expect(positioner).toHaveAttribute('aria-describedby', desc?.getAttribute('id'));
    });

    it('trigger has role=button', async () => {
      await renderPopover();
      expect(query.button('Open popover')).toBeInTheDocument();
    });

    it('keeps positioner aria-labelledby/aria-describedby wired to the correct elements', async () => {
      await renderPopover({ defaultOpen: true });

      const title = document.querySelector('[data-testid="popover-title"]');
      const desc = document.querySelector('[data-testid="popover-description"]');
      const positioner = document.querySelector('[data-testid="popover-positioner"]');

      expect(positioner).toHaveAttribute('aria-labelledby', title?.getAttribute('id'));
      expect(positioner).toHaveAttribute('aria-describedby', desc?.getAttribute('id'));
      expect(title).toHaveTextContent('Popover Title');
      expect(desc).toHaveTextContent('Some description');
    });

    it('omits aria-labelledby and aria-describedby when no Title or Description is rendered', async () => {
      await render(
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

    it('sets only aria-labelledby when a Title is rendered without a Description', async () => {
      await render(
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
    it('positioner is not rendered when closed', async () => {
      await renderPopover();
      expect(document.querySelector('[data-testid="popover-positioner"]')).not.toBeInTheDocument();
    });

    it('applies data-open on popup when open', async () => {
      await renderPopover();

      await click(query.button('Open popover'));

      const popup = document.querySelector('[data-testid="popover-popup"]');
      expect(popup).toHaveAttribute('data-open', '');
    });

    it('positioner has data-side', async () => {
      await renderPopover();

      await click(query.button('Open popover'));

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).toHaveAttribute('data-side');
    });
  });

  describe('content rendering', () => {
    it('renders children content when open', async () => {
      await renderPopover();

      await click(query.button('Open popover'));

      expect(query.text('Popover content')).toBeInTheDocument();
      expect(query.text('Popover Title')).toBeInTheDocument();
      expect(query.text('Some description')).toBeInTheDocument();
    });
  });

  describe('placement', () => {
    it('accepts custom placement', async () => {
      await renderPopover({ defaultOpen: true, placement: 'top-start' });

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).toHaveAttribute('data-side', 'top');
    });

    it('defaults to bottom placement', async () => {
      await renderPopover({ defaultOpen: true });

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner).toHaveAttribute('data-side', 'bottom');
    });

    // jsdom's zero-sized viewport leaves `shift` no room, which would hide the offset.
    async function transformWithViewport(props: Partial<React.ComponentProps<typeof Popover.Root>>) {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);

      await renderPopover({ defaultOpen: true, ...props });
      const positioner = document.querySelector('[data-testid="popover-positioner"]');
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
      await renderPopover();

      await click(query.button('Open popover'));

      const positioner = document.querySelector('[data-testid="popover-positioner"]');
      expect(positioner?.contains(document.activeElement)).toBe(true);
    });

    it('focuses the popup itself, not a control inside it, when opened with a pointer', async () => {
      await renderPopover();

      await click(query.button('Open popover'));

      expect(document.querySelector('[data-testid="popover-positioner"]')).toHaveFocus();
    });

    it('focuses the first tabbable element when opened with the keyboard', async () => {
      await renderPopover();

      await focus(query.button('Open popover'));
      await press.Enter();

      expect(query.button('Close')).toHaveFocus();
    });

    it('focuses the first tabbable element on pointer open when initialFocus is "first"', async () => {
      await renderPopover({ initialFocus: 'first' });

      await click(query.button('Open popover'));

      expect(query.button('Close')).toHaveFocus();
    });

    it('returns focus to trigger on close via Escape', async () => {
      await renderPopover();

      const trigger = query.button('Open popover');
      await click(trigger);
      await press.Escape();

      expect(trigger).toHaveFocus();
    });

    it('returns focus to trigger on close via Close button', async () => {
      await renderPopover();

      const trigger = query.button('Open popover');
      await click(trigger);

      await click(query.button('Close'));

      expect(trigger).toHaveFocus();
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = await renderPopover();
      await expectAccessible(container);
    });

    it('has no violations when open', async () => {
      await renderPopover({ defaultOpen: true });
      await expectAccessible(document.body);
    });
  });

  describe('consumer ref forwarding', () => {
    it('forwards a consumer ref on Trigger (host button shape)', async () => {
      const ref = createRef<HTMLButtonElement>();
      await render(
        <Popover.Root>
          <Popover.Trigger ref={ref}>Open popover</Popover.Trigger>
        </Popover.Root>,
      );

      expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    });
  });

  describe('Arrow ref', () => {
    it('merges a consumer ref with the internal arrow ref', async () => {
      const ref = createRef<SVGSVGElement>();
      await render(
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

  it('forwards refs to the title, description and close button', async () => {
    const refs = {
      title: createRef<HTMLHeadingElement>(),
      description: createRef<HTMLParagraphElement>(),
      close: createRef<HTMLButtonElement>(),
    };
    await render(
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
    expect(refs.title.current).toBe(query.text('Popover Title'));
    expect(refs.description.current).toBe(query.text('Some description'));
    expect(refs.close.current).toBe(query.button('Close'));
  });
});
