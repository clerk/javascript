import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent as realUserEvent } from 'vitest/browser';

import { focus, query, render, sleep, waitFor } from '../../../__tests__/testing';
import { Checkbox } from '../../checkbox';
import { Input } from '../../input';
import { Radio } from '../../radio';
import { Field } from '..';

afterEach(() => cleanup());

function Authentication() {
  return (
    <form aria-label='Authentication'>
      <Radio.Group
        aria-label='Authentication'
        defaultValue='sso'
      >
        <Field.Root orientation='horizontal'>
          <Radio.Item value='default' />
          <Field.Label>Default</Field.Label>
        </Field.Root>
        <Field.Root orientation='horizontal'>
          <Radio.Item value='sso' />
          <Field.Content>
            <Field.Label>Single sign-on</Field.Label>
            <Field.Details>
              <Field.Root>
                <Field.Label>Domain</Field.Label>
                <Input
                  name='domain'
                  required
                />
              </Field.Root>
            </Field.Details>
          </Field.Content>
        </Field.Root>
      </Radio.Group>
    </form>
  );
}

function formOf(element: HTMLElement) {
  if (!(element instanceof HTMLFormElement)) {
    throw new Error('Expected a form');
  }
  return element;
}

describe('Field.Details', () => {
  it('leaves the form as soon as it starts closing', async () => {
    await render(<Authentication />);
    const form = formOf(query.form('Authentication'));

    await realUserEvent.click(query.radio('Default'));

    expect(query.textbox.hidden()).toBeInTheDocument();
    expect(new FormData(form).has('domain')).toBe(false);
    expect(form.checkValidity()).toBe(true);
  });

  it('closes when a reset button resets its checkbox', async () => {
    await render(
      <form aria-label='Members'>
        <button type='reset'>Reset</button>
        <Field.Root orientation='horizontal'>
          <Checkbox />
          <Field.Content>
            <Field.Label>Limit members</Field.Label>
            <Field.Details>
              <Input aria-label='Maximum members' />
            </Field.Details>
          </Field.Content>
        </Field.Root>
      </form>,
    );

    await realUserEvent.click(query.checkbox('Limit members'));
    await realUserEvent.click(query.button('Reset'));

    expect(query.checkbox('Limit members')).not.toBeChecked();
    await waitFor(() => expect(query.textbox.maybe('Maximum members')).toBeNull());
  });

  it('stays open when a reset button reset is canceled', async () => {
    await render(
      <form
        aria-label='Members'
        onReset={event => event.preventDefault()}
      >
        <button type='reset'>Reset</button>
        <Field.Root orientation='horizontal'>
          <Checkbox />
          <Field.Content>
            <Field.Label>Limit members</Field.Label>
            <Field.Details>
              <Input aria-label='Maximum members' />
            </Field.Details>
          </Field.Content>
        </Field.Root>
      </form>,
    );

    await realUserEvent.click(query.checkbox('Limit members'));
    await realUserEvent.click(query.button('Reset'));
    await sleep();

    expect(query.checkbox('Limit members')).toBeChecked();
    expect(query.textbox('Maximum members')).toBeInTheDocument();
  });

  it('moves focus to its control when it closes around the focus', async () => {
    function Members({ checked }: { checked: boolean }) {
      return (
        <Field.Root orientation='horizontal'>
          <Checkbox
            checked={checked}
            onChange={() => {}}
          />
          <Field.Content>
            <Field.Label>Limit members</Field.Label>
            <Field.Details>
              <Input aria-label='Maximum members' />
            </Field.Details>
          </Field.Content>
        </Field.Root>
      );
    }
    const { rerender } = await render(<Members checked />);
    await focus(query.textbox('Maximum members'));

    await rerender(<Members checked={false} />);

    expect(document.activeElement).toBe(query.checkbox('Limit members'));
  });

  it('follows clicks after a reset button resets its checkbox', async () => {
    await render(
      <form aria-label='Members'>
        <button type='reset'>Reset</button>
        <Field.Root orientation='horizontal'>
          <Checkbox defaultChecked />
          <Field.Content>
            <Field.Label>Limit members</Field.Label>
            <Field.Details>
              <Input aria-label='Maximum members' />
            </Field.Details>
          </Field.Content>
        </Field.Root>
      </form>,
    );
    const checkbox = query.checkbox('Limit members');

    await realUserEvent.click(checkbox);
    await realUserEvent.click(query.button('Reset'));
    await waitFor(() => expect(query.textbox('Maximum members')).toBeInTheDocument());
    await realUserEvent.click(checkbox);

    expect(checkbox).not.toBeChecked();
    await waitFor(() => expect(query.textbox.maybe('Maximum members')).toBeNull());
  });

  it('leaves room above its first control for the focus ring at the smallest spacing', async () => {
    document.documentElement.style.setProperty('--cl-spacing', '1px');
    try {
      await render(
        <Field.Root orientation='horizontal'>
          <Checkbox defaultChecked />
          <Field.Content>
            <Field.Label>Limit members</Field.Label>
            <Field.Details>
              <Checkbox aria-label='Notify admins' />
            </Field.Details>
          </Field.Content>
        </Field.Root>,
      );
      const clip = document.querySelector('.cl-field-details-clip');
      const control = query.checkbox('Notify admins');
      if (!clip) {
        throw new Error('Expected the clip');
      }
      await focus(control);
      const style = getComputedStyle(control);
      const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);

      expect(control.getBoundingClientRect().top - clip.getBoundingClientRect().top).toBeGreaterThanOrEqual(ring);
    } finally {
      document.documentElement.style.removeProperty('--cl-spacing');
    }
  });
});
