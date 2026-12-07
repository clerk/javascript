import * as stylex from '@stylexjs/stylex';
import { within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../__tests__/testing';
import { Field } from '../field';
import { Radio } from '.';
import { RadioContext } from './radio.context';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Radio', () => {
  it('renders a native radio wrapped in the slot element', async () => {
    await render(<Radio.Item aria-label='All organizations' />);
    const input = query.radio('All organizations');
    expect(input).toHaveClass('cl-radio-input');
    expect(input.parentElement).toHaveClass('cl-radio');
  });

  it('takes defaults from RadioContext, with its own props winning', async () => {
    await render(
      <RadioContext.Provider value={{ checked: true, disabled: true, size: 'sm' }}>
        <Radio.Item
          aria-label='Defaults'
          readOnly
        />
        <Radio.Item
          aria-label='Overrides'
          checked={false}
          disabled={false}
          size='md'
          readOnly
        />
      </RadioContext.Provider>,
    );
    const defaults = query.radio('Defaults');
    expect(defaults).toBeChecked();
    expect(defaults).toBeDisabled();
    expect(defaults.parentElement).toHaveAttribute('data-size', 'sm');
    const overrides = query.radio('Overrides');
    expect(overrides).not.toBeChecked();
    expect(overrides).toBeEnabled();
    expect(overrides.parentElement).toHaveAttribute('data-size', 'md');
  });

  it('checks one radio at a time within a name', async () => {
    const onChange = vi.fn();
    await render(
      <>
        <Radio.Item
          aria-label='All'
          name='access'
          value='all'
          defaultChecked
        />
        <Radio.Item
          aria-label='Selected'
          name='access'
          value='selected'
          onChange={onChange}
        />
      </>,
    );

    await click(query.radio('Selected'));

    expect(query.radio('Selected')).toBeChecked();
    expect(query.radio('All')).not.toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('reflects the size axis on the slot element', async () => {
    await render(
      <Radio.Item
        aria-label='All'
        size='sm'
      />,
    );
    expect(query.radio().parentElement).toHaveAttribute('data-size', 'sm');
  });

  it('disables the input', async () => {
    await render(
      <Radio.Item
        aria-label='All'
        disabled
      />,
    );
    expect(query.radio()).toBeDisabled();
  });

  it('merges xstyle atoms onto the slot element', async () => {
    await render(
      <Radio.Item
        aria-label='All'
        xstyle={atoms.spaced}
      />,
    );
    expect(query.radio().parentElement).toHaveClass('cl-radio', stylex.props(atoms.spaced).className ?? '');
  });

  it('forwards the ref and arbitrary input props to the input', async () => {
    const ref = React.createRef<HTMLInputElement>();
    await render(
      <Radio.Item
        ref={ref}
        aria-label='All'
        name='access'
        value='all'
      />,
    );
    const input = query.radio();
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute('name', 'access');
    expect(input).toHaveAttribute('value', 'all');
  });

  it('takes its label, description and disabled state from a Field', async () => {
    await render(
      <Field.Root orientation='horizontal'>
        <Radio.Item name='access' />
        <Field.Content>
          <Field.Label>All organizations</Field.Label>
          <Field.Description>Applies to every organization you belong to.</Field.Description>
        </Field.Content>
      </Field.Root>,
    );

    const radio = query.radio('All organizations');
    expect(radio).toHaveAttribute('aria-describedby', query.text('Applies to every organization you belong to.').id);
    await click(query.text('All organizations'));
    expect(radio).toBeChecked();
  });

  it('disables the radio inside a disabled Field', async () => {
    await render(
      <Field.Root
        orientation='horizontal'
        disabled
      >
        <Radio.Item />
        <Field.Label>All organizations</Field.Label>
      </Field.Root>,
    );
    expect(query.radio('All organizations')).toBeDisabled();
  });

  describe('Group', () => {
    function Group(props: Partial<React.ComponentProps<typeof Radio.Group>>) {
      return (
        <Radio.Group
          aria-label='Organization access'
          {...props}
        >
          <Radio.Item
            aria-label='All'
            value='all'
          />
          <Radio.Item
            aria-label='Selected'
            value='selected'
          />
        </Radio.Group>
      );
    }

    it('renders a labelled radiogroup', async () => {
      await render(<Group />);
      expect(query.radiogroup('Organization access')).toHaveClass('cl-radio-group');
    });

    it('checks the item matching its value and reports the one the user picks', async () => {
      const onValueChange = vi.fn();
      await render(
        <Group
          value='all'
          onValueChange={onValueChange}
        />,
      );
      expect(query.radio('All')).toBeChecked();

      await click(query.radio('Selected'));

      expect(onValueChange).toHaveBeenCalledWith('selected');
      expect(query.radio('All')).toBeChecked();
    });

    it('tracks the selection itself from a default value', async () => {
      await render(<Group defaultValue='all' />);

      await click(query.radio('Selected'));

      expect(query.radio('Selected')).toBeChecked();
      expect(query.radio('All')).not.toBeChecked();
    });

    it('gives every item the same name', async () => {
      await render(<Group />);
      const [all, selected] = query.radio.all();
      expect(all.getAttribute('name')).toBeTruthy();
      expect(selected).toHaveAttribute('name', all.getAttribute('name') ?? '');
    });

    it('posts the name it is given', async () => {
      await render(<Group name='access' />);
      expect(query.radio('All')).toHaveAttribute('name', 'access');
    });

    it('submits its value with a form when it has a name', async () => {
      const { container } = await render(
        <form>
          <Group
            name='access'
            defaultValue='all'
          />
        </form>,
      );
      expect(formEntries(container)).toEqual([['access', 'all']]);
    });

    it('submits a non-string value as its JSON', async () => {
      const { container } = await render(
        <form>
          <Radio.Group
            name='size'
            defaultValue={10}
          >
            <Radio.Item value={10} />
            <Radio.Item value={{ id: 20 }} />
          </Radio.Group>
        </form>,
      );
      expect(formEntries(container)).toEqual([['size', '10']]);
      expect(query.radio.all()[1]).toHaveAttribute('value', '{"id":20}');
    });

    it('submits nothing with a form when it has no name', async () => {
      const { container } = await render(
        <form>
          <Group defaultValue='all' />
        </form>,
      );
      expect(formEntries(container)).toEqual([]);
    });

    it('disables every item', async () => {
      await render(<Group disabled />);
      const radios = query.radio.all();
      expect(radios).toHaveLength(2);
      for (const radio of radios) {
        expect(radio).toBeDisabled();
      }
    });

    it('labels each item with its own Field', async () => {
      await render(
        <Radio.Group aria-label='Organization access'>
          <Field.Root orientation='horizontal'>
            <Radio.Item value='all' />
            <Field.Label>All organizations</Field.Label>
          </Field.Root>
        </Radio.Group>,
      );
      expect(query.radio('All organizations')).toHaveAttribute('value', 'all');
    });

    it('reflects its layout for theming', async () => {
      await render(<Group layout='grid' />);
      expect(query.radiogroup()).toHaveAttribute('data-layout', 'grid');
    });
  });

  describe('Card', () => {
    function Card({ value, label, description, disabled }: CardProps) {
      return (
        <Radio.Card
          value={value}
          disabled={disabled}
        >
          <Radio.Content>
            <Radio.Label>{label}</Radio.Label>
            {description ? <Radio.Description>{description}</Radio.Description> : null}
          </Radio.Content>
        </Radio.Card>
      );
    }

    function Picker(props: Partial<React.ComponentProps<typeof Radio.Group>> & { oktaDisabled?: boolean }) {
      const { oktaDisabled, ...groupProps } = props;
      return (
        <Radio.Group
          aria-label='Identity provider'
          {...groupProps}
        >
          <Card
            value='okta'
            label='Okta workforce'
            description='Sign in with Okta.'
            disabled={oktaDisabled}
          />
          <Card
            value='google'
            label='Google Workspace'
          />
        </Radio.Group>
      );
    }

    it('names the radio from its label and describes it with its description', async () => {
      await render(<Picker />);
      const radio = query.radio('Okta workforce');
      expect(radio).toHaveAccessibleDescription('Sign in with Okta.');
    });

    it('picks its value when the user clicks anywhere on the card', async () => {
      const onValueChange = vi.fn();
      await render(<Picker onValueChange={onValueChange} />);

      await click(query.text('Sign in with Okta.'));

      expect(onValueChange).toHaveBeenCalledWith('okta');
      expect(query.radio('Okta workforce')).toBeChecked();
    });

    it('reflects whether it is checked for theming', async () => {
      await render(<Picker defaultValue='google' />);
      const okta = query.text('Okta workforce').closest('.cl-radio-card');
      const google = query.text('Google Workspace').closest('.cl-radio-card');
      expect(okta).not.toHaveAttribute('data-checked');
      expect(google).toHaveAttribute('data-checked');

      await click(query.text('Okta workforce'));

      expect(okta).toHaveAttribute('data-checked');
      expect(google).not.toHaveAttribute('data-checked');
    });

    it('cannot be picked when it is disabled', async () => {
      const onValueChange = vi.fn();
      await render(
        <Picker
          oktaDisabled
          onValueChange={onValueChange}
        />,
      );
      const radio = query.radio('Okta workforce');
      expect(radio).toBeDisabled();
      expect(query.text('Okta workforce').closest('.cl-radio-card')).toHaveAttribute('data-disabled');

      await click(query.text('Okta workforce'));

      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('cannot be picked when its group is disabled', async () => {
      await render(<Picker disabled />);
      const radios = query.radio.all();
      expect(radios).toHaveLength(2);
      for (const radio of radios) {
        expect(radio).toBeDisabled();
      }
    });
  });

  describe('Section', () => {
    it('groups its radios under its label and shares the group name across sections', async () => {
      await render(
        <Radio.Group aria-label='Identity provider'>
          <Radio.Section label='SAML'>
            <Radio.Item
              aria-label='Okta workforce'
              value='okta'
            />
          </Radio.Section>
          <Radio.Section label='OpenID Connect (OIDC)'>
            <Radio.Item
              aria-label='OIDC Provider'
              value='oidc'
            />
          </Radio.Section>
        </Radio.Group>,
      );
      const saml = query.group('SAML');
      const oidc = query.group('OpenID Connect (OIDC)');
      const okta = within(saml).getByRole('radio', { name: 'Okta workforce' });
      const oidcRadio = within(oidc).getByRole('radio', { name: 'OIDC Provider' });
      expect(okta.getAttribute('name')).toBeTruthy();
      expect(oidcRadio).toHaveAttribute('name', okta.getAttribute('name') ?? '');
    });

    it('reflects its layout for theming', async () => {
      await render(
        <Radio.Group aria-label='Identity provider'>
          <Radio.Section
            label='SAML'
            layout='grid'
          >
            <Radio.Item
              aria-label='Okta workforce'
              value='okta'
            />
          </Radio.Section>
        </Radio.Group>,
      );
      expect(query.group('SAML')).toHaveAttribute('data-layout', 'grid');
    });
  });
});

interface CardProps {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

function formEntries(container: HTMLElement) {
  const form = container.querySelector('form');
  if (!form) {
    throw new Error('Expected a form');
  }
  return [...new FormData(form).entries()];
}
