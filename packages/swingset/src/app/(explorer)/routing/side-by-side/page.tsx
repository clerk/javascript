'use client';

import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';

import { DemoPage } from '@/components/routing-demo/demo-page';
import { HostLinks, hostUrl } from '@/components/routing-demo/host-links';
import { InviteFlow } from '@/components/routing-demo/invite-flow';
import { ModeNav, useModeParam } from '@/components/routing-demo/mode-nav';
import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

const pagePath = '/routing/side-by-side';
const modes = ['virtual', 'hash', 'query'] as const;
const routing: RoutingOptions = { adapter: nextRouterAdapter };

export default function SideBySidePage() {
  const mode = useModeParam(modes);

  return (
    <MosaicProvider
      key={mode}
      routing={routing}
    >
      <DemoPage
        title='Side by side'
        intro={
          <>
            <p>
              Two components on one page, each routing on its own. A page has one default slot, so the first keeps its
              step there and the second has a <code className='font-mono text-xs'>routingKey</code>,{' '}
              <code className='font-mono text-xs'>sidebar</code>. In <code className='font-mono text-xs'>hash</code>{' '}
              that reads <code className='font-mono text-xs'>#/teammates/ada?sidebar=/teammates/grace</code>, and in{' '}
              <code className='font-mono text-xs'>query</code>{' '}
              <code className='font-mono text-xs'>?route=/teammates/ada&amp;sidebar=/teammates/grace</code>. Navigating
              one leaves the other where it is. Without the key the two would move each other, and Mosaic warns. That
              goes for <code className='font-mono text-xs'>virtual</code> too: the URL shows nothing, but the two would
              share one step in memory, and the link below uses the key to reach the right one.
            </p>
            <p>
              <code className='font-mono text-xs'>path</code> is not offered here. The pathname says one thing, so one
              component at most can keep its step there; a second one on the same page needs another mode and a key.
            </p>
          </>
        }
      >
        <ModeNav
          label='Routing'
          modes={modes}
          mode={mode}
          href={option => `${pagePath}?mode=${option}`}
        />
        <HostLinks
          links={[
            {
              label: 'Both invites under way',
              href: hostUrl({
                mode,
                pagePath,
                segments: [{ parts: 'teammates/ada' }, { key: 'sidebar', parts: 'teammates/grace' }],
              }),
            },
          ]}
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <InviteFlow
            key={`team:${mode}`}
            label='Invite from the team page'
            routing={mode}
          />
          <InviteFlow
            key={`sidebar:${mode}`}
            label='Invite from the sidebar'
            routing={mode}
            routingKey='sidebar'
          />
        </div>
      </DemoPage>
    </MosaicProvider>
  );
}
