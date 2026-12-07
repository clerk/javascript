import { cleanup } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { press, render } from '.';

describe('press.Enter in a field', () => {
  afterEach(() => {
    cleanup();
  });

  async function pressEnterIn(form: ReactNode) {
    const submits: string[] = [];
    await render(
      <div
        onSubmit={event => {
          event.preventDefault();
          const { nativeEvent } = event;
          const submitter = nativeEvent instanceof SubmitEvent ? nativeEvent.submitter : null;
          submits.push(
            `${event.target instanceof HTMLFormElement ? event.target.id : ''}:${submitter?.textContent ?? 'none'}`,
          );
        }}
      >
        {form}
      </div>,
    );
    const field = document.querySelector<HTMLInputElement>('input[aria-label="Name"]');
    if (!field) {
      throw new Error('Render an input labelled Name');
    }
    field.focus();
    await press.Enter();
    return submits;
  }

  it('clicks a submit button outside the form that names it with the form attribute', async () => {
    const submits = await pressEnterIn(
      <>
        <form id='profile'>
          <input aria-label='Name' />
        </form>
        <button form='profile'>Save</button>
      </>,
    );

    expect(submits).toEqual(['profile:Save']);
  });

  it('skips a button inside the form that belongs to another form', async () => {
    const submits = await pressEnterIn(
      <>
        <form id='other' />
        <form id='profile'>
          <input aria-label='Name' />
          <button form='other'>Other</button>
        </form>
        <button form='profile'>Save</button>
      </>,
    );

    expect(submits).toEqual(['profile:Save']);
  });

  it('clicks the first submit button in document order, even before the form', async () => {
    const submits = await pressEnterIn(
      <>
        <button form='profile'>Save</button>
        <form id='profile'>
          <input aria-label='Name' />
          <button>Later</button>
        </form>
      </>,
    );

    expect(submits).toEqual(['profile:Save']);
  });

  it('does nothing when the first submit button is disabled', async () => {
    const onClick = vi.fn();
    const submits = await pressEnterIn(
      <form id='profile'>
        <input aria-label='Name' />
        <button
          disabled
          onClick={onClick}
        >
          Save
        </button>
        <button>Later</button>
      </form>,
    );

    expect(submits).toEqual([]);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('does not submit a form without a button when a second field joins it from outside', async () => {
    const submits = await pressEnterIn(
      <>
        <form id='profile'>
          <input aria-label='Name' />
        </form>
        <input
          form='profile'
          aria-label='Email'
        />
      </>,
    );

    expect(submits).toEqual([]);
  });

  it('submits a form without a button when the field is its only one', async () => {
    const submits = await pressEnterIn(
      <form id='profile'>
        <input aria-label='Name' />
      </form>,
    );

    expect(submits).toEqual(['profile:none']);
  });
  it('submits a form without a button when a hidden input joins it from outside', async () => {
    const submits = await pressEnterIn(
      <>
        <form id='profile'>
          <input aria-label='Name' />
        </form>
        <input
          type='hidden'
          form='profile'
          name='token'
        />
      </>,
    );

    expect(submits).toEqual(['profile:none']);
  });

  it.each(['elements', 'ownerDocument'])('finds the submit button when a field is named %s', async name => {
    const submits = await pressEnterIn(
      <form id='profile'>
        <input
          aria-label='Name'
          name={name}
        />
        <button>Save</button>
      </form>,
    );

    expect(submits).toEqual(['profile:Save']);
  });
});
