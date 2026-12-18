import { describe, expect, it } from 'vitest';

import { click, press, query, render } from '../../__tests__/testing';
import { Field } from '../field';
import { InputContext } from '../input';
import { PasswordInput } from './password-input';

async function renderPasswordInput() {
  await render(
    <Field.Root>
      <Field.Label>Password</Field.Label>
      <PasswordInput
        defaultValue='hunter2'
        showPasswordLabel='Show password'
        hidePasswordLabel='Hide password'
      />
    </Field.Root>,
  );
}

describe('Mosaic PasswordInput', () => {
  it('uses the nearest defaults and lets an explicit size win', async () => {
    const labels = { showPasswordLabel: 'Show', hidePasswordLabel: 'Hide' };
    await render(
      <InputContext.Provider value={{ size: 'lg' }}>
        <PasswordInput
          aria-label='Inherited'
          {...labels}
        />
        <PasswordInput
          aria-label='Explicit'
          size='sm'
          {...labels}
        />
        <InputContext.Provider value={{}}>
          <PasswordInput
            aria-label='Reset'
            {...labels}
          />
        </InputContext.Provider>
      </InputContext.Provider>,
    );
    expect(query.labeled('Inherited')).toHaveAttribute('data-size', 'lg');
    expect(query.labeled('Explicit')).toHaveAttribute('data-size', 'sm');
    expect(query.labeled('Reset')).toHaveAttribute('data-size', 'md');
  });

  it('hides the password until the toggle shows it, then hides it again', async () => {
    await renderPasswordInput();
    const input = query.labeled('Password');

    expect(input).toHaveAttribute('type', 'password');

    await click(query.button('Show password'));
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveValue('hunter2');

    await click(query.button('Hide password'));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('disables the toggle when disabled outside a field', async () => {
    await render(
      <PasswordInput
        aria-label='Password'
        disabled
        showPasswordLabel='Show password'
        hidePasswordLabel='Hide password'
      />,
    );
    const input = query.labeled('Password');

    expect(input).toBeDisabled();

    await click(query.button('Show password'));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('keeps the toggle out of the tab order when the input is', async () => {
    await render(
      <>
        <input aria-label='Email' />
        <PasswordInput
          aria-label='Password'
          tabIndex={-1}
          showPasswordLabel='Show password'
          hidePasswordLabel='Hide password'
        />
        <button type='button'>Sign up</button>
      </>,
    );

    await click(query.labeled('Email'));
    await press.Tab();

    expect(query.button('Sign up')).toHaveFocus();
  });
});
