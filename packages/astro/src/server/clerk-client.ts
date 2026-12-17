import type { ClerkClient, ClerkOptions } from '@clerk/backend';
import { createClerkClient } from '@clerk/backend';
import type { APIContext } from 'astro';

import { getSafeEnv } from './get-safe-env';

type CreateClerkClientWithOptions = (
  context: APIContext,
  options?: Pick<ClerkOptions, 'secretKey' | 'publishableKey' | 'apiUrl' | 'apiVersion'>,
) => ClerkClient;
const createClerkClientWithOptions: CreateClerkClientWithOptions = (context, options) =>
  createClerkClient({
    secretKey: options?.secretKey || getSafeEnv(context).sk,
    machineSecretKey: getSafeEnv(context).machineSecretKey,
    publishableKey: options?.publishableKey || getSafeEnv(context).pk,
    apiUrl: options?.apiUrl || getSafeEnv(context).apiUrl,
    apiVersion: options?.apiVersion || getSafeEnv(context).apiVersion,
    proxyUrl: getSafeEnv(context).proxyUrl,
    domain: getSafeEnv(context).domain,
    isSatellite: getSafeEnv(context).isSatellite,
    userAgent: `${PACKAGE_NAME}@${PACKAGE_VERSION}`,
    sdkMetadata: {
      name: PACKAGE_NAME,
      version: PACKAGE_VERSION,
      // eslint-disable-next-line turbo/no-undeclared-env-vars
      environment: import.meta.env.MODE,
    },
    telemetry: {
      disabled: getSafeEnv(context).telemetryDisabled,
      debug: getSafeEnv(context).telemetryDebug,
    },
  });

const clerkClient = (context: APIContext) => createClerkClientWithOptions(context);

export { clerkClient, createClerkClientWithOptions };
