import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

/** Everything `<InviteMembersButton />` takes: the element it renders, and what stands in while Clerk loads. */
export interface InviteMembersButtonProps extends Omit<ButtonProps, 'ref'> {
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active
   * organization, or that the user can't manage its members.
   */
  fallback?: ReactNode;
}
