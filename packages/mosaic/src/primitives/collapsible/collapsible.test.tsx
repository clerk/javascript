import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { axe } from '../test-utils/axe';
import { Collapsible } from './index';

afterEach(() => cleanup());

function renderCollapsible(props: Partial<React.ComponentProps<typeof Collapsible.Root>> = {}) {
  return render(
    <Collapsible.Root
      data-testid='collapsible-root'
      {...props}
    >
      <Collapsible.Trigger data-testid='collapsible-trigger'>Toggle</Collapsible.Trigger>
      <Collapsible.Panel data-testid='collapsible-panel'>Content</Collapsible.Panel>
    </Collapsible.Root>,
  );
}

describe('Collapsible', () => {
  describe('open/close', () => {
    it('keeps focus on the trigger while Enter and Space toggle the panel', async () => {
      const user = userEvent.setup();
      renderCollapsible();
      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await user.tab();
      await user.keyboard('{Enter}');
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(trigger).toHaveAttribute('aria-controls', screen.getByRole('region', { name: 'Toggle' }).id);

      await user.keyboard(' ');
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens panel on trigger click', async () => {
      const user = userEvent.setup();
      renderCollapsible();

      await user.click(screen.getByRole('button', { name: 'Toggle' }));

      expect(screen.getByText('Content')).toBeInTheDocument();
      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-open', '');
    });

    it('closes panel on second trigger click', async () => {
      const user = userEvent.setup();
      renderCollapsible({ defaultOpen: true });

      await user.click(screen.getByRole('button', { name: 'Toggle' }));

      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      const user = userEvent.setup();
      renderCollapsible({ onOpenChange });

      await user.click(screen.getByRole('button', { name: 'Toggle' }));

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });

    it('starts closed by default', () => {
      renderCollapsible();
      expect(screen.queryByText('Content')).not.toBeInTheDocument();
      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-closed', '');
    });

    it('starts open with defaultOpen=true', () => {
      renderCollapsible({ defaultOpen: true });
      expect(screen.getByText('Content')).toBeInTheDocument();
    });
  });

  describe('controlled value', () => {
    it('respects controlled open prop', () => {
      renderCollapsible({ open: true });
      expect(screen.getByText('Content')).toBeInTheDocument();
    });

    it('does not change when controlled', async () => {
      const user = userEvent.setup();
      renderCollapsible({ open: false });

      await user.click(screen.getByRole('button', { name: 'Toggle' }));

      expect(screen.queryByText('Content')).not.toBeInTheDocument();
    });
  });

  describe('ARIA attributes', () => {
    it('trigger has aria-expanded=false when closed', () => {
      renderCollapsible();
      expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute('aria-expanded', 'false');
    });

    it('trigger has aria-expanded=true when open', () => {
      renderCollapsible({ defaultOpen: true });
      expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('trigger has aria-controls linked to panel id', () => {
      renderCollapsible({ defaultOpen: true });
      const trigger = screen.getByRole('button', { name: 'Toggle' });
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(trigger).toHaveAttribute('aria-controls', panel?.getAttribute('id'));
    });

    it('panel has aria-labelledby linked to trigger id', () => {
      renderCollapsible({ defaultOpen: true });
      const trigger = screen.getByRole('button', { name: 'Toggle' });
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(panel).toHaveAttribute('aria-labelledby', trigger.getAttribute('id'));
    });

    it('panel has role=region', () => {
      renderCollapsible({ defaultOpen: true });
      expect(screen.getByRole('region')).toBeInTheDocument();
    });

    it('keeps trigger/panel association intact when a custom id is passed to the trigger', () => {
      render(
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger id='consumer-trigger-id'>Toggle</Collapsible.Trigger>
          <Collapsible.Panel data-testid='collapsible-panel'>Content</Collapsible.Panel>
        </Collapsible.Root>,
      );
      const trigger = screen.getByRole('button', { name: 'Toggle' });
      const panel = document.querySelector('[data-testid="collapsible-panel"]');

      // The wired ids are owned by the primitive: a consumer-supplied id must
      // not silently break the aria pairing between trigger and panel.
      expect(panel).toHaveAttribute('aria-labelledby', trigger.getAttribute('id'));
      expect(trigger).toHaveAttribute('aria-controls', panel?.getAttribute('id'));
    });
  });

  describe('animation lifecycle', () => {
    it('panel is not in DOM when closed', () => {
      renderCollapsible();
      expect(document.querySelector('[data-testid="collapsible-panel"]')).not.toBeInTheDocument();
    });

    it('applies data-open on panel when open', () => {
      renderCollapsible({ defaultOpen: true });
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(panel).toHaveAttribute('data-open', '');
    });

    it('does not apply starting-style on initially open panel', () => {
      renderCollapsible({ defaultOpen: true });
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(panel).not.toHaveAttribute('data-starting-style');
    });

    it('pins --collapsible-panel-height/width while the open animation is in progress', () => {
      // Keep an animation pending so the idle reset (which clears the vars) holds off.
      const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
      (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [
        { finished: new Promise<void>(() => {}) },
      ];
      try {
        renderCollapsible({ defaultOpen: true });
        const panel = document.querySelector('[data-testid="collapsible-panel"]') as HTMLElement;
        expect(panel.getAttribute('style')).toContain('--collapsible-panel-height');
        expect(panel.getAttribute('style')).toContain('--collapsible-panel-width');
      } finally {
        if (original) {
          (Element.prototype as { getAnimations?: unknown }).getAnimations = original;
        } else {
          delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
        }
      }
    });

    it('clears the pinned dimensions once the panel settles open (flows at auto)', () => {
      // With no running animations the panel drops the measured pixel dimensions so
      // it flows naturally with its content.
      renderCollapsible({ defaultOpen: true });
      const panel = document.querySelector('[data-testid="collapsible-panel"]') as HTMLElement;
      const style = panel.getAttribute('style') ?? '';
      expect(style).not.toContain('--collapsible-panel-height');
      expect(style).not.toContain('--collapsible-panel-width');
    });
  });

  describe('disabled', () => {
    it('prevents toggle when disabled', async () => {
      const onOpenChange = vi.fn();
      const user = userEvent.setup();
      renderCollapsible({ disabled: true, onOpenChange });

      await user.click(screen.getByRole('button', { name: 'Toggle' }));

      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it('applies aria-disabled on trigger', () => {
      renderCollapsible({ disabled: true });
      expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('applies data-disabled on root and trigger', () => {
      renderCollapsible({ disabled: true });
      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-disabled', '');
      expect(document.querySelector('[data-testid="collapsible-trigger"]')).toHaveAttribute('data-disabled', '');
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = renderCollapsible();
      expect(await axe(container)).toHaveNoViolations();
    });

    it('has no violations when open', async () => {
      const { container } = renderCollapsible({ defaultOpen: true });
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  it('forwards refs to the root and trigger', () => {
    const root = createRef<HTMLDivElement>();
    const trigger = createRef<HTMLButtonElement>();
    render(
      <Collapsible.Root
        ref={root}
        data-testid='collapsible-root'
      >
        <Collapsible.Trigger ref={trigger}>Toggle</Collapsible.Trigger>
        <Collapsible.Panel>Content</Collapsible.Panel>
      </Collapsible.Root>,
    );
    expect(root.current).toBe(screen.getByTestId('collapsible-root'));
    expect(trigger.current).toBe(screen.getByRole('button', { name: 'Toggle' }));
  });
});
