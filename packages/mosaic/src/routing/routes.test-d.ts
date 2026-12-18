import { describe, expectTypeOf, test } from 'vitest';

import type { MosaicLocation } from './location';
import { createRouter } from './router';
import type { RouteParams } from './routes';
import type { ReturnUrl } from './use-router';

describe('RouteParams', () => {
  test('infers required and optional params from the pattern', () => {
    expectTypeOf<RouteParams<'org/:orgId/member/:memberId?'>>().toEqualTypeOf<
      Record<'orgId', string> & Partial<Record<'memberId', string>>
    >();
  });

  test('infers no params for a static pattern', () => {
    expectTypeOf<keyof RouteParams<'security'>>().toEqualTypeOf<never>();
  });
});

describe('Router', () => {
  const location: MosaicLocation = {
    useSegmentParts: () => [],
    write: () => {},
    clear: () => {},
    hasRendered: () => true,
    own: () => () => {},
  };
  const router = createRouter(
    { index: '', security: 'security', statement: 'billing/statement/:statementId' },
    location,
  );

  test('requires the params a pattern declares', () => {
    router.go('security');
    router.go('statement', { statementId: 'st_1' });
    // @ts-expect-error statementId is required
    router.go('statement');
    // @ts-expect-error unknown route
    router.go('billing');
  });

  test('narrows the route name', () => {
    expectTypeOf(router.parse([])?.name).toEqualTypeOf<'index' | 'security' | 'statement' | undefined>();
  });
});

describe('ReturnUrl', () => {
  const returnUrl: ReturnUrl<{ security: 'security'; statement: 'billing/statement/:statementId' }> = () => '';

  test('takes the params a pattern declares and returns a URL', () => {
    expectTypeOf(returnUrl('security')).toEqualTypeOf<string>();
    returnUrl('statement', { statementId: 'st_1' });
    // @ts-expect-error statementId is required
    returnUrl('statement');
    // @ts-expect-error unknown route
    returnUrl('billing');
    // @ts-expect-error a return URL takes no write options
    returnUrl('security', {}, { replace: true });
  });

  test('takes the query the return brings back, after the params', () => {
    returnUrl('security', undefined, { query: new URLSearchParams() });
    returnUrl('statement', { statementId: 'st_1' }, { query: new URLSearchParams() });
    // @ts-expect-error statementId is required before the options
    returnUrl('statement', undefined, { query: new URLSearchParams() });
    // @ts-expect-error the query is URLSearchParams, not a string
    returnUrl('security', undefined, { query: 'a=1' });
  });
});
