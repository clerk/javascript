import { describe, expect, it } from 'vitest';

import { toSwitcherProps } from '../switcher.attributes';

function read(attributes: Record<string, string>) {
  return (name: string) => attributes[name] ?? null;
}

describe('toSwitcherProps', () => {
  it('reads every attribute of the combined mode', () => {
    expect(
      toSwitcherProps(
        read({
          'show-trigger-label': '',
          'trigger-badge': 'false',
          'trigger-variant': 'full',
          'sign-in-url': '/sign-in',
          'after-switch-session-url': '/switched',
          'after-select-organization-url': '/org',
          'after-select-personal-url': '/me',
          'after-create-organization-url': '/created',
          'create-organization-url': '/create',
          'hide-personal': '',
          'skip-invitation-screen': 'true',
        }),
        {},
      ),
    ).toEqual({
      mode: 'combined',
      showTriggerLabel: true,
      triggerBadge: false,
      triggerVariant: 'full',
      signInUrl: '/sign-in',
      afterSwitchSessionUrl: '/switched',
      afterSelectOrganizationUrl: '/org',
      afterSelectPersonalUrl: '/me',
      afterCreateOrganizationUrl: '/created',
      createOrganizationUrl: '/create',
      createOrganizationMode: 'navigation',
      hidePersonal: true,
      skipInvitationScreen: true,
    });
  });

  it('leaves out what a missing attribute would set', () => {
    expect(toSwitcherProps(read({}), {})).toEqual({ mode: 'combined' });
  });

  it('keeps only the user options in user mode', () => {
    expect(
      toSwitcherProps(
        read({ mode: 'user', 'sign-in-url': '/sign-in', 'hide-personal': '', 'trigger-variant': 'full' }),
        {},
      ),
    ).toEqual({ mode: 'user', signInUrl: '/sign-in' });
  });

  it('keeps only the organization options in organization mode', () => {
    expect(toSwitcherProps(read({ mode: 'organization', 'sign-in-url': '/sign-in', 'hide-personal': '' }), {})).toEqual(
      { mode: 'organization', hidePersonal: true },
    );
  });

  it('ignores values an attribute does not take', () => {
    expect(toSwitcherProps(read({ mode: 'everyone', 'trigger-variant': 'huge' }), {})).toEqual({ mode: 'combined' });
  });

  it('lets props win over attributes, and keeps the props attributes cannot carry', () => {
    const onClick = () => {};
    expect(
      toSwitcherProps(read({ mode: 'user', 'show-trigger-label': 'false' }), {
        mode: 'user',
        showTriggerLabel: true,
        customMenuItems: [{ id: 'support', label: 'Support', onClick }],
      }),
    ).toEqual({
      mode: 'user',
      showTriggerLabel: true,
      customMenuItems: [{ id: 'support', label: 'Support', onClick }],
    });
  });
});
