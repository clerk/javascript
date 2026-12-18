import type { RedirectUrls } from './redirectUrls';
import { buildURL } from './url';

type UrlParams = URLSearchParams | Record<string, string>;

interface SignUpUrlSources {
  props: { routing?: string; path?: string; signInUrl?: string; waitlistUrl?: string };
  options: { signInUrl?: string; signUpUrl?: string; waitlistUrl?: string };
  displayConfig: { signInUrl: string; signUpUrl: string; waitlistUrl: string };
  queryParams: UrlParams;
  redirectUrls: RedirectUrls;
}

export function buildSignUpUrls({ props: ctx, options, displayConfig, queryParams, redirectUrls }: SignUpUrlSources): {
  signInUrl: string;
  signUpUrl: string;
  waitlistUrl: string;
} {
  // SignUp's own options won't have a `signUpUrl` property, so we have to get the value
  // from the `path` prop instead, when the routing is set to 'path'.
  let signUpUrl = (ctx.routing === 'path' && ctx.path) || options.signUpUrl || displayConfig.signUpUrl;
  let signInUrl = ctx.signInUrl || options.signInUrl || displayConfig.signInUrl;
  let waitlistUrl = ctx.waitlistUrl || options.waitlistUrl || displayConfig.waitlistUrl;

  const preservedParams = redirectUrls.getPreservedSearchParams();
  signInUrl = buildURL({ base: signInUrl, hashSearchParams: [queryParams, preservedParams] }, { stringify: true });
  signUpUrl = buildURL({ base: signUpUrl, hashSearchParams: [queryParams, preservedParams] }, { stringify: true });
  waitlistUrl = buildURL({ base: waitlistUrl, hashSearchParams: [queryParams, preservedParams] }, { stringify: true });

  return { signInUrl, signUpUrl, waitlistUrl };
}
