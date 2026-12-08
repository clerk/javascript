import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DirectionProvider } from '../direction-provider';
import { axe } from '../test-utils/axe';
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
          <TagInput.TagRemove aria-label={`Remove ${tag.value}`} />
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
  return screen.getByRole('textbox', { name: 'Email' });
}

function tag(value: string) {
  return screen.getByText(value, { selector: '[data-value]' });
}

function tagValues() {
  return Array.from(document.querySelectorAll('[data-value]:not([aria-hidden="true"])')).map(el =>
    el.getAttribute('data-value'),
  );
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
      render(<Harness defaultValue={['a@clerk.dev']} />);

      expect(tag('a@clerk.dev')).toHaveAttribute('data-starting-style');
    });

    it('adds the typed text as a tag on Enter and clears the input', async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      render(<Harness onValueChange={onValueChange} />);

      await user.type(input(), 'a@clerk.dev{Enter}');

      expect(tagValues()).toEqual(['a@clerk.dev']);
      expect(input()).toHaveValue('');
      expect(onValueChange).toHaveBeenLastCalledWith(['a@clerk.dev']);
    });

    it('adds on a delimiter key', async () => {
      const user = userEvent.setup();
      render(<Harness />);

      await user.type(input(), 'a@clerk.dev,b@clerk.dev,');

      expect(tagValues()).toEqual(['a@clerk.dev', 'b@clerk.dev']);
      expect(input()).toHaveValue('');
    });

    it('splits pasted text on delimiters and newlines', async () => {
      const user = userEvent.setup();
      render(<Harness />);

      await user.click(input());
      await user.paste('a@clerk.dev, b@clerk.dev\nc@clerk.dev');

      expect(tagValues()).toEqual(['a@clerk.dev', 'b@clerk.dev', 'c@clerk.dev']);
    });

    it('commits pending text on blur', async () => {
      const user = userEvent.setup();
      render(<Harness />);

      await user.type(input(), 'a@clerk.dev');
      await user.tab();

      expect(tagValues()).toEqual(['a@clerk.dev']);
    });

    it('reports the text not yet added as a tag', async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(<Harness onInputValueChange={onInputValueChange} />);

      await user.type(input(), 'a@clerk.dev,b@c');
      expect(onInputValueChange).toHaveBeenLastCalledWith('b@c');

      await user.tab();
      expect(onInputValueChange).toHaveBeenLastCalledWith('');
    });

    it('shows the controlled input value and reports edits without applying them', async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      const { rerender } = render(
        <Harness
          inputValue='a@clerk'
          onInputValueChange={onInputValueChange}
        />,
      );
      expect(input()).toHaveValue('a@clerk');

      await user.type(input(), '.');
      expect(onInputValueChange).toHaveBeenLastCalledWith('a@clerk.');
      expect(input()).toHaveValue('a@clerk');

      rerender(
        <Harness
          inputValue=''
          onInputValueChange={onInputValueChange}
        />,
      );
      expect(input()).toHaveValue('');
      expect(tagValues()).toEqual([]);
    });

    it('ignores empty text and duplicates', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a@clerk.dev']} />);

      await user.type(input(), '   {Enter}a@clerk.dev{Enter}');

      expect(tagValues()).toEqual(['a@clerk.dev']);
    });

    it('does not commit on Enter while an IME composition is active', async () => {
      const user = userEvent.setup();
      render(<Harness />);

      await user.type(input(), 'にほん');
      fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
      fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 });

      expect(tagValues()).toEqual([]);
      expect(input()).toHaveValue('にほん');
    });

    it('marks tags that fail validation as invalid', async () => {
      const user = userEvent.setup();
      render(<Harness validate={value => value.includes('@')} />);

      await user.type(input(), 'nope{Enter}a@clerk.dev{Enter}');

      expect(tag('nope')).toHaveAttribute('data-invalid', '');
      expect(tag('a@clerk.dev')).not.toHaveAttribute('data-invalid');
    });
  });

  describe('removing', () => {
    it('removes a tag with its remove button and returns focus to the input', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a@clerk.dev', 'b@clerk.dev']} />);

      await user.click(screen.getByRole('button', { name: 'Remove a@clerk.dev' }));

      expect(tagValues()).toEqual(['b@clerk.dev']);
      expect(input()).toHaveFocus();
    });

    it('keeps a removed tag rendered until its exit animation finishes', async () => {
      const finishExits = holdExitAnimations();
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      render(
        <Harness
          defaultValue={['a@clerk.dev', 'b@clerk.dev']}
          onValueChange={onValueChange}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Remove a@clerk.dev' }));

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
      const user = userEvent.setup();
      render(<Harness defaultValue={['a@clerk.dev']} />);

      await user.click(screen.getByRole('button', { name: 'Remove a@clerk.dev' }));
      await user.type(input(), 'a@clerk.dev{Enter}');
      await finishExits();

      expect(tagValues()).toEqual(['a@clerk.dev']);
    });

    it('keeps an exiting tag in its original position', async () => {
      holdExitAnimations();
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b', 'c']} />);

      await user.click(screen.getByRole('button', { name: 'Remove b' }));
      await user.type(input(), 'd{Enter}');

      const rendered = Array.from(document.querySelectorAll('[data-value]')).map(el => el.getAttribute('data-value'));
      expect(rendered).toEqual(['a', 'b', 'c', 'd']);
    });
  });

  it('names the list only while it is a toolbar of tags', async () => {
    const user = userEvent.setup();
    render(
      <TagInput.Root defaultValue={['a@clerk.dev']}>
        <TagInput.List aria-label='Emails'>
          <TagInput.Tag value='a@clerk.dev'>
            a@clerk.dev
            <TagInput.TagRemove aria-label='Remove a@clerk.dev' />
          </TagInput.Tag>
        </TagInput.List>
        <TagInput.Input aria-label='Email' />
      </TagInput.Root>,
    );

    expect(screen.getByRole('toolbar', { name: 'Emails' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove a@clerk.dev' }));

    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(screen.queryByLabelText('Emails')).toBeNull();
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
                <TagInput.TagRemove aria-label={`Remove ${tag.value}`} />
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
      const user = userEvent.setup();
      render(<DeferredHarness defaultValue={['a', 'b']} />);

      await user.click(screen.getByRole('button', { name: 'Remove a' }));
      expect(tagValues()).toEqual(['a', 'b']);

      flushPending();

      expect(tagValues()).toEqual(['b']);
      expect(screen.getByRole('status')).toHaveTextContent(/^b$/);
    });
  });

  describe('keyboard', () => {
    it('removes the last tag on Backspace in an empty input and keeps focus there', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b']} />);

      await user.click(input());
      await user.keyboard('{Backspace}');

      expect(tagValues()).toEqual(['a']);
      expect(input()).toHaveFocus();
    });

    it('does not leave the input on Backspace when the caret is not at the start', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a']} />);

      await user.type(input(), 'xy{Backspace}');

      expect(input()).toHaveFocus();
      expect(input()).toHaveValue('x');
    });

    it('returns to the input with the previous key on the first tag, without letting it scroll the page', async () => {
      render(<Harness defaultValue={['a']} />);
      tag('a').focus();
      expect(fireEvent.keyDown(tag('a'), { key: 'ArrowLeft' })).toBe(false);
      expect(input()).toHaveFocus();
    });

    it('moves between tags and back to the input with arrow keys', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b']} />);

      await user.click(input());
      await user.keyboard('{ArrowLeft}');
      expect(tag('b')).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(tag('a')).toHaveFocus();

      await user.keyboard('{ArrowRight}{ArrowRight}');
      expect(input()).toHaveFocus();
    });

    it('returns to the input from a tag on Enter, Space and typing', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a']} />);

      for (const key of ['{Enter}', ' ', 'x']) {
        tag('a').focus();
        await user.keyboard(key);
        expect(input()).toHaveFocus();
      }
      expect(tagValues()).toEqual(['a']);
    });

    it('keeps arrow-key navigation when a tag handler stops propagation', async () => {
      const user = userEvent.setup();
      render(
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

      await user.click(input());
      await user.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(tag('a')).toHaveFocus();

      await user.keyboard('{ArrowRight}{ArrowRight}');
      expect(input()).toHaveFocus();
    });

    it('follows reading order in RTL', async () => {
      const user = userEvent.setup();
      render(
        <DirectionProvider direction='rtl'>
          <Harness defaultValue={['a', 'b']} />
        </DirectionProvider>,
      );

      await user.click(input());
      await user.keyboard('{ArrowRight}');
      expect(tag('b')).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(input()).toHaveFocus();
    });

    it('jumps to the first and last tag with Home and End', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b', 'c']} />);

      await user.click(input());
      await user.keyboard('{ArrowLeft}{Home}');
      expect(tag('a')).toHaveFocus();

      await user.keyboard('{End}');
      expect(tag('c')).toHaveFocus();
    });

    it('removes a focused tag with Backspace or Delete and focuses the tag that takes its place', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b', 'c', 'd']} />);

      await user.click(input());
      await user.keyboard('{ArrowLeft}{Home}{Delete}');
      expect(tagValues()).toEqual(['b', 'c', 'd']);
      expect(tag('b')).toHaveFocus();

      await user.keyboard('{ArrowRight}{Backspace}');
      expect(tagValues()).toEqual(['b', 'd']);
      expect(tag('d')).toHaveFocus();
    });

    it('focuses the previous tag after removing the last one, and the input after removing the only one', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b']} />);

      await user.click(input());
      await user.keyboard('{ArrowLeft}{Backspace}');
      expect(tagValues()).toEqual(['a']);
      expect(tag('a')).toHaveFocus();

      await user.keyboard('{Delete}');
      expect(tagValues()).toEqual([]);
      expect(input()).toHaveFocus();
    });

    it('skips exiting tags when moving focus', async () => {
      holdExitAnimations();
      const user = userEvent.setup();
      render(<Harness defaultValue={['a', 'b', 'c']} />);

      await user.click(input());
      await user.keyboard('{ArrowLeft}{ArrowLeft}{Backspace}');
      expect(tag('c')).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(tag('a')).toHaveFocus();
    });

    it('keeps tags out of the tab order so the field is one tab stop', async () => {
      const user = userEvent.setup();
      render(
        <>
          <button type='button'>before</button>
          <Harness defaultValue={['a', 'b']} />
        </>,
      );

      await user.click(screen.getByRole('button', { name: 'before' }));
      await user.tab();

      expect(input()).toHaveFocus();
    });
  });

  describe('focusableWhenDisabled', () => {
    async function pendingWithDraft() {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      const { rerender } = render(
        <Harness
          name='emails'
          defaultValue={['a']}
          onValueChange={onValueChange}
          focusableWhenDisabled
        />,
      );
      await user.type(input(), 'draft');
      rerender(
        <Harness
          name='emails'
          defaultValue={['a']}
          onValueChange={onValueChange}
          focusableWhenDisabled
          disabled
        />,
      );
      return { user, onValueChange };
    }

    it('keeps the focused input focused and read-only', async () => {
      await pendingWithDraft();

      expect(input()).toHaveFocus();
      expect(input()).not.toBeDisabled();
      expect(input()).toHaveAttribute('readonly');
      expect(input()).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Remove a' })).toBeDisabled();
      expect(document.querySelector('input[name="emails"]')).toBeDisabled();
    });

    it('does not add tags from typing, paste, Enter or blur', async () => {
      const { user, onValueChange } = await pendingWithDraft();

      await user.keyboard('x,');
      fireEvent.paste(input(), { clipboardData: { getData: () => 'b,c' } });
      await user.keyboard('{Enter}');
      await user.tab();

      expect(onValueChange).not.toHaveBeenCalled();
      expect(tagValues()).toEqual(['a']);
      expect(input()).toHaveValue('draft');
    });

    it('stays natively disabled without the option', () => {
      render(<Harness disabled />);

      expect(input()).toBeDisabled();
      expect(input()).not.toHaveAttribute('readonly');
    });
  });

  describe('root', () => {
    it('focuses the input when the empty area of the root is pressed', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a']} />);

      await user.click(screen.getByTestId('root'));

      expect(input()).toHaveFocus();
    });

    it('forwards refs on Root and List', () => {
      const rootRef = createRef<HTMLDivElement>();
      const listRef = createRef<HTMLDivElement>();
      render(
        <TagInput.Root ref={rootRef}>
          <TagInput.List
            ref={listRef}
            aria-label='Emails'
          />
          <TagInput.Input aria-label='Email' />
        </TagInput.Root>,
      );

      expect(rootRef.current).toBeInstanceOf(HTMLDivElement);
      expect(listRef.current).toBeInstanceOf(HTMLDivElement);
    });

    it('marks the list as a toolbar only while it has tags', async () => {
      const user = userEvent.setup();
      render(<Harness defaultValue={['a']} />);

      expect(screen.getByRole('toolbar', { name: 'Emails' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Remove a' }));

      expect(screen.queryByRole('toolbar')).toBeNull();
    });

    it('supports a controlled value', async () => {
      const user = userEvent.setup();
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
      render(<Controlled />);

      await user.type(input(), 'b{Enter}');

      expect(screen.getByRole('status')).toHaveTextContent('a|b');
    });

    it.each([
      { operation: 'add', expected: ['first', 'second', 'third'] },
      { operation: 'remove', expected: ['second'] },
    ])('uses the new controlled tags when a child calls $operation in a layout effect', ({ operation, expected }) => {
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

      const { rerender } = render(<Controlled value={['first']} />);
      rerender(<Controlled value={['first', 'second']} />);

      expect(onValueChange).toHaveBeenCalledExactlyOnceWith(expected);
    });

    it('does not restore an add that a controlled parent rejected', async () => {
      const user = userEvent.setup();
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
      render(<Capped />);

      await user.type(input(), 'c{Enter}');
      await user.click(screen.getByRole('button', { name: 'Remove a' }));

      expect(tagValues()).toEqual(['b']);
    });

    it('submits one hidden input per tag under name', () => {
      render(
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

    it('submits to the form named by form', () => {
      render(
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
      const user = userEvent.setup();
      render(
        <Harness
          disabled
          defaultValue={['a']}
        />,
      );

      expect(input()).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Remove a' })).toBeDisabled();
      expect(screen.getByTestId('root')).toHaveAttribute('data-disabled', '');
      await user.click(screen.getByRole('button', { name: 'Remove a' }));
      expect(tagValues()).toEqual(['a']);
    });

    it('has no axe violations', async () => {
      const { container } = render(<Harness defaultValue={['a', 'b']} />);
      expect(await axe(container)).toHaveNoViolations();
    });
  });
});
