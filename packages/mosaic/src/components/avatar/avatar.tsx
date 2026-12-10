'use client';

import { useSafeLayoutEffect } from '@clerk/shared/react';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps, MosaicElementProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { mediaSizes } from '../../styles/media-size.styles';
import { reset } from '../../styles/reset.styles';
import { skeletonStyles } from '../../styles/skeleton.styles';
import { AvatarContext as AvatarDefaultsContext } from './avatar.context';
import { shapes, sizes, styles } from './avatar.styles';

type ImageLoadingStatus = 'idle' | 'loading' | 'loaded' | 'error';

interface AvatarContextValue {
  bordered: boolean;
  status: ImageLoadingStatus;
  onStatusChange: (status: ImageLoadingStatus) => void;
}

const AvatarContext = React.createContext<AvatarContextValue | null>(null);

function useAvatarContext(part: string): AvatarContextValue {
  const context = React.useContext(AvatarContext);
  if (!context) {
    throw new Error(`<${part}> must be rendered inside <Avatar.Root>`);
  }
  return context;
}

export interface AvatarProps extends MosaicComponentProps<'span'> {
  bordered?: boolean;
  shape?: 'circle' | 'square';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'fit';
}

const AvatarRoot = React.forwardRef<HTMLSpanElement, AvatarProps>(function MosaicAvatarRoot(
  { bordered = true, shape: shapeProp, size: sizeProp, render, xstyle, ...rest },
  ref,
) {
  const defaults = React.useContext(AvatarDefaultsContext);
  const shape = shapeProp ?? defaults?.shape ?? 'circle';
  const size = sizeProp ?? defaults?.size ?? 'md';
  const [status, setStatus] = React.useState<ImageLoadingStatus>('idle');
  const value = React.useMemo<AvatarContextValue>(
    () => ({ bordered, status, onStatusChange: setStatus }),
    [bordered, status],
  );
  const interactive = Boolean(render);
  const element = useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('avatar', { bordered, shape, size }),
        stylex.props(
          reset.base,
          styles.base,
          shapes[shape],
          size !== 'fit' && mediaSizes[size],
          sizes[size],
          interactive && styles.interactive,
          interactive && focusOutline.visible,
          defaults?.styles,
          xstyle,
        ),
        rest,
      ),
    },
  });

  return <AvatarContext.Provider value={value}>{element}</AvatarContext.Provider>;
});

export type AvatarImageProps = MosaicComponentProps<'img'>;

const AvatarImage = React.forwardRef<HTMLImageElement, AvatarImageProps>(function MosaicAvatarImage(
  { src, alt = '', render, xstyle, ...rest },
  ref,
) {
  const { bordered, status, onStatusChange } = useAvatarContext('Avatar.Image');

  // Preload `src` and report status to the root, so the fallback shows until the image resolves.
  // A layout effect, because it also has to catch the case below before anything is painted.
  useSafeLayoutEffect(() => {
    if (render) {
      onStatusChange('loaded');
      return;
    }

    if (!src) {
      onStatusChange('error');
      return;
    }

    const image = new window.Image();
    image.src = src;

    // An image the browser already holds is complete the moment it is asked for. Resolving it here
    // rather than off an event keeps a remount (a row changing shape) or a swap between two avatars
    // already on screen from dropping to the initials and back for a frame.
    if (image.complete) {
      onStatusChange('loaded');
      return;
    }

    let active = true;
    onStatusChange('loading');
    image.onload = () => active && onStatusChange('loaded');
    image.onerror = () => active && onStatusChange('error');

    return () => {
      active = false;
    };
  }, [src, render, onStatusChange]);

  const styleProps = mergeStyleProps(
    themeProps('avatar-image'),
    stylex.props(reset.base, styles.image, bordered && styles.overlay, xstyle),
    rest,
  );

  return useRender({
    defaultTagName: 'img',
    render,
    ref,
    enabled: Boolean(render) || status === 'loaded',
    props: render
      ? styleProps
      : {
          src,
          alt,
          // An avatar is an identity mark, not content to pull out of the page — dragging one
          // only ever produces a stray ghost image mid-interaction.
          draggable: false,
          ...styleProps,
        },
  });
});

export interface AvatarFallbackProps extends MosaicElementProps<'span'> {
  /** Wait this many ms before showing the fallback, to avoid a flash on fast connections. */
  delayMs?: number;
  /**
   * `skeleton` hides the children behind a blank fill that pulses while an image loads.
   * `initials` paints the children, such as initials, and holds still.
   */
  variant?: 'skeleton' | 'initials';
}

const AvatarFallback = React.forwardRef<HTMLSpanElement, AvatarFallbackProps>(function MosaicAvatarFallback(
  { delayMs, variant = 'skeleton', xstyle, children, ...rest },
  ref,
) {
  const { bordered, status } = useAvatarContext('Avatar.Fallback');
  const [canRender, setCanRender] = React.useState(delayMs === undefined);

  React.useEffect(() => {
    if (delayMs === undefined) {
      return;
    }
    const timer = setTimeout(() => setCanRender(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);

  const skeleton = variant === 'skeleton';
  const pending = skeleton && canRender && status === 'loading';

  if (!canRender || status === 'loaded') {
    return null;
  }

  return (
    <span
      ref={ref}
      {...mergeStyleProps(
        themeProps('avatar-fallback', { pending }),
        stylex.props(
          reset.base,
          styles.fallback,
          bordered && styles.overlay,
          pending && skeletonStyles.shimmer,
          xstyle,
        ),
        rest,
      )}
    >
      <span
        {...mergeStyleProps(themeProps('avatar-fallback-content'), stylex.props(skeleton && styles.fallbackContent))}
      >
        {children}
      </span>
    </span>
  );
});

export type AvatarIconProps = MosaicComponentProps<'span'>;

const AvatarIcon = React.forwardRef<HTMLSpanElement, AvatarIconProps>(function MosaicAvatarIcon(
  { render, xstyle, ...rest },
  ref,
) {
  useAvatarContext('Avatar.Icon');
  const interactive = Boolean(render);

  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      'aria-hidden': interactive ? undefined : true,
      ...mergeStyleProps(
        themeProps('avatar-icon'),
        stylex.props(reset.base, styles.icon, interactive && focusOutline.visible, xstyle),
        rest,
      ),
    },
  });
});

export { AvatarRoot, AvatarImage, AvatarFallback, AvatarIcon };
