import { cleanup, render as renderFirstFrame, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, dispatch, expectAccessible, focus, press, query, render, type } from '../../__tests__/testing';
import { Accordion } from './index';

afterEach(() => cleanup());

function accordion(props: Partial<React.ComponentProps<typeof Accordion.Root>> = {}) {
  return (
    <Accordion.Root {...props}>
      <Accordion.Item
        value='item1'
        data-testid='accordion-item'
      >
        <Accordion.Header data-testid='accordion-header'>
          <Accordion.Trigger data-testid='accordion-trigger'>Section 1</Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Panel data-testid='accordion-panel'>Content 1</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item
        value='item2'
        data-testid='accordion-item'
      >
        <Accordion.Header data-testid='accordion-header'>
          <Accordion.Trigger data-testid='accordion-trigger'>Section 2</Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Panel data-testid='accordion-panel'>Content 2</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item
        value='item3'
        data-testid='accordion-item'
      >
        <Accordion.Header data-testid='accordion-header'>
          <Accordion.Trigger data-testid='accordion-trigger'>Section 3</Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Panel data-testid='accordion-panel'>Content 3</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  );
}

function renderAccordion(props: Partial<React.ComponentProps<typeof Accordion.Root>> = {}) {
  return render(accordion(props));
}

describe('Accordion', () => {
  describe('expand/collapse', () => {
    it('opens an item on trigger click', async () => {
      await renderAccordion();

      await click(query.button('Section 1'));

      const item = document.querySelectorAll('[data-testid="accordion-item"]')[0];
      expect(item).toHaveAttribute('data-open', '');
      expect(query.text('Content 1')).toBeInTheDocument();
    });

    it('closes an open item on trigger click', async () => {
      await renderAccordion({ defaultValue: ['item1'] });

      await click(query.button('Section 1'));

      const item = document.querySelectorAll('[data-testid="accordion-item"]')[0];
      expect(item).toHaveAttribute('data-closed', '');
    });

    it('calls onValueChange when toggled', async () => {
      const onValueChange = vi.fn();
      await renderAccordion({ onValueChange });

      await click(query.button('Section 1'));

      expect(onValueChange).toHaveBeenCalledWith(['item1']);
    });

    it('allows multiple items open in multiple mode', async () => {
      await renderAccordion({ type: 'multiple' });

      await click(query.button('Section 1'));
      await click(query.button('Section 2'));

      expect(query.text('Content 1')).toBeInTheDocument();
      expect(query.text('Content 2')).toBeInTheDocument();
    });

    it('allows only one item open in single mode', async () => {
      await renderAccordion({ type: 'single' });

      await click(query.button('Section 1'));
      await click(query.button('Section 2'));

      expect(query.text.maybe('Content 1')).toBeNull();
      expect(query.text('Content 2')).toBeInTheDocument();
    });
  });

  describe('controlled value', () => {
    it('respects controlled value prop', async () => {
      await renderAccordion({ value: ['item2'] });

      expect(query.text('Content 2')).toBeInTheDocument();
      expect(query.text.maybe('Content 1')).toBeNull();
    });

    it('does not change when controlled', async () => {
      await renderAccordion({ value: [] });

      await click(query.button('Section 1'));

      expect(query.text.maybe('Content 1')).toBeNull();
    });
  });

  describe('ARIA attributes', () => {
    it('trigger has aria-expanded=false when closed', async () => {
      await renderAccordion();
      const trigger = query.button('Section 1');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it('trigger has aria-expanded=true when open', async () => {
      await renderAccordion({ defaultValue: ['item1'] });
      const trigger = query.button('Section 1');
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });

    it('trigger has aria-controls linked to panel id', async () => {
      await renderAccordion({ defaultValue: ['item1'] });
      const trigger = query.button('Section 1');
      const panel = document.querySelector('[data-testid="accordion-panel"]');

      expect(trigger).toHaveAttribute('aria-controls', panel?.getAttribute('id'));
    });

    it('panel has aria-labelledby linked to trigger id', async () => {
      await renderAccordion({ defaultValue: ['item1'] });
      const trigger = query.button('Section 1');
      const panel = document.querySelector('[data-testid="accordion-panel"]');

      expect(panel).toHaveAttribute('aria-labelledby', trigger.getAttribute('id'));
    });

    it('keeps trigger/panel association intact when a custom id is passed to the trigger', async () => {
      await render(
        <Accordion.Root defaultValue={['item1']}>
          <Accordion.Item value='item1'>
            <Accordion.Header>
              <Accordion.Trigger
                id='consumer-trigger-id'
                data-testid='accordion-trigger'
              >
                Section 1
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel data-testid='accordion-panel'>Content 1</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const trigger = query.button('Section 1');
      const panel = document.querySelector('[data-testid="accordion-panel"]');

      // The wired ids are owned by the primitive: a consumer-supplied id must
      // not silently break the aria pairing between trigger and panel.
      expect(panel).toHaveAttribute('aria-labelledby', trigger.getAttribute('id'));
      expect(trigger).toHaveAttribute('aria-controls', panel?.getAttribute('id'));
    });

    it('panel has role=region', async () => {
      await renderAccordion({ defaultValue: ['item1'] });
      expect(query.region()).toBeInTheDocument();
    });
  });

  describe('animation lifecycle', () => {
    it('panel is not in DOM when closed', async () => {
      await renderAccordion();
      expect(document.querySelector('[data-testid="accordion-panel"]')).not.toBeInTheDocument();
    });

    it('applies data-open on panel when open', async () => {
      await renderAccordion({ defaultValue: ['item1'] });
      const panel = document.querySelector('[data-testid="accordion-panel"]');
      expect(panel).toHaveAttribute('data-open', '');
    });

    it('does not apply starting-style on initially open panels', () => {
      renderFirstFrame(accordion({ defaultValue: ['item1'] }));
      const panel = document.querySelector('[data-testid="accordion-panel"]');
      expect(panel).not.toHaveAttribute('data-starting-style');
    });

    it('pins --cl-accordion-panel-height while the open animation is in progress', async () => {
      // Keep an animation pending so the idle reset (which clears the var) holds off.
      const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
      (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [
        { finished: new Promise<void>(() => {}) },
      ];
      try {
        await renderAccordion({ defaultValue: ['item1'] });
        const panel = document.querySelector('[data-testid="accordion-panel"]') as HTMLElement;
        expect(panel.getAttribute('style')).toContain('--cl-accordion-panel-height');
        expect(panel.getAttribute('style')).not.toContain('panel-width');
      } finally {
        if (original) {
          (Element.prototype as { getAnimations?: unknown }).getAnimations = original;
        } else {
          delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
        }
      }
    });

    it('clears the pinned height once the panel settles open (flows at auto)', async () => {
      // With no running animations the panel drops the measured pixel height so it
      // flows naturally with its content.
      await renderAccordion({ defaultValue: ['item1'] });
      const panel = document.querySelector('[data-testid="accordion-panel"]') as HTMLElement;
      expect(panel.getAttribute('style') ?? '').not.toContain('--cl-accordion-panel-height');
    });
  });

  describe('disabled', () => {
    it('disables all items when disabled on root', async () => {
      await renderAccordion({ disabled: true });
      const triggers = query.button.all();
      triggers.forEach(trigger => {
        expect(trigger).toHaveAttribute('aria-disabled', 'true');
      });
    });

    it('prevents toggle when disabled', async () => {
      const onValueChange = vi.fn();
      await renderAccordion({ disabled: true, onValueChange });

      await click(query.button('Section 1'));

      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('disables individual item', async () => {
      const onValueChange = vi.fn();
      await render(
        <Accordion.Root onValueChange={onValueChange}>
          <Accordion.Item
            value='item1'
            disabled
          >
            <Accordion.Header>
              <Accordion.Trigger>Disabled</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content</Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value='item2'>
            <Accordion.Header>
              <Accordion.Trigger>Enabled</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 2</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );

      await click(query.button('Disabled'));
      expect(onValueChange).not.toHaveBeenCalled();

      await click(query.button('Enabled'));
      expect(onValueChange).toHaveBeenCalledWith(['item2']);
    });

    it('applies data-disabled on item and trigger', async () => {
      await render(
        <Accordion.Root>
          <Accordion.Item
            value='item1'
            disabled
            data-testid='accordion-item'
          >
            <Accordion.Header>
              <Accordion.Trigger data-testid='accordion-trigger'>Disabled</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );

      const item = document.querySelector('[data-testid="accordion-item"]');
      const trigger = document.querySelector('[data-testid="accordion-trigger"]');
      expect(item).toHaveAttribute('data-disabled', '');
      expect(trigger).toHaveAttribute('data-disabled', '');
    });
  });

  describe('keyboard navigation', () => {
    it('keeps a nested accordion separate from its parent', async () => {
      await render(
        <Accordion.Root defaultValue={['outer1']}>
          <Accordion.Item value='outer1'>
            <Accordion.Header>
              <Accordion.Trigger>Outer 1</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>
              <Accordion.Root>
                <Accordion.Item value='inner1'>
                  <Accordion.Header>
                    <Accordion.Trigger>Inner 1</Accordion.Trigger>
                  </Accordion.Header>
                </Accordion.Item>
                <Accordion.Item value='inner2'>
                  <Accordion.Header>
                    <Accordion.Trigger>Inner 2</Accordion.Trigger>
                  </Accordion.Header>
                </Accordion.Item>
              </Accordion.Root>
            </Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value='outer2'>
            <Accordion.Header>
              <Accordion.Trigger>Outer 2</Accordion.Trigger>
            </Accordion.Header>
          </Accordion.Item>
        </Accordion.Root>,
      );

      await focus(query.button('Outer 1'));
      await press.ArrowDown();
      expect(query.button('Outer 2')).toHaveFocus();

      await focus(query.button('Inner 1'));
      await press.ArrowDown();
      expect(query.button('Inner 2')).toHaveFocus();
      await press.ArrowDown();
      expect(query.button('Inner 1')).toHaveFocus();
    });

    it('moves focus down with ArrowDown', async () => {
      await renderAccordion();

      const triggers = query.button.all();
      triggers[0].focus();
      await press.ArrowDown();

      expect(triggers[1]).toHaveFocus();
    });

    it('moves focus up with ArrowUp', async () => {
      await renderAccordion();

      const triggers = query.button.all();
      triggers[1].focus();
      await press.ArrowUp();

      expect(triggers[0]).toHaveFocus();
    });

    it('toggles item with Enter', async () => {
      await renderAccordion();

      const trigger = query.button('Section 1');
      trigger.focus();
      await press.Enter();

      expect(query.text('Content 1')).toBeInTheDocument();
    });

    it('toggles item with Space', async () => {
      await renderAccordion();

      const trigger = query.button('Section 1');
      trigger.focus();
      await press.Space();

      expect(query.text('Content 1')).toBeInTheDocument();
    });

    it('moves focus to first trigger with Home', async () => {
      await renderAccordion();

      const triggers = query.button.all();
      triggers[2].focus();
      await press.Home();

      expect(triggers[0]).toHaveFocus();
    });

    it('moves focus to last trigger with End', async () => {
      await renderAccordion();

      const triggers = query.button.all();
      triggers[0].focus();
      await press.End();

      expect(triggers[2]).toHaveFocus();
    });

    it('Home skips disabled triggers', async () => {
      await render(
        <Accordion.Root>
          <Accordion.Item
            value='item1'
            disabled
          >
            <Accordion.Header>
              <Accordion.Trigger>Section 1</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 1</Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value='item2'>
            <Accordion.Header>
              <Accordion.Trigger>Section 2</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 2</Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value='item3'>
            <Accordion.Header>
              <Accordion.Trigger>Section 3</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 3</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );

      const section3 = query.button('Section 3');
      section3.focus();
      await press.Home();

      expect(query.button('Section 2')).toHaveFocus();
    });

    it('End skips disabled triggers', async () => {
      await render(
        <Accordion.Root>
          <Accordion.Item value='item1'>
            <Accordion.Header>
              <Accordion.Trigger>Section 1</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 1</Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value='item2'>
            <Accordion.Header>
              <Accordion.Trigger>Section 2</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 2</Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item
            value='item3'
            disabled
          >
            <Accordion.Header>
              <Accordion.Trigger>Section 3</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>Content 3</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );

      const section1 = query.button('Section 1');
      section1.focus();
      await press.End();

      expect(query.button('Section 2')).toHaveFocus();
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when collapsed', async () => {
      const { container } = await renderAccordion();
      await expectAccessible(container);
    });

    it('has no violations when expanded', async () => {
      const { container } = await renderAccordion({ defaultValue: ['item1'] });
      await expectAccessible(container);
    });
  });

  it('forwards refs to the root, item, header and trigger', async () => {
    const refs = {
      root: createRef<HTMLDivElement>(),
      item: createRef<HTMLDivElement>(),
      header: createRef<HTMLHeadingElement>(),
      trigger: createRef<HTMLButtonElement>(),
    };
    await render(
      <Accordion.Root
        ref={refs.root}
        data-testid='accordion-root'
      >
        <Accordion.Item
          value='item1'
          ref={refs.item}
          data-testid='accordion-item'
        >
          <Accordion.Header ref={refs.header}>
            <Accordion.Trigger ref={refs.trigger}>Section 1</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>Content 1</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );
    expect(refs.root.current).toBe(screen.getByTestId('accordion-root'));
    expect(refs.item.current).toBe(screen.getByTestId('accordion-item'));
    expect(refs.header.current).toBe(query.heading());
    expect(refs.trigger.current).toBe(query.button('Section 1'));
  });

  it('leaves arrow keys inside a panel to the field that has focus', async () => {
    await render(
      <Accordion.Root defaultValue={['item1']}>
        <Accordion.Item value='item1'>
          <Accordion.Header>
            <Accordion.Trigger>Section 1</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>
            <textarea aria-label='Notes' />
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value='item2'>
          <Accordion.Header>
            <Accordion.Trigger>Section 2</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>Content 2</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );
    const notes = query.textbox('Notes');
    await type('a\nb', notes);
    expect(await dispatch.keyDown(notes, { key: 'ArrowUp' })).toBe(true);
    expect(notes).toHaveFocus();
  });
});
