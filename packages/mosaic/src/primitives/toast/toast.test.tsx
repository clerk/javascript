import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  click,
  dispatch,
  expectAccessible,
  focus,
  hover,
  press,
  query,
  render,
  waitFor,
} from '../../__tests__/testing';
import { Toast, type ToastManager, type ToastObject } from './index';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return (
    <>
      {toasts.map(toast => (
        <Toast.Root
          key={toast.id}
          toast={toast}
          data-testid={`toast-${toast.id}`}
        >
          <Toast.Title />
          <Toast.Description />
          <Toast.Action>Undo</Toast.Action>
          <Toast.Close aria-label='Close' />
        </Toast.Root>
      ))}
    </>
  );
}

function Trigger(props: { options?: Partial<ToastObject>; label?: string }) {
  const manager = Toast.useToastManager();
  return (
    <button
      type='button'
      onClick={() => manager.add({ title: 'Saved', description: 'Your changes were saved.', ...props.options })}
    >
      {props.label ?? 'Add toast'}
    </button>
  );
}

async function renderToast(
  providerProps: Partial<React.ComponentProps<typeof Toast.Provider>> = {},
  triggerProps: React.ComponentProps<typeof Trigger> = {},
) {
  return render(
    <Toast.Provider {...providerProps}>
      <Trigger {...triggerProps} />
      <Toast.Portal>
        <Toast.Viewport data-testid='viewport'>
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>,
  );
}

