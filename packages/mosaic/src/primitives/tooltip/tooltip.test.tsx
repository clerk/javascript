import { cleanup } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { advance, expectAccessible, focus, hover, press, query, render, waitFor } from '../../__tests__/testing';
import { Tooltip } from './index';

afterEach(() => cleanup());

async function renderTooltip(props: Partial<React.ComponentProps<typeof Tooltip.Root>> = {}) {
  return render(
    <Tooltip.Root
      delay={0}
      {...props}
    >
      <Tooltip.Trigger>Hover me</Tooltip.Trigger>
      <Tooltip.Positioner data-testid='tooltip-positioner'>
        <Tooltip.Popup data-testid='tooltip-popup'>Tooltip content</Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Root>,
  );
}

describe('Tooltip', () => {
  describe('open/close', () => {
    it('opens on hover', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      await hover(trigger);

      expect(document.querySelector('[data-testid="tooltip-popup"]')).toBeInTheDocument();
    });

    it('closes on unhover', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      await hover(trigger);

      expect(document.querySelector('[data-testid="tooltip-popup"]')).toBeInTheDocument();

      await hover(document.body);

      const triggerEl = query.button('Hover me');
      expect(triggerEl).toHaveAttribute('data-closed', '');
    });

    it('opens on focus', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      await focus(trigger);

      expect(document.querySelector('[data-testid="tooltip-popup"]')).toBeInTheDocument();
    });

    it('closes on Escape', async () => {
      await renderTooltip({ defaultOpen: true });

      await press.Escape();

      const trigger = query.button('Hover me');
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      await renderTooltip({ onOpenChange });

      const trigger = query.button('Hover me');
      await hover(trigger);

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });
  });

  describe('controlled open', () => {
    it('respects controlled open prop', async () => {
      await renderTooltip({ open: true });

      expect(document.querySelector('[data-testid="tooltip-positioner"]')).toBeInTheDocument();
    });

    it('does not open when controlled open is false', async () => {
      await renderTooltip({ open: false });

      await hover(query.button('Hover me'));

      expect(document.querySelector('[data-testid="tooltip-positioner"]')).not.toBeInTheDocument();
    });
  });

  describe('ARIA attributes', () => {
    it('trigger has tooltip role association', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      await hover(trigger);

      // aria-describedby must reference the tooltip positioner's id
      const positioner = document.querySelector('[data-testid="tooltip-positioner"]');
      expect(positioner).toBeInTheDocument();
      const positionerId = positioner!.getAttribute('id');
      expect(positionerId).toBeTruthy();
      expect(trigger.getAttribute('aria-describedby')).toBe(positionerId);
    });

    it('tooltip content has role=tooltip', async () => {
      await renderTooltip();

      await hover(query.button('Hover me'));

      expect(query.tooltip()).toBeInTheDocument();
    });

    it('focus stays on trigger when tooltip is open', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      await hover(trigger);

      expect(document.querySelector('[data-testid="tooltip-popup"]')).toBeInTheDocument();
      // Tooltip must not steal focus — active element should not be inside the tooltip
      const popup = document.querySelector('[data-testid="tooltip-popup"]');
      expect(popup).not.toContainElement(document.activeElement);
    });

    it('keeps trigger/positioner aria-describedby intact when a custom id is passed to the positioner', async () => {
      await render(
        <Tooltip.Root delay={0}>
          <Tooltip.Trigger>Hover me</Tooltip.Trigger>
          <Tooltip.Positioner
            id='consumer-custom-id'
            data-testid='tooltip-positioner'
          >
            <Tooltip.Popup data-testid='tooltip-popup'>Tooltip content</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Root>,
      );

      const trigger = query.button('Hover me');
      await hover(trigger);

      const positioner = document.querySelector('[data-testid="tooltip-positioner"]');
      expect(positioner).toBeInTheDocument();
      // The wired id is owned by floating-ui: a consumer-supplied id must not
      // silently break the aria-describedby pairing between trigger and positioner.
      const positionerId = positioner!.getAttribute('id');
      expect(positionerId).not.toBe('consumer-custom-id');
      expect(trigger.getAttribute('aria-describedby')).toBe(positionerId);
    });
  });

  describe('animation lifecycle', () => {
    it('positioner is not rendered when closed', async () => {
      await renderTooltip();
      expect(document.querySelector('[data-testid="tooltip-positioner"]')).not.toBeInTheDocument();
    });

    it('applies data-open on popup when open', async () => {
      await renderTooltip();

      await hover(query.button('Hover me'));

      const popup = document.querySelector('[data-testid="tooltip-popup"]');
      expect(popup).toHaveAttribute('data-open', '');
    });

    it('positioner has data-side', async () => {
      await renderTooltip();

      await hover(query.button('Hover me'));

      const positioner = document.querySelector('[data-testid="tooltip-positioner"]');
      expect(positioner).toHaveAttribute('data-side');
    });
  });

  describe('placement', () => {
    it('accepts custom placement', async () => {
      await renderTooltip({ defaultOpen: true, placement: 'bottom-end' });

      const positioner = document.querySelector('[data-testid="tooltip-positioner"]');
      expect(positioner).toHaveAttribute('data-side', 'bottom');
    });

    it('defaults to top placement', async () => {
      await renderTooltip({ defaultOpen: true });

      const positioner = document.querySelector('[data-testid="tooltip-positioner"]');
      expect(positioner).toHaveAttribute('data-side', 'top');
    });
  });

  describe('trigger state attributes', () => {
    it('trigger has data-open when tooltip is visible', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      await hover(trigger);

      expect(trigger).toHaveAttribute('data-open', '');
    });

    it('trigger has data-closed when tooltip is hidden', async () => {
      await renderTooltip();

      const trigger = query.button('Hover me');
      expect(trigger).toHaveAttribute('data-closed', '');
    });
  });

  describe('content rendering', () => {
    it('renders children content when open', async () => {
      await renderTooltip();

      await hover(query.button('Hover me'));

      expect(query.text('Tooltip content')).toBeInTheDocument();
    });

    it('does not render content when closed', async () => {
      await renderTooltip();
      expect(query.text.maybe('Tooltip content')).toBeNull();
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = await renderTooltip();
      await expectAccessible(container);
    });

    it('has no violations when open', async () => {
      await renderTooltip({ defaultOpen: true });
      await expectAccessible(document.body);
    });
  });

  describe('Tooltip.Group', () => {
    async function renderTooltipGroup() {
      return render(
        <Tooltip.Group delay={{ open: 0, close: 0 }}>
          <Tooltip.Root delay={0}>
            <Tooltip.Trigger>Button A</Tooltip.Trigger>
            <Tooltip.Positioner>
              <Tooltip.Popup>Tooltip A</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Root>
          <Tooltip.Root delay={0}>
            <Tooltip.Trigger>Button B</Tooltip.Trigger>
            <Tooltip.Positioner>
              <Tooltip.Popup>Tooltip B</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Root>
        </Tooltip.Group>,
      );
    }

    it('renders grouped tooltips', async () => {
      await renderTooltipGroup();

      expect(query.button('Button A')).toBeInTheDocument();
      expect(query.button('Button B')).toBeInTheDocument();
    });

    it('opens tooltip within a group on hover', async () => {
      await renderTooltipGroup();

      const triggerA = query.button('Button A');
      await hover(triggerA);

      await waitFor(() => {
        expect(query.text('Tooltip A')).toBeInTheDocument();
      });
    });

    it('switches between grouped tooltips without full delay', async () => {
      await renderTooltipGroup();

      const triggerA = query.button('Button A');
      const triggerB = query.button('Button B');

      // Open first tooltip (wait for it to appear)
      await hover(triggerA);
      await waitFor(() => {
        expect(query.text('Tooltip A')).toBeInTheDocument();
      });

      // Move to second tooltip — group instant phase should show it quickly
      await hover(triggerB);

      await waitFor(() => {
        expect(query.text('Tooltip B')).toBeInTheDocument();
      });

      // First tooltip should no longer be visible
      expect(query.text.maybe('Tooltip A')).toBeNull();
    });

    it('applies the group delay to its members and switches between them instantly', async () => {
      vi.useFakeTimers();
      await render(
        <Tooltip.Group delay={{ open: 500, close: 0 }}>
          <Tooltip.Root>
            <Tooltip.Trigger>Button A</Tooltip.Trigger>
            <Tooltip.Positioner>
              <Tooltip.Popup>Tooltip A</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Root>
          <Tooltip.Root>
            <Tooltip.Trigger>Button B</Tooltip.Trigger>
            <Tooltip.Positioner>
              <Tooltip.Popup>Tooltip B</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Root>
        </Tooltip.Group>,
      );

      try {
        await hover(query.button('Button A'));
        await advance(499);
        expect(query.text.maybe('Tooltip A')).toBeNull();
        await advance(1);
        expect(query.text('Tooltip A')).toBeInTheDocument();

        await hover(query.button('Button B'));
        await advance(1);
        expect(query.text('Tooltip B')).toBeInTheDocument();
        expect(query.text.maybe('Tooltip A')).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Arrow ref', () => {
    it('merges a consumer ref with the internal arrow ref', async () => {
      const ref = createRef<SVGSVGElement>();
      await render(
        <Tooltip.Root defaultOpen>
          <Tooltip.Trigger>Hover me</Tooltip.Trigger>
          <Tooltip.Positioner>
            <Tooltip.Popup>
              Tooltip content
              <Tooltip.Arrow ref={ref} />
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Root>,
      );

      expect(ref.current).not.toBeNull();
      expect(ref.current).toHaveAttribute('data-side');
    });
  });
});
