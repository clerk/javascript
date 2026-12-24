import { runInNewContext } from 'node:vm';

import type { ClerkOptions, InitialState } from '@clerk/shared/types';
import { describe, expect, it, vi } from 'vitest';

import { createInjectionScriptRunner } from '../../internal/create-injection-script-runner';
import { $initialState } from '../../stores/internal';
import { CLERK_ASTRO_DATA, encodeHeadData } from '../../utils/head-data';
import { buildBeforeHydrationSnippet, buildPageLoadSnippet } from '../snippets';

const buildSnippetOptions = (internalParams: ClerkOptions) => ({
  command: 'build',
  packageName: '@clerk/astro',
  buildImportPath: '@clerk/astro/internal',
  internalParams,
});

const runBeforeHydration = (runInjectionScript: () => Promise<unknown>, consoleError: (error: unknown) => void) => {
  const snippet = buildBeforeHydrationSnippet(buildSnippetOptions({ publishableKey: 'pk_test_123' } as ClerkOptions));
  const body = snippet.replace('import { runInjectionScript } from "@clerk/astro/internal";', '');
  return runInNewContext(`(async () => { ${body} })()`, {
    runInjectionScript,
    console: { error: consoleError },
  }) as Promise<void>;
};

describe('integration snippets', () => {
  it('does not wait for Clerk startup before allowing client framework hydration', async () => {
    const creator = vi.fn(() => new Promise<void>(() => {}));
    const consoleError = vi.fn();
    const initialState = { userId: 'user_123', sessionId: 'sess_123' };
    const meta = document.createElement('meta');
    meta.name = CLERK_ASTRO_DATA;
    meta.content = encodeHeadData(initialState);
    document.head.appendChild(meta);

    try {
      const execution = runBeforeHydration(createInjectionScriptRunner(creator), consoleError);

      expect($initialState.get()).toEqual(initialState);
      expect(creator).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ publishableKey: 'pk_test_123' }));
      const status = await Promise.race([
        Promise.resolve(execution).then(() => 'completed'),
        new Promise(resolve => setTimeout(() => resolve('pending'), 0)),
      ]);
      expect(status).toBe('completed');
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      meta.remove();
      $initialState.set({} as InitialState);
    }
  });

  it('reports a Clerk startup rejection without rejecting before-hydration', async () => {
    const error = new Error('ClerkJS failed to load');
    const runInjectionScript = vi.fn(() => Promise.reject(error));
    const consoleError = vi.fn();

    await expect(runBeforeHydration(runInjectionScript, consoleError)).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(error);
  });

  it('imports bundled Clerk UI instead of serializing the constructor for before-hydration scripts', () => {
    class ClerkUI {}

    const snippet = buildBeforeHydrationSnippet(
      buildSnippetOptions({
        publishableKey: 'pk_test_123',
        ui: {
          __brand: '__clerkUI',
          version: '1.2.3',
          ClerkUI,
        },
      } as unknown as ClerkOptions),
    );

    expect(snippet).toContain('import { ui as __internal_clerkAstroUi } from "@clerk/ui";');
    expect(snippet).toContain(
      'void runInjectionScript({ ...{"publishableKey":"pk_test_123","ui":{"__brand":"__clerkUI","version":"1.2.3"}}, ui: __internal_clerkAstroUi }).catch(error => console.error(error));',
    );
  });

  it('imports bundled Clerk UI for page-load scripts including view-transition reinitialization', () => {
    class ClerkUI {}

    const snippet = buildPageLoadSnippet(
      buildSnippetOptions({
        publishableKey: 'pk_test_123',
        ui: {
          __brand: '__clerkUI',
          version: '1.2.3',
          ClerkUI,
        },
      } as unknown as ClerkOptions),
    );

    expect(snippet).toContain('import { ui as __internal_clerkAstroUi } from "@clerk/ui";');
    expect(snippet).toContain(
      '...{ ...{"publishableKey":"pk_test_123","ui":{"__brand":"__clerkUI","version":"1.2.3"}}, ui: __internal_clerkAstroUi },',
    );
    expect(snippet).toContain(
      'await runInjectionScript({ ...{"publishableKey":"pk_test_123","ui":{"__brand":"__clerkUI","version":"1.2.3"}}, ui: __internal_clerkAstroUi });',
    );
  });

  it('keeps default snippets free of the bundled UI import', () => {
    const snippet = buildBeforeHydrationSnippet(
      buildSnippetOptions({
        publishableKey: 'pk_test_123',
      } as unknown as ClerkOptions),
    );

    expect(snippet).not.toContain('@clerk/ui');
    expect(snippet).toContain(
      'void runInjectionScript({"publishableKey":"pk_test_123"}).catch(error => console.error(error));',
    );
  });
});
