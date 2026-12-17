'use client';

import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';

import { DemoPage } from '@/components/routing-demo/demo-page';
import { HostLinks } from '@/components/routing-demo/host-links';
import { ParamsReader } from '@/components/routing-demo/params-reader';
import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

const pagePath = '/routing/params';
const routing: RoutingOptions = { adapter: nextRouterAdapter };

export default function RoutingParamsPage() {
  return (
    <MosaicProvider routing={routing}>
      <DemoPage
        title='Params without routes'
        intro={
          <>
            <p>
              A component with no routes that reads params from the URL, as the waitlist does. Links Clerk builds carry
              their params in the hash, so it waits with <code className='font-mono text-xs'>useUrlReady()</code> while
              Mosaic moves them to the query string, and reads them with{' '}
              <code className='font-mono text-xs'>useSearchParams()</code> after that. The value in its first render is
              already the final one, and after that it follows the URL.
            </p>
            <p>
              A hash with a route that nothing on the page owns may be the host&apos;s, so the last link is left alone,
              params included.
            </p>
          </>
        }
      >
        <HostLinks
          links={[
            { label: 'In the query string', href: `${pagePath}?email_address=ada%40example.com` },
            { label: 'In the hash, as Clerk writes it', href: `${pagePath}#/?email_address=grace%40example.com` },
            { label: "A route of the host's", href: `${pagePath}#/login?redirect_url=%2Fhome` },
          ]}
        />
        <ParamsReader />
      </DemoPage>
    </MosaicProvider>
  );
}
