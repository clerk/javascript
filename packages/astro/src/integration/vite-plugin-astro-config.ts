import type { AstroConfig } from 'astro';

type VitePlugin = Required<AstroConfig['vite']>['plugins'][number];

export function vitePluginAstroConfig(): VitePlugin {
  return {
    name: 'vite-plugin-astro-config',
    config(config) {
      // While Astro processes <script> tags by default, our control components
      // which uses <script> tags and imports nanostores will not be processed by Astro.
      // This ensures @clerk/astro/client is properly processed and bundled,
      // resolving runtime import issues in these components.
      config.optimizeDeps?.include?.push('@clerk/astro/client');
      // Let astro vite plugin handle this.
      config.optimizeDeps?.exclude?.push('astro:transitions/client');
    },
  };
}
