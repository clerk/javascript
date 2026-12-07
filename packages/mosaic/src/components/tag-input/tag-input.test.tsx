import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render, type, waitFor } from '../../__tests__/testing';
import { Field } from '../field';
import { TagInput } from './tag-input';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

const rootOf = (element: HTMLElement) => {
  const root = element.closest('.cl-tag-input');
  if (!(root instanceof HTMLElement)) {
    throw new Error('TagInput root not found');
  }
  return root;
};

describe('Mosaic TagInput', () => {
  it('renders a tag per value with the slot classes', async () => {
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev', 'nate@clerk.dev']}
      />,
    );

    const input = query.textbox('Email');
    expect(input).toHaveClass('cl-tag-input-input');
    expect(rootOf(input)).not.toHaveAttribute('data-disabled');

    const tags = query.listitem.all();
    expect(tags).toHaveLength(2);
    expect(tags[0]).toHaveClass('cl-tag-input-tag');
    expect(tags[0]).toHaveTextContent('preston@clerk.dev');
    expect(query.button('Remove nate@clerk.dev')).toHaveClass('cl-tag-input-tag-remove');
  });

  it('adds a tag on Enter and reports the new value', async () => {
    const onValueChange = vi.fn();
    await render(
      <TagInput
        aria-label='Email'
        onValueChange={onValueChange}
      />,
    );

    await type('preston@clerk.dev\n', query.textbox('Email'));

    expect(onValueChange).toHaveBeenLastCalledWith(['preston@clerk.dev']);
    expect(query.listitem()).toHaveTextContent('preston@clerk.dev');
  });

  it('removes a tag from its remove button', async () => {
    const onValueChange = vi.fn();
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev', 'nate@clerk.dev']}
        onValueChange={onValueChange}
      />,
    );

    await click(query.button('Remove preston@clerk.dev'));

    expect(onValueChange).toHaveBeenLastCalledWith(['nate@clerk.dev']);
  });

  it('labels each remove button with removeLabel', async () => {
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev']}
        removeLabel={value => `Quitar ${value}`}
      />,
    );

    expect(query.button('Quitar preston@clerk.dev')).toBeInTheDocument();
  });

  it('marks tags that fail validation', async () => {
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev', 'nate']}
        validate={value => value.includes('@')}
      />,
    );

    const [valid, invalid] = query.listitem.all();
    expect(valid).not.toHaveAttribute('data-invalid');
    expect(invalid).toHaveAttribute('data-invalid', '');
  });

  it('disables the input, tags and remove buttons', async () => {
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev']}
        disabled
      />,
    );

    const input = query.textbox('Email');
    expect(input).toBeDisabled();
    expect(rootOf(input)).toHaveAttribute('data-disabled', '');
    expect(query.listitem()).toHaveAttribute('data-disabled', '');
    expect(query.button('Remove preston@clerk.dev')).toBeDisabled();
  });

  it('reflects aria-invalid on the input and the root', async () => {
    await render(
      <TagInput
        aria-label='Email'
        aria-invalid
      />,
    );

    const input = query.textbox('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(rootOf(input)).toHaveAttribute('data-invalid', '');
  });

  it('stops requiring typed text once a tag exists', async () => {
    await render(
      <TagInput
        aria-label='Email'
        required
      />,
    );

    const input = query.textbox('Email');
    expect(input).toHaveAttribute('required');

    await type('preston@clerk.dev\n', input);

    expect(input).not.toHaveAttribute('required');
    expect(input).toHaveAttribute('aria-required', 'true');
  });

  it('submits each value under the given name', async () => {
    const { container } = await render(
      <TagInput
        aria-label='Email'
        name='emails'
        defaultValue={['preston@clerk.dev', 'nate@clerk.dev']}
      />,
    );

    const hidden = container.querySelectorAll('input[type="hidden"][name="emails"]');
    expect(Array.from(hidden, input => input.getAttribute('value'))).toEqual(['preston@clerk.dev', 'nate@clerk.dev']);
    expect(query.textbox('Email')).not.toHaveAttribute('name');
  });

  it('submits to the form named by form', async () => {
    await render(
      <>
        <form
          id='invite'
          data-testid='form'
        />
        <TagInput
          aria-label='Email'
          name='emails'
          form='invite'
          defaultValue={['preston@clerk.dev']}
        />
      </>,
    );

    const form = screen.getByTestId('form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('expected a form');
    }
    expect(new FormData(form).getAll('emails')).toEqual(['preston@clerk.dev']);
  });

  describe('outside the form named by form', () => {
    async function submitInvite(props: Pick<React.ComponentProps<typeof TagInput>, 'required' | 'defaultValue'>) {
      const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        return new FormData(event.currentTarget).getAll('emails');
      });
      await render(
        <>
          <form
            id='invite'
            data-testid='form'
            onSubmit={onSubmit}
          />
          <TagInput
            aria-label='Email'
            name='emails'
            form='invite'
            {...props}
          />
        </>,
      );
      const form = screen.getByTestId('form');
      if (!(form instanceof HTMLFormElement)) {
        throw new Error('expected a form');
      }
      form.requestSubmit();
      return onSubmit;
    }

    it('blocks the submit while required and empty', async () => {
      const onSubmit = await submitInvite({ required: true });

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('submits a required value once it has a tag', async () => {
      const onSubmit = await submitInvite({ required: true, defaultValue: ['preston@clerk.dev'] });

      expect(onSubmit).toHaveReturnedWith(['preston@clerk.dev']);
    });

    it('submits while optional and empty', async () => {
      const onSubmit = await submitInvite({});

      expect(onSubmit).toHaveReturnedWith([]);
    });
  });

  it('forwards the ref and native input props to the text input', async () => {
    const ref = React.createRef<HTMLInputElement>();
    await render(
      <TagInput
        ref={ref}
        aria-label='Email'
        placeholder='Add an email'
      />,
    );

    const input = query.textbox('Email');
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute('placeholder', 'Add an email');
  });

  it('marks the tags and the input as layout items', async () => {
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev', 'nate@clerk.dev']}
      />,
    );

    const input = query.textbox('Email');
    expect(input).toHaveAttribute('data-layout-item', '');
    for (const tag of query.listitem.all()) {
      expect(tag).toHaveAttribute('data-layout-item', '');
    }
  });

  it('pins an exiting tag inside the root', async () => {
    await render(
      <TagInput
        aria-label='Email'
        defaultValue={['preston@clerk.dev', 'nate@clerk.dev']}
      />,
    );

    const tag = query.listitem.all()[0];
    tag.setAttribute('data-ending-style', '');

    await waitFor(() => expect(tag).toHaveAttribute('data-layout-popped'));
  });

  it('merges xstyle atoms onto the root', async () => {
    await render(
      <TagInput
        aria-label='Email'
        xstyle={atoms.spaced}
      />,
    );

    expect(rootOf(query.textbox('Email'))).toHaveClass('cl-tag-input', stylex.props(atoms.spaced).className ?? '');
  });

  describe('inside a Field', () => {
    it('is labelled and described by the field', async () => {
      await render(
        <Field.Root>
          <Field.Label>Email</Field.Label>
          <TagInput />
          <Field.Description>Press enter, comma, or paste to add</Field.Description>
        </Field.Root>,
      );

      expect(query.textbox('Email')).toHaveAccessibleDescription('Press enter, comma, or paste to add');
    });

    it('focuses the text input when the label is clicked', async () => {
      await render(
        <Field.Root>
          <Field.Label>Email</Field.Label>
          <TagInput />
        </Field.Root>,
      );

      await click(query.text('Email'));

      expect(query.textbox('Email')).toHaveFocus();
    });

    it('stays focusable when the disabled field asks for it', async () => {
      await render(
        <Field.Root
          disabled
          focusableWhenDisabled
        >
          <Field.Label>Email</Field.Label>
          <TagInput />
        </Field.Root>,
      );

      const input = query.textbox('Email');
      expect(input).not.toBeDisabled();
      expect(input).toHaveAttribute('readonly');
      expect(input).toHaveAttribute('aria-disabled', 'true');
      expect(rootOf(input)).toHaveAttribute('data-disabled', '');
    });

    it('takes disabled, required and invalid from the field', async () => {
      await render(
        <Field.Root
          disabled
          required
          invalid
        >
          <Field.Label>Email</Field.Label>
          <TagInput defaultValue={['preston@clerk.dev']} />
        </Field.Root>,
      );

      const input = query.textbox('Email');
      expect(input).toBeDisabled();
      expect(input).toBeRequired();
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(rootOf(input)).toHaveAttribute('data-disabled', '');
      expect(rootOf(input)).toHaveAttribute('data-invalid', '');
      expect(query.button('Remove preston@clerk.dev')).toBeDisabled();
    });
  });
});
