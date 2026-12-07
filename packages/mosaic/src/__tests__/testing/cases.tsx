import { cleanup } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  advance,
  clear,
  click,
  dispatch,
  doubleClick,
  expectAccessible,
  focus,
  hover,
  mouseDown,
  mouseUp,
  paste,
  press,
  query,
  render,
  selectOption,
  tap,
  type,
  upload,
} from './index';

function NextFrameMenu() {
  const [open, setOpen] = useState(false);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        ref={setTrigger}
        aria-expanded={open}
        onClick={() => requestAnimationFrame(() => setOpen(true))}
      >
        Options
      </button>
      {open &&
        createPortal(
          <Popup
            onClose={() => {
              setOpen(false);
              trigger?.focus();
            }}
          />,
          document.body,
        )}
    </>
  );
}

function Popup({ onClose }: { onClose: () => void }) {
  const [first, setFirst] = useState<HTMLDivElement | null>(null);
  useEffect(() => first?.focus(), [first]);
  return (
    <div
      role='menu'
      aria-label='Options'
      tabIndex={-1}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          onClose();
        }
        if (event.key === 'ArrowDown' && event.target instanceof HTMLElement) {
          const next = event.target.nextElementSibling;
          if (next instanceof HTMLElement) {
            next.focus();
          }
        }
      }}
    >
      <div
        ref={setFirst}
        role='menuitem'
        tabIndex={-1}
      >
        Edit
      </div>
      <div
        role='menuitem'
        tabIndex={-1}
      >
        Delete
      </div>
    </div>
  );
}

function Countdown() {
  const [seconds, setSeconds] = useState(3);
  useEffect(() => {
    if (seconds === 0) {
      return;
    }
    const timeout = setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => clearTimeout(timeout);
  }, [seconds]);
  return (
    <button onClick={() => setSeconds(3)}>
      <span>{`Resend in ${seconds}`}</span>
    </button>
  );
}

