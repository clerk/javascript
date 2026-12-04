export interface AuthProvider {
  id: string;
  name: string;
  iconUrl: string;
  /** Draws the icon in the text color, for a one-color logo such as GitHub's that would vanish on a dark or light button. Set it with `isMonochromeProvider`. */
  monochromeIcon?: boolean;
}

export interface AuthActionBlockedDetails {
  title?: string;
  description?: string;
  linkUrl?: string;
  linkText?: string;
  traceId?: string;
}

export type AuthEmailLinkStatusValue =
  | 'loading'
  | 'signed-in'
  | 'signed-in-other-tab'
  | 'transferable'
  | 'expired'
  | 'failed'
  | 'client-mismatch';
