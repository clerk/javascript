import { renderHook } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import type { MosaicIconOverrides } from '../icons/overrides';
import { useMosaicIcons } from '../icons/overrides';
import { useLocale, useMessages } from '../localization';
import { MosaicProvider } from '../mosaic-provider';
import { DirectionContext } from '../primitives/direction-provider';

describe('MosaicProvider icons', () => {
  it('exposes the icon overrides via useMosaicIcons', () => {
    const icons: MosaicIconOverrides = { checkmark: React.createElement('svg') };
    const { result } = renderHook(() => useMosaicIcons(), {
      wrapper: ({ children }) => <MosaicProvider icons={icons}>{children}</MosaicProvider>,
    });
    expect(result.current).toBe(icons);
  });

  it('defaults to {} when no icons are supplied', () => {
    const { result } = renderHook(() => useMosaicIcons(), {
      wrapper: ({ children }) => <MosaicProvider>{children}</MosaicProvider>,
    });
    expect(result.current).toEqual({});
  });

  it('defaults to {} when standalone', () => {
    const { result } = renderHook(() => useMosaicIcons());
    expect(result.current).toEqual({});
  });
});

describe('MosaicProvider localization', () => {
  it('overlays the localization prop onto the built-in messages', () => {
    const { result } = renderHook(() => useMessages('userButton'), {
      wrapper: ({ children }) => (
        <MosaicProvider localization={{ messages: { 'userButton.popup.label': 'Konto' } }}>{children}</MosaicProvider>
      ),
    });
    expect(result.current.popup.label).toBe('Konto');
  });

  it('exposes the locale via useLocale', () => {
    const { result } = renderHook(() => useLocale(), {
      wrapper: ({ children }) => <MosaicProvider localization={{ locale: 'de' }}>{children}</MosaicProvider>,
    });
    expect(result.current).toBe('de');
  });
});

describe('MosaicProvider direction', () => {
  it('passes the direction prop to DirectionContext', () => {
    const { result } = renderHook(() => React.useContext(DirectionContext), {
      wrapper: ({ children }) => <MosaicProvider direction={'rtl'}>{children}</MosaicProvider>,
    });
    expect(result.current).toBe('rtl');
  });

  it('defaults to ltr', () => {
    const { result } = renderHook(() => React.useContext(DirectionContext), {
      wrapper: ({ children }) => <MosaicProvider>{children}</MosaicProvider>,
    });
    expect(result.current).toBe('ltr');
  });
});
