import { isTruthy } from '@clerk/shared/underscore';
import type { APIContext } from 'astro';

type ContextOrLocals = APIContext | APIContext['locals'];

/**
 * Cached env object from `cloudflare:workers` for Astro v6+ Cloudflare adapter.
 * - `undefined`: not yet attempted
 * - `null`: attempted but not available (non-Cloudflare environment)
 * - object: the env object from `cloudflare:workers`
 */
let cloudflareEnv: Record<string, string> | null | undefined;

/**
 * @internal
 * Attempts to import env from `cloudflare:workers` and caches the result.
 * This is needed for Astro v6+ where `locals.runtime.env` is no longer available.
 * Safe to call in non-Cloudflare environments — will no-op.
 */
async function initCloudflareEnv(): Promise<void> {
  if (cloudflareEnv !== undefined) {
    return;
  }
  try {
    // Use a variable to prevent TypeScript from resolving the module specifier
    const moduleName = 'cloudflare:workers';
    const mod = await import(/* @vite-ignore */ moduleName);
    cloudflareEnv = mod.env;
  } catch {
    cloudflareEnv = null;
  }
}

/**
 * @internal
 * Isomorphic handler for reading environment variables defined from Vite or are injected in the request context (CF Pages)
 */
function getContextEnvVar(envVarName: keyof InternalEnv, contextOrLocals: ContextOrLocals): string | undefined {
  const locals = 'locals' in contextOrLocals ? contextOrLocals.locals : contextOrLocals;

  // Astro v6+ Cloudflare adapter: env from cloudflare:workers
  // Checked first to avoid the expensive try/catch on locals.runtime.env,
  // which throws on every call in Astro v6 Cloudflare environments.
  // Falls through when the key is missing — on CF Pages (Astro v5),
  // cloudflare:workers env may not include dashboard secrets.
  if (cloudflareEnv) {
    const value = cloudflareEnv[envVarName];
    if (value !== undefined) {
      return value;
    }
  }

  // Astro v4/v5 Cloudflare adapter: env is on locals.runtime.env
  try {
    const value = locals?.runtime?.env?.[envVarName];
    if (value !== undefined) {
      return value;
    }
  } catch {
    // Astro v6 Cloudflare adapter throws when accessing locals.runtime.env
  }

  // Prefer process.env for runtime environments (e.g., Node.js adapter)
  // where import.meta.env.PUBLIC_* is statically replaced at build time by Vite.
  // Runtime values should take precedence over build-time values.
  if (typeof process !== 'undefined' && process.env?.[envVarName]) {
    return process.env[envVarName];
  }

  return import.meta.env[envVarName] || undefined;
}

/**
 * @internal
 */
function getSafeEnv(context: ContextOrLocals) {
  const locals = 'locals' in context ? context.locals : context;

  let env = safeEnvByLocals.get(locals);
  if (!env) {
    env = createSafeEnv(locals);
    safeEnvByLocals.set(locals, env);
  }
  return env;
}

const safeEnvByLocals = new WeakMap<APIContext['locals'], ReturnType<typeof createSafeEnv>>();

function createSafeEnv(locals: APIContext['locals']) {
  const read = (name: keyof InternalEnv) => getContextEnvVar(name, locals);

  return {
    get domain() {
      return read('PUBLIC_CLERK_DOMAIN');
    },
    get isSatellite() {
      return read('PUBLIC_CLERK_IS_SATELLITE') === 'true';
    },
    get proxyUrl() {
      return read('PUBLIC_CLERK_PROXY_URL');
    },
    // Use keyless publishable key if available, otherwise read from env
    get pk() {
      return locals.keylessPublishableKey || read('PUBLIC_CLERK_PUBLISHABLE_KEY');
    },
    get sk() {
      return read('CLERK_SECRET_KEY');
    },
    get machineSecretKey() {
      return read('CLERK_MACHINE_SECRET_KEY');
    },
    get jwtKey() {
      return read('CLERK_JWT_KEY');
    },
    get signInUrl() {
      return read('PUBLIC_CLERK_SIGN_IN_URL');
    },
    get signUpUrl() {
      return read('PUBLIC_CLERK_SIGN_UP_URL');
    },
    get clerkJsUrl() {
      return read('PUBLIC_CLERK_JS_URL');
    },
    get clerkJsVersion() {
      return read('PUBLIC_CLERK_JS_VERSION');
    },
    get clerkUIUrl() {
      return read('PUBLIC_CLERK_UI_URL');
    },
    get clerkUIVersion() {
      return read('PUBLIC_CLERK_UI_VERSION');
    },
    get prefetchUI() {
      return read('PUBLIC_CLERK_PREFETCH_UI') === 'false' ? false : undefined;
    },
    get apiVersion() {
      return read('CLERK_API_VERSION');
    },
    get apiUrl() {
      return read('CLERK_API_URL');
    },
    get telemetryDisabled() {
      return isTruthy(read('PUBLIC_CLERK_TELEMETRY_DISABLED'));
    },
    get telemetryDebug() {
      return isTruthy(read('PUBLIC_CLERK_TELEMETRY_DEBUG'));
    },
    // Read from locals (set by middleware) instead of env vars
    get keylessClaimUrl() {
      return locals.keylessClaimUrl;
    },
    get keylessApiKeysUrl() {
      return locals.keylessApiKeysUrl;
    },
  };
}

/**
 * @internal
 * This should be used in order to pass environment variables from the server safely to the client.
 * When running an application with `wrangler pages dev` client side environment variables are not attached to `import.meta.env.*`
 * This is not the case when deploying to cloudflare pages directly
 * This is a way to get around it.
 */
function getClientSafeEnv(context: ContextOrLocals) {
  const locals = 'locals' in context ? context.locals : context;

  return {
    domain: getContextEnvVar('PUBLIC_CLERK_DOMAIN', context),
    isSatellite: getContextEnvVar('PUBLIC_CLERK_IS_SATELLITE', context) === 'true',
    proxyUrl: getContextEnvVar('PUBLIC_CLERK_PROXY_URL', context),
    signInUrl: getContextEnvVar('PUBLIC_CLERK_SIGN_IN_URL', context),
    signUpUrl: getContextEnvVar('PUBLIC_CLERK_SIGN_UP_URL', context),
    // In keyless mode, pass the resolved publishable key to client
    publishableKey: locals.keylessPublishableKey || getContextEnvVar('PUBLIC_CLERK_PUBLISHABLE_KEY', context),
    // Read from locals (set by middleware) instead of env vars
    keylessClaimUrl: locals.keylessClaimUrl,
    keylessApiKeysUrl: locals.keylessApiKeysUrl,
  };
}

export { getSafeEnv, getClientSafeEnv, initCloudflareEnv };
