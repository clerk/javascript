import * as stylex from '@stylexjs/stylex';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Pen } from '../../icons/glyphs/pen';
import { Icon } from '../icon';
import { Avatar } from '.';
import { styles } from './avatar.styles';

// React reads this off the global object and ships no typing for it.
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

// jsdom never fires load/error on images, so drive `new window.Image()` manually. A `cached` src
// reports `complete` the moment it is assigned, the way a browser does for an image it already
// holds; an `unresolved` one fires neither event, holding the avatar mid-load.
type Outcome = 'load' | 'error';
let outcomes: Record<string, Outcome> = {};
let cached = new Set<string>();
let unresolved = new Set<string>();

class MockImage {
  complete = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    if (cached.has(value)) {
      this.complete = true;
      return;
    }
    if (unresolved.has(value)) {
      return;
    }
    queueMicrotask(() => {
      if (outcomes[value] === 'error') {
        this.onerror?.();
      } else {
        this.onload?.();
      }
    });
  }
}

beforeEach(() => {
  vi.stubGlobal('Image', MockImage);
});

afterEach(() => {
  outcomes = {};
  cached = new Set();
  unresolved = new Set();
});

describe('Mosaic Avatar', () => {
  it('applies default variants and reflects them as data attributes', () => {
    render(
      <Avatar.Root data-testid='avatar'>
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    const avatar = screen.getByTestId('avatar');
    expect(avatar).toHaveClass('cl-avatar');
    expect(avatar).toHaveAttribute('data-shape', 'circle');
    expect(avatar).toHaveAttribute('data-size', 'md');
    expect(avatar).toHaveAttribute('data-bordered', '');
  });

  it('draws the inset outline on the image and fallback by default', async () => {
    outcomes['https://example.com/a.png'] = 'load';
    const overlay = stylex.props(styles.overlay).className ?? '';
    const { rerender } = render(
      <Avatar.Root>
        <Avatar.Fallback data-testid='fallback'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('fallback')).toHaveClass(overlay);
    rerender(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/a.png'
          alt='Alex'
        />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(await screen.findByRole('img', { name: 'Alex' })).toHaveClass(overlay);
  });

  it('drops the inset outline when bordered is false', async () => {
    outcomes['https://example.com/a.png'] = 'load';
    const overlay = stylex.props(styles.overlay).className ?? '';
    render(
      <Avatar.Root
        data-testid='avatar'
        bordered={false}
      >
        <Avatar.Image
          src='https://example.com/a.png'
          alt='Alex'
        />
        <Avatar.Fallback data-testid='fallback'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('avatar')).not.toHaveAttribute('data-bordered');
    expect(screen.getByTestId('fallback')).not.toHaveClass(overlay);
    expect(await screen.findByRole('img', { name: 'Alex' })).not.toHaveClass(overlay);
  });

  it('reflects shape and size overrides', () => {
    render(
      <Avatar.Root
        data-testid='avatar'
        shape='square'
        size='lg'
      >
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    const avatar = screen.getByTestId('avatar');
    expect(avatar).toHaveAttribute('data-shape', 'square');
    expect(avatar).toHaveAttribute('data-size', 'lg');
  });

  it('shows the fallback while the image has not loaded', () => {
    outcomes['https://example.com/a.png'] = 'error';
    render(
      <Avatar.Root>
        <Avatar.Image src='https://example.com/a.png' />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByText('CN').closest('.cl-avatar-fallback')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('renders the image and hides the fallback once it loads', async () => {
    outcomes['https://example.com/a.png'] = 'load';
    render(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/a.png'
          alt='Alex'
        />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    const img = await screen.findByRole('img', { name: 'Alex' });
    expect(img).toHaveClass('cl-avatar-image');
    expect(img).toHaveAttribute('src', 'https://example.com/a.png');
    expect(screen.queryByText('CN')).not.toBeInTheDocument();
  });

  it('renders the image undraggable, and lets a consumer opt back in', async () => {
    outcomes['https://example.com/a.png'] = 'load';
    const { rerender } = render(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/a.png'
          alt='Alex'
        />
      </Avatar.Root>,
    );
    expect(await screen.findByRole('img', { name: 'Alex' })).toHaveAttribute('draggable', 'false');

    rerender(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/a.png'
          alt='Alex'
          draggable
        />
      </Avatar.Root>,
    );
    expect(await screen.findByRole('img', { name: 'Alex' })).toHaveAttribute('draggable', 'true');
  });

  // The rows this sits in remount whenever they change shape, and the header swaps between
  // organizations that are already on screen. Either one re-resolves an image the browser already
  // holds, so anything short of resolving before the first paint reads as the avatar disappearing.
  it('shows a cached image without a pass through the fallback', () => {
    cached.add('https://example.com/cached.png');
    render(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/cached.png'
          alt='Alex'
        />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );

    expect(screen.getByRole('img', { name: 'Alex' })).toBeInTheDocument();
    expect(screen.queryByText('CN')).not.toBeInTheDocument();
  });

  // `render` wraps in `act`, which drains passive effects and the re-render they schedule before it
  // returns, so it cannot tell a layout effect from a `useEffect` here. Driving the root directly is
  // what pins the guarantee down: `flushSync` runs layout effects and the update they raise, and
  // stops short of passive effects. The image has to be committed by then, or a browser gets a frame
  // with the initials in it.
  it('commits a cached image before passive effects run, so no frame shows the fallback', () => {
    cached.add('https://example.com/cached.png');
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    const wasActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;

    try {
      flushSync(() => {
        root.render(
          <Avatar.Root>
            <Avatar.Image
              src='https://example.com/cached.png'
              alt='Alex'
            />
            <Avatar.Fallback>CN</Avatar.Fallback>
          </Avatar.Root>,
        );
      });

      expect(container.querySelector('img')).toHaveAttribute('alt', 'Alex');
      expect(container.textContent).toBe('');
    } finally {
      flushSync(() => root.unmount());
      container.remove();
      globalThis.IS_REACT_ACT_ENVIRONMENT = wasActEnvironment;
    }
  });

  it('swaps straight to a cached image rather than falling back between the two', async () => {
    outcomes['https://example.com/a.png'] = 'load';
    cached.add('https://example.com/b.png');
    const { rerender } = render(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/a.png'
          alt='Alex'
        />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    await screen.findByRole('img', { name: 'Alex' });

    rerender(
      <Avatar.Root>
        <Avatar.Image
          src='https://example.com/b.png'
          alt='Alex'
        />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );

    expect(screen.getByRole('img', { name: 'Alex' })).toHaveAttribute('src', 'https://example.com/b.png');
    expect(screen.queryByText('CN')).not.toBeInTheDocument();
  });

  it('keeps the fallback when the image errors', async () => {
    outcomes['https://example.com/bad.png'] = 'error';
    render(
      <Avatar.Root>
        <Avatar.Image src='https://example.com/bad.png' />
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    await waitFor(() => expect(screen.getByText('CN')).toBeInTheDocument());
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('holds the fallback content in a slot of its own rather than painting it', () => {
    render(
      <Avatar.Root>
        <Avatar.Fallback data-testid='fallback'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('fallback')).toHaveTextContent('CN');
    expect(screen.getByText('CN')).toHaveClass('cl-avatar-fallback-content');
    expect(screen.getByText('CN')).toHaveClass(stylex.props(styles.fallbackContent).className ?? '');
  });

  it('paints the fallback content in the initials variant', () => {
    render(
      <Avatar.Root>
        <Avatar.Fallback variant='initials'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByText('CN')).not.toHaveClass(stylex.props(styles.fallbackContent).className ?? '');
  });

  it('holds still in the initials variant while an image is still resolving', () => {
    unresolved.add('https://example.com/slow.png');
    render(
      <Avatar.Root>
        <Avatar.Image src='https://example.com/slow.png' />
        <Avatar.Fallback
          data-testid='fallback'
          variant='initials'
        >
          CN
        </Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('fallback')).not.toHaveAttribute('data-pending');
  });

  it('pulses only while an image is still resolving', async () => {
    unresolved.add('https://example.com/slow.png');
    const { rerender } = render(
      <Avatar.Root>
        <Avatar.Image src='https://example.com/slow.png' />
        <Avatar.Fallback data-testid='fallback'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('fallback')).toHaveAttribute('data-pending', '');

    outcomes['https://example.com/bad.png'] = 'error';
    rerender(
      <Avatar.Root>
        <Avatar.Image src='https://example.com/bad.png' />
        <Avatar.Fallback data-testid='fallback'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    await waitFor(() => expect(screen.getByTestId('fallback')).not.toHaveAttribute('data-pending'));
  });

  it('holds still when there is no image to wait for', () => {
    render(
      <Avatar.Root>
        <Avatar.Fallback data-testid='fallback'>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('fallback')).not.toHaveAttribute('data-pending');
  });

  it('wires consumer xstyle and ref through to the root', () => {
    const caller = stylex.create({ root: { marginTop: '8px' } });
    const ref = React.createRef<HTMLSpanElement>();
    render(
      <Avatar.Root
        ref={ref}
        data-testid='avatar'
        xstyle={caller.root}
      >
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    const avatar = screen.getByTestId('avatar');
    expect(ref.current).toBe(avatar);
    expect(avatar).toHaveClass('cl-avatar', stylex.props(caller.root).className ?? '');
  });

  it('merges the className a render source hands the root', () => {
    render(
      <Avatar.Root
        data-testid='avatar'
        render={<span className='from-render' />}
      >
        <Avatar.Fallback>CN</Avatar.Fallback>
      </Avatar.Root>,
    );
    expect(screen.getByTestId('avatar')).toHaveClass('cl-avatar', 'from-render');
  });

  it('composes its root onto another element and renders an icon affordance', () => {
    const ref = React.createRef<HTMLSpanElement>();
    render(
      <Avatar.Root
        ref={ref}
        size='lg'
        render={
          <button
            type='button'
            aria-label='Edit profile picture'
          />
        }
      >
        <Avatar.Fallback>CN</Avatar.Fallback>
        <Avatar.Icon>
          <Icon glyph={Pen} />
        </Avatar.Icon>
      </Avatar.Root>,
    );

    const button = screen.getByRole('button', { name: 'Edit profile picture' });
    expect(button).toHaveClass('cl-avatar');
    expect(button).toHaveAttribute('data-size', 'lg');
    expect(ref.current).toBe(button);
    expect(button.querySelector('.cl-avatar-icon')).toHaveAttribute('aria-hidden', 'true');
  });

  it('composes its icon onto another element as a focusable control', () => {
    render(
      <Avatar.Root>
        <Avatar.Fallback>CN</Avatar.Fallback>
        <Avatar.Icon
          render={
            <button
              type='button'
              aria-label='Unverified'
            />
          }
        >
          <Icon glyph={Pen} />
        </Avatar.Icon>
      </Avatar.Root>,
    );

    const button = screen.getByRole('button', { name: 'Unverified' });
    expect(button).toHaveClass('cl-avatar-icon');
    expect(button).not.toHaveAttribute('aria-hidden');
    button.focus();
    expect(button).toHaveFocus();
  });

  it('throws when a part is rendered outside <Avatar.Root>', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Avatar.Fallback>CN</Avatar.Fallback>)).toThrow(/must be rendered inside <Avatar.Root>/);
    expect(() => render(<Avatar.Icon />)).toThrow(/must be rendered inside <Avatar.Root>/);
  });
});
