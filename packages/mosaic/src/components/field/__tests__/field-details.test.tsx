import { act } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, query, render, waitFor } from '../../../__tests__/testing';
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

function formOf(element: HTMLElement) {
  if (!(element instanceof HTMLFormElement)) {
    throw new Error('Expected a form');
  }
  return element;
}

describe('Field.Details', () => {
  it('shows while its radio is picked in an uncontrolled group', async () => {
    await render(<Authentication defaultValue='default' />);

    expect(query.textbox.maybe('Domain')).not.toBeInTheDocument();
    await click(query.radio('Single sign-on'));
    expect(query.textbox('Domain')).toBeInTheDocument();

    await click(query.radio('Default'));
    await waitFor(() => expect(query.textbox.maybe('Domain')).not.toBeInTheDocument());
  });

  it('follows a controlled group', async () => {
    const { rerender } = await render(<Authentication value='sso' />);
    expect(query.textbox('Domain')).toBeInTheDocument();

    await rerender(<Authentication value='default' />);
    await waitFor(() => expect(query.textbox.maybe('Domain')).not.toBeInTheDocument());
  });

  it('shows while an uncontrolled checkbox is checked', async () => {
    await render(<LimitMembers />);

    expect(query.textbox.maybe('Maximum members')).not.toBeInTheDocument();
    await click(query.checkbox('Limit members'));
    expect(query.textbox('Maximum members')).toBeInTheDocument();
    await click(query.checkbox('Limit members'));
    await waitFor(() => expect(query.textbox.maybe('Maximum members')).not.toBeInTheDocument());
  });

  it('starts open for a checkbox that starts checked', async () => {
    await render(<LimitMembers defaultChecked />);
    expect(query.textbox('Maximum members')).toBeInTheDocument();
  });

  it('opens without animating for a control that starts checked', async () => {
    const { container } = await render(<LimitMembers defaultChecked />);
    expect(container.querySelector('.cl-field-details')).not.toHaveAttribute('data-starting-style');
  });

  it('opens without animating when open is set from the start', async () => {
    const { container } = await render(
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

  it('opens without animating for a radio its group starts on', async () => {
    const { container } = await render(<Authentication defaultValue='sso' />);
    expect(container.querySelector('.cl-field-details')).not.toHaveAttribute('data-starting-style');
  });

  it('shows while a switch is on', async () => {
    await render(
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

    await click(query.switch('Allow invitations'));
    expect(query.textbox('Invite message')).toBeInTheDocument();
  });

  it('follows open when it is set', async () => {
    await render(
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
    expect(query.textbox('Maximum members')).toBeInTheDocument();
  });

  it('is a group named by its choice', async () => {
    await render(<Authentication value='sso' />);
    expect(query.group('Single sign-on')).toContainElement(query.textbox('Domain'));
  });

  it('keeps the fields inside it apart from the choice', async () => {
    await render(<Authentication value='sso' />);
    expect(query.radio('Single sign-on')).toHaveAccessibleDescription('Require an identity provider');
    expect(query.textbox('Domain')).toHaveAccessibleDescription('Members sign in with this domain');
  });

  it('does not tie a bare control inside it to the choice', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(<LimitMembers defaultChecked />);

    const checkbox = query.checkbox('Limit members');
    expect(query.textbox('Maximum members')).not.toHaveAttribute('id', checkbox.id);
    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves no closed fields in the form data', async () => {
    await render(
      <form aria-label='Settings'>
        <Authentication defaultValue='sso' />
      </form>,
    );
    const form = formOf(query.form('Settings'));

    expect(new FormData(form).has('domain')).toBe(true);
    await click(query.radio('Default'));
    await waitFor(() => expect(new FormData(form).has('domain')).toBe(false));
  });

  it('closes when its form resets an uncontrolled checkbox', async () => {
    await render(
      <form aria-label='Members'>
        <LimitMembers />
      </form>,
    );
    const form = formOf(query.form('Members'));

    await click(query.checkbox('Limit members'));
    expect(query.textbox('Maximum members')).toBeInTheDocument();
    act(() => form.reset());

    expect(query.checkbox('Limit members')).not.toBeChecked();
    await waitFor(() => expect(query.textbox.maybe('Maximum members')).toBeNull());
  });

  it('stays open when its form cancels the reset', async () => {
    await render(
      <form
        aria-label='Members'
        onReset={event => event.preventDefault()}
      >
        <LimitMembers />
      </form>,
    );
    const form = formOf(query.form('Members'));

    await click(query.checkbox('Limit members'));
    act(() => form.reset());

    expect(query.checkbox('Limit members')).toBeChecked();
    expect(query.textbox('Maximum members')).toBeInTheDocument();
  });

  it('moves focus to its control when it closes around the focus', async () => {
    const { rerender } = await render(<LimitMembers checked />);

    await click(query.textbox('Maximum members'));
    await rerender(<LimitMembers checked={false} />);

    expect(query.checkbox('Limit members')).toHaveFocus();
  });
});
