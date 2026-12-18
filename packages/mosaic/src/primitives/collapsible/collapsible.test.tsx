import { cleanup, render as renderFirstFrame, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, expectAccessible, press, query, render } from '../../__tests__/testing';
import { Collapsible } from './index';

afterEach(() => cleanup());

function collapsible(props: Partial<React.ComponentProps<typeof Collapsible.Root>> = {}) {
  return (
    <Collapsible.Root
      data-testid='collapsible-root'
      {...props}
    >
      <Collapsible.Trigger data-testid='collapsible-trigger'>Toggle</Collapsible.Trigger>
      <Collapsible.Panel data-testid='collapsible-panel'>Content</Collapsible.Panel>
    </Collapsible.Root>
  );
}

function renderCollapsible(props: Partial<React.ComponentProps<typeof Collapsible.Root>> = {}) {
  return render(collapsible(props));
}

describe('Collapsible', () => {
  describe('open/close', () => {
    it('keeps focus on the trigger while Enter and Space toggle the panel', async () => {
      await renderCollapsible();
      const trigger = query.button('Toggle');
      await press.Tab();
      await press.Enter();
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(trigger).toHaveAttribute('aria-controls', query.region('Toggle').id);

      await press.Space();
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens panel on trigger click', async () => {
      await renderCollapsible();

      await click(query.button('Toggle'));

      expect(query.text('Content')).toBeInTheDocument();
      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-open', '');
    });

    it('closes panel on second trigger click', async () => {
      await renderCollapsible({ defaultOpen: true });

      await click(query.button('Toggle'));

      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      await renderCollapsible({ onOpenChange });

      await click(query.button('Toggle'));

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });

    it('starts closed by default', async () => {
      await renderCollapsible();
      expect(query.text.maybe('Content')).toBeNull();
      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-closed', '');
    });

    it('starts open with defaultOpen=true', async () => {
      await renderCollapsible({ defaultOpen: true });
      expect(query.text('Content')).toBeInTheDocument();
    });
  });

  describe('controlled value', () => {
    it('respects controlled open prop', async () => {
      await renderCollapsible({ open: true });
      expect(query.text('Content')).toBeInTheDocument();
    });

    it('does not change when controlled', async () => {
      await renderCollapsible({ open: false });

      await click(query.button('Toggle'));

      expect(query.text.maybe('Content')).toBeNull();
    });
  });

  describe('ARIA attributes', () => {
    it('trigger has aria-expanded=false when closed', async () => {
      await renderCollapsible();
      expect(query.button('Toggle')).toHaveAttribute('aria-expanded', 'false');
    });

    it('trigger has aria-expanded=true when open', async () => {
      await renderCollapsible({ defaultOpen: true });
      expect(query.button('Toggle')).toHaveAttribute('aria-expanded', 'true');
    });

    it('trigger has aria-controls linked to panel id', async () => {
      await renderCollapsible({ defaultOpen: true });
      const trigger = query.button('Toggle');
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(trigger).toHaveAttribute('aria-controls', panel?.getAttribute('id'));
    });

    it('panel has aria-labelledby linked to trigger id', async () => {
      await renderCollapsible({ defaultOpen: true });
      const trigger = query.button('Toggle');
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(panel).toHaveAttribute('aria-labelledby', trigger.getAttribute('id'));
    });

    it('panel has role=region', async () => {
      await renderCollapsible({ defaultOpen: true });
      expect(query.region()).toBeInTheDocument();
    });

    it('keeps trigger/panel association intact when a custom id is passed to the trigger', async () => {
      await render(
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger id='consumer-trigger-id'>Toggle</Collapsible.Trigger>
          <Collapsible.Panel data-testid='collapsible-panel'>Content</Collapsible.Panel>
        </Collapsible.Root>,
      );
      const trigger = query.button('Toggle');
      const panel = document.querySelector('[data-testid="collapsible-panel"]');

      // The wired ids are owned by the primitive: a consumer-supplied id must
      // not silently break the aria pairing between trigger and panel.
      expect(panel).toHaveAttribute('aria-labelledby', trigger.getAttribute('id'));
      expect(trigger).toHaveAttribute('aria-controls', panel?.getAttribute('id'));
    });
  });

  describe('animation lifecycle', () => {
    it('panel is not in DOM when closed', async () => {
      await renderCollapsible();
      expect(document.querySelector('[data-testid="collapsible-panel"]')).not.toBeInTheDocument();
    });

    it('applies data-open on panel when open', async () => {
      await renderCollapsible({ defaultOpen: true });
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(panel).toHaveAttribute('data-open', '');
    });

    it('does not apply starting-style on initially open panel', () => {
      renderFirstFrame(collapsible({ defaultOpen: true }));
      const panel = document.querySelector('[data-testid="collapsible-panel"]');
      expect(panel).not.toHaveAttribute('data-starting-style');
    });

    it('pins --collapsible-panel-height/width while the open animation is in progress', async () => {
      // Keep an animation pending so the idle reset (which clears the vars) holds off.
      const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
      (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [
        { finished: new Promise<void>(() => {}) },
      ];
      try {
        await renderCollapsible({ defaultOpen: true });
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

    it('clears the pinned dimensions once the panel settles open (flows at auto)', async () => {
      // With no running animations the panel drops the measured pixel dimensions so
      // it flows naturally with its content.
      await renderCollapsible({ defaultOpen: true });
      const panel = document.querySelector('[data-testid="collapsible-panel"]') as HTMLElement;
      const style = panel.getAttribute('style') ?? '';
      expect(style).not.toContain('--collapsible-panel-height');
      expect(style).not.toContain('--collapsible-panel-width');
    });
  });

  describe('disabled', () => {
    it('prevents toggle when disabled', async () => {
      const onOpenChange = vi.fn();
      await renderCollapsible({ disabled: true, onOpenChange });

      await click(query.button('Toggle'));

      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it('applies aria-disabled on trigger', async () => {
      await renderCollapsible({ disabled: true });
      expect(query.button('Toggle')).toHaveAttribute('aria-disabled', 'true');
    });

    it('applies data-disabled on root and trigger', async () => {
      await renderCollapsible({ disabled: true });
      expect(document.querySelector('[data-testid="collapsible-root"]')).toHaveAttribute('data-disabled', '');
      expect(document.querySelector('[data-testid="collapsible-trigger"]')).toHaveAttribute('data-disabled', '');
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = await renderCollapsible();
      await expectAccessible(container);
    });

    it('has no violations when open', async () => {
      const { container } = await renderCollapsible({ defaultOpen: true });
      await expectAccessible(container);
    });
  });

  it('forwards refs to the root and trigger', async () => {
    const root = createRef<HTMLDivElement>();
    const trigger = createRef<HTMLButtonElement>();
    await render(
      <Collapsible.Root
        ref={root}
        data-testid='collapsible-root'
      >
        <Collapsible.Trigger ref={trigger}>Toggle</Collapsible.Trigger>
        <Collapsible.Panel>Content</Collapsible.Panel>
      </Collapsible.Root>,
    );
    expect(root.current).toBe(screen.getByTestId('collapsible-root'));
    expect(trigger.current).toBe(query.button('Toggle'));
  });
});
