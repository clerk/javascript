import type { ClerkOptions } from '@clerk/backend';
import { createClerkClient } from '@clerk/backend';
import { apiUrlFromPublishableKey } from '@clerk/shared/apiUrlFromPublishableKey';
import { deprecated } from '@clerk/shared/deprecated';
import { isTruthy } from '@clerk/shared/underscore';
import type { H3Event } from 'h3';

import { useRuntimeConfig } from '#imports';

function resolveApiUrl(runtimeConfig: ReturnType<typeof useRuntimeConfig>, publishableKey: string): string {
  if (runtimeConfig.clerk.apiUrl) {
    return runtimeConfig.clerk.apiUrl;
  }
  if (runtimeConfig.public.clerk.apiUrl) {
    deprecated('NUXT_PUBLIC_CLERK_API_URL', 'Use `NUXT_CLERK_API_URL` instead.');
    return runtimeConfig.public.clerk.apiUrl;
  }
  return apiUrlFromPublishableKey(publishableKey);
}

function resolveApiVersion(runtimeConfig: ReturnType<typeof useRuntimeConfig>): string {
  if (runtimeConfig.clerk.apiVersion) {
    return runtimeConfig.clerk.apiVersion;
  }
  if (runtimeConfig.public.clerk.apiVersion) {
    deprecated('NUXT_PUBLIC_CLERK_API_VERSION', 'Use `NUXT_CLERK_API_VERSION` instead.');
    return runtimeConfig.public.clerk.apiVersion;
  }
  return 'v1';
}

export function clerkClient(event: H3Event) {
  return createClerkClientForEvent(event, {});
}

export function createClerkClientForEvent(
  event: H3Event,
  overrides: Pick<ClerkOptions, 'publishableKey' | 'secretKey' | 'apiUrl' | 'apiVersion'>,
) {
  const runtimeConfig = useRuntimeConfig(event);
  const publishableKey = overrides.publishableKey || runtimeConfig.public.clerk.publishableKey;

  return createClerkClient({
    publishableKey,
    apiUrl: overrides.apiUrl || resolveApiUrl(runtimeConfig, publishableKey),
    apiVersion: overrides.apiVersion || resolveApiVersion(runtimeConfig),
    proxyUrl: runtimeConfig.public.clerk.proxyUrl,
    domain: runtimeConfig.public.clerk.domain,
    isSatellite: runtimeConfig.public.clerk.isSatellite,
    secretKey: overrides.secretKey || runtimeConfig.clerk.secretKey,
    machineSecretKey: runtimeConfig.clerk.machineSecretKey,
    jwtKey: runtimeConfig.clerk.jwtKey,
    telemetry: {
      disabled: isTruthy(runtimeConfig.public.clerk.telemetry?.disabled),
      debug: isTruthy(runtimeConfig.public.clerk.telemetry?.debug),
    },
    userAgent: `${PACKAGE_NAME}@${PACKAGE_VERSION}`,
    sdkMetadata: {
      name: PACKAGE_NAME,
      version: PACKAGE_VERSION,
      environment: process.env.NODE_ENV,
    },
  });
}
