import * as stylex from '@stylexjs/stylex';
import { act, render as renderFirstFrame, screen } from '@testing-library/react';
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, query, render, sleep } from '../../../__tests__/testing';
import { space } from '../../../tokens.stylex';
import { Checkbox } from '../../checkbox';
import type { FieldFeedback } from '../../form';
import { Input } from '../../input';
import { Select } from '../../select';
import { Field } from '..';

const overrides = stylex.create({
  root: { display: 'grid' },
  label: { fontWeight: 700 },
  description: { opacity: 0.8 },
  content: { gap: '4px' },
  error: { fontWeight: 600 },
});

const atoms = (style: stylex.StyleXStyles) =>
  (stylex.props(style).className ?? '').split(' ').filter(name => /^x[a-z0-9]+$/.test(name));

const restores: Array<() => void> = [];

function stubPrototype(target: object, name: string, descriptor: PropertyDescriptor) {
  const original = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, { configurable: true, ...descriptor });
  restores.push(() => {
    if (original) {
      Object.defineProperty(target, name, original);
    } else {
      Reflect.deleteProperty(target, name);
    }
  });
}

describe('Mosaic Field', () => {
  it.each<{ type: FieldFeedback['type']; slot: string }>([
    { type: 'error', slot: 'cl-field-error' },
    { type: 'success', slot: 'cl-field-success' },
    { type: 'info', slot: 'cl-field-info' },
    { type: 'warning', slot: 'cl-field-info' },
  ])('associates $type feedback with its control', async ({ type, slot }) => {
    await render(
      <Field.Root>
        <Field.Label>Password</Field.Label>
        <Input />
        <Field.Feedback feedback={{ type, message: 'Password feedback' }} />
      </Field.Root>,
    );
    expect(query.textbox('Password')).toHaveAccessibleDescription('Password feedback');
    expect(query.text('Password feedback').closest('p')).toHaveClass(slot);
    expect(query.status()).toHaveTextContent('Password feedback');
  });
  it('associates text-only info feedback with the control in a live region', async () => {
    await render(
      <Field.Root>
        <Field.Label>Password</Field.Label>
        <Input />
        <Field.Message>
          <Field.Hint>Try a longer password.</Field.Hint>
        </Field.Message>
      </Field.Root>,
    );

    expect(query.textbox('Password')).toHaveAccessibleDescription('Try a longer password.');
    expect(query.status()).toHaveTextContent('Try a longer password.');
    const info = query.text('Try a longer password.').closest('p');
    expect(info).toHaveClass('cl-field-info');
    expect(info?.querySelector('svg')).toBeNull();
  });

  afterEach(() => {
    restores.splice(0).forEach(restore => restore());
  });

  it('generates native label and message relationships', async () => {
    await render(
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Input aria-invalid='true' />
        <Field.Description>Used for account notifications.</Field.Description>
        <Field.Error>Enter a valid email.</Field.Error>
      </Field.Root>,
    );

    const control = query.textbox('Email');
    const label = query.text('Email');
    const description = query.text('Used for account notifications.');
    const error = query.text('Enter a valid email.').closest('p');
    expect(control.id).not.toBe('');
    expect(label.id).not.toBe('');
    expect(label).toHaveAttribute('for', control.id);
    expect(control).toHaveAttribute('aria-labelledby', label.id);
    expect(description.id).not.toBe('');
    expect(error?.id).not.toBe('');
    expect(control).toHaveAttribute('aria-describedby', `${description.id} ${error?.id}`);
    expect(control).toHaveAttribute('aria-invalid', 'true');
  });

  it('preserves caller-provided IDs and merges ARIA relationships', async () => {
    await render(
      <Field.Root aria-label='Account details'>
        <Field.Label
          id='custom-label'
          aria-hidden='false'
        >
          Account
        </Field.Label>
        <Input
          id='custom-control'
          aria-labelledby='external-label custom-label'
          aria-describedby='external-description custom-description'
        />
        <Field.Description
          id='custom-description'
          aria-live='polite'
        >
          Description
        </Field.Description>
        <Field.Error
          id='custom-error'
          role='alert'
        >
          Error
        </Field.Error>
      </Field.Root>,
    );

    expect(query.labeled('Account details')).toHaveClass('cl-field-root');
    expect(query.text('Account')).toHaveAttribute('id', 'custom-label');
    expect(query.text('Account')).toHaveAttribute('for', 'custom-control');
    expect(query.text('Account')).toHaveAttribute('aria-hidden', 'false');
    expect(query.textbox()).toHaveAttribute('id', 'custom-control');
    expect(query.textbox()).toHaveAttribute('aria-labelledby', 'external-label custom-label');
    expect(query.textbox()).toHaveAttribute('aria-describedby', 'external-description custom-description custom-error');
    expect(query.text('Description')).toHaveAttribute('id', 'custom-description');
    expect(query.text('Description')).toHaveAttribute('aria-live', 'polite');
    expect(query.alert()).toHaveAttribute('id', 'custom-error');
  });

  it('allows every part to render independently of Root', async () => {
    await render(
      <>
        <Field.Label htmlFor='standalone'>Standalone label</Field.Label>
        <Field.Description id='standalone-description'>Standalone description</Field.Description>
        <Field.Error id='standalone-error'>Standalone error</Field.Error>
      </>,
    );

    expect(query.text('Standalone label')).toHaveClass('cl-field-label');
    expect(query.text('Standalone description')).toHaveClass('cl-field-description');
    expect(query.text('Standalone error').closest('p')).toHaveClass('cl-field-error');
  });

  it('keeps Input native and ARIA behavior identical inside and outside Field', async () => {
    const props = {
      id: 'account-email',
      name: 'email',
      type: 'email',
      required: true,
      readOnly: true,
      'aria-label': 'Account email',
      'aria-labelledby': 'external-label',
      'aria-describedby': 'external-description external-error',
      'aria-invalid': 'grammar' as const,
      'aria-disabled': 'false' as const,
      'aria-required': 'true' as const,
    };

    await render(
      <>
        <Input
          {...props}
          data-testid='outside'
        />
        <Field.Root>
          <Input
            {...props}
            data-testid='inside'
          />
        </Field.Root>
      </>,
    );

    const outside = screen.getByTestId('outside');
    const inside = screen.getByTestId('inside');
    const attributes = [
      'id',
      'name',
      'type',
      'required',
      'readonly',
      'aria-label',
      'aria-labelledby',
      'aria-describedby',
      'aria-invalid',
      'aria-disabled',
      'aria-required',
      'class',
      'data-size',
    ];
    for (const attribute of attributes) {
      expect(inside.getAttribute(attribute)).toBe(outside.getAttribute(attribute));
    }
    expect(inside).toHaveClass('cl-input');
    expect(inside).not.toHaveClass('cl-field-control');
  });

  it('associates a checkbox laid out beside its label', async () => {
    await render(
      <Field.Root
        orientation='horizontal'
        data-testid='root'
      >
        <Checkbox />
        <Field.Content data-testid='content'>
          <Field.Label>Sign out of all devices</Field.Label>
          <Field.Description>Recommended after changing your password.</Field.Description>
        </Field.Content>
      </Field.Root>,
    );

    const checkbox = query.checkbox('Sign out of all devices');
    expect(screen.getByTestId('root')).toHaveAttribute('data-orientation', 'horizontal');
    expect(screen.getByTestId('content')).toHaveClass('cl-field-content');
    expect(checkbox).toHaveAttribute('aria-describedby', query.text('Recommended after changing your password.').id);
    await click(query.text('Sign out of all devices'));
    expect(checkbox).toBeChecked();
  });

  it('keeps the label associated when it shares a header row with an action', async () => {
    const onAction = vi.fn();
    await render(
      <Field.Root>
        <Field.Header>
          <Field.Label>Password</Field.Label>
          <button
            type='button'
            onClick={onAction}
          >
            Forgot password?
          </button>
        </Field.Header>
        <Input />
      </Field.Root>,
    );

    const input = query.textbox('Password');
    await click(query.button('Forgot password?'));
    expect(onAction).toHaveBeenCalledOnce();
    expect(input).not.toHaveFocus();
    await click(query.text('Password'));
    expect(input).toHaveFocus();
  });

  it('toggles a checkbox wrapped in its label', async () => {
    await render(
      <Field.Root>
        <Field.Label>
          <Checkbox />
          Stay signed in
        </Field.Label>
      </Field.Root>,
    );

    await click(query.text('Stay signed in'));
    expect(query.checkbox('Stay signed in')).toBeChecked();
  });

  it('propagates semantic state to a checkbox', async () => {
    await render(
      <Field.Root
        disabled
        required
        invalid
      >
        <Checkbox />
      </Field.Root>,
    );

    const checkbox = query.checkbox();
    expect(checkbox).toBeDisabled();
    expect(checkbox).toBeRequired();
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox.parentElement).toHaveAttribute('data-disabled');
  });

  it('propagates semantic state while preserving explicit control props', async () => {
    await render(
      <>
        <Field.Root
          disabled
          required
          invalid
        >
          <Input data-testid='inherited' />
        </Field.Root>
        <Field.Root
          disabled
          required
          invalid
        >
          <Input
            data-testid='explicit'
            disabled={false}
            required={false}
            aria-invalid='grammar'
          />
        </Field.Root>
      </>,
    );

    expect(screen.getByTestId('inherited')).toBeDisabled();
    expect(screen.getByTestId('inherited')).toBeRequired();
    expect(screen.getByTestId('inherited')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('explicit')).not.toBeDisabled();
    expect(screen.getByTestId('explicit')).not.toBeRequired();
    expect(screen.getByTestId('explicit')).toHaveAttribute('aria-invalid', 'grammar');
  });

  it('finalizes explicit IDs and generated relationships during hydration', async () => {
    const field = (
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Input id='custom-control' />
        <Field.Description>Description</Field.Description>
      </Field.Root>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(field);
    expect(container.querySelector('input')).not.toHaveAttribute('id', 'custom-control');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(() => {
      root = hydrateRoot(container, field);
    });

    const control = container.querySelector('input');
    const label = container.querySelector('label');
    const description = container.querySelector('.cl-field-description');
    expect(consoleError).not.toHaveBeenCalled();
    expect(control).toHaveAttribute('id', 'custom-control');
    expect(label).toHaveAttribute('for', control?.id);
    expect(control).toHaveAttribute('aria-labelledby', label?.id);
    expect(control).toHaveAttribute('aria-describedby', description?.id);

    await act(() => root?.unmount());
  });

  it('warns when Root contains more than one form control', async () => {
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await render(
      <Field.Root>
        <Input />
        <Input />
      </Field.Root>,
    );

    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledWith(
      '[Clerk] <Field.Root> supports a single form control. Use a separate <Field.Root> for each control or native <fieldset> semantics for grouped controls.',
    );
  });

  it('updates registered control and message IDs as parts change', async () => {
    const { rerender } = await render(
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Input id='account-email' />
        <Field.Description>Description</Field.Description>
      </Field.Root>,
    );
    const descriptionId = query.text('Description').id;

    expect(query.textbox('Email')).toHaveAttribute('aria-describedby', descriptionId);

    await rerender(
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Input id='billing-email' />
      </Field.Root>,
    );

    const control = query.textbox('Email');
    expect(control).toHaveAttribute('id', 'billing-email');
    expect(control).not.toHaveAttribute('aria-describedby');
    expect(query.text('Email')).toHaveAttribute('for', 'billing-email');
  });

  it('forwards refs and native props from every part', async () => {
    const rootRef = React.createRef<HTMLDivElement>();
    const labelRef = React.createRef<HTMLLabelElement>();
    const descriptionRef = React.createRef<HTMLParagraphElement>();
    const contentRef = React.createRef<HTMLDivElement>();
    const headerRef = React.createRef<HTMLDivElement>();
    const errorRef = React.createRef<HTMLParagraphElement>();

    await render(
      <Field.Root
        ref={rootRef}
        data-root='field'
      >
        <Field.Label
          ref={labelRef}
          htmlFor='name'
        >
          Name
        </Field.Label>
        <Field.Description
          ref={descriptionRef}
          title='Help'
        >
          Description
        </Field.Description>
        <Field.Content
          ref={contentRef}
          data-content='field'
        />
        <Field.Header
          ref={headerRef}
          data-header='field'
        />
        <Field.Error
          ref={errorRef}
          role='status'
        >
          Error
        </Field.Error>
      </Field.Root>,
    );

    expect(rootRef.current).toHaveAttribute('data-root', 'field');
    expect(labelRef.current).toHaveAttribute('for', 'name');
    expect(descriptionRef.current).toHaveAttribute('title', 'Help');
    expect(contentRef.current).toHaveAttribute('data-content', 'field');
    expect(headerRef.current).toHaveAttribute('data-header', 'field');
    expect(errorRef.current).toHaveAttribute('role', 'status');
  });

  it('applies xstyle on every part without prescribing layout', async () => {
    await render(
      <Field.Root
        xstyle={overrides.root}
        data-testid='root'
      >
        <Field.Label xstyle={overrides.label}>Email</Field.Label>
        <Field.Description xstyle={overrides.description}>Description</Field.Description>
        <Field.Content
          xstyle={overrides.content}
          data-testid='content'
        />
        <Field.Error xstyle={overrides.error}>Error</Field.Error>
      </Field.Root>,
    );

    expect(screen.getByTestId('root')).toHaveClass('cl-field-root', ...atoms(overrides.root));
    expect(screen.getByTestId('content')).toHaveClass('cl-field-content', ...atoms(overrides.content));
    expect(query.text('Email')).toHaveClass('cl-field-label', ...atoms(overrides.label));
    expect(query.text('Description')).toHaveClass('cl-field-description', ...atoms(overrides.description));
    expect(query.text('Error').closest('p')).toHaveClass('cl-field-error', ...atoms(overrides.error));
  });

  it('merges a render-sourced className instead of clobbering its own', async () => {
    await render(
      <Field.Root>
        <Field.Description render={<Field.Error />}>Description</Field.Description>
      </Field.Root>,
    );

    expect(query.text('Description').closest('p')).toHaveClass('cl-field-description', 'cl-field-error');
  });

  it('hides the label visually while keeping it associated with the control', async () => {
    await render(
      <Field.Root>
        <Field.Label visuallyHidden>Email</Field.Label>
        <Input />
      </Field.Root>,
    );

    const label = query.text('Email');
    expect(label).toHaveAttribute('data-visually-hidden', '');
    expect(query.textbox('Email')).toHaveAttribute('id', label.getAttribute('for'));
  });

  it('reflects its alignment on the root', async () => {
    await render(
      <>
        <Field.Root data-testid='start'>
          <Input />
        </Field.Root>
        <Field.Root
          data-testid='center'
          align='center'
        >
          <Input />
        </Field.Root>
      </>,
    );

    expect(screen.getByTestId('start')).toHaveAttribute('data-align', 'start');
    expect(screen.getByTestId('center')).toHaveAttribute('data-align', 'center');
  });

  it('supports render escape hatches on every part', async () => {
    await render(
      <Field.Root render={props => <section {...props} />}>
        <Field.Label render={props => <label {...props} />}>Biography</Field.Label>
        <Field.Description render={props => <div {...props} />}>Description</Field.Description>
        <Field.Content render={props => <section {...props} />}>Content</Field.Content>
        <Field.Header render={props => <header {...props} />}>Header</Field.Header>
        <Field.Error render={props => <div {...props} />}>Error</Field.Error>
      </Field.Root>,
    );

    expect(query.text('Biography').closest('section')).not.toBeNull();
    expect(query.text('Description').tagName).toBe('DIV');
    expect(query.text('Content').tagName).toBe('SECTION');
    expect(query.text('Header').tagName).toBe('HEADER');
    expect(query.text('Error').closest('div')).toHaveClass('cl-field-error');
  });

  it('preserves the opt-in error presentation and icon', async () => {
    await render(<Field.Error>Email is invalid.</Field.Error>);

    const error = query.text('Email is invalid.').closest('p');
    expect(error).not.toHaveAttribute('role');
    expect(error).not.toHaveAttribute('aria-live');
    expect(error?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('animates the registered message height while initially present feedback stays at rest', async () => {
    const probe = stylex.create({
      message: {
        transitionProperty: {
          default: 'height',
          '@media (prefers-reduced-motion: reduce)': 'none',
        },
        height: {
          default: `calc(var(--_cl-feedback-height) + var(--_cl-feedback-gap, ${space['2']}))`,
          ':where(:not([data-open]), [data-starting-style])': 0,
        },
      },
      feedback: {
        opacity: { default: 1, ':where([data-starting-style], [data-ending-style])': 0 },
        position: { default: null, ':where([data-ending-style])': 'absolute' },
      },
    });

    const { container } = renderFirstFrame(
      <Field.Root>
        <Field.Message>
          <Field.Error>Enter a valid email.</Field.Error>
        </Field.Message>
      </Field.Root>,
    );

    const message = container.querySelector('.cl-field-message');
    const error = query.text('Enter a valid email.').closest('p');
    expect(atoms(probe.message)).toHaveLength(4);
    expect(message).toHaveClass(...atoms(probe.message));
    expect(message).toHaveAttribute('data-open');
    expect(message).toHaveAttribute('data-starting-style');
    expect(atoms(probe.feedback)).toHaveLength(3);
    expect(error).toHaveClass(...atoms(probe.feedback));
    expect(error).toHaveAttribute('data-open');
    expect(error).not.toHaveAttribute('data-starting-style');
  });

  it('renders nothing without a message', async () => {
    const { container } = await render(
      <Field.Root>
        <Field.Error>{null}</Field.Error>
        <Field.Error>{''}</Field.Error>
        <Field.Error>{false}</Field.Error>
      </Field.Root>,
    );

    expect(container.querySelector('.cl-field-error')).toBeNull();
  });

  it('crossfades an error into a success message inside one Field.Message', async () => {
    stubPrototype(Element.prototype, 'getAnimations', {
      value: () => [{ finished: new Promise<void>(() => undefined) }],
    });

    const { container, rerender } = renderFirstFrame(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error>Password is incorrect.</Field.Error>
          <Field.Success>{null}</Field.Success>
        </Field.Message>
      </Field.Root>,
    );
    await sleep();
    expect(container.querySelector('.cl-field-success')).toBeNull();

    rerender(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error>{null}</Field.Error>
          <Field.Success>Password verified.</Field.Success>
        </Field.Message>
      </Field.Root>,
    );

    const error = container.querySelector('.cl-field-error');
    const success = container.querySelector('.cl-field-success');
    expect(container.querySelector('.cl-field-message')).toHaveAttribute('data-open');
    expect(container.querySelector('.cl-field-message')).not.toHaveAttribute('data-ending-style');
    expect(error).toHaveTextContent('Password is incorrect.');
    expect(error).toHaveAttribute('data-ending-style');
    expect(error).toHaveAttribute('aria-hidden', 'true');
    expect(success).toHaveTextContent('Password verified.');
    expect(success).toHaveAttribute('data-starting-style');
    expect(success).not.toHaveAttribute('aria-hidden');
    expect(query.textbox()).toHaveAttribute('aria-describedby', success?.id);
  });

  it('re-measures when an open message swaps its rendered element', async () => {
    stubPrototype(HTMLElement.prototype, 'offsetHeight', {
      get(this: HTMLElement) {
        return this.tagName === 'DIV' ? 40 : 24;
      },
    });

    const { container, rerender } = await render(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error>Enter a valid email.</Field.Error>
        </Field.Message>
      </Field.Root>,
    );
    const message = container.querySelector('.cl-field-message');
    expect(message).toHaveAttribute('data-open');
    expect(message?.getAttribute('style')).toContain('24px');

    await rerender(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error render={<div />}>Enter a valid email.</Field.Error>
        </Field.Message>
      </Field.Root>,
    );

    expect(query.text('Enter a valid email.').closest('div')).toHaveClass('cl-field-error');
    expect(message).toHaveAttribute('data-open');
    expect(message).not.toHaveAttribute('data-ending-style');
    expect(message?.getAttribute('style')).toContain('40px');
  });

  it('announces messages from a persistent polite live region that callers can escalate', async () => {
    const { container, rerender } = await render(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error>{null}</Field.Error>
        </Field.Message>
      </Field.Root>,
    );

    const message = container.querySelector('.cl-field-message');
    expect(message).toHaveAttribute('role', 'status');
    expect(message).toBeEmptyDOMElement();

    await rerender(
      <Field.Root>
        <Input />
        <Field.Message role='alert'>
          <Field.Error>Required.</Field.Error>
        </Field.Message>
      </Field.Root>,
    );

    expect(container.querySelector('.cl-field-message')).toBe(message);
    expect(message).toHaveAttribute('role', 'alert');
    expect(message).toHaveTextContent('Required.');
  });

  it('holds the last message through the exit transition, then unmounts', async () => {
    let finish = () => undefined as void;
    const finished = new Promise<void>(resolve => {
      finish = resolve;
    });
    const getAnimations = vi.fn(() => [{ finished }]);
    stubPrototype(Element.prototype, 'getAnimations', { value: getAnimations });

    const { container, rerender } = await render(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error>Enter a valid email.</Field.Error>
        </Field.Message>
      </Field.Root>,
    );
    const error = query.text('Enter a valid email.').closest('p');
    await sleep();
    expect(error).not.toHaveAttribute('data-starting-style');
    expect(query.textbox()).toHaveAttribute('aria-describedby', error?.id);

    await rerender(
      <Field.Root>
        <Input />
        <Field.Message>
          <Field.Error>{null}</Field.Error>
        </Field.Message>
      </Field.Root>,
    );
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(query.text('Enter a valid email.').closest('p')).toHaveAttribute('data-ending-style');
    expect(container.querySelector('.cl-field-message')).toHaveAttribute('data-ending-style');
    expect(query.textbox()).not.toHaveAttribute('aria-describedby');

    getAnimations.mockReturnValue([]);
    await act(async () => {
      finish();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(query.text.maybe('Enter a valid email.')).toBeNull();
  });

  it('renders a span label that focuses a control which cannot be natively labelled', async () => {
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await render(
      <Field.Root>
        <Field.Label>Role</Field.Label>
        <Select.Root
          items={[{ value: 'admin', label: 'Admin' }]}
          defaultValue='admin'
        >
          <Select.Trigger />
          <Select.Popup />
        </Select.Root>
      </Field.Root>,
    );

    const label = query.text('Role');
    const trigger = query.combobox();
    expect(label.tagName).toBe('SPAN');
    expect(label).toHaveClass('cl-field-label');
    expect(label).not.toHaveAttribute('for');
    expect(label.id).not.toBe('');
    expect(trigger.id).not.toBe('');
    expect(trigger.getAttribute('aria-labelledby')).toContain(label.id);

    await click(label);
    expect(trigger).toHaveFocus();
    expect(query.listbox.maybe()).toBeNull();
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it('keeps a native label for a select when htmlFor is explicit', async () => {
    await render(
      <Field.Root>
        <Field.Label htmlFor='elsewhere'>Role</Field.Label>
        <Select.Root items={[{ value: 'admin', label: 'Admin' }]}>
          <Select.Trigger />
          <Select.Popup />
        </Select.Root>
      </Field.Root>,
    );

    const label = query.text('Role');
    expect(label.tagName).toBe('LABEL');
    expect(label).toHaveAttribute('for', 'elsewhere');
  });

  it('warns when Field.Label does not render a native label', async () => {
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await render(<Field.Label render={<div />}>Email</Field.Label>);

    expect(consoleWarn).toHaveBeenCalledWith('[Clerk] <Field.Label> must render a native `<label>` element.');
  });
});

describe('Field focusableWhenDisabled', () => {
  const renderEmailField = (disabled: boolean) => (
    <Field.Root
      disabled={disabled}
      focusableWhenDisabled
    >
      <Field.Label>Email</Field.Label>
      <Input />
    </Field.Root>
  );

  it('keeps a focused input focused and uneditable while disabled', async () => {
    const { rerender } = await render(renderEmailField(false));
    const input = query.textbox('Email');
    await click(input);

    await rerender(renderEmailField(true));

    expect(input).toHaveFocus();
    expect(input).not.toBeDisabled();
    expect(input).toHaveAttribute('aria-disabled', 'true');
    expect(input).toHaveAttribute('readonly');
  });
});
