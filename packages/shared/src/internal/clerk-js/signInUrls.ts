import type { RedirectUrls } from './redirectUrls';
import { buildURL } from './url';

type UrlParams = URLSearchParams | Record<string, string>;

interface SignInUrlSources {
  props: { routing?: string; path?: string; signUpUrl?: string; waitlistUrl?: string };
  options: { signInUrl?: string; signUpUrl?: string; waitlistUrl?: string };
  displayConfig: { signInUrl: string; signUpUrl: string; waitlistUrl: string };
  queryParams: UrlParams;
  redirectUrls: RedirectUrls;
}

/**
 * The links of a sign-in that is not combined with sign-up. A combined flow replaces `signUpUrl` with its own
 * `create` route.
 */
export function buildSignInUrls({ props: ctx, options, displayConfig, queryParams, redirectUrls }: SignInUrlSources): {
  signInUrl: string;
  signUpUrl: string;
  waitlistUrl: string;
} {
  let signInUrl = (ctx.routing === 'path' && ctx.path) || options.signInUrl || displayConfig.signInUrl;
  let signUpUrl = ctx.signUpUrl || options.signUpUrl || displayConfig.signUpUrl;
  let waitlistUrl = ctx.waitlistUrl || options.waitlistUrl || displayConfig.waitlistUrl;

  const preservedParams = redirectUrls.getPreservedSearchParams();
  signInUrl = buildURL({ base: signInUrl, hashSearchParams: [queryParams, preservedParams] }, { stringify: true });
  signUpUrl = buildURL({ base: signUpUrl, hashSearchParams: [queryParams, preservedParams] }, { stringify: true });
  waitlistUrl = buildURL({ base: waitlistUrl, hashSearchParams: [queryParams, preservedParams] }, { stringify: true });

  return { signInUrl, signUpUrl, waitlistUrl };
}
