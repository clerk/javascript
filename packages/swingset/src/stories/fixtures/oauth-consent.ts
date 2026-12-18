import { useOAuthConsentController } from '@clerk/mosaic/features/oauth-consent/oauth-consent.controller';
import type {
  OAuthConsentReadyModel,
  OAuthConsentScopeRecord,
  OAuthConsentViewProps,
} from '@clerk/mosaic/features/oauth-consent/oauth-consent.types';
import { useMessages } from '@clerk/mosaic/localization';
import { useEffect, useState } from 'react';

const redirectUrl = 'https://app.linear.example.com/oauth/callback';

const baseModel: OAuthConsentReadyModel = {
  status: 'ready',
  applicationName: 'Acme',
  oauthApplicationName: 'Linear',
  clientIdentity: null,
  identifier: 'alice@example.com',
  scopes: [
    { scope: 'profile', description: 'Read your name and profile image' },
    { scope: 'email', description: 'Read your email address' },
    { scope: 'private_metadata', description: null },
  ],
  hasOfflineAccess: false,
  organizations: [],
  defaultOrganizationId: null,
  maxOrganizations: 5,
  redirectUrl,
  redirectDomain: 'example.com',
  actionUrl: '#',
  forwardedParams: [
    ['client_id', 'client_1'],
    ['redirect_uri', redirectUrl],
  ],
  renderBranding: true,
};

export const organizationScopes: OAuthConsentScopeRecord[] = [
  { scope: 'profile', description: 'Read your name and profile image' },
  { scope: 'user:org:read', description: 'Read your organizations' },
];

export const manyScopes: OAuthConsentScopeRecord[] = [
  { scope: 'email', description: 'View your email address' },
  { scope: 'projects', description: 'Read the projects in your account' },
  { scope: 'phone', description: 'View your phone number' },
  { scope: 'issues', description: 'Read the issues assigned to you' },
  { scope: 'comments', description: 'Comment on issues on your behalf' },
  { scope: 'teams', description: 'See the teams you belong to' },
  { scope: 'webhooks', description: 'Create and delete webhooks in your workspace' },
];

const clerkLogomarkTile = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">',
  '<rect width="36" height="36" fill="#FFFFFF"/>',
  '<g transform="translate(6 6) scale(0.1875)" fill="#000000">',
  '<path d="M84 64c0 11.046-8.954 20-20 20s-20-8.954-20-20 8.954-20 20-20 20 8.954 20 20M100.04 111.354c1.702 1.702 1.531 4.519-.468 5.858C89.399 124.026 77.163 128 64 128s-25.4-3.974-35.572-10.788c-2-1.339-2.17-4.156-.468-5.858l14.615-14.616c1.321-1.32 3.37-1.53 5.033-.678A35.85 35.85 0 0 0 64 100a35.85 35.85 0 0 0 16.391-3.94c1.663-.851 3.712-.643 5.033.678z"/>',
  '<path fill-opacity=".4" d="M99.572 10.788c1.999 1.34 2.17 4.156.468 5.858L85.424 31.262c-1.32 1.32-3.37 1.53-5.033.678A35.85 35.85 0 0 0 64 28c-19.882 0-36 16.118-36 36a35.85 35.85 0 0 0 3.94 16.391c.851 1.663.643 3.712-.678 5.033L16.646 100.04c-1.702 1.702-4.519 1.531-5.858-.468C3.974 89.399 0 77.163 0 64 0 28.654 28.654 0 64 0c13.164 0 25.399 3.974 35.572 10.788"/>',
  '</g>',
  '</svg>',
].join('');

export const clerkLogomarkOnWhite = `data:image/svg+xml,${encodeURIComponent(clerkLogomarkTile)}`;

export const dashboardLogomark: Partial<OAuthConsentReadyModel> = {
  oauthApplicationName: 'Claude',
  knownClient: 'claude',
  redirectUrl: 'https://claude.ai/api/mcp/auth_callback',
  redirectDomain: 'claude.ai',
  applicationLogomarkUrl: 'https://clerk.com/v2/downloads/avatar-square-primary-light.png',
};

const SUBMIT_ROUND_TRIP_MS = 1500;

function useMockSubmit() {
  const [pendingAction, setPendingAction] = useState<'allow' | 'deny'>();

  useEffect(() => {
    const blockNavigation = (event: SubmitEvent) => event.preventDefault();
    document.addEventListener('submit', blockNavigation);
    return () => document.removeEventListener('submit', blockNavigation);
  }, []);

  useEffect(() => {
    if (!pendingAction) {
      return;
    }
    const timeout = setTimeout(() => setPendingAction(undefined), SUBMIT_ROUND_TRIP_MS);
    return () => clearTimeout(timeout);
  }, [pendingAction]);

  return {
    pendingAction,
    onAllow: () => setPendingAction('allow'),
    onDeny: () => setPendingAction('deny'),
  };
}

export function useOAuthConsentFixture(overrides: Partial<OAuthConsentReadyModel> = {}): OAuthConsentViewProps {
  const messages = useMessages('oauthConsent');
  const props = useOAuthConsentController({ ...baseModel, ...overrides }, messages);
  return { ...props, ...useMockSubmit() };
}
