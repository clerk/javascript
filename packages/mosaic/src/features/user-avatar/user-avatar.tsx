'use client';

import type { ReactElement } from 'react';

import { useUserAvatarModel } from './user-avatar.model';
import type { UserAvatarProps } from './user-avatar.types';
import { UserAvatarView } from './user-avatar.view';

/**
 * The signed-in user's profile image. It reads the user from Clerk, so it takes no data. It renders
 * `fallback` until Clerk answers, and nothing at all when nobody is signed in. Assistive technology
 * reads it as an image named for the user.
 *
 * @example
 * ```tsx
 * import { UserAvatar } from '@clerk/nextjs/preview';
 *
 * <UserAvatar />
 * ```
 *
 * @example
 * `shape` sets the outline and `size` sets how large it is.
 * ```tsx
 * <UserAvatar shape='square' size='lg' />
 * ```
 *
 * @example
 * `fallback` holds the space while Clerk is still answering. Nothing stands in once the answer is
 * that nobody is signed in.
 * ```tsx
 * <UserAvatar fallback={<MyAvatarPlaceholder />} />
 * ```
 */
export function UserAvatar({ fallback, ...appearance }: UserAvatarProps = {}): ReactElement | null {
  const model = useUserAvatarModel();

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (model.status === 'hidden') {
    return null;
  }

  const { status: _status, ...data } = model;

  return (
    <UserAvatarView
      {...data}
      {...appearance}
    />
  );
}
