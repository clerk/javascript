import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent as realUserEvent } from 'vitest/browser';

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

describe('Field.Details', () => {
  it('leaves the form as soon as it starts closing', async () => {
    const user = userEvent.setup();
    render(<Authentication />);
    const form = screen.getByRole('form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected a form');
    }

    await user.click(screen.getByRole('radio', { name: 'Default' }));

    expect(screen.getByRole('textbox', { hidden: true })).toBeInTheDocument();
    expect(new FormData(form).has('domain')).toBe(false);
    expect(form.checkValidity()).toBe(true);
  });

  it('closes when a reset button resets its checkbox', async () => {
    render(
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

    await realUserEvent.click(screen.getByRole('checkbox', { name: 'Limit members' }));
    await realUserEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(screen.getByRole('checkbox', { name: 'Limit members' })).not.toBeChecked();
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Maximum members' })).toBeNull());
  });

  it('stays open when a reset button reset is canceled', async () => {
    render(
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

    await realUserEvent.click(screen.getByRole('checkbox', { name: 'Limit members' }));
    await realUserEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(screen.getByRole('checkbox', { name: 'Limit members' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument();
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
    const { rerender } = render(<Members checked />);
    screen.getByRole('textbox', { name: 'Maximum members' }).focus();

    rerender(<Members checked={false} />);

    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Limit members' }));
  });

  it('follows clicks after a reset button resets its checkbox', async () => {
    render(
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
    const checkbox = screen.getByRole('checkbox', { name: 'Limit members' });

    await realUserEvent.click(checkbox);
    await realUserEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument());
    await realUserEvent.click(checkbox);

    expect(checkbox).not.toBeChecked();
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Maximum members' })).toBeNull());
  });

  it('leaves room above its first control for the focus ring at the smallest spacing', () => {
    document.documentElement.style.setProperty('--cl-spacing', '1px');
    try {
      render(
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
      const control = screen.getByRole('checkbox', { name: 'Notify admins' });
      if (!clip) {
        throw new Error('Expected the clip');
      }
      control.focus();
      const style = getComputedStyle(control);
      const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);

      expect(control.getBoundingClientRect().top - clip.getBoundingClientRect().top).toBeGreaterThanOrEqual(ring);
    } finally {
      document.documentElement.style.removeProperty('--cl-spacing');
    }
  });
});
