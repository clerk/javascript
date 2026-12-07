import { act, cleanup, render as renderFirstFrame, screen } from '@testing-library/react';
import { createRef, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, dispatch, expectAccessible, paste, press, query, render, type } from '../../__tests__/testing';
import { DirectionProvider } from '../direction-provider';
import { TagInput } from './index';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, 'getAnimations');
});

function Tags() {
  const { tags } = TagInput.useTagInput();
  return (
    <>
      {tags.map(tag => (
        <TagInput.Tag
          key={tag.value}
          value={tag.value}
        >
          {tag.value}
          <TagInput.TagRemove />
        </TagInput.Tag>
      ))}
    </>
  );
}

function Harness(props: Partial<React.ComponentProps<typeof TagInput.Root>> = {}) {
  return (
    <TagInput.Root
      data-testid='root'
      {...props}
    >
      <TagInput.List aria-label='Emails'>
        <Tags />
      </TagInput.List>
      <TagInput.Input aria-label='Email' />
    </TagInput.Root>
  );
}

function input() {
  return query.textbox('Email');
}

function tag(value: string) {
  return screen.getByText(value, { selector: '[role="listitem"]' });
}

function tagValues() {
  return screen.queryAllByRole('listitem').map(el => el.getAttribute('data-value'));
}

function holdExitAnimations() {
  const finish: Array<() => void> = [];
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value(this: Element) {
      if (!this.hasAttribute('data-ending-style')) {
        return [];
      }
      return [
        {
          finished: new Promise<void>(resolve => {
            finish.push(resolve);
          }),
        },
      ];
    },
  });
  return async () => {
    await act(async () => {
      finish.splice(0).forEach(resolve => resolve());
      await Promise.resolve();
    });
  };
}

