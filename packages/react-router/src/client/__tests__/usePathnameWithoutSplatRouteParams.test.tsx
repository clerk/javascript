import { render } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { usePathnameWithoutSplatRouteParams } from '../usePathnameWithoutSplatRouteParams';

const Probe = () => <span data-testid='path'>{usePathnameWithoutSplatRouteParams()}</span>;

const pathAt = (routePath: string, url: string) => {
  const { getByTestId, unmount } = render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path={routePath}
          element={<Probe />}
        />
      </Routes>
    </MemoryRouter>,
  );
  const path = getByTestId('path').textContent;
  unmount();
  return path;
};

describe('usePathnameWithoutSplatRouteParams', () => {
  it.each([
    ['/sign-in/*', '/sign-in', '/sign-in'],
    ['/sign-in/*', '/sign-in/', '/sign-in'],
    ['/sign-in/*', '/sign-in/factor-one', '/sign-in'],
    ['/sign-in/*', '/sign-in/sso-callback/extra', '/sign-in'],
    ['/user/:id/profile/*', '/user/123/profile/security', '/user/123/profile'],
    ['/*', '/', '/'],
    ['/*', '/security', '/'],
    ['/profile', '/profile', '/profile'],
    ['/sign-in/*', '/sign-in/sign-in', '/sign-in'],
    ['/security/*', '/security/security', '/security'],
    ['/a/:id/*', '/a/a/a', '/a/a'],
    ['/verify/sign-in/*', '/verify/sign-in/verify', '/verify/sign-in'],
    ['/account/*', '/account/a', '/account'],
    ['/account-security/*', '/account-security/security', '/account-security'],
    ['/billing-portal/*', '/billing-portal/billing/plans', '/billing-portal'],
    ['/my account/*', '/my%20account/my%20settings', '/my%20account'],
    ['/account/*', '/account/a/b', '/account'],
    ['/account/*', '/account/a%2Fb', '/account'],
    ['/account/*', '/account/a%2fb/c', '/account'],
    ['/account/*', '/account/a%252Fb', '/account'],
    ['/account/*', '/account/50%', '/account'],
  ])('route %s at %s is mounted at %s', (routePath, url, expected) => {
    expect(pathAt(routePath, url)).toBe(expected);
  });

  it('returns the mount path for every mount path and splat built from a small set of segments', () => {
    const segments = ['a', 'b', 'ab', 'sign-in'];
    const sequences = (maxLength: number): string[][] => {
      const all: string[][] = [[]];
      for (let length = 1; length <= maxLength; length++) {
        const shorter = all.filter(sequence => sequence.length === length - 1);
        shorter.forEach(sequence => segments.forEach(segment => all.push([...sequence, segment])));
      }
      return all;
    };

    const failures: string[] = [];
    let checked = 0;
    for (const mount of sequences(2).filter(sequence => sequence.length > 0)) {
      for (const splat of sequences(2)) {
        const mountPath = `/${mount.join('/')}`;
        const url = [mountPath, ...splat].join('/');
        const actual = pathAt(`${mountPath}/*`, url);
        checked++;
        if (actual !== mountPath) {
          failures.push(`${url} mounted at ${mountPath} returned ${actual}`);
        }
      }
    }

    expect(checked).toBe(420);
    expect(failures).toEqual([]);
  });
});
