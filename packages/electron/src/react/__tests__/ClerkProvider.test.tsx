import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClerkProvider } from '../index';

let capturedProviderProps: Record<string, unknown> | null = null;
let beforeRequest:
  | ((request: { credentials?: RequestCredentials; headers?: Headers; url?: URL }) => Promise<void>)
  | null = null;
let afterResponse: ((request: unknown, response: Response) => Promise<void>) | null = null;

const clerkConstructor = vi.hoisted(() => vi.fn());
vi.mock('@clerk/clerk-js', () => ({
  Clerk: class MockClerk {
    constructor(publishableKey: string) {
      clerkConstructor(publishableKey);
    }

    __internal_onBeforeRequest(cb: typeof beforeRequest) {
      beforeRequest = cb;
    }

    __internal_onAfterResponse(cb: typeof afterResponse) {
      afterResponse = cb;
    }
  },
}));

vi.mock('@clerk/react/internal', () => ({
  InternalClerkProvider: (props: Record<string, unknown>) => {
    capturedProviderProps = props;
    return <div>{props.children as React.ReactNode}</div>;
  },
}));

class FakeScript extends EventTarget {
  src = '';
  attributes: Record<string, string> = {};
  remove = vi.fn();

  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
}

let scripts: FakeScript[] = [];

function stubWindowProtocol(protocol: string) {
  vi.stubGlobal('window', {
    ...window,
    location: { protocol },
  });
}

