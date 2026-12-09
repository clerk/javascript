import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Checkbox } from '../../checkbox';
import { Input } from '../../input';
import { Radio } from '../../radio';
import { Switch } from '../../switch';
import { Field } from '..';

afterEach(() => {
  vi.restoreAllMocks();
});

function Authentication(props: { value?: string; defaultValue?: string; onValueChange?: (value: string) => void }) {
  return (
    <Radio.Group
      aria-label='Authentication'
      {...props}
    >
      <Field.Root orientation='horizontal'>
        <Radio.Item value='default' />
        <Field.Label>Default</Field.Label>
      </Field.Root>
      <Field.Root orientation='horizontal'>
        <Radio.Item value='sso' />
        <Field.Content>
          <Field.Label>Single sign-on</Field.Label>
          <Field.Description>Require an identity provider</Field.Description>
          <Field.Details>
            <Field.Root>
              <Field.Label>Domain</Field.Label>
              <Input name='domain' />
              <Field.Description>Members sign in with this domain</Field.Description>
            </Field.Root>
          </Field.Details>
        </Field.Content>
      </Field.Root>
    </Radio.Group>
  );
}

function LimitMembers({ defaultChecked, checked }: { defaultChecked?: boolean; checked?: boolean }) {
  return (
    <Field.Root orientation='horizontal'>
      <Checkbox
        defaultChecked={defaultChecked}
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

describe('Field.Details', () => {
  it('shows while its radio is picked in an uncontrolled group', async () => {
    const user = userEvent.setup();
    render(<Authentication defaultValue='default' />);

    expect(screen.queryByRole('textbox', { name: 'Domain' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Single sign-on' }));
    expect(screen.getByRole('textbox', { name: 'Domain' })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Default' }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Domain' })).not.toBeInTheDocument());
  });

  it('follows a controlled group', () => {
    const { rerender } = render(<Authentication value='sso' />);
    expect(screen.getByRole('textbox', { name: 'Domain' })).toBeInTheDocument();

    rerender(<Authentication value='default' />);
    return waitFor(() => expect(screen.queryByRole('textbox', { name: 'Domain' })).not.toBeInTheDocument());
  });

  it('shows while an uncontrolled checkbox is checked', async () => {
    const user = userEvent.setup();
    render(<LimitMembers />);

    expect(screen.queryByRole('textbox', { name: 'Maximum members' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Limit members' }));
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Limit members' }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Maximum members' })).not.toBeInTheDocument());
  });

  it('starts open for a checkbox that starts checked', () => {
    render(<LimitMembers defaultChecked />);
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument();
  });

  it('opens without animating for a control that starts checked', () => {
    const { container } = render(<LimitMembers defaultChecked />);
    expect(container.querySelector('.cl-field-details')).not.toHaveAttribute('data-starting-style');
  });

  it('opens without animating when open is set from the start', () => {
    const { container } = render(
      <Field.Root orientation='horizontal'>
        <Checkbox />
        <Field.Content>
          <Field.Label>Limit members</Field.Label>
          <Field.Details open>
            <Input aria-label='Maximum members' />
          </Field.Details>
        </Field.Content>
      </Field.Root>,
    );
    expect(container.querySelector('.cl-field-details')).not.toHaveAttribute('data-starting-style');
  });

  it('opens without animating for a radio its group starts on', () => {
    const { container } = render(<Authentication defaultValue='sso' />);
    expect(container.querySelector('.cl-field-details')).not.toHaveAttribute('data-starting-style');
  });

  it('shows while a switch is on', async () => {
    const user = userEvent.setup();
    render(
      <Field.Root orientation='horizontal'>
        <Switch />
        <Field.Content>
          <Field.Label>Allow invitations</Field.Label>
          <Field.Details>
            <Input aria-label='Invite message' />
          </Field.Details>
        </Field.Content>
      </Field.Root>,
    );

    await user.click(screen.getByRole('switch', { name: 'Allow invitations' }));
    expect(screen.getByRole('textbox', { name: 'Invite message' })).toBeInTheDocument();
  });

  it('follows open when it is set', () => {
    render(
      <Field.Root orientation='horizontal'>
        <Checkbox />
        <Field.Content>
          <Field.Label>Limit members</Field.Label>
          <Field.Details open>
            <Input aria-label='Maximum members' />
          </Field.Details>
        </Field.Content>
      </Field.Root>,
    );
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument();
  });

  it('is a group named by its choice', () => {
    render(<Authentication value='sso' />);
    expect(screen.getByRole('group', { name: 'Single sign-on' })).toContainElement(
      screen.getByRole('textbox', { name: 'Domain' }),
    );
  });

  it('keeps the fields inside it apart from the choice', () => {
    render(<Authentication value='sso' />);
    expect(screen.getByRole('radio', { name: 'Single sign-on' })).toHaveAccessibleDescription(
      'Require an identity provider',
    );
    expect(screen.getByRole('textbox', { name: 'Domain' })).toHaveAccessibleDescription(
      'Members sign in with this domain',
    );
  });

  it('does not tie a bare control inside it to the choice', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<LimitMembers defaultChecked />);

    const checkbox = screen.getByRole('checkbox', { name: 'Limit members' });
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).not.toHaveAttribute('id', checkbox.id);
    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves no closed fields in the form data', async () => {
    const user = userEvent.setup();
    render(
      <form aria-label='Settings'>
        <Authentication defaultValue='sso' />
      </form>,
    );
    const form = screen.getByRole('form', { name: 'Settings' });
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected a form');
    }

    expect(new FormData(form).has('domain')).toBe(true);
    await user.click(screen.getByRole('radio', { name: 'Default' }));
    await waitFor(() => expect(new FormData(form).has('domain')).toBe(false));
  });

  it('closes when its form resets an uncontrolled checkbox', async () => {
    const user = userEvent.setup();
    render(
      <form aria-label='Members'>
        <LimitMembers />
      </form>,
    );
    const form = screen.getByRole('form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected a form');
    }

    await user.click(screen.getByRole('checkbox', { name: 'Limit members' }));
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument();
    act(() => form.reset());

    expect(screen.getByRole('checkbox', { name: 'Limit members' })).not.toBeChecked();
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Maximum members' })).toBeNull());
  });

  it('stays open when its form cancels the reset', async () => {
    const user = userEvent.setup();
    render(
      <form
        aria-label='Members'
        onReset={event => event.preventDefault()}
      >
        <LimitMembers />
      </form>,
    );
    const form = screen.getByRole('form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected a form');
    }

    await user.click(screen.getByRole('checkbox', { name: 'Limit members' }));
    act(() => form.reset());

    expect(screen.getByRole('checkbox', { name: 'Limit members' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Maximum members' })).toBeInTheDocument();
  });

  it('moves focus to its control when it closes around the focus', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<LimitMembers checked />);

    await user.click(screen.getByRole('textbox', { name: 'Maximum members' }));
    rerender(<LimitMembers checked={false} />);

    expect(screen.getByRole('checkbox', { name: 'Limit members' })).toHaveFocus();
  });
});
