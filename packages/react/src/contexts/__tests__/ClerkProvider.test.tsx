import {
  beBY,
  csCZ,
  deDE,
  enUS,
  esES,
  frFR,
  itIT,
  jaJP,
  koKR,
  ptBR,
  ruRU,
  skSK,
  svSE,
  trTR,
  ukUA,
} from '@clerk/localizations';
import { dark } from '@clerk/ui/themes';
import { render } from '@testing-library/react';
import React from 'react';
import { afterAll, beforeAll, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { ClerkProviderProps as GenericClerkProviderProps, Ui } from '../../types';
import { IsomorphicClerk } from '../../isomorphicClerk';
import { ClerkProvider } from '../ClerkProvider';

vi.mock('../../isomorphicClerk', () => {
  let instance: any;
  class IsomorphicClerk {
    status = 'loading';
    on = vi.fn();
    off = vi.fn();
    __internal_updateProps = vi.fn().mockResolvedValue(undefined);
    static getOrCreateInstance() {
      instance ??= new IsomorphicClerk();
      return instance;
    }
    static clearInstance() {
      instance = undefined;
    }
  }
  return { IsomorphicClerk };
});

type ClerkProviderProps = Parameters<typeof ClerkProvider>[0];
type CustomAppearance = {
  options?: {
    customFlag?: boolean;
  };
};
const customUi = {} as Ui<CustomAppearance>;

describe('ClerkProvider', () => {
  describe('Type tests', () => {
    describe('publishableKey', () => {
      it('accepts an explicit publishableKey', () => {
        expectTypeOf({ publishableKey: 'test', children: '' }).toMatchTypeOf<ClerkProviderProps>();
      });

      it('accepts no explicit publishableKey', () => {
        expectTypeOf({ children: '' }).toMatchTypeOf<ClerkProviderProps>();
      });
    });
  });

  describe('prefetchUI', () => {
    const defaultProps = { publishableKey: 'test', children: '' };

    it('accepts false to disable UI prefetching', () => {
      expectTypeOf({ ...defaultProps, prefetchUI: false as const }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('accepts undefined for default behavior', () => {
      expectTypeOf({ ...defaultProps, prefetchUI: undefined }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('accepts true to explicitly enable UI prefetching', () => {
      expectTypeOf({ ...defaultProps, prefetchUI: true as const }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('rejects non-boolean values', () => {
      expectTypeOf({ ...defaultProps, prefetchUI: 'test' }).not.toMatchTypeOf<ClerkProviderProps>();
    });
  });

  describe('appearance', () => {
    const defaultProps = { publishableKey: 'test', children: '' };

    it('exists as a prop', () => {
      expectTypeOf({ ...defaultProps, appearance: {} }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('includes variables, elements, options baseTheme', () => {
      expectTypeOf({
        ...defaultProps,
        appearance: { elements: {}, variables: {}, options: {}, thene: dark },
      }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('errors if a non existent key is provided', () => {
      expectTypeOf({
        ...defaultProps,
        appearance: { variables: { nonExistentKey: '' } },
      }).not.toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        appearance: { options: { nonExistentKey: '' } },
      }).not.toMatchTypeOf<ClerkProviderProps>();

      // expectTypeOf({
      //   ...defaultProps,
      //   appearance: { elements: { nonExistentKey: '' } },
      // }).not.toMatchTypeOf<ClerkProviderProps>();
    });

    it('is driven by the passed ui object type', () => {
      expectTypeOf({
        ...defaultProps,
        ui: customUi,
        appearance: { options: { customFlag: true } },
      }).toMatchTypeOf<GenericClerkProviderProps<typeof customUi>>();

      expectTypeOf({
        ...defaultProps,
        appearance: { options: { customFlag: true } },
      }).not.toMatchTypeOf<ClerkProviderProps>();
    });
  });

  describe('localization', () => {
    const defaultProps = { publishableKey: 'test', children: '' };

    it('exists as a prop', () => {
      expectTypeOf({ ...defaultProps, localization: {} }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('errors if a non existent key is provided', () => {
      expectTypeOf({
        ...defaultProps,
        localization: { a: 'test' },
      }).not.toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: { signUp: { start: 'test' } },
      }).not.toMatchTypeOf<ClerkProviderProps>();
    });

    it('works with all our prebuilt localizations', () => {
      expectTypeOf({
        ...defaultProps,
        localization: beBY,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: deDE,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: frFR,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: enUS,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: esES,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: itIT,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: ptBR,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: ruRU,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: svSE,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: trTR,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: jaJP,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: jaJP,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: csCZ,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: koKR,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: skSK,
      }).toMatchTypeOf<ClerkProviderProps>();

      expectTypeOf({
        ...defaultProps,
        localization: ukUA,
      }).toMatchTypeOf<ClerkProviderProps>();
    });

    it('is able to receive multiple localizations', () => {
      expectTypeOf({
        ...defaultProps,
        localization: { ...frFR, ...deDE },
      }).toMatchTypeOf<ClerkProviderProps>();
    });
  });

  describe('children', () => {
    it('errors if no children', () => {
      expectTypeOf({ publishableKey: 'test' }).not.toMatchTypeOf<ClerkProviderProps>();
    });
  });

  describe('navigation options', () => {
    it('expects both routerPush & routerReplace to pass', () => {
      expectTypeOf({
        publishableKey: 'test',
        children: '',
        routerPush: () => {},
        routerReplace: () => {},
      }).toMatchTypeOf<ClerkProviderProps>();
    });
  });

  describe('duplicate detection', () => {
    const pk = 'pk_test_Y2xlcmsuY2xlcmsuZGV2JA';
    const originalError = console.error;

    beforeAll(() => {
      console.error = vi.fn();
    });

    afterAll(() => {
      console.error = originalError;
    });

    it('throws when a ClerkProvider is nested inside another ClerkProvider', () => {
      expect(() =>
        render(
          <ClerkProvider publishableKey={pk}>
            <ClerkProvider publishableKey={pk}>
              <div />
            </ClerkProvider>
          </ClerkProvider>,
        ),
      ).toThrow(/multiple <ClerkProvider>/);
    });

    it('does not throw when a second React root mounts while the first is still mounted', () => {
      const first = render(
        <ClerkProvider publishableKey={pk}>
          <div />
        </ClerkProvider>,
      );
      expect(() =>
        render(
          <ClerkProvider publishableKey={pk}>
            <div />
          </ClerkProvider>,
        ),
      ).not.toThrow();
      first.unmount();
    });
  });

  describe('prop updates', () => {
    const pk = 'pk_test_Y2xlcmsuY2xlcmsuZGV2JA';

    it('does not call __internal_updateProps on initial mount', () => {
      const { unmount } = render(
        <ClerkProvider
          publishableKey={pk}
          appearance={{ variables: { colorPrimary: '#000' } }}
          localization={enUS}
        >
          <div />
        </ClerkProvider>,
      );

      const instance = IsomorphicClerk.getOrCreateInstance({} as any);
      expect(instance.__internal_updateProps).not.toHaveBeenCalled();
      unmount();
    });

    it('calls __internal_updateProps when appearance or localization changes after mount', () => {
      const initialAppearance = { variables: { colorPrimary: '#000' } };
      const updatedAppearance = { variables: { colorPrimary: '#fff' } };

      const { rerender, unmount } = render(
        <ClerkProvider
          publishableKey={pk}
          appearance={initialAppearance}
          localization={enUS}
        >
          <div />
        </ClerkProvider>,
      );

      const instance = IsomorphicClerk.getOrCreateInstance({} as any);
      expect(instance.__internal_updateProps).not.toHaveBeenCalled();

      rerender(
        <ClerkProvider
          publishableKey={pk}
          appearance={updatedAppearance}
          localization={enUS}
        >
          <div />
        </ClerkProvider>,
      );

      expect(instance.__internal_updateProps).toHaveBeenCalledTimes(1);
      expect(instance.__internal_updateProps).toHaveBeenCalledWith({ appearance: updatedAppearance });

      rerender(
        <ClerkProvider
          publishableKey={pk}
          appearance={updatedAppearance}
          localization={frFR}
        >
          <div />
        </ClerkProvider>,
      );

      expect(instance.__internal_updateProps).toHaveBeenCalledTimes(2);
      expect(instance.__internal_updateProps).toHaveBeenLastCalledWith({
        options: expect.objectContaining({ localization: frFR }),
      });

      unmount();
    });

    it('calls __internal_updateProps on mount when IsomorphicClerk is already loaded', () => {
      const appearance = { variables: { colorPrimary: '#000' } };
      const instance = IsomorphicClerk.getOrCreateInstance({} as any);
      (instance as any).loaded = true;

      const { unmount } = render(
        <ClerkProvider
          publishableKey={pk}
          appearance={appearance}
          localization={enUS}
        >
          <div />
        </ClerkProvider>,
      );

      expect(instance.__internal_updateProps).toHaveBeenCalledTimes(2);
      expect(instance.__internal_updateProps).toHaveBeenCalledWith({ appearance });
      expect(instance.__internal_updateProps).toHaveBeenCalledWith({
        options: expect.objectContaining({ localization: enUS }),
      });

      unmount();
    });
  });
});
