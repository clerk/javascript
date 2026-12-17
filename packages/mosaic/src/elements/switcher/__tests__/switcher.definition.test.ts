import { describe, expect, it } from 'vitest';

import { readProps } from '../../definition';
import { switcherDefinition } from '../switcher.definition';

function read(attributes: Record<string, string>, props: object = {}) {
  return readProps(switcherDefinition.props, name => attributes[name] ?? null, props);
}

describe('switcher attributes', () => {
  it('reads every attribute', () => {
    expect(
      read({
        mode: 'combined',
        'hide-trigger-label': '',
        'hide-trigger-badge': '',
        'trigger-variant': 'full',
        'sign-in-url': '/sign-in',
        'after-switch-session-url': '/switched',
        'after-select-organization-url': '/org',
        'after-select-personal-url': '/me',
        'after-create-organization-url': '/created',
        'create-organization-url': '/create',
        'create-organization-mode': 'modal',
        'hide-personal': '',
        'skip-invitation-screen': 'true',
      }),
    ).toEqual({
      mode: 'combined',
      showTriggerLabel: false,
      triggerBadge: false,
      triggerVariant: 'full',
      signInUrl: '/sign-in',
      afterSwitchSessionUrl: '/switched',
      afterSelectOrganizationUrl: '/org',
      afterSelectPersonalUrl: '/me',
      afterCreateOrganizationUrl: '/created',
      createOrganizationUrl: '/create',
      createOrganizationMode: 'modal',
      hidePersonal: true,
      skipInvitationScreen: true,
    });
  });

  it('reads a boolean attribute as present whatever its value, as HTML does', () => {
    expect(read({ 'hide-personal': 'false' })).toEqual({ hidePersonal: true });
  });

  it('ignores values an attribute does not take', () => {
    expect(read({ mode: 'everyone', 'trigger-variant': 'huge' })).toEqual({});
  });

  it('lets props win over attributes, and keeps the props attributes cannot carry', () => {
    const onClick = () => {};
    expect(
      read(
        { mode: 'user', 'hide-trigger-label': '' },
        { showTriggerLabel: true, customMenuItems: [{ id: 'support', label: 'Support', onClick }] },
      ),
    ).toEqual({
      mode: 'user',
      showTriggerLabel: true,
      customMenuItems: [{ id: 'support', label: 'Support', onClick }],
    });
  });
});

describe('switcher props', () => {
  const { toProps } = switcherDefinition;

  it('defaults to the combined mode', () => {
    expect(toProps({})).toEqual({ mode: 'combined' });
  });

  it('keeps only the user options in user mode', () => {
    expect(toProps({ mode: 'user', signInUrl: '/sign-in', hidePersonal: true, triggerVariant: 'full' })).toEqual({
      mode: 'user',
      signInUrl: '/sign-in',
    });
  });

  it('keeps only the organization options in organization mode', () => {
    expect(toProps({ mode: 'organization', signInUrl: '/sign-in', hidePersonal: true })).toEqual({
      mode: 'organization',
      hidePersonal: true,
    });
  });

  it('navigates to create an organization when it has a URL to go to', () => {
    expect(toProps({ createOrganizationUrl: '/create', createOrganizationMode: 'modal' })).toEqual({
      mode: 'combined',
      createOrganizationUrl: '/create',
      createOrganizationMode: 'navigation',
    });
  });
});