export function describeTestingHelpers() {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('render', () => {
    it('resolves once content shown on the next frame is in the document', async () => {
      function Deferred() {
        const [shown, setShown] = useState(false);
        useEffect(() => {
          const frame = requestAnimationFrame(() => setShown(true));
          return () => cancelAnimationFrame(frame);
        }, []);
        return shown ? <p>Ready</p> : null;
      }

      await render(<Deferred />);

      expect(query.text('Ready')).toBeTruthy();
    });

    it('resolves rerender once content shown on the next frame is in the document', async () => {
      function Deferred({ label }: { label: string }) {
        const [shown, setShown] = useState('');
        useEffect(() => {
          const frame = requestAnimationFrame(() => setShown(label));
          return () => cancelAnimationFrame(frame);
        }, [label]);
        return <p>{shown}</p>;
      }
      const { rerender } = await render(<Deferred label='First' />);

      await rerender(<Deferred label='Second' />);

      expect(query.text('Second')).toBeTruthy();
    });
  });

  describe('click', () => {
    it('renders a state update from a native click listener before the event finishes, as a browser does', async () => {
      let seen = '';
      function Toggle() {
        const [on, setOn] = useState(false);
        const [button, setButton] = useState<HTMLButtonElement | null>(null);
        useEffect(() => {
          const turnOn = () => setOn(true);
          button?.addEventListener('click', turnOn);
          return () => button?.removeEventListener('click', turnOn);
        }, [button]);
        return <button ref={setButton}>{on ? 'On' : 'Off'}</button>;
      }
      await render(<Toggle />);
      const button = query.button('Off');
      document.addEventListener(
        'click',
        () => {
          queueMicrotask(() => {
            seen = button.textContent ?? '';
          });
        },
        { once: true },
      );

      await click(button);

      expect(seen).toBe('On');
    });

    it('resolves once a popup that opens on the next frame is in the document', async () => {
      await render(<NextFrameMenu />);

      await click(query.button('Options'));

      expect(query.menu('Options')).toBeTruthy();
    });

    it('rejects when the element does not take pointer events', async () => {
      await render(<button style={{ pointerEvents: 'none' }}>Hidden</button>);

      await expect(click(query.button('Hidden'))).rejects.toMatchObject({
        message: expect.stringMatching(/pointer-events/),
      });
    });

    it('does not log a React act warning when the click updates state on a later frame', async () => {
      const error = vi.spyOn(console, 'error');
      await render(<NextFrameMenu />);

      await click(query.button('Options'));

      expect(error).not.toHaveBeenCalled();
    });

    it('holds the given modifier keys for the click and releases them after', async () => {
      const clicks: string[] = [];
      await render(
        <button onClick={event => clicks.push(`${event.shiftKey}-${event.ctrlKey}-${event.metaKey}-${event.altKey}`)}>
          Row
        </button>,
      );

      await click(query.button('Row'), { shiftKey: true, metaKey: true });
      await click(query.button('Row'));

      expect(clicks).toEqual(['true-false-true-false', 'false-false-false-false']);
    });
  });

  describe('doubleClick', () => {
    it('fires two clicks and then a double click in one gesture', async () => {
      const events: string[] = [];
      await render(
        <button
          onClick={event => events.push(`click-${event.detail}`)}
          onDoubleClick={() => events.push('dblclick')}
        >
          Row
        </button>,
      );

      await doubleClick(query.button('Row'));

      expect(events).toEqual(['click-1', 'click-2', 'dblclick']);
    });
  });

  describe('selectOption', () => {
    it('chooses an option on a native select and fires change', async () => {
      const onChange = vi.fn();
      await render(
        <label>
          Size
          <select
            defaultValue='10'
            onChange={event => onChange(event.currentTarget.value)}
          >
            <option value='10'>10</option>
            <option value='25'>25</option>
          </select>
        </label>,
      );

      await selectOption(query.combobox('Size'), '25');

      expect(onChange).toHaveBeenCalledWith('25');
      expect(query.combobox('Size')).toHaveValue('25');
    });
  });

  describe('press', () => {
    it('moves focus with arrow keys and returns it to the trigger on Escape', async () => {
      await render(<NextFrameMenu />);
      await click(query.button('Options'));
      expect(document.activeElement).toBe(query.menuitem('Edit'));

      await press.ArrowDown();
      expect(document.activeElement).toBe(query.menuitem('Delete'));

      await press.Escape();
      expect(query.menu.maybe('Options')).toBeNull();
      expect(document.activeElement).toBe(query.button('Options'));
    });

    it('moves focus to the next tab stop on Tab and back on ShiftTab', async () => {
      await render(
        <>
          <button>First</button>
          <button>Second</button>
        </>,
      );
      query.button('First').focus();

      await press.Tab();
      expect(document.activeElement).toBe(query.button('Second'));

      await press.ShiftTab();
      expect(document.activeElement).toBe(query.button('First'));
    });

    it('types a printable key into the focused field', async () => {
      await render(<input aria-label='Code' />);
      query.textbox('Code').focus();

      await press('7');

      expect(query.textbox('Code')).toHaveProperty('value', '7');
    });

    it('holds the given modifier keys for the press and releases them after', async () => {
      const keys: string[] = [];
      await render(
        <input
          aria-label='Code'
          onKeyDown={event =>
            keys.push(`${event.key}:${event.shiftKey}-${event.ctrlKey}-${event.metaKey}-${event.altKey}`)
          }
        />,
      );
      query.textbox('Code').focus();

      await press('a', { ctrlKey: true });
      await press.End({ shiftKey: true, altKey: true });
      await press.Space();

      expect(keys.filter(key => !/^(Control|Shift|Alt|Meta):/.test(key))).toEqual([
        'a:false-true-false-false',
        'End:true-false-false-true',
        ' :false-false-false-false',
      ]);
    });
  });

  describe('type', () => {
    it('types into the given field', async () => {
      await render(<input aria-label='Email' />);

      await type('ada@example.com', query.textbox('Email'));

      expect(query.textbox('Email')).toHaveProperty('value', 'ada@example.com');
    });

    it('presses Backspace for \\b, Delete for \\x7f, Enter for \\n and Tab for \\t', async () => {
      const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
      await render(
        <form onSubmit={onSubmit}>
          <input aria-label='Code' />
          <button>Next</button>
        </form>,
      );

      await type('abcd\b', query.textbox('Code'));
      expect(query.textbox('Code')).toHaveProperty('value', 'abc');

      await press.Home();
      await type('\x7f');
      expect(query.textbox('Code')).toHaveProperty('value', 'bc');

      await type('\n');
      expect(onSubmit).toHaveBeenCalledOnce();

      await type('\t');
      expect(document.activeElement).toBe(query.button('Next'));
    });
  });

  describe('clear', () => {
    it('deletes the whole value of a field, as select all and Backspace would', async () => {
      const onChange = vi.fn();
      await render(
        <input
          aria-label='Email'
          defaultValue='ada@example.com'
          onChange={event => onChange(event.target.value)}
        />,
      );

      await clear(query.textbox('Email'));

      expect(query.textbox('Email')).toHaveProperty('value', '');
      expect(onChange).toHaveBeenLastCalledWith('');
    });
  });

  describe('paste', () => {
    it('pastes text into the given field', async () => {
      const onPaste = vi.fn();
      await render(
        <input
          aria-label='Code'
          onPaste={event => onPaste(event.clipboardData.getData('text'))}
        />,
      );

      await paste('123456', query.textbox('Code'));

      expect(onPaste).toHaveBeenCalledWith('123456');
      expect(query.textbox('Code')).toHaveProperty('value', '123456');
    });
  });

  describe('upload', () => {
    it('chooses files on a file input', async () => {
      const onChange = vi.fn();
      await render(
        <label>
          Avatar
          <input
            type='file'
            onChange={event => onChange(Array.from(event.target.files ?? [], file => file.name))}
          />
        </label>,
      );

      await upload(query.labeled('Avatar'), new File(['x'], 'avatar.png', { type: 'image/png' }));

      expect(onChange).toHaveBeenCalledWith(['avatar.png']);
    });
  });

  describe('hover', () => {
    it('fires pointer enter on the element', async () => {
      const onPointerEnter = vi.fn();
      await render(<button onPointerEnter={onPointerEnter}>Info</button>);

      await hover(query.button('Info'));

      expect(onPointerEnter).toHaveBeenCalledOnce();
    });

    it('leaves the element the pointer was on before', async () => {
      const onPointerLeave = vi.fn();
      await render(
        <>
          <button onPointerLeave={onPointerLeave}>Info</button>
          <button>Help</button>
        </>,
      );

      await hover(query.button('Info'));
      await hover(query.button('Help'));

      expect(onPointerLeave).toHaveBeenCalledOnce();
    });

    it('moves the pointer to the given coordinates', async () => {
      const moves: Array<[number, number]> = [];
      await render(<button onPointerMove={event => moves.push([event.clientX, event.clientY])}>Info</button>);

      await hover(query.button('Info'), { clientX: 12, clientY: 34 });

      expect(moves.at(-1)).toEqual([12, 34]);
    });
  });

  describe('mouseDown and mouseUp', () => {
    it('holds a press until it is released', async () => {
      const onPointerDown = vi.fn();
      const onPointerUp = vi.fn();
      await render(
        <button
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          Hold
        </button>,
      );

      await mouseDown(query.button('Hold'));
      expect(onPointerDown).toHaveBeenCalledOnce();
      expect(onPointerUp).not.toHaveBeenCalled();

      await mouseUp(query.button('Hold'));
      expect(onPointerUp).toHaveBeenCalledOnce();
    });

    it('resolves once a popup that opens on the next frame is in the document', async () => {
      await render(<NextFrameMenu />);

      await mouseDown(query.button('Options'));
      await mouseUp(query.button('Options'));

      expect(query.menu('Options')).toBeTruthy();
    });
  });

  describe('tap', () => {
    it('presses with a touch pointer and clicks', async () => {
      const pointerTypes: string[] = [];
      const onClick = vi.fn();
      await render(
        <button
          onPointerDown={event => pointerTypes.push(event.pointerType)}
          onClick={onClick}
        >
          Open
        </button>,
      );

      await tap(query.button('Open'));

      expect(pointerTypes).toEqual(['touch']);
      expect(onClick).toHaveBeenCalledOnce();
    });
  });

  describe('focus', () => {
    it('focuses the element and lets React render what the focus caused', async () => {
      function Field() {
        const [focused, setFocused] = useState(false);
        return (
          <>
            <input
              aria-label='Name'
              onFocus={() => requestAnimationFrame(() => setFocused(true))}
            />
            {focused ? <p>Editing</p> : null}
          </>
        );
      }
      await render(<Field />);

      await focus(query.textbox('Name'));

      expect(document.activeElement).toBe(query.textbox('Name'));
      expect(query.text('Editing')).toBeTruthy();
    });
  });

  describe('dispatch', () => {
    it('fires one event with its init and resolves after the DOM settles', async () => {
      function Zoom() {
        const [deltas, setDeltas] = useState<number[]>([]);
        return (
          <div
            role='img'
            aria-label='Photo'
            onWheel={event => {
              const delta = event.deltaY;
              requestAnimationFrame(() => setDeltas(previous => [...previous, delta]));
            }}
          >
            {deltas.join(',')}
          </div>
        );
      }
      await render(<Zoom />);

      await dispatch.wheel(query.img('Photo'), { deltaY: -40 });

      expect(query.img('Photo')).toHaveTextContent('-40');
    });

    it('resolves to false when a handler prevents the default', async () => {
      await render(
        <>
          <input
            aria-label='Kept'
            onKeyDown={event => event.preventDefault()}
          />
          <input aria-label='Free' />
        </>,
      );

      expect(await dispatch.keyDown(query.textbox('Kept'), { key: 'ArrowUp' })).toBe(false);
      expect(await dispatch.keyDown(query.textbox('Free'), { key: 'ArrowUp' })).toBe(true);
    });

    it('fires an event you build yourself', async () => {
      const onSelect = vi.fn();
      await render(<p ref={node => node?.addEventListener('selectstart', onSelect)}>Text</p>);

      await dispatch(query.text('Text'), new Event('selectstart', { bubbles: true }));

      expect(onSelect).toHaveBeenCalledOnce();
    });
  });

  describe('fake timers', () => {
    it('lets actions run without moving the clock', async () => {
      vi.useFakeTimers();
      const start = Date.now();
      await render(<Countdown />);

      await click(query.button('Resend in 3'));

      await mouseDown(query.button('Resend in 3'));
      await mouseUp(query.button('Resend in 3'));

      expect(Date.now()).toBe(start);
      expect(query.button('Resend in 3')).toBeTruthy();
    });

    it('advances time and lets React render the result', async () => {
      vi.useFakeTimers();
      await render(<Countdown />);

      await advance(2000);

      expect(query.button('Resend in 1')).toBeTruthy();
    });

    it('rejects advance when fake timers are off', async () => {
      await expect(advance(1000)).rejects.toMatchObject({ message: expect.stringMatching(/vi\.useFakeTimers/) });
    });
  });

  describe('query', () => {
    it('throws when a role query finds nothing, and maybe returns null', async () => {
      await render(<p>Nothing here</p>);

      expect(() => query.dialog('Settings')).toThrow();
      expect(query.dialog.maybe('Settings')).toBeNull();
    });

    it('returns every match from all', async () => {
      await render(
        <>
          <button>One</button>
          <button>Two</button>
        </>,
      );

      expect(query.button.all()).toHaveLength(2);
      expect(query.button.all('Three')).toEqual([]);
    });

    it('matches every name against a global or sticky RegExp', async () => {
      await render(
        <>
          <button>Save</button>
          <button>Save</button>
        </>,
      );

      expect(query.button.all(/Save/g)).toHaveLength(2);
      expect(query.button.all(/Save/y)).toHaveLength(2);
    });

    it('waits for content portaled in after the action settled', async () => {
      function Late() {
        const [shown, setShown] = useState(false);
        useEffect(() => {
          const timeout = setTimeout(() => setShown(true), 50);
          return () => clearTimeout(timeout);
        }, []);
        return shown
          ? createPortal(
              <div
                role='dialog'
                aria-label='Settings'
              />,
              document.body,
            )
          : null;
      }
      await render(<Late />);

      expect(await query.dialog.wait('Settings')).toBeTruthy();
    });

    it('scopes queries to an element with within', async () => {
      await render(
        <>
          <section aria-label='Account'>
            <button>Remove</button>
          </section>
          <section aria-label='Billing'>
            <button>Remove</button>
          </section>
        </>,
      );

      const billing = query.within(query.region('Billing'));

      expect(billing.button('Remove').closest('section')).toBe(query.region('Billing'));
    });

    it('skips elements a user cannot reach behind inert content', async () => {
      await render(
        <>
          <div {...{ inert: '' }}>
            <button>Save</button>
            <button>Cancel</button>
          </div>
          <button>Save</button>
        </>,
      );

      expect(query.button('Save').closest('[inert]')).toBeNull();
      expect(query.button.maybe('Cancel')).toBeNull();
      expect(query.button.all()).toHaveLength(1);
    });

    it('finds hidden and inert elements with hidden', async () => {
      await render(
        <>
          <div {...{ inert: '' }}>
            <button>Save</button>
          </div>
          <div hidden>
            <button>Cancel</button>
          </div>
        </>,
      );

      expect(query.button.maybe('Cancel')).toBeNull();
      expect(query.button.hidden('Cancel')).toBeTruthy();
      expect(query.button.hidden('Save')).toBeTruthy();
      expect(query.button.maybe.hidden('Cancel')).toBeTruthy();
      expect(query.button.all.hidden()).toHaveLength(2);
      expect(await query.button.wait.hidden('Cancel')).toBeTruthy();
    });

    it('finds fields by label and elements by text', async () => {
      await render(
        <label>
          Password
          <input type='password' />
        </label>,
      );

      expect(query.labeled('Password')).toBeInstanceOf(HTMLInputElement);
      expect(query.text('Password')).toBeTruthy();
    });
  });

  describe('expectAccessible', () => {
    it('passes for accessible markup', async () => {
      const { container } = await render(<button>Save</button>);

      await expectAccessible(container);
    });

    it('fails with the rule id and the offending element', async () => {
      const { container } = await render(<button />);

      await expect(expectAccessible(container)).rejects.toMatchObject({
        message: expect.stringMatching(/button-name[\s\S]*<button>/),
      });
    });
  });
}
