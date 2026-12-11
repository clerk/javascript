import type { UserResource } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { AvatarProps } from '../../components/avatar';

export interface UserAvatarData extends Partial<Pick<UserResource, 'imageUrl'>> {
  /** The user's full name, or their identifier when they have none. */
  name: string;
  initials: string;
}

/** Everything `<UserAvatar />` takes: its shape and size, and what stands in while Clerk loads. */
export interface UserAvatarProps {
  /**
   * The outline of the avatar.
   *
   * @default 'circle'
   */
  shape?: AvatarProps['shape'];
  /**
   * The size of the avatar. `fit` fills the element it sits in.
   *
   * @default 'sm'
   */
  size?: AvatarProps['size'];
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in. */
  fallback?: ReactNode;
}
