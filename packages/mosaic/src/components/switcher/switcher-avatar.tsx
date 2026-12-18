'use client';

import * as stylex from '@stylexjs/stylex';
import type { ReactElement } from 'react';
import { useContext } from 'react';

import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { initials } from '../../utils/initials';
import type { AvatarProps } from '../avatar';
import { Avatar } from '../avatar';
import { SwitcherSurfaceContext } from './switcher.context';
import { leads, ringedSizes, rings, sizes, styles } from './switcher-avatar.styles';

export interface SwitcherAvatarProps {
  name: string;
  imageUrl?: string;
  shape: 'circle' | 'square';
  size?: AvatarProps['size'];
  focusRing?: boolean;
  xstyle?: AvatarProps['xstyle'];
}

export function RowAvatar({
  name,
  imageUrl,
  shape,
  size,
  focusRing = false,
  xstyle,
}: SwitcherAvatarProps): ReactElement {
  return (
    // Decorative: the same name is always in text alongside. Held at the root so the whole mark
    // stays out of the accessible name however the image resolves.
    <Avatar.Root
      aria-hidden
      size={size}
      shape={shape}
      xstyle={[focusRing && focusOutline.ancestorVisible, xstyle]}
    >
      {imageUrl ? (
        <Avatar.Image
          src={imageUrl}
          alt=''
        />
      ) : null}
      <Avatar.Fallback>{initials(name)}</Avatar.Fallback>
    </Avatar.Root>
  );
}

export interface SwitcherBadgedAvatarProps {
  name: string;
  imageUrl?: string;
  badge: { name: string; imageUrl?: string };
  size: 'sm' | 'md';
  shape?: 'circle' | 'square';
  focusRing?: boolean;
}

export function BadgedAvatar({
  name,
  imageUrl,
  badge,
  size,
  shape = 'square',
  focusRing = false,
}: SwitcherBadgedAvatarProps): ReactElement {
  const surface = useContext(SwitcherSurfaceContext);
  return (
    <span
      aria-hidden
      {...mergeStyleProps(
        themeProps(`${surface}-avatar`),
        stylex.props(reset.base, styles.root, focusRing ? ringedSizes[size] : sizes[size]),
      )}
    >
      <RowAvatar
        name={name}
        imageUrl={imageUrl}
        shape={shape}
        size='fit'
        xstyle={[styles.lead, leads[shape]]}
      />
      {focusRing ? (
        <span {...stylex.props(reset.base, focusOutline.ancestorVisible, styles.ring, rings[shape])} />
      ) : null}
      <span {...mergeStyleProps(themeProps(`${surface}-avatar-badge`), stylex.props(reset.base, styles.badge))}>
        <RowAvatar
          name={badge.name}
          imageUrl={badge.imageUrl}
          shape={shape === 'circle' ? 'square' : 'circle'}
          size='fit'
          xstyle={styles.badgeAvatar}
        />
      </span>
    </span>
  );
}
