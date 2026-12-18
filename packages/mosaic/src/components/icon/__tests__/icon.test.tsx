import * as stylex from '@stylexjs/stylex';
import { render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { isReact18, lazyNode } from '../../../__tests__/lazy';
import { Api } from '../../../icons/glyphs/api';
import { ChevronRight } from '../../../icons/glyphs/chevron-right';
import type { MosaicIconOverrides } from '../../../icons/overrides';
import { iconRegistry } from '../../../icons/registry';
import { MosaicProvider } from '../../../mosaic-provider';
import { space } from '../../../tokens.stylex';
import { Banner } from '../../banner';
import { Icon } from '../icon';

const containerStyles = stylex.create({
  lineBox: { height: '1lh' },
  mdHeight: { height: space['4'] },
});

const wrap = (ui: React.ReactElement, icons?: MosaicIconOverrides) =>
  render(<MosaicProvider icons={icons}>{ui}</MosaicProvider>);

const override: MosaicIconOverrides = { 'chevron-right': <span data-testid='override' /> };

describe('Mosaic Icon', () => {
  it.each(Object.entries(iconRegistry))('names the %s glyph by its registry key', (name, glyph) => {
    expect(glyph.iconName).toBe(name);
  });

  it.each([
    ['neutral', 'information-circle'],
    ['warning', 'exclamation-circle'],
    ['negative', 'x-circle'],
    ['positive', 'checkmark-circle'],
  ] as const)('applies the canonical %s icon override in a banner', (color, name) => {
    const { getByTestId } = wrap(<Banner.Root color={color}>Notice</Banner.Root>, {
      [name]: <svg data-testid='canonical-icon' />,
    });

    expect(getByTestId('canonical-icon')).toHaveClass('cl-icon', 'cl-banner-icon');
    expect(getByTestId('canonical-icon')).toHaveAttribute('aria-hidden', 'true');
  });

  it.each([
    'api',
    'application-2',
    'arrow-bottom-top',
    'arrow-compress',
    'arrow-dots',
    'arrow-down',
    'arrow-down-circle',
    'arrow-down-left',
    'arrow-left',
    'arrow-left-right',
    'arrow-return-right',
    'arrow-right',
    'arrow-up',
    'arrow-up-circle',
    'arrow-up-left',
    'arrow-up-right',
    'block',
    'bolt',
    'building',
    'calendar',
    'checkmark',
    'checkmark-circle',
    'checkmark-small',
    'chevron-double-left',
    'chevron-double-right',
    'chevron-down',
    'chevron-left',
    'chevron-right',
    'chevron-up',
    'chevron-up-down',
    'clipboard',
    'clock',
    'cloud',
    'cog-6-teeth',
    'columns',
    'credit-card',
    'devices',
    'document',
    'dollar',
    'dotted-square',
    'download',
    'duplicate',
    'ellipsis-horizontal',
    'ellipsis-horizontal-circle',
    'ellipsis-vertical',
    'enterprise-connections',
    'envelope',
    'exclamation-circle',
    'external',
    'eye',
    'eye-slash',
    'face-scan',
    'filter',
    'fingerprint',
    'flag',
    'globe',
    'grip',
    'information-circle',
    'key',
    'link',
    'lock',
    'log-out',
    'magnifying-glass',
    'minus',
    'minus-circle',
    'numbers',
    'passkey-added',
    'pen',
    'phone',
    'plus',
    'question-mark-circle',
    'receipt-bill',
    'rotate-anti-clockwise',
    'rotate-left-right',
    'route',
    'shield',
    'shield-check',
    'shield-close',
    'sidebar',
    'spinner',
    'support',
    'trash',
    'user-circle',
    'user-circle-plus',
    'users',
    'x',
    'x-circle',
  ] as const)('renders the %s icon with scalable, inherited-color artwork', name => {
    const ref = React.createRef<SVGSVGElement>();
    const { container } = wrap(
      <Icon
        glyph={iconRegistry[name]}
        ref={ref}
        size='sm'
        aria-label={name}
      />,
    );
    const svg = container.querySelector('svg.cl-icon');

    expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
    expect(svg).toHaveAttribute('data-size', 'sm');
    expect(svg).toHaveAttribute('aria-label', name);
    expect(svg).not.toHaveAttribute('width');
    expect(svg).not.toHaveAttribute('height');
    expect(ref.current).toBe(svg);
    expect(svg?.querySelector('path')).not.toBeNull();
    expect(svg?.querySelector('[fill="currentColor"], [stroke="currentColor"]')).not.toBeNull();
    expect(svg?.querySelector('[id]')).toBeNull();
    for (const element of container.querySelectorAll('[fill], [stroke]')) {
      for (const attribute of ['fill', 'stroke']) {
        const paint = element.getAttribute(attribute);
        if (paint !== null) {
          expect(['none', 'currentColor']).toContain(paint);
        }
      }
    }
  });

  it.each(['chevron-double-left', 'chevron-double-right'] as const)(
    'preserves the thinner Figma stroke for %s',
    name => {
      const { container } = wrap(<Icon glyph={iconRegistry[name]} />);

      for (const path of container.querySelectorAll('path')) {
        expect(path).toHaveAttribute('stroke-width', '1.33333');
      }
    },
  );

  it('renders the API glyph with inherited color and a forwarded ref', () => {
    const ref = React.createRef<SVGSVGElement>();
    const { container } = wrap(
      <Icon
        glyph={Api}
        size='lg'
        aria-label='API'
        ref={ref}
      />,
    );
    const svg = container.querySelector('svg.cl-icon');

    expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
    expect(svg).toHaveAttribute('data-size', 'lg');
    expect(svg).toHaveAttribute('aria-label', 'API');
    expect(svg?.querySelector('[fill="currentColor"], [stroke="currentColor"]')).not.toBeNull();
    expect(ref.current).toBe(svg);
  });

  it('renders the default glyph for a known name', () => {
    const { container } = wrap(<Icon glyph={ChevronRight} />);
    const svg = container.querySelector('svg.cl-icon');
    expect(svg).not.toBeNull();
    expect(svg?.querySelector('path')).not.toBeNull();
  });

  it.each(['security-phone', 'security-lock-square', 'security-passkey'] as const)(
    'renders the %s glyph on its 18px canvas',
    name => {
      const { container } = wrap(<Icon glyph={iconRegistry[name]} />);
      const svg = container.querySelector('svg');

      expect(svg).toHaveAttribute('viewBox', '0 0 18 18');
      expect(svg?.querySelector('path')).toHaveAttribute('fill', 'currentColor');
    },
  );

  it.each([
    ['device-phone', ['#646464', '#646464', '#343434', '#575757', 'black', 'black']],
    ['device-laptop', ['black', '#575757', 'black', '#444444', 'black']],
  ] as const)('preserves the supplied %s palette', (name, palette) => {
    const { container } = wrap(<Icon glyph={iconRegistry[name]} />);
    const paths = Array.from(container.querySelectorAll('path'));

    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 18 18');
    expect(paths.map(path => path.getAttribute('fill'))).toEqual(palette);
  });

  it('applies the default size when none is passed', () => {
    const { container } = wrap(<Icon glyph={ChevronRight} />);
    expect(container.querySelector('svg')).toHaveAttribute('data-size', 'md');
  });

  it('wires the size variant and xstyle atoms through to the element', () => {
    const { container } = wrap(
      <Icon
        glyph={ChevronRight}
        size='lg'
        xstyle={containerStyles.lineBox}
      />,
    );
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('data-size', 'lg');
    expect(svg).toHaveClass('cl-icon', stylex.props(containerStyles.lineBox).className ?? '');
  });

  it('lets a container xstyle override the size atoms instead of stacking a second class', () => {
    const { container } = wrap(
      <Icon
        glyph={ChevronRight}
        xstyle={containerStyles.lineBox}
      />,
    );
    const svg = container.querySelector('svg');
    expect(svg).toHaveClass(stylex.props(containerStyles.lineBox).className ?? '');
    expect(svg).not.toHaveClass(stylex.props(containerStyles.mdHeight).className ?? '');
  });

  it('renders the override element instead of the default glyph', () => {
    const { getByTestId, container } = wrap(<Icon glyph={ChevronRight} />, override);
    expect(getByTestId('override')).not.toBeNull();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('applies the same slot class and size variant to an override as to the built-in glyph', () => {
    const { getByTestId } = wrap(
      <Icon
        glyph={ChevronRight}
        size='lg'
      />,
      override,
    );
    const el = getByTestId('override');
    expect(el).toHaveClass('cl-icon');
    expect(el).toHaveAttribute('data-size', 'lg');
  });

  it("merges the override element's own className rather than clobbering it", () => {
    const { getByTestId } = wrap(
      <Icon
        glyph={ChevronRight}
        xstyle={containerStyles.lineBox}
      />,
      {
        'chevron-right': (
          <span
            data-testid='override'
            className='consumer-glyph'
          />
        ),
      },
    );
    expect(getByTestId('override')).toHaveClass(
      'cl-icon',
      stylex.props(containerStyles.lineBox).className ?? '',
      'consumer-glyph',
    );
  });

  it('forwards svg props from the Icon call site onto the override element', () => {
    const { getByTestId } = wrap(
      <Icon
        glyph={ChevronRight}
        aria-label='Next'
      />,
      override,
    );
    expect(getByTestId('override')).toHaveAttribute('aria-label', 'Next');
  });

  it.skipIf(isReact18)('renders an override element delivered as a lazy node from a Server Component', () => {
    const { getByTestId, container } = wrap(
      <Icon
        glyph={ChevronRight}
        size='lg'
      />,
      {
        'chevron-right': lazyNode(
          <span
            data-testid='override'
            className='consumer-glyph'
          />,
        ),
      },
    );
    const el = getByTestId('override');
    expect(el).toHaveClass('cl-icon', 'consumer-glyph');
    expect(el).toHaveAttribute('data-size', 'lg');
    expect(container.querySelector('svg')).toBeNull();
  });

  it.runIf(isReact18)('renders the default glyph for a lazy override on React 18, without resolving it', () => {
    const init = vi.fn((p: unknown) => p);
    const { container, queryByTestId } = wrap(<Icon glyph={ChevronRight} />, {
      'chevron-right': lazyNode(<span data-testid='override' />, init),
    });
    expect(queryByTestId('override')).toBeNull();
    expect(container.querySelector('svg.cl-icon')).not.toBeNull();
    expect(init).not.toHaveBeenCalled();
  });

  it('falls through to the default when a different name is overridden', () => {
    const { container, queryByTestId } = wrap(<Icon glyph={ChevronRight} />, {
      'chevron-left': <span data-testid='override' />,
    });
    expect(queryByTestId('override')).toBeNull();
    expect(container.querySelector('svg.cl-icon')).not.toBeNull();
  });

  it('forwards arbitrary props and the ref to the built-in glyph', () => {
    const ref = React.createRef<SVGSVGElement>();
    const { container } = wrap(
      <Icon
        ref={ref}
        glyph={ChevronRight}
        aria-label='Next'
      />,
    );
    const svg = container.querySelector('svg');
    expect(ref.current).toBe(svg);
    expect(svg).toHaveAttribute('aria-label', 'Next');
  });
});