describe('Toast', () => {
  describe('adding', () => {
    it('starts the entrance when a toast arrives', async () => {
      await renderToast();

      act(() => query.button('Add toast').click());

      expect(query.dialog('Saved')).toHaveAttribute('data-starting-style');
    });

    it('renders a toast added through useToastManager', async () => {
      await renderToast();

      await click(query.button('Add toast'));

      const toast = query.dialog('Saved');
      expect(toast).toBeInTheDocument();
      expect(toast).toHaveAttribute('aria-modal', 'false');
      expect(toast).toHaveTextContent('Your changes were saved.');
    });

    it('newest toast is first and carries --toast-index', async () => {
      await renderToast();

      await click(query.button('Add toast'));
      await click(query.button('Add toast'));

      const toasts = query.dialog.all();
      expect(toasts).toHaveLength(2);
      expect(toasts[0].style.getPropertyValue('--toast-index')).toBe('0');
      expect(toasts[1].style.getPropertyValue('--toast-index')).toBe('1');
    });

    it('exposes the toast type as data-type', async () => {
      await renderToast({}, { options: { type: 'success' } });

      await click(query.button('Add toast'));

      expect(query.dialog()).toHaveAttribute('data-type', 'success');
    });

    it('add returns the toast id', async () => {
      let manager: ToastManager | undefined;
      function Capture() {
        manager = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      let id = '';
      act(() => {
        id = manager?.add({ title: 'Hello' }) ?? '';
      });

      expect(id).not.toBe('');
      expect(screen.getByTestId(`toast-${id}`)).toBeInTheDocument();
    });
  });

  describe('title and description', () => {
    it('wires aria-labelledby and aria-describedby', async () => {
      await renderToast();

      await click(query.button('Add toast'));

      const toast = query.dialog();
      const title = query.heading('Saved');
      expect(toast).toHaveAttribute('aria-labelledby', title.id);
      expect(toast).toHaveAttribute('aria-describedby', expect.stringContaining('description'));
      expect(document.getElementById(toast.getAttribute('aria-describedby') ?? '')).toHaveTextContent(
        'Your changes were saved.',
      );
    });

    it('accepts explicit children over the toast fields', async () => {
      function List() {
        const { toasts } = Toast.useToastManager();
        return (
          <>
            {toasts.map(toast => (
              <Toast.Root
                key={toast.id}
                toast={toast}
              >
                <Toast.Title>Custom title</Toast.Title>
              </Toast.Root>
            ))}
          </>
        );
      }
      await render(
        <Toast.Provider>
          <Trigger />
          <Toast.Viewport>
            <List />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      await click(query.button('Add toast'));

      expect(query.heading('Custom title')).toBeInTheDocument();
    });
  });

  describe('closing', () => {
    it('closes on Close click and calls onClose and onRemove', async () => {
      const onClose = vi.fn();
      const onRemove = vi.fn();
      await renderToast({}, { options: { onClose, onRemove } });

      await click(query.button('Add toast'));
      await click(query.button('Close'));

      expect(onClose).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
      expect(onRemove).toHaveBeenCalledTimes(1);
    });

    it('closes on Action click after running the action', async () => {
      const onClick = vi.fn();
      await renderToast({}, { options: { actionProps: { onClick } } });

      await click(query.button('Add toast'));
      await click(query.button('Undo'));

      expect(onClick).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
    });

    it('renders Action when only a render prop is given', async () => {
      function List() {
        const { toasts } = Toast.useToastManager();
        return (
          <>
            {toasts.map(toast => (
              <Toast.Root
                key={toast.id}
                toast={toast}
              >
                <Toast.Title />
                <Toast.Action render={<button type='button'>Retry</button>} />
              </Toast.Root>
            ))}
          </>
        );
      }
      await render(
        <Toast.Provider>
          <Trigger />
          <Toast.Viewport>
            <List />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      await click(query.button('Add toast'));

      expect(query.button('Retry')).toBeInTheDocument();
    });

    it('does not render Action without actionProps or children', async () => {
      function List() {
        const { toasts } = Toast.useToastManager();
        return (
          <>
            {toasts.map(toast => (
              <Toast.Root
                key={toast.id}
                toast={toast}
              >
                <Toast.Title />
                <Toast.Action data-testid='action' />
              </Toast.Root>
            ))}
          </>
        );
      }
      await render(
        <Toast.Provider>
          <Trigger />
          <Toast.Viewport>
            <List />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      await click(query.button('Add toast'));

      expect(screen.queryByTestId('action')).not.toBeInTheDocument();
    });

    it('closes the focused toast on Escape', async () => {
      await renderToast();

      await click(query.button('Add toast'));
      await focus(query.dialog());
      await press.Escape();

      await waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
    });
  });

  describe('timers', () => {
    async function renderWithTimers(providerProps: Partial<React.ComponentProps<typeof Toast.Provider>> = {}) {
      vi.useFakeTimers();
      let captured: ToastManager | undefined;
      function Capture() {
        captured = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider {...providerProps}>
          <Capture />
          <Toast.Viewport data-testid='viewport'>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      const add = (options: Partial<ToastObject> = {}) =>
        act(() => {
          captured?.add({ title: 'Saved', ...options });
        });
      const advance = (ms: number) =>
        act(() => {
          vi.advanceTimersByTime(ms);
        });
      return { add, advance };
    }

    it('auto-dismisses after the provider timeout', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add();
      expect(query.dialog()).toBeInTheDocument();

      advance(999);
      expect(query.dialog()).toBeInTheDocument();

      advance(1);
      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('a toast timeout overrides the provider timeout', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add({ timeout: 200 });
      advance(200);

      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('a timeout of 0 never auto-dismisses', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add({ timeout: 0 });
      advance(60_000);

      expect(query.dialog()).toBeInTheDocument();
    });

    it('pauses while the viewport is hovered and resumes on leave', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add();
      advance(500);

      await hover(screen.getByTestId('viewport'));
      expect(screen.getByTestId('viewport')).toHaveAttribute('data-expanded', '');
      expect(query.dialog()).toHaveAttribute('data-expanded', '');
      advance(5000);
      expect(query.dialog()).toBeInTheDocument();

      await hover(document.body);
      expect(screen.getByTestId('viewport')).not.toHaveAttribute('data-expanded');
      advance(499);
      expect(query.dialog()).toBeInTheDocument();
      advance(1);
      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('pauses while a toast has focus', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add();
      await focus(query.dialog());
      advance(5000);

      expect(query.dialog()).toBeInTheDocument();
    });

    it('pauses while the window is blurred', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add();
      await dispatch.blur(window);
      advance(5000);
      expect(query.dialog()).toBeInTheDocument();

      await dispatch.focus(window);
      advance(1000);
      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('pauses while the document is hidden', async () => {
      const { add, advance } = await renderWithTimers({ timeout: 1000 });
      const visibility = vi.spyOn(document, 'visibilityState', 'get');

      add();
      visibility.mockReturnValue('hidden');
      await dispatch(document, new Event('visibilitychange'));
      advance(5000);
      expect(query.dialog()).toBeInTheDocument();

      visibility.mockReturnValue('visible');
      await dispatch(document, new Event('visibilitychange'));
      advance(1000);
      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('stays paused when mounted in a hidden document', async () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add();
      advance(5000);

      expect(query.dialog()).toBeInTheDocument();
    });

    it('stays paused when mounted in an unfocused window', async () => {
      vi.spyOn(document, 'hasFocus').mockReturnValue(false);
      const { add, advance } = await renderWithTimers({ timeout: 1000 });

      add();
      advance(5000);
      expect(query.dialog()).toBeInTheDocument();

      await dispatch.focus(window);
      advance(1000);
      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('keeps the timer of a limited toast running so toasts close oldest first', async () => {
      const { add, advance } = await renderWithTimers({ limit: 1, timeout: 1000 });

      add({ title: 'First' });
      advance(500);
      add({ title: 'Second' });
      expect(query.dialog.all.hidden()).toHaveLength(2);

      advance(500);
      expect(query.dialog.all()).toHaveLength(1);
      expect(query.dialog('Second')).not.toHaveAttribute('data-limited');

      advance(500);
      expect(query.dialog.maybe.hidden()).toBeNull();
    });

    it('announces a limited toast only once it is promoted', async () => {
      const { add, advance } = await renderWithTimers({ limit: 1, timeout: 1000 });

      add({ title: 'First', timeout: 2000 });
      add({ title: 'Second' });

      advance(50);
      const [second, first] = query.status.all.hidden();
      expect(second).toHaveTextContent('Second');
      expect(first).toBeEmptyDOMElement();

      advance(1000);
      expect(query.dialog()).not.toHaveAttribute('data-limited');

      advance(50);
      expect(query.status()).toHaveTextContent('First');
    });
  });

  describe('limit', () => {
    it('marks toasts beyond the limit as limited and promotes them as others close', async () => {
      await renderToast({ limit: 2 });

      await click(query.button('Add toast'));
      await click(query.button('Add toast'));
      await click(query.button('Add toast'));

      const toasts = query.dialog.all.hidden();
      expect(toasts).toHaveLength(3);
      expect(toasts[0]).not.toHaveAttribute('data-limited');
      expect(toasts[1]).not.toHaveAttribute('data-limited');
      expect(toasts[2]).toHaveAttribute('data-limited', '');
      expect(toasts[1]).not.toHaveAttribute('inert');
      expect(toasts[2]).toHaveAttribute('inert');

      await click(query.button.all('Close')[0]);

      await waitFor(() => expect(query.dialog.all()).toHaveLength(2));
      for (const toast of query.dialog.all()) {
        expect(toast).not.toHaveAttribute('data-limited');
      }
    });

    it('does not count anchored toasts toward the limit', async () => {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider
          toastManager={manager}
          limit={1}
        >
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      act(() => {
        manager.add({ title: 'Saved' });
      });
      act(() => {
        manager.add({ title: 'Copied', positionerProps: { anchor: document.body } });
      });

      const toasts = query.dialog.all.hidden();
      expect(toasts).toHaveLength(2);
      for (const toast of toasts) {
        expect(toast).not.toHaveAttribute('data-limited');
      }
    });
  });

  describe('keyboard', () => {
    it('F6 moves focus into the viewport and Escape returns it', async () => {
      await renderToast();

      const trigger = query.button('Add toast');
      await click(trigger);
      expect(trigger).toHaveFocus();

      await press('F6');
      expect(query.dialog()).toHaveFocus();

      await press.Escape();
      await waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
      expect(trigger).toHaveFocus();
    });

    it('moves focus to the next toast when the focused one closes', async () => {
      await renderToast();

      await click(query.button('Add toast'));
      await click(query.button('Add toast'));
      const [first, second] = query.dialog.all();

      await focus(first);
      await press.Escape();

      await waitFor(() => expect(query.dialog.all()).toHaveLength(1));
      expect(second).toHaveFocus();
    });
  });

  describe('update and promise', () => {
    it('updates a toast in place', async () => {
      let manager: ToastManager | undefined;
      function Capture() {
        manager = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      let id = '';
      act(() => {
        id = manager?.add({ title: 'Before' }) ?? '';
      });
      act(() => {
        manager?.update(id, { title: 'After' });
      });

      expect(query.heading('After')).toBeInTheDocument();
    });

    it('promise shows loading then success', async () => {
      let manager: ToastManager | undefined;
      function Capture() {
        manager = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      let resolve: (value: string) => void = () => {};
      const promise = new Promise<string>(r => {
        resolve = r;
      });
      act(() => {
        void manager?.promise(promise, {
          loading: 'Saving…',
          success: value => `Saved ${value}`,
          error: 'Failed',
        });
      });

      expect(query.dialog()).toHaveAttribute('data-type', 'loading');
      expect(query.heading('Saving…')).toBeInTheDocument();

      await act(async () => {
        resolve('it');
        await promise;
      });

      expect(query.dialog()).toHaveAttribute('data-type', 'success');
      expect(query.heading('Saved it')).toBeInTheDocument();
    });

    it('promise shows error and rethrows', async () => {
      let manager: ToastManager | undefined;
      function Capture() {
        manager = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      const failure = new Error('nope');
      let result: Promise<unknown> | undefined;
      act(() => {
        result = manager?.promise(Promise.reject(failure), {
          loading: 'Saving…',
          success: 'Saved',
          error: error => (error instanceof Error ? error.message : 'Failed'),
        });
      });

      await expect(result).rejects.toBe(failure);
      await waitFor(() => expect(query.dialog()).toHaveAttribute('data-type', 'error'));
      expect(query.heading('nope')).toBeInTheDocument();
    });
  });

  describe('createToastManager', () => {
    it('adds toasts from outside React', async () => {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      let id = '';
      act(() => {
        id = manager.add({ title: 'External' });
      });
      expect(query.heading('External')).toBeInTheDocument();

      act(() => {
        manager.update(id, { title: 'Updated' });
      });
      expect(query.heading('Updated')).toBeInTheDocument();

      act(() => {
        manager.close(id);
      });
      return waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
    });

    it('shows toasts added before the provider mounted', async () => {
      const manager = Toast.createToastManager();
      manager.add({ title: 'Early' });

      await render(
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      expect(query.heading('Early')).toBeInTheDocument();
    });
  });

  describe('repeated add', () => {
    async function renderManaged() {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider
          toastManager={manager}
          timeout={1000}
        >
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      return manager;
    }

    it('updates the open toast in place instead of adding another', () => {
      const manager = Toast.createToastManager();
      manager.add({ id: 'copy', title: 'Copied' });
      manager.add({ title: 'Saved' });
      manager.add({ id: 'copy', title: 'Copied again' });

      const toasts = manager.getSnapshot();
      expect(toasts.map(t => t.title)).toEqual(['Saved', 'Copied again']);
      expect(toasts[1].repeatCount).toBe(1);
    });

    it('adds a closing toast again as a new toast', () => {
      const manager = Toast.createToastManager();
      manager.add({ id: 'copy', title: 'Copied' });
      manager.close('copy');
      manager.add({ id: 'copy', title: 'Copied' });

      const [toast] = manager.getSnapshot();
      expect(toast.transitionStatus).toBe('starting');
      expect(toast.repeatCount).toBeUndefined();
    });

    it('calls onRemove for a closing toast replaced by a new one', () => {
      const manager = Toast.createToastManager();
      const onRemove = vi.fn();
      manager.add({ id: 'copy', title: 'Copied', onRemove });
      manager.close('copy');
      manager.add({ id: 'copy', title: 'Copied' });

      expect(onRemove).toHaveBeenCalledTimes(1);
    });

    it('marks the root with data-repeated until its animation ends', async () => {
      const manager = await renderManaged();

      act(() => {
        manager.add({ id: 'copy', title: 'Copied' });
      });
      expect(query.dialog()).not.toHaveAttribute('data-repeated');

      act(() => {
        manager.add({ id: 'copy', title: 'Copied' });
      });

      await waitFor(() => expect(query.dialog()).toHaveAttribute('data-repeated', ''));
      await dispatch.animationEnd(query.dialog());
      expect(query.dialog()).not.toHaveAttribute('data-repeated');
    });

    it('restarts the timer', async () => {
      vi.useFakeTimers();
      const manager = await renderManaged();

      act(() => {
        manager.add({ id: 'copy', title: 'Copied' });
      });
      act(() => {
        vi.advanceTimersByTime(800);
      });
      act(() => {
        manager.add({ id: 'copy', title: 'Copied' });
      });
      act(() => {
        vi.advanceTimersByTime(800);
      });

      const openToasts = () => manager.getSnapshot().filter(t => t.transitionStatus !== 'ending');
      expect(openToasts()).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(openToasts()).toHaveLength(0);
    });
  });

  describe('announcing', () => {
    it('announces politely by default', async () => {
      await renderToast();

      await click(query.button('Add toast'));

      const status = await query.status.wait();
      expect(status).toHaveAttribute('aria-live', 'polite');
      await waitFor(() => expect(status).toHaveTextContent('Saved'));
    });

    it('announces assertively for high priority', async () => {
      await renderToast({}, { options: { priority: 'high' } });

      await click(query.button('Add toast'));

      const alert = await query.alert.wait();
      expect(alert).toHaveAttribute('aria-live', 'assertive');
    });
  });

  describe('close all and updater', () => {
    async function renderWithManager() {
      let captured: ToastManager | undefined;
      function Capture() {
        captured = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      return () => captured;
    }

    it('close without an id closes every toast', async () => {
      const manager = await renderWithManager();
      const onClose = vi.fn();

      act(() => {
        manager()?.add({ title: 'One', onClose });
        manager()?.add({ title: 'Two', onClose });
      });
      expect(query.dialog.all()).toHaveLength(2);

      act(() => {
        manager()?.close();
      });

      expect(onClose).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
    });

    it('close without an id returns focus to where it came from', async () => {
      let manager: ToastManager | undefined;
      function Capture() {
        manager = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Trigger />
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      const trigger = query.button('Add toast');
      await click(trigger);
      await click(trigger);
      await press('F6');
      expect(query.dialog.all()[0]).toHaveFocus();

      act(() => {
        manager?.close();
      });

      expect(trigger).toHaveFocus();
    });

    it('update accepts an updater function', async () => {
      const manager = await renderWithManager();

      let id = '';
      act(() => {
        id = manager()?.add({ title: 'Uploading', type: 'Uploading', data: { progress: 10 } }) ?? '';
      });
      act(() => {
        manager()?.update(id, toast => ({ title: `${toast.type ?? ''} 50%`, data: { ...toast.data, progress: 50 } }));
      });

      expect(query.heading('Uploading 50%')).toBeInTheDocument();
    });

    it('an external manager closes every toast without an id', async () => {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport>
            <ToastList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      act(() => {
        manager.add({ title: 'One' });
        manager.add({ title: 'Two' });
      });
      act(() => {
        manager.close();
      });

      await waitFor(() => expect(query.dialog.maybe.hidden()).toBeNull());
    });
  });

  describe('stacking', () => {
    function ContentList() {
      const { toasts } = Toast.useToastManager();
      return (
        <>
          {toasts.map(toast => (
            <Toast.Root
              key={toast.id}
              toast={toast}
            >
              <Toast.Content data-testid={`content-${toast.type ?? ''}`}>
                <Toast.Title />
              </Toast.Content>
            </Toast.Root>
          ))}
        </>
      );
    }

    async function renderStack() {
      let captured: ToastManager | undefined;
      function Capture() {
        captured = Toast.useToastManager();
        return null;
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport data-testid='viewport'>
            <ContentList />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      return () => captured;
    }

    it('exposes --toast-height and --toast-frontmost-height', async () => {
      const heights: Record<string, number> = { Old: 40, New: 64 };
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return heights[this.getAttribute('data-title') ?? ''] ?? 0;
      });
      let captured: ToastManager | undefined;
      function Capture() {
        captured = Toast.useToastManager();
        return null;
      }
      function TitledList() {
        const { toasts } = Toast.useToastManager();
        return (
          <>
            {toasts.map(toast => (
              <Toast.Root
                key={toast.id}
                toast={toast}
                data-title={toast.type}
              >
                <Toast.Title />
              </Toast.Root>
            ))}
          </>
        );
      }
      await render(
        <Toast.Provider>
          <Capture />
          <Toast.Viewport data-testid='viewport'>
            <TitledList />
          </Toast.Viewport>
        </Toast.Provider>,
      );

      act(() => {
        captured?.add({ title: 'Old', type: 'Old' });
      });
      act(() => {
        captured?.add({ title: 'New', type: 'New' });
      });

      const [newest, oldest] = query.dialog.all();
      expect(newest.style.getPropertyValue('--toast-height')).toBe('64px');
      expect(oldest.style.getPropertyValue('--toast-height')).toBe('40px');
      expect(newest.style.getPropertyValue('--toast-frontmost-height')).toBe('64px');
      expect(oldest.style.getPropertyValue('--toast-frontmost-height')).toBe('64px');
      expect(oldest.style.getPropertyValue('--toast-offset-y')).toBe('64px');
      expect(screen.getByTestId('viewport').style.getPropertyValue('--toast-frontmost-height')).toBe('64px');
    });

    it('marks Content behind the frontmost toast with data-behind', async () => {
      const manager = await renderStack();

      act(() => {
        manager()?.add({ title: 'Old', type: 'Old' });
      });
      act(() => {
        manager()?.add({ title: 'New', type: 'New' });
      });

      expect(screen.getByTestId('content-New')).not.toHaveAttribute('data-behind');
      expect(screen.getByTestId('content-Old')).toHaveAttribute('data-behind', '');
    });

    it('reflects the expanded state on Content', async () => {
      const manager = await renderStack();

      act(() => {
        manager()?.add({ title: 'New', type: 'New' });
      });
      expect(screen.getByTestId('content-New')).not.toHaveAttribute('data-expanded');

      await hover(screen.getByTestId('viewport'));
      expect(screen.getByTestId('content-New')).toHaveAttribute('data-expanded', '');
    });

    it('keeps anchored toasts out of the stack', async () => {
      const manager = await renderStack();

      act(() => {
        manager()?.add({ title: 'Old', type: 'Old' });
      });
      act(() => {
        manager()?.add({ title: 'Copied', type: 'Anchored', positionerProps: { anchor: document.body } });
      });

      const root = (type: string) => screen.getByTestId(`content-${type}`).closest('[role="dialog"]');
      expect(screen.getByTestId('content-Old')).not.toHaveAttribute('data-behind');
      expect(screen.getByTestId('content-Anchored')).not.toHaveAttribute('data-behind');
      expect(root('Old')).toHaveStyle({ '--toast-index': '0' });
      expect(root('Anchored')).toHaveStyle({ '--toast-index': '0' });

      act(() => {
        manager()?.add({ title: 'New', type: 'New' });
      });

      expect(screen.getByTestId('content-Old')).toHaveAttribute('data-behind', '');
      expect(root('Old')).toHaveStyle({ '--toast-index': '1' });
      expect(root('New')).toHaveStyle({ '--toast-index': '0' });
    });

    it('measures each toast at its natural height', async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.style.height === 'auto' ? 64 : 20;
      });
      const manager = await renderStack();

      act(() => {
        manager()?.add({ title: 'New', type: 'New' });
      });

      expect(query.dialog().style.getPropertyValue('--toast-height')).toBe('64px');
    });
  });

  describe('anchored', () => {
    function AnchoredList(props: Partial<React.ComponentProps<typeof Toast.Positioner>>) {
      const { toasts } = Toast.useToastManager();
      return (
        <>
          {toasts.map(toast => (
            <Toast.Positioner
              key={toast.id}
              toast={toast}
              data-testid='positioner'
              {...props}
            >
              <Toast.Root toast={toast}>
                <Toast.Arrow data-testid='arrow' />
                <Toast.Title />
              </Toast.Root>
            </Toast.Positioner>
          ))}
        </>
      );
    }

    function AnchoredTrigger(props: { positionerProps?: ToastObject['positionerProps'] }) {
      const manager = Toast.useToastManager();
      return (
        <button
          type='button'
          onClick={event =>
            manager.add({ title: 'Copied', positionerProps: { anchor: event.currentTarget, ...props.positionerProps } })
          }
        >
          Copy
        </button>
      );
    }

    const inView = new DOMRect(100, 100, 40, 20);

    function layOutAnchor(rect: DOMRect) {
      vi.spyOn(query.button('Copy'), 'getBoundingClientRect').mockReturnValue(rect);
    }

    async function renderAnchored(
      listProps: Partial<React.ComponentProps<typeof Toast.Positioner>> = {},
      positionerProps?: ToastObject['positionerProps'],
    ) {
      const result = await render(
        <Toast.Provider>
          <AnchoredTrigger positionerProps={positionerProps} />
          <Toast.Portal>
            <Toast.Viewport>
              <AnchoredList {...listProps} />
            </Toast.Viewport>
          </Toast.Portal>
        </Toast.Provider>,
      );
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);
      layOutAnchor(inView);
      return result;
    }

    it('wraps the toast in a positioned element that defaults to top center', async () => {
      await renderAnchored();

      await click(query.button('Copy'));

      const positioner = screen.getByTestId('positioner');
      expect(positioner).toContainElement(query.dialog('Copied'));
      expect(positioner).toHaveAttribute('data-side', 'top');
      expect(positioner).toHaveAttribute('data-align', 'center');
      expect(positioner.style.position).toBe('absolute');
    });

    it('takes side and align from its props', async () => {
      await renderAnchored({ side: 'bottom', align: 'end' });

      await click(query.button('Copy'));

      expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'bottom');
      expect(screen.getByTestId('positioner')).toHaveAttribute('data-align', 'end');
    });

    it('lets the toast positionerProps override its props', async () => {
      await renderAnchored({ side: 'bottom', align: 'end' }, { side: 'right', align: 'start' });

      await click(query.button('Copy'));

      expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'right');
      expect(screen.getByTestId('positioner')).toHaveAttribute('data-align', 'start');
    });

    it('renders an arrow carrying the side', async () => {
      await renderAnchored({ side: 'bottom' });

      await click(query.button('Copy'));

      expect(screen.getByTestId('arrow')).toHaveAttribute('data-side', 'bottom');
    });

    it('hides the toast while its anchor is not rendered and shows it again once it is', async () => {
      await renderAnchored();

      await click(query.button('Copy'));
      const positioner = screen.getByTestId('positioner');
      await waitFor(() => expect(positioner.style.transform).not.toBe(''));
      expect(positioner).not.toHaveAttribute('data-anchor-hidden');
      expect(query.dialog('Copied')).toBeVisible();

      layOutAnchor(new DOMRect(0, 0, 0, 0));
      await dispatch(window, new Event('resize'));
      await waitFor(() => expect(positioner).toHaveAttribute('data-anchor-hidden'));
      expect(positioner.style.visibility).toBe('hidden');

      layOutAnchor(inView);
      await dispatch(window, new Event('resize'));
      await waitFor(() => expect(positioner).not.toHaveAttribute('data-anchor-hidden'));
      expect(query.dialog('Copied')).toBeVisible();
    });

    it('unmounts the positioner once the toast is removed', async () => {
      await renderAnchored();

      await click(query.button('Copy'));
      await dispatch.keyDown(query.dialog(), { key: 'Escape' });

      await waitFor(() => expect(screen.queryByTestId('positioner')).not.toBeInTheDocument());
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations', async () => {
      await renderToast();

      await click(query.button('Add toast'));
      await query.dialog.wait();

      await expectAccessible(document.body);
    });
  });

  describe('context guard', () => {
    it('throws when used outside Provider', async () => {
      function Bad() {
        Toast.useToastManager();
        return null;
      }
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(render(<Bad />)).rejects.toThrow('<Toast.Provider>');
    });

    it('throws when Arrow is used outside Positioner', async () => {
      function List() {
        const { toasts } = Toast.useToastManager();
        return toasts.map(toast => (
          <Toast.Root
            key={toast.id}
            toast={toast}
          >
            <Toast.Arrow />
          </Toast.Root>
        ));
      }
      const manager = Toast.createToastManager();
      manager.add({ title: 'Hi' });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(
        render(
          <Toast.Provider toastManager={manager}>
            <List />
          </Toast.Provider>,
        ),
      ).rejects.toThrow('<Toast.Positioner>');
    });
  });
});
