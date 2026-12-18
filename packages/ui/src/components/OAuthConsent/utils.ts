import { getIdentifier } from '@clerk/shared/internal/clerk-js/user';
import type { UserResource } from '@clerk/shared/types';

const canReadLocation = () => typeof window !== 'undefined' && !!window.location;

export function getRedirectUriFromSearch(): string {
  if (!canReadLocation()) {
    return '';
  }
  return new URL(window.location.href).searchParams.get('redirect_uri') ?? '';
}

export function getOAuthConsentFromSearch(): { oauthClientId: string; scope?: string } {
  if (!canReadLocation()) {
    return { oauthClientId: '' };
  }
  const sp = new URLSearchParams(window.location.search);
  const oauthClientId = sp.get('client_id') ?? '';
  const scope = sp.get('scope') ?? undefined;
  return scope !== undefined ? { oauthClientId, scope } : { oauthClientId };
}

export function getForwardedParams(): Array<[string, string]> {
  if (!canReadLocation()) {
    return [];
  }
  return Array.from(new URLSearchParams(window.location.search).entries());
}

export function getAccountIdentifier(user: UserResource | null | undefined): string {
  return user?.primaryEmailAddress?.emailAddress || user?.primaryPhoneNumber?.phoneNumber || getIdentifier({ ...user });
}
