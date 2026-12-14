import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

export interface InviteMembersButtonProps extends Omit<ButtonProps, 'ref'> {
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk loads if there's no active
   * Organization, or if the user can't manage its members.
   */
  fallback?: ReactNode;
}