describe('TagInput', () => {
  describe('adding', () => {
    it('starts the entrance for a tag present on mount', () => {
      renderFirstFrame(<Harness defaultValue={['a@clerk.dev']} />);

      expect(tag('a@clerk.dev')).toHaveAttribute('data-starting-style');
    });

    it('adds the typed text as a tag on Enter and clears the input', async () => {
      const onValueChange = vi.fn();
      await render(<Harness onValueChange={onValueChange} />);

      await type('a@clerk.dev\n', input());

      expect(tagValues()).toEqual(['a@clerk.dev']);
      expect(input()).toHaveValue('');
      expect(onValueChange).toHaveBeenLastCalledWith(['a@clerk.dev']);
    });

    it('adds on a delimiter key', async () => {
      await render(<Harness />);

      await type('a@clerk.dev,b@clerk.dev,', input());

      expect(tagValues()).toEqual(['a@clerk.dev', 'b@clerk.dev']);
      expect(input()).toHaveValue('');
    });

    it('splits pasted text on delimiters and newlines', async () => {
      await render(<Harness />);

      await click(input());
      await paste('a@clerk.dev, b@clerk.dev\nc@clerk.dev');

      expect(tagValues()).toEqual(['a@clerk.dev', 'b@clerk.dev', 'c@clerk.dev']);
    });

    it('commits pending text on blur', async () => {
      await render(<Harness />);

      await type('a@clerk.dev', input());
      await press.Tab();

      expect(tagValues()).toEqual(['a@clerk.dev']);
    });

    it('reports the text not yet added as a tag', async () => {
      const onInputValueChange = vi.fn();
      await render(<Harness onInputValueChange={onInputValueChange} />);

      await type('a@clerk.dev,b@c', input());
      expect(onInputValueChange).toHaveBeenLastCalledWith('b@c');

      await press.Tab();
      expect(onInputValueChange).toHaveBeenLastCalledWith('');
    });

    it('shows the controlled input value and reports edits without applying them', async () => {
      const onInputValueChange = vi.fn();
      const { rerender } = await render(
        <Harness
          inputValue='a@clerk'
          onInputValueChange={onInputValueChange}
        />,
      );
      expect(input()).toHaveValue('a@clerk');

      await type('.', input());
      expect(onInputValueChange).toHaveBeenLastCalledWith('a@clerk.');
      expect(input()).toHaveValue('a@clerk');

      await rerender(
        <Harness
          inputValue=''
          onInputValueChange={onInputValueChange}
        />,
      );
      expect(input()).toHaveValue('');
      expect(tagValues()).toEqual([]);
    });

    it('ignores empty text and duplicates', async () => {
      await render(<Harness defaultValue={['a@clerk.dev']} />);

      await type('   \na@clerk.dev\n', input());

      expect(tagValues()).toEqual(['a@clerk.dev']);
    });

    it('does not commit on Enter while an IME composition is active', async () => {
      await render(<Harness />);

      await type('にほん', input());
      await dispatch.keyDown(input(), { key: 'Enter', isComposing: true });
      await dispatch.keyDown(input(), { key: 'Enter', keyCode: 229 });

      expect(tagValues()).toEqual([]);
      expect(input()).toHaveValue('にほん');
    });

    it('marks tags that fail validation as invalid', async () => {
      await render(<Harness validate={value => value.includes('@')} />);

      await type('nope\na@clerk.dev\n', input());

      expect(tag('nope')).toHaveAttribute('data-invalid', '');
      expect(tag('a@clerk.dev')).not.toHaveAttribute('data-invalid');
    });
  });

  describe('removing', () => {
    it('removes a tag with its remove button and returns focus to the input', async () => {
      await render(<Harness defaultValue={['a@clerk.dev', 'b@clerk.dev']} />);

      await click(query.button('Remove a@clerk.dev'));

      expect(tagValues()).toEqual(['b@clerk.dev']);
      expect(input()).toHaveFocus();
    });

    it('keeps a removed tag rendered until its exit animation finishes', async () => {
      const finishExits = holdExitAnimations();
      const onValueChange = vi.fn();
      await render(
        <Harness
          defaultValue={['a@clerk.dev', 'b@clerk.dev']}
          onValueChange={onValueChange}
        />,
      );

      await click(query.button('Remove a@clerk.dev'));

      expect(onValueChange).toHaveBeenLastCalledWith(['b@clerk.dev']);
      expect(tagValues()).toEqual(['b@clerk.dev']);
      const exiting = document.querySelector('[data-value="a@clerk.dev"]');
      expect(exiting).toHaveAttribute('data-ending-style', '');
      expect(exiting).toHaveAttribute('inert');

      await finishExits();

      expect(document.querySelector('[data-value="a@clerk.dev"]')).toBeNull();
    });

    it('restores a tag re-added mid-exit', async () => {
      const finishExits = holdExitAnimations();
      await render(<Harness defaultValue={['a@clerk.dev']} />);

      await click(query.button('Remove a@clerk.dev'));
      await type('a@clerk.dev\n', input());
      await finishExits();

      expect(tagValues()).toEqual(['a@clerk.dev']);
    });

    it('keeps an exiting tag in its original position', async () => {
      holdExitAnimations();
      await render(<Harness defaultValue={['a', 'b', 'c']} />);

      await click(query.button('Remove b'));
      await type('d\n', input());

      const rendered = Array.from(document.querySelectorAll('[data-value]')).map(el => el.getAttribute('data-value'));
      expect(rendered).toEqual(['a', 'b', 'c', 'd']);
    });
  });

  describe('deferred updates', () => {
    function DeferredHarness({ defaultValue }: { defaultValue: string[] }) {
      const [value, setValue] = useState(defaultValue);
      return (
        <TagInput.Root
          value={value}
          onValueChange={next => {
            pending.push(() => flushSync(() => setValue(next)));
          }}
        >
          <TagInput.List aria-label='Emails'>
            <PresentTags />
          </TagInput.List>
          <TagInput.Input aria-label='Email' />
        </TagInput.Root>
      );
    }

    function PresentTags() {
      const { tags } = TagInput.useTagInput();
      return (
        <>
          {tags
            .filter(tag => tag.present)
            .map(tag => (
              <TagInput.Tag
                key={tag.value}
                value={tag.value}
              >
                {tag.value}
                <TagInput.TagRemove />
              </TagInput.Tag>
            ))}
          <output>{tags.map(tag => tag.value).join('|')}</output>
        </>
      );
    }

    const pending: Array<() => void> = [];

    function flushPending() {
      act(() => {
        pending.splice(0).forEach(update => update());
      });
    }

    it('drops a removed tag once the consumer stops rendering it', async () => {
      await render(<DeferredHarness defaultValue={['a', 'b']} />);

      await click(query.button('Remove a'));
      expect(tagValues()).toEqual(['a', 'b']);

      flushPending();

      expect(tagValues()).toEqual(['b']);
      expect(query.status()).toHaveTextContent(/^b$/);
    });
  });

  describe('keyboard', () => {
    it('moves focus to the last tag on Backspace in an empty input, then removes it', async () => {
      await render(<Harness defaultValue={['a', 'b']} />);

      await click(input());
      await press.Backspace();

      expect(tag('b')).toHaveFocus();
      expect(tagValues()).toEqual(['a', 'b']);

      await press.Backspace();

      expect(tagValues()).toEqual(['a']);
      expect(tag('a')).toHaveFocus();
    });

    it('does not leave the input on Backspace when the caret is not at the start', async () => {
      await render(<Harness defaultValue={['a']} />);

      await type('xy\b', input());

      expect(input()).toHaveFocus();
      expect(input()).toHaveValue('x');
    });

    it('claims the previous key on the first tag, without letting it scroll the page', async () => {
      await render(<Harness defaultValue={['a']} />);
      tag('a').focus();
      expect(await dispatch.keyDown(tag('a'), { key: 'ArrowLeft' })).toBe(false);
      expect(tag('a')).toHaveFocus();
    });

    it('moves between tags and back to the input with arrow keys', async () => {
      await render(<Harness defaultValue={['a', 'b']} />);

      await click(input());
      await press.ArrowLeft();
      expect(tag('b')).toHaveFocus();

      await press.ArrowLeft();
      expect(tag('a')).toHaveFocus();

      await press.ArrowLeft();
      expect(tag('a')).toHaveFocus();

      await press.ArrowRight();
      await press.ArrowRight();
      expect(input()).toHaveFocus();
    });

    it('keeps arrow-key navigation when a tag handler stops propagation', async () => {
      await render(
        <TagInput.Root defaultValue={['a', 'b']}>
          <TagInput.List aria-label='Emails'>
            {['a', 'b'].map(value => (
              <TagInput.Tag
                key={value}
                value={value}
                onKeyDown={event => event.stopPropagation()}
              >
                {value}
              </TagInput.Tag>
            ))}
          </TagInput.List>
          <TagInput.Input aria-label='Email' />
        </TagInput.Root>,
      );

      await click(input());
      await press.ArrowLeft();
      await press.ArrowLeft();
      expect(tag('a')).toHaveFocus();

      await press.ArrowRight();
      await press.ArrowRight();
      expect(input()).toHaveFocus();
    });

    it('follows reading order in RTL', async () => {
      await render(
        <DirectionProvider direction='rtl'>
          <Harness defaultValue={['a', 'b']} />
        </DirectionProvider>,
      );

      await click(input());
      await press.ArrowRight();
      expect(tag('b')).toHaveFocus();

      await press.ArrowLeft();
      expect(input()).toHaveFocus();
    });

    it('jumps to the first and last tag with Home and End', async () => {
      await render(<Harness defaultValue={['a', 'b', 'c']} />);

      await click(input());
      await press.ArrowLeft();
      await press.Home();
      expect(tag('a')).toHaveFocus();

      await press.End();
      expect(tag('c')).toHaveFocus();
    });

    it('removes a focused tag with Delete and focuses the next one', async () => {
      await render(<Harness defaultValue={['a', 'b', 'c']} />);

      await click(input());
      await press.ArrowLeft();
      await press.Home();
      await press('Delete');

      expect(tagValues()).toEqual(['b', 'c']);
      expect(tag('b')).toHaveFocus();

      await press.End();
      await press('Delete');

      expect(tagValues()).toEqual(['b']);
      expect(input()).toHaveFocus();
    });

    it('skips exiting tags when moving focus', async () => {
      holdExitAnimations();
      await render(<Harness defaultValue={['a', 'b', 'c']} />);

      await click(input());
      await press.ArrowLeft();
      await press.ArrowLeft();
      await press.Backspace();
      expect(tag('a')).toHaveFocus();

      await press.ArrowRight();
      expect(tag('c')).toHaveFocus();
    });

    it('keeps tags out of the tab order so the field is one tab stop', async () => {
      await render(
        <>
          <button type='button'>before</button>
          <Harness defaultValue={['a', 'b']} />
        </>,
      );

      await click(query.button('before'));
      await press.Tab();

      expect(input()).toHaveFocus();
    });
  });

  describe('focusableWhenDisabled', () => {
    async function pendingWithDraft() {
      const onValueChange = vi.fn();
      const { rerender } = await render(
        <Harness
          name='emails'
          defaultValue={['a']}
          onValueChange={onValueChange}
          focusableWhenDisabled
        />,
      );
      await type('draft', input());
      await rerender(
        <Harness
          name='emails'
          defaultValue={['a']}
          onValueChange={onValueChange}
          focusableWhenDisabled
          disabled
        />,
      );
      return { onValueChange };
    }

    it('keeps the focused input focused and read-only', async () => {
      await pendingWithDraft();

      expect(input()).toHaveFocus();
      expect(input()).not.toBeDisabled();
      expect(input()).toHaveAttribute('readonly');
      expect(input()).toHaveAttribute('aria-disabled', 'true');
      expect(query.button('Remove a')).toBeDisabled();
      expect(document.querySelector('input[name="emails"]')).toBeDisabled();
    });

    it('does not add tags from typing, paste, Enter or blur', async () => {
      const { onValueChange } = await pendingWithDraft();

      await type('x,');
      await dispatch.paste(input(), { clipboardData: { getData: () => 'b,c' } });
      await press.Enter();
      await press.Tab();

      expect(onValueChange).not.toHaveBeenCalled();
      expect(tagValues()).toEqual(['a']);
      expect(input()).toHaveValue('draft');
    });

    it('stays natively disabled without the option', async () => {
      await render(<Harness disabled />);

      expect(input()).toBeDisabled();
      expect(input()).not.toHaveAttribute('readonly');
    });
  });

  describe('root', () => {
    it('focuses the input when the empty area of the root is pressed', async () => {
      await render(<Harness defaultValue={['a']} />);

      await click(screen.getByTestId('root'));

      expect(input()).toHaveFocus();
    });

    it('forwards refs on Root and List', async () => {
      const rootRef = createRef<HTMLDivElement>();
      const listRef = createRef<HTMLDivElement>();
      await render(
        <TagInput.Root ref={rootRef}>
          <TagInput.List
            ref={listRef}
            aria-label='Emails'
          />
          <TagInput.Input aria-label='Email' />
        </TagInput.Root>,
      );

      expect(rootRef.current).toBeInstanceOf(HTMLDivElement);
      expect(listRef.current).toHaveAttribute('role', 'list');
    });

    it('supports a controlled value', async () => {
      function Controlled() {
        const [value, setValue] = useState(['a']);
        return (
          <>
            <Harness
              value={value}
              onValueChange={setValue}
            />
            <output>{value.join('|')}</output>
          </>
        );
      }
      await render(<Controlled />);

      await type('b\n', input());

      expect(query.status()).toHaveTextContent('a|b');
    });

    it.each([
      { operation: 'add', expected: ['first', 'second', 'third'] },
      { operation: 'remove', expected: ['second'] },
    ])(
      'uses the new controlled tags when a child calls $operation in a layout effect',
      async ({ operation, expected }) => {
        const onValueChange = vi.fn();

        function EditTags() {
          const { value, add, remove } = TagInput.useTagInput();
          useLayoutEffect(() => {
            if (!value.includes('second')) {
              return;
            }
            if (operation === 'add') {
              add(['third']);
            } else {
              remove('first', 'input');
            }
          }, [value, add, remove]);
          return null;
        }

        function Controlled({ value }: { value: string[] }) {
          return (
            <TagInput.Root
              value={value}
              onValueChange={onValueChange}
            >
              <EditTags />
            </TagInput.Root>
          );
        }

        const { rerender } = await render(<Controlled value={['first']} />);
        await rerender(<Controlled value={['first', 'second']} />);

        expect(onValueChange).toHaveBeenCalledExactlyOnceWith(expected);
      },
    );

    it('does not restore an add that a controlled parent rejected', async () => {
      function Capped() {
        const [value, setValue] = useState(['a', 'b']);
        return (
          <Harness
            value={value}
            onValueChange={next => {
              if (next.length <= 2) {
                setValue(next);
              }
            }}
          />
        );
      }
      await render(<Capped />);

      await type('c\n', input());
      await click(query.button('Remove a'));

      expect(tagValues()).toEqual(['b']);
    });

    it('submits one hidden input per tag under name', async () => {
      await render(
        <form data-testid='form'>
          <Harness
            name='emails'
            defaultValue={['a', 'b']}
          />
        </form>,
      );

      const form = screen.getByTestId('form');
      if (!(form instanceof HTMLFormElement)) {
        throw new Error('expected a form');
      }
      expect(new FormData(form).getAll('emails')).toEqual(['a', 'b']);
    });

    it('submits to the form named by form', async () => {
      await render(
        <>
          <form
            id='invite'
            data-testid='form'
          />
          <Harness
            name='emails'
            form='invite'
            defaultValue={['a', 'b']}
          />
        </>,
      );

      const form = screen.getByTestId('form');
      if (!(form instanceof HTMLFormElement)) {
        throw new Error('expected a form');
      }
      expect(new FormData(form).getAll('emails')).toEqual(['a', 'b']);
    });

    it('blocks editing when disabled', async () => {
      await render(
        <Harness
          disabled
          defaultValue={['a']}
        />,
      );

      expect(input()).toBeDisabled();
      expect(query.button('Remove a')).toBeDisabled();
      expect(screen.getByTestId('root')).toHaveAttribute('data-disabled', '');
      await click(query.button('Remove a'));
      expect(tagValues()).toEqual(['a']);
    });

    it('has no axe violations', async () => {
      const { container } = await render(<Harness defaultValue={['a', 'b']} />);
      await expectAccessible(container);
    });
  });
});