describe('Electron ClerkProvider', () => {
  const tokenCache = {
    clearToken: vi.fn(),
    getToken: vi.fn(),
    saveToken: vi.fn(),
  };
  const oauthTransport = {
    getRedirectUrl: vi.fn(),
    open: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    capturedProviderProps = null;
    beforeRequest = null;
    afterResponse = null;
    vi.stubGlobal('window', {
      __clerk_internal_electron: {
        tokenCache,
        oauthTransport,
      },
    });
    scripts = [];
    vi.stubGlobal('document', {
      body: { appendChild: (script: FakeScript) => scripts.push(script) },
      createElement: () => new FakeScript(),
      querySelector: () => null,
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders React ClerkProvider with Electron defaults', () => {
    renderToStaticMarkup(
      <ClerkProvider
        publishableKey='pk_test_provider'
        signInUrl='/sign-in'
      >
        <span>App</span>
      </ClerkProvider>,
    );

    expect(clerkConstructor).toHaveBeenCalledWith('pk_test_provider');
    expect(capturedProviderProps).toMatchObject({
      publishableKey: 'pk_test_provider',
      signInUrl: '/sign-in',
      standardBrowser: false,
    });
    expect(capturedProviderProps?.Clerk).toBeDefined();
    expect(capturedProviderProps?.__internal_oauthTransport).toEqual({
      getRedirectUrl: expect.any(Function),
      open: expect.any(Function),
    });
  });

  it('reports the Electron SDK in sdkMetadata even when a caller passes its own', () => {
    renderToStaticMarkup(
      <ClerkProvider
        publishableKey='pk_test_provider'
        sdkMetadata={{ name: '@clerk/react', version: '1.0.0' }}
      >
        <span>App</span>
      </ClerkProvider>,
    );

    expect(capturedProviderProps?.sdkMetadata).toEqual({
      name: '@clerk/electron',
      version: '0.0.0-test',
    });
  });

  describe('router handlers', () => {
    const renderWithRouter = (props: Record<string, unknown> = {}) => {
      renderToStaticMarkup(
        <ClerkProvider
          publishableKey='pk_test_provider'
          {...props}
        >
          <span>App</span>
        </ClerkProvider>,
      );

      return {
        routerPush: capturedProviderProps?.routerPush as (to: string, metadata?: unknown) => void,
        routerReplace: capturedProviderProps?.routerReplace as (to: string, metadata?: unknown) => void,
      };
    };

    it('always supplies both handlers so clerk-js never falls back to a window navigation', () => {
      const { routerPush, routerReplace } = renderWithRouter();

      expect(routerPush).toBeTypeOf('function');
      expect(routerReplace).toBeTypeOf('function');
    });

    it('absorbs virtual router paths instead of forwarding them to the application router', () => {
      const push = vi.fn();
      const replace = vi.fn();
      const windowNavigate = vi.fn();
      const { routerPush, routerReplace } = renderWithRouter({ routerPush: push, routerReplace: replace });

      routerPush('/CLERK-ROUTER/VIRTUAL/sign-up#/continue', { windowNavigate });
      routerReplace('/CLERK-ROUTER/VIRTUAL/sign-in#/factor-two', { windowNavigate });

      expect(push).not.toHaveBeenCalled();
      expect(replace).not.toHaveBeenCalled();
      expect(windowNavigate).not.toHaveBeenCalled();
    });

    it('absorbs virtual router paths even without an application router', () => {
      const windowNavigate = vi.fn();
      const { routerPush } = renderWithRouter();

      routerPush('/CLERK-ROUTER/VIRTUAL/sign-up#/continue', { windowNavigate });

      expect(windowNavigate).not.toHaveBeenCalled();
    });

    it('forwards real destinations to the application router', () => {
      const push = vi.fn();
      const replace = vi.fn();
      const windowNavigate = vi.fn();
      const { routerPush, routerReplace } = renderWithRouter({ routerPush: push, routerReplace: replace });

      routerPush('/settings/connections', { windowNavigate });
      routerReplace('/dashboard', { windowNavigate });

      expect(push).toHaveBeenCalledWith('/settings/connections', { windowNavigate });
      expect(replace).toHaveBeenCalledWith('/dashboard', { windowNavigate });
      expect(windowNavigate).not.toHaveBeenCalled();
    });

    it('falls back to the host navigation for real destinations when no application router is provided', () => {
      const windowNavigate = vi.fn();
      const { routerPush } = renderWithRouter();

      routerPush('/settings/connections', { windowNavigate });

      expect(windowNavigate).toHaveBeenCalledWith('/settings/connections');
    });
  });

  it('defaults allowedRedirectProtocols to the renderer custom scheme', () => {
    stubWindowProtocol('clerk:');

    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_scheme_default'>App</ClerkProvider>);

    expect(capturedProviderProps?.allowedRedirectProtocols).toEqual(['clerk:']);
  });

  it('does not add standard web protocols to allowedRedirectProtocols', () => {
    stubWindowProtocol('https:');

    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_https_origin'>App</ClerkProvider>);

    expect(capturedProviderProps?.allowedRedirectProtocols).toBeUndefined();
  });

  it('does not add file protocol to allowedRedirectProtocols', () => {
    stubWindowProtocol('file:');

    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_file_origin'>App</ClerkProvider>);

    expect(capturedProviderProps?.allowedRedirectProtocols).toBeUndefined();
  });

  it('respects an explicit allowedRedirectProtocols value over the scheme default', () => {
    stubWindowProtocol('clerk:');

    renderToStaticMarkup(
      <ClerkProvider
        allowedRedirectProtocols={['myscheme:']}
        publishableKey='pk_test_explicit_protocols'
      >
        App
      </ClerkProvider>,
    );

    expect(capturedProviderProps?.allowedRedirectProtocols).toEqual(['myscheme:']);
  });

  it('respects an explicit empty allowedRedirectProtocols array', () => {
    stubWindowProtocol('clerk:');

    renderToStaticMarkup(
      <ClerkProvider
        allowedRedirectProtocols={[]}
        publishableKey='pk_test_empty_protocols'
      >
        App
      </ClerkProvider>,
    );

    expect(capturedProviderProps?.allowedRedirectProtocols).toEqual([]);
  });

  it('registers an OAuth transport backed by the Electron bridge', async () => {
    oauthTransport.getRedirectUrl.mockResolvedValue('my-app://renderer/');
    oauthTransport.open.mockResolvedValue({ callbackUrl: 'my-app://renderer/?code=123' });

    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_oauth'>App</ClerkProvider>);

    const transport = capturedProviderProps?.__internal_oauthTransport as {
      getRedirectUrl: () => Promise<string>;
      open: (url: URL) => Promise<{ callbackUrl: string }>;
    };

    await expect(transport.getRedirectUrl()).resolves.toBe('my-app://renderer/');
    await expect(transport.open(new URL('https://accounts.example.com/oauth'))).resolves.toEqual({
      callbackUrl: 'my-app://renderer/?code=123',
    });
    expect(oauthTransport.open).toHaveBeenCalledWith('https://accounts.example.com/oauth');
  });

  it('does not wire passkeys unless they are provided', () => {
    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_no_passkeys'>App</ClerkProvider>);

    const clerk = capturedProviderProps?.Clerk as Record<string, unknown>;
    expect(clerk.__internal_createPublicCredentials).toBeUndefined();
    expect(clerk.__internal_getPublicCredentials).toBeUndefined();
    expect(clerk.__internal_isWebAuthnSupported).toBeUndefined();
  });

  it('wires the provided passkey implementation into the Clerk instance', () => {
    const passkeys = {
      create: vi.fn(),
      get: vi.fn(),
      isSupported: vi.fn(),
      isAutoFillSupported: vi.fn(),
      isPlatformAuthenticatorSupported: vi.fn(),
    };

    renderToStaticMarkup(
      <ClerkProvider
        publishableKey='pk_test_with_passkeys'
        passkeys={passkeys}
      >
        App
      </ClerkProvider>,
    );

    const clerk = capturedProviderProps?.Clerk as Record<string, unknown>;
    expect(clerk.__internal_createPublicCredentials).toBe(passkeys.create);
    expect(clerk.__internal_getPublicCredentials).toBe(passkeys.get);
    expect(clerk.__internal_isWebAuthnSupported).toBe(passkeys.isSupported);
    expect(clerk.__internal_isWebAuthnAutofillSupported).toBe(passkeys.isAutoFillSupported);
    expect(clerk.__internal_isWebAuthnPlatformAuthenticatorSupported).toBe(passkeys.isPlatformAuthenticatorSupported);
  });

  it('wires passkeys onto an instance that was cached without them', () => {
    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_cached'>App</ClerkProvider>);
    const cachedClerk = capturedProviderProps?.Clerk;

    const passkeys = {
      create: vi.fn(),
      get: vi.fn(),
      isSupported: vi.fn(),
      isAutoFillSupported: vi.fn(),
      isPlatformAuthenticatorSupported: vi.fn(),
    };
    renderToStaticMarkup(
      <ClerkProvider
        publishableKey='pk_test_cached'
        passkeys={passkeys}
      >
        App
      </ClerkProvider>,
    );

    const clerk = capturedProviderProps?.Clerk as Record<string, unknown>;
    expect(clerk).toBe(cachedClerk);
    expect(clerk.__internal_createPublicCredentials).toBe(passkeys.create);
  });

  it('adds native request params and Authorization from the Electron token cache', async () => {
    tokenCache.getToken.mockResolvedValue('client-jwt');
    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_before_request'>App</ClerkProvider>);

    const request: { credentials?: RequestCredentials; headers: Headers; url: URL } = {
      headers: new Headers(),
      url: new URL('https://api.clerk.test/v1/client'),
    };
    await beforeRequest?.(request);

    expect(request.credentials).toBe('omit');
    expect(request.url.searchParams.get('_is_native')).toBe('1');
    expect(request.url.searchParams.get('_electron_sdk_version')).toBe('0.0.0-test');
    expect(request.headers.get('Authorization')).toBe('Bearer client-jwt');
    expect(tokenCache.getToken).toHaveBeenCalledWith('__clerk_client_jwt');
  });

  it('adds the Electron SDK version query param when there is no cached token', async () => {
    tokenCache.getToken.mockResolvedValue(null);
    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_version_header'>App</ClerkProvider>);

    const request = {
      headers: new Headers(),
      url: new URL('https://api.clerk.test/v1/client'),
    };
    await beforeRequest?.(request);

    expect(request.url.searchParams.get('_electron_sdk_version')).toBe('0.0.0-test');
    expect(request.headers.has('Authorization')).toBe(false);
  });

  it('stores Authorization response headers in the Electron token cache', async () => {
    renderToStaticMarkup(<ClerkProvider publishableKey='pk_test_after_response'>App</ClerkProvider>);

    await afterResponse?.(
      {},
      new Response(null, {
        headers: {
          Authorization: 'Bearer updated-client-jwt',
        },
      }),
    );

    expect(tokenCache.saveToken).toHaveBeenCalledWith('__clerk_client_jwt', 'updated-client-jwt');
  });

  describe('Clerk UI script', () => {
    const renderClerkUI = (publishableKey: string) => {
      renderToStaticMarkup(<ClerkProvider publishableKey={publishableKey}>App</ClerkProvider>);
      return (capturedProviderProps?.ui as { ClerkUI: Promise<unknown> }).ClerkUI;
    };

    it('resolves with the UI constructor when the script arrives after the 15 second deadline', async () => {
      const onSettled = vi.fn();
      const clerkUI = renderClerkUI('pk_test_ui_late');
      clerkUI.then(onSettled, onSettled);

      await vi.advanceTimersByTimeAsync(20_000);
      expect(onSettled).not.toHaveBeenCalled();

      const ClerkUI = class {};
      (window as unknown as Record<string, unknown>).__internal_ClerkUICtor = ClerkUI;
      scripts[0].dispatchEvent(new Event('load'));

      await expect(clerkUI).resolves.toBe(ClerkUI);
      expect(scripts).toHaveLength(1);
    });

    it('rejects with failed_to_load_clerk_ui when every attempt to load the script fails', async () => {
      const clerkUI = renderClerkUI('pk_test_ui_failed');
      const rejection = expect(clerkUI).rejects.toMatchObject({ code: 'failed_to_load_clerk_ui' });

      for (let second = 0; second < 20; second++) {
        scripts.at(-1)?.dispatchEvent(new Event('error'));
        await vi.advanceTimersByTimeAsync(1_000);
      }

      await rejection;
    });
  });
});
