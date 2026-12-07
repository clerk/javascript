import { act, cleanup, render as renderFirstFrame, screen } from '@testing-library/react';
import { createRef, startTransition, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, expectAccessible, focus, press, query, render } from '../../__tests__/testing';
import { DirectionProvider } from '../direction-provider';
import { Tabs } from './index';

afterEach(() => cleanup());

async function renderTabs(props: Partial<React.ComponentProps<typeof Tabs.Root>> = {}) {
  return render(
    <Tabs.Root
      defaultValue='tab1'
      {...props}
    >
      <Tabs.List>
        <Tabs.Tab value='tab1'>Account</Tabs.Tab>
        <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
        <Tabs.Tab value='tab3'>Billing</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
      <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
      <Tabs.Panel value='tab3'>Billing content</Tabs.Panel>
    </Tabs.Root>,
  );
}

describe('Tabs', () => {
  describe('item registration', () => {
    it('leaves a standalone trigger inside the list out of keyboard navigation', async () => {
      await render(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab value='tab1'>Account</Tabs.Tab>
            <Tabs.Trigger value='tab2'>Settings</Tabs.Trigger>
            <Tabs.Tab value='tab3'>Billing</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );
      await focus(query.tab('Account'));
      await press.ArrowRight();
      expect(query.tab('Billing')).toHaveFocus();
    });

    it('keeps a tab in keyboard navigation when its role is overridden', async () => {
      await render(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab value='tab1'>Account</Tabs.Tab>
            <Tabs.Tab
              value='tab2'
              role='button'
            >
              Settings
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );
      await focus(query.tab('Account'));
      await press.ArrowRight();
      expect(query.button('Settings')).toHaveFocus();
    });
  });

  describe('ARIA attributes', () => {
    it('list has role=tablist', async () => {
      await renderTabs();
      expect(query.tablist()).toBeInTheDocument();
    });

    it('list has aria-orientation', async () => {
      await renderTabs();
      expect(query.tablist()).toHaveAttribute('aria-orientation', 'horizontal');
    });

    it('vertical orientation sets aria-orientation', async () => {
      await renderTabs({ orientation: 'vertical' });
      expect(query.tablist()).toHaveAttribute('aria-orientation', 'vertical');
    });

    it('tabs have role=tab', async () => {
      await renderTabs();
      expect(query.tab.all()).toHaveLength(3);
    });

    it('selected tab has aria-selected=true', async () => {
      await renderTabs();
      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'false');
    });

    it('panels have role=tabpanel', async () => {
      await renderTabs();
      // Only the selected panel is visible
      expect(query.tabpanel()).toBeInTheDocument();
    });

    it('tab has aria-controls linking to panel', async () => {
      await renderTabs();
      const tab = query.text('Account');
      const panelId = tab.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      expect(document.getElementById(panelId!)).toHaveTextContent('Account content');
    });

    it('panel has aria-labelledby linking to tab', async () => {
      await renderTabs();
      const panel = query.tabpanel();
      const tabId = panel.getAttribute('aria-labelledby');
      expect(tabId).toBeTruthy();
      expect(document.getElementById(tabId!)).toHaveTextContent('Account');
    });

    it('keeps tab/panel association intact when a custom id is passed to the tab', async () => {
      await render(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab
              value='tab1'
              id='consumer-custom-id'
            >
              Account
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
        </Tabs.Root>,
      );
      const tab = query.tab('Account');
      const panel = query.tabpanel();

      // The wired ids are owned by the primitive: a consumer-supplied id must
      // not silently break the aria pairing between tab and panel.
      expect(tab).toHaveAttribute('aria-controls', panel.getAttribute('id'));
      expect(panel).toHaveAttribute('aria-labelledby', tab.getAttribute('id'));
    });
  });

  describe('selection', () => {
    it('shows selected panel content', async () => {
      await renderTabs();
      expect(query.text('Account content')).toBeVisible();
      expect(query.text.maybe('Settings content')).toBeNull();
    });

    it('selects tab on click', async () => {
      await renderTabs();

      await click(query.text('Settings'));

      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings content')).toBeVisible();
    });

    it('switches panels when the value changes inside a transition', async () => {
      function Controlled() {
        const [value, setValue] = useState('tab1');
        return (
          <>
            <button
              type='button'
              onClick={() => startTransition(() => setValue('tab2'))}
            >
              Go to settings
            </button>
            <Tabs.Root
              value={value}
              onValueChange={setValue}
            >
              <Tabs.List>
                <Tabs.Tab value='tab1'>Account</Tabs.Tab>
                <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
              <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
            </Tabs.Root>
          </>
        );
      }
      await render(<Controlled />);

      await act(() => query.text('Go to settings').click());

      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings content')).toBeVisible();
    });

    it('selects a tab that kept focus while the controlled value moved away', async () => {
      const onValueChange = vi.fn();
      function Controlled() {
        const [value, setValue] = useState('tab1');
        return (
          <>
            <button
              type='button'
              onClick={() => setValue('tab1')}
            >
              Back to account
            </button>
            <Tabs.Root
              value={value}
              onValueChange={next => {
                onValueChange(next);
                setValue(next);
              }}
            >
              <Tabs.List>
                <Tabs.Tab value='tab1'>Account</Tabs.Tab>
                <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
              <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
            </Tabs.Root>
          </>
        );
      }
      await render(<Controlled />);

      await click(query.text('Settings'));
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');

      act(() => query.text('Back to account').click());
      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings')).toHaveFocus();

      await click(query.text('Settings'));
      expect(onValueChange).toHaveBeenLastCalledWith('tab2');
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');

      act(() => query.text('Back to account').click());
      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings')).toHaveFocus();

      await press.Enter();
      expect(onValueChange).toHaveBeenCalledTimes(3);
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
    });

    it('marks selected tab with data-selected', async () => {
      await renderTabs();
      expect(query.text('Account')).toHaveAttribute('data-selected', '');
      expect(query.text('Settings').hasAttribute('data-selected')).toBe(false);
    });

    it('calls onValueChange on selection', async () => {
      const onValueChange = vi.fn();
      await renderTabs({ onValueChange });

      await click(query.text('Settings'));

      expect(onValueChange).toHaveBeenCalledWith('tab2');
    });

    it('does not call onValueChange when the selected tab is chosen again', async () => {
      const onValueChange = vi.fn();
      await renderTabs({ onValueChange });

      await click(query.text('Account'));

      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe('controlled value', () => {
    it('respects controlled value prop', async () => {
      await renderTabs({ value: 'tab2' });
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings content')).toBeVisible();
    });

    it('does not change internally when controlled', async () => {
      await renderTabs({ value: 'tab1' });

      await click(query.text('Settings'));

      // Still on tab1 since controlled
      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('keyboard navigation — automatic activation', () => {
    it('moves focus with ArrowRight', async () => {
      await renderTabs();

      await click(query.text('Account'));
      await press.ArrowRight();

      expect(query.text('Settings')).toHaveFocus();
      // Automatic mode: focus triggers selection
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
    });

    it('moves focus with ArrowLeft', async () => {
      await renderTabs();

      await click(query.text('Settings'));
      await press.ArrowLeft();

      expect(query.text('Account')).toHaveFocus();
    });

    it('wraps around at the end (loop)', async () => {
      await renderTabs();

      await click(query.text('Billing'));
      await press.ArrowRight();

      expect(query.text('Account')).toHaveFocus();
    });

    it('wraps around at the start', async () => {
      await renderTabs();

      await click(query.text('Account'));
      await press.ArrowLeft();

      expect(query.text('Billing')).toHaveFocus();
    });

    it('follows the visual order of arrow keys in RTL', async () => {
      await render(
        <DirectionProvider direction='rtl'>
          <Tabs.Root defaultValue='tab2'>
            <Tabs.List>
              <Tabs.Tab value='tab1'>Account</Tabs.Tab>
              <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
              <Tabs.Tab value='tab3'>Billing</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
            <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
            <Tabs.Panel value='tab3'>Billing content</Tabs.Panel>
          </Tabs.Root>
        </DirectionProvider>,
      );

      await click(query.text('Settings'));
      await press.ArrowLeft();
      expect(query.text('Billing')).toHaveFocus();

      await press.ArrowRight();
      expect(query.text('Settings')).toHaveFocus();
    });

    it('follows a direction change while a tab has focus', async () => {
      const tabs = (direction: 'ltr' | 'rtl') => (
        <DirectionProvider direction={direction}>
          <Tabs.Root defaultValue='tab2'>
            <Tabs.List>
              <Tabs.Tab value='tab1'>Account</Tabs.Tab>
              <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
              <Tabs.Tab value='tab3'>Billing</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        </DirectionProvider>
      );
      const { rerender } = await render(tabs('ltr'));

      await click(query.text('Settings'));
      await rerender(tabs('rtl'));
      await press.ArrowLeft();

      expect(query.text('Billing')).toHaveFocus();
    });

    it('uses ArrowDown/ArrowUp for vertical orientation', async () => {
      await renderTabs({ orientation: 'vertical' });

      await click(query.text('Account'));
      await press.ArrowDown();

      expect(query.text('Settings')).toHaveFocus();
    });

    it('moves focus to first tab with Home', async () => {
      await renderTabs();

      await click(query.text('Billing'));
      await press.Home();

      expect(query.text('Account')).toHaveFocus();
    });

    it('moves focus to last tab with End', async () => {
      await renderTabs();

      await click(query.text('Account'));
      await press.End();

      expect(query.text('Billing')).toHaveFocus();
    });

    it('Tab key moves focus from tab to panel', async () => {
      await renderTabs();

      await click(query.text('Account'));
      await press.Tab();

      const panel = query.tabpanel();
      expect(panel).toHaveFocus();
    });

    it('Home skips disabled tabs', async () => {
      await render(
        <Tabs.Root defaultValue='tab3'>
          <Tabs.List>
            <Tabs.Tab
              value='tab1'
              disabled
            >
              First
            </Tabs.Tab>
            <Tabs.Tab value='tab2'>Second</Tabs.Tab>
            <Tabs.Tab value='tab3'>Third</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>Panel 1</Tabs.Panel>
          <Tabs.Panel value='tab2'>Panel 2</Tabs.Panel>
          <Tabs.Panel value='tab3'>Panel 3</Tabs.Panel>
        </Tabs.Root>,
      );

      await click(query.text('Third'));
      await press.Home();

      expect(query.text('Second')).toHaveFocus();
    });
  });

  describe('keyboard navigation — manual activation', () => {
    it('moves focus without selecting', async () => {
      await renderTabs({ activationMode: 'manual' });

      await click(query.text('Account'));
      await press.ArrowRight();

      expect(query.text('Settings')).toHaveFocus();
      // Manual mode: focus does NOT select
      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'false');
    });

    it('selects on Enter', async () => {
      await renderTabs({ activationMode: 'manual' });

      await click(query.text('Account'));
      await press.ArrowRight();
      await press.Enter();

      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
    });

    it('selects on Space', async () => {
      await renderTabs({ activationMode: 'manual' });

      await click(query.text('Account'));
      await press.ArrowRight();
      await press.Space();

      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('disabled tab', () => {
    async function renderWithDisabled() {
      return render(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab value='tab1'>Account</Tabs.Tab>
            <Tabs.Tab
              value='tab2'
              disabled
            >
              Settings
            </Tabs.Tab>
            <Tabs.Tab value='tab3'>Billing</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
          <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
          <Tabs.Panel value='tab3'>Billing content</Tabs.Panel>
        </Tabs.Root>,
      );
    }

    it('disabled tab has data-disabled', async () => {
      await renderWithDisabled();
      expect(query.text('Settings')).toHaveAttribute('data-disabled', '');
    });

    it('disabled tab has aria-disabled', async () => {
      await renderWithDisabled();
      expect(query.text('Settings')).toHaveAttribute('aria-disabled', 'true');
    });

    it('skips disabled tab during keyboard navigation', async () => {
      await renderWithDisabled();

      await click(query.text('Account'));
      await press.ArrowRight();

      // Should skip Settings (disabled) and land on Billing
      expect(query.text('Billing')).toHaveFocus();
    });

    it('does not select disabled tab on click', async () => {
      await renderWithDisabled();

      await click(query.text('Settings'));

      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('Tabs.Indicator', () => {
    function Indicated(props: Partial<React.ComponentProps<typeof Tabs.Root>>) {
      return (
        <Tabs.Root
          defaultValue='tab1'
          {...props}
        >
          <Tabs.List>
            <Tabs.Tab value='tab1'>Account</Tabs.Tab>
            <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
            <Tabs.Tab value='tab3'>Billing</Tabs.Tab>
            <Tabs.Indicator data-testid='indicator' />
          </Tabs.List>
          <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
          <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
          <Tabs.Panel value='tab3'>Billing content</Tabs.Panel>
        </Tabs.Root>
      );
    }

    it('has aria-hidden', async () => {
      await render(<Indicated />);
      expect(screen.getByTestId('indicator')).toHaveAttribute('aria-hidden', 'true');
    });

    it('marks the direction the selection traveled', async () => {
      await render(<Indicated />);
      const indicator = screen.getByTestId('indicator');

      expect(indicator).toHaveAttribute('data-direction', 'forward');

      await click(query.text('Billing'));
      expect(indicator).toHaveAttribute('data-direction', 'forward');

      await click(query.text('Settings'));
      expect(indicator).toHaveAttribute('data-direction', 'backward');
    });

    it('marks the direction when a controlled value changes', async () => {
      const { rerender } = await render(<Indicated value='tab3' />);
      await rerender(<Indicated value='tab1' />);

      expect(screen.getByTestId('indicator')).toHaveAttribute('data-direction', 'backward');
    });

    it('marks the direction when a controlled parent follows onValueChange', async () => {
      function Controlled() {
        const [value, setValue] = useState('tab3');
        return (
          <Indicated
            value={value}
            onValueChange={setValue}
          />
        );
      }
      await render(<Controlled />);

      await click(query.text('Account'));

      expect(query.text('Account')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('indicator')).toHaveAttribute('data-direction', 'backward');
    });

    it('follows vertical tabs the same way', async () => {
      await render(
        <Indicated
          orientation='vertical'
          defaultValue='tab3'
        />,
      );

      await click(query.text('Billing'));
      await press.ArrowUp();

      expect(query.text('Settings')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('indicator')).toHaveAttribute('data-direction', 'backward');
    });
  });

  describe('panel visibility', () => {
    it('hides non-selected panels with hidden attribute', async () => {
      await renderTabs();
      const panels = screen.queryAllByRole('tabpanel', { hidden: true });
      const visible = Array.from(panels).filter(p => !p.hasAttribute('hidden'));
      const hidden = Array.from(panels).filter(p => p.hasAttribute('hidden'));

      expect(visible).toHaveLength(1);
      expect(hidden).toHaveLength(2);
    });

    it('non-selected panels have data-hidden', async () => {
      await renderTabs();
      const panels = screen.queryAllByRole('tabpanel', { hidden: true }).filter(p => p.hasAttribute('data-hidden'));
      expect(panels).toHaveLength(2);
    });

    it('non-selected panels have inert attribute, selected panel does not', async () => {
      await renderTabs();
      const panels = screen.queryAllByRole('tabpanel', { hidden: true });
      const inert = Array.from(panels).filter(p => p.hasAttribute('inert'));
      const notInert = Array.from(panels).filter(p => !p.hasAttribute('inert'));
      // Presence check only — `inertProps` emits the value each React major reflects
      // (string '' on 18, boolean true on 19), both of which serialize to inert="".
      expect(inert).toHaveLength(2);
      expect(notInert).toHaveLength(1);
    });

    it('inert updates when selection changes', async () => {
      await renderTabs();

      await click(query.text('Settings'));

      const panels = screen.queryAllByRole('tabpanel', { hidden: true });
      const [account, settings, billing] = Array.from(panels);
      expect(account).toHaveAttribute('inert');
      expect(settings).not.toHaveAttribute('inert');
      expect(billing).toHaveAttribute('inert');
    });
  });

  describe('roving tabindex', () => {
    it('selected tab has tabIndex=0, others have tabIndex=-1', async () => {
      await renderTabs();
      expect(query.text('Account')).toHaveAttribute('tabindex', '0');
      expect(query.text('Settings')).toHaveAttribute('tabindex', '-1');
      expect(query.text('Billing')).toHaveAttribute('tabindex', '-1');
    });

    it('puts the tab stop on a selected tab that is not first', async () => {
      await renderTabs({ defaultValue: 'tab2' });
      expect(query.text('Settings')).toHaveAttribute('tabindex', '0');
      expect(query.text('Account')).toHaveAttribute('tabindex', '-1');
    });

    it('tabIndex updates when selection changes', async () => {
      await renderTabs();

      await click(query.text('Settings'));

      expect(query.text('Account')).toHaveAttribute('tabindex', '-1');
      expect(query.text('Settings')).toHaveAttribute('tabindex', '0');
    });
  });

  // React writes changed attributes in key order, and Chrome flushes style when `tabindex` changes on
  // the focused element. A state marker that lands after that write is absent from the flush, which
  // is how a CSS anchor on `[data-selected]` loses its transition. So the marker leads the tab's props.
  describe('attribute order', () => {
    it('emits data-selected ahead of the roving tabindex', async () => {
      await renderTabs();
      const names = Array.from(query.tab('Account').attributes).map(a => a.name);
      expect(names.indexOf('data-selected')).toBeGreaterThanOrEqual(0);
      expect(names.indexOf('data-selected')).toBeLessThan(names.indexOf('tabindex'));
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations', async () => {
      const { container } = await renderTabs();
      await expectAccessible(container);
    });

    it('has no violations with vertical orientation', async () => {
      const { container } = await renderTabs({ orientation: 'vertical' });
      await expectAccessible(container);
    });
  });

  describe('consumer ref forwarding', () => {
    it('forwards a consumer ref on Tab (CompositeItem shape)', async () => {
      const ref = createRef<HTMLButtonElement>();
      await render(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab
              value='tab1'
              ref={ref}
            >
              One
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>content</Tabs.Panel>
        </Tabs.Root>,
      );

      expect(ref.current).toBeInstanceOf(HTMLButtonElement);
      expect(ref.current).toHaveAttribute('role', 'tab');
    });
  });

  describe('inert state', () => {
    it('marks deselected panels inert and leaves the selected panel interactive', async () => {
      await renderTabs({ defaultValue: 'tab1' });

      const [selected, deselected] = query.tabpanel.all.hidden();

      expect(selected).not.toHaveAttribute('inert');
      expect(deselected).toHaveAttribute('inert');
    });
  });

  describe('panel children', () => {
    function mockAnimations() {
      let finish = () => {};
      const finished = new Promise<void>(resolve => {
        finish = resolve;
      });
      const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
      (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [{ finished }];
      return {
        finish: () =>
          act(async () => {
            finish();
            await finished;
          }),
        restore: () => {
          if (original) {
            (Element.prototype as { getAnimations?: unknown }).getAnimations = original;
          } else {
            delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
          }
        },
      };
    }

    it('renders every panel element but only the selected panel children', async () => {
      await renderTabs();

      expect(query.tabpanel.all.hidden()).toHaveLength(3);
      expect(query.text('Account content')).toBeVisible();
      expect(query.text.maybe('Settings content')).toBeNull();
      expect(query.text.maybe('Billing content')).toBeNull();
    });

    it('swaps children when the selection changes', async () => {
      await renderTabs();

      await click(query.tab('Settings'));

      expect(query.text('Settings content')).toBeVisible();
      expect(query.text.maybe('Account content')).toBeNull();
      expect(query.tabpanel.all.hidden()[0]).toHaveAttribute('hidden');
    });

    it('keeps the leaving panel visible with its children until its exit animation finishes', async () => {
      await renderTabs();
      const [leaving] = query.tabpanel.all.hidden();
      const animations = mockAnimations();
      try {
        await click(query.tab('Settings'));

        expect(leaving).toHaveAttribute('data-ending-style');
        expect(leaving).toHaveAttribute('inert');
        expect(leaving).not.toHaveAttribute('hidden');
        expect(query.text('Account content')).toBeInTheDocument();

        await animations.finish();

        expect(leaving).toHaveAttribute('hidden');
        expect(query.text.maybe('Account content')).toBeNull();
      } finally {
        animations.restore();
      }
    });

    it('marks a newly selected panel with data-starting-style, but not the initial one', async () => {
      function Controlled({ value }: { value: string }) {
        return (
          <Tabs.Root value={value}>
            <Tabs.List>
              <Tabs.Tab value='tab1'>Account</Tabs.Tab>
              <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
            <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
          </Tabs.Root>
        );
      }
      const view = renderFirstFrame(<Controlled value='tab1' />);
      const [first, second] = query.tabpanel.all.hidden();
      expect(first).not.toHaveAttribute('data-starting-style');

      view.rerender(<Controlled value='tab2' />);

      expect(second).toHaveAttribute('data-starting-style');
      expect(second.style.getPropertyValue('--cl-tab-transition-direction')).toBe('1');
    });

    it('renders children before selection with keepMounted', async () => {
      await render(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab value='tab1'>Account</Tabs.Tab>
            <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
          <Tabs.Panel
            value='tab2'
            keepMounted
          >
            Settings content
          </Tabs.Panel>
        </Tabs.Root>,
      );

      expect(query.text('Settings content')).not.toBeVisible();
    });

    it('holds the leaving panel content while its exit animation runs', async () => {
      function Controlled() {
        const [value, setValue] = useState('tab1');
        return (
          <Tabs.Root
            value={value}
            onValueChange={setValue}
          >
            <Tabs.List>
              <Tabs.Tab value='tab1'>Account</Tabs.Tab>
              <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value='tab1'>Account for {value}</Tabs.Panel>
            <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
          </Tabs.Root>
        );
      }
      await render(<Controlled />);
      const animations = mockAnimations();
      try {
        await click(query.tab('Settings'));

        expect(query.text('Account for tab1')).toBeInTheDocument();
        expect(query.text.maybe('Account for tab2')).toBeNull();

        await animations.finish();
      } finally {
        animations.restore();
      }
    });

    it('server-renders only the selected panel children', () => {
      const html = renderToString(
        <Tabs.Root defaultValue='tab1'>
          <Tabs.List>
            <Tabs.Tab value='tab1'>Account</Tabs.Tab>
            <Tabs.Tab value='tab2'>Settings</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>Account content</Tabs.Panel>
          <Tabs.Panel value='tab2'>Settings content</Tabs.Panel>
        </Tabs.Root>,
      );

      expect(html).toContain('Account content');
      expect(html).not.toContain('Settings content');
    });
  });

  describe('transition direction', () => {
    async function renderTwoTabs() {
      return render(
        <Tabs.Root
          defaultValue='tab1'
          activationMode='manual'
        >
          <Tabs.List>
            <Tabs.Tab value='tab1'>One</Tabs.Tab>
            <Tabs.Tab value='tab2'>Two</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='tab1'>One content</Tabs.Panel>
          <Tabs.Panel value='tab2'>Two content</Tabs.Panel>
        </Tabs.Root>,
      );
    }

    it('does not flip direction backward when re-selecting the active tab', async () => {
      await renderTwoTabs();

      const panel = query.tabpanel.all.hidden()[1];

      // Moving forward to tab2 sets direction = 1.
      await click(query.tab('Two'));
      expect(panel.style.getPropertyValue('--cl-tab-transition-direction')).toBe('1');

      // Re-selecting the already-active tab must not flip direction to -1.
      await click(query.tab('Two'));
      expect(panel.style.getPropertyValue('--cl-tab-transition-direction')).toBe('1');
    });
  });

  it('forwards a ref to the list', async () => {
    const ref = createRef<HTMLDivElement>();
    await render(
      <Tabs.Root defaultValue='tab1'>
        <Tabs.List ref={ref}>
          <Tabs.Tab value='tab1'>Account</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>,
    );
    expect(ref.current).toBe(query.tablist());
  });

  describe('consumer key handlers', () => {
    function HandlerTabs({ onTab, onParent }: { onTab?: (key: string) => void; onParent?: (key: string) => void }) {
      return (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Test host; the keys come from the focusable items inside it.
        <div onKeyDown={event => onParent?.(event.key)}>
          <Tabs.Root defaultValue='a'>
            <Tabs.List>
              <Tabs.Tab
                value='a'
                onKeyDown={event => onTab?.(event.key)}
              >
                A
              </Tabs.Tab>
              <Tabs.Tab value='b'>B</Tabs.Tab>
              <Tabs.Tab value='c'>C</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        </div>
      );
    }

    it('calls a tab onKeyDown for navigation keys', async () => {
      const onTab = vi.fn();
      await render(<HandlerTabs onTab={onTab} />);
      await focus(query.tab('A'));
      await press.ArrowRight();
      expect(onTab).toHaveBeenCalledWith('ArrowRight');
      expect(query.tab('B')).toHaveFocus();
    });

    it('stops arrows at the list but lets End reach a parent', async () => {
      const onParent = vi.fn();
      await render(<HandlerTabs onParent={onParent} />);
      await focus(query.tab('A'));
      await press.ArrowRight();
      expect(onParent).not.toHaveBeenCalled();
      await press.End();
      expect(onParent).toHaveBeenCalledWith('End');
    });

    it.each([
      ['Shift', { shiftKey: true }],
      ['Control', { ctrlKey: true }],
      ['Meta', { metaKey: true }],
      ['Alt', { altKey: true }],
    ] as const)('moves with %s held', async (_, modifiers) => {
      await render(<HandlerTabs />);
      await focus(query.tab('A'));
      await press.ArrowRight(modifiers);
      expect(query.tab('B')).toHaveFocus();
    });
  });
});
