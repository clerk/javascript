import { Badge } from '@clerk/mosaic/components/badge';
import { Button } from '@clerk/mosaic/components/button';
import { Dialog } from '@clerk/mosaic/components/dialog';
import { Icon } from '@clerk/mosaic/components/icon';
import { Panel } from '@clerk/mosaic/components/panel';
import type { ProfileRootProps } from '@clerk/mosaic/components/profile';
import { Profile } from '@clerk/mosaic/components/profile';
import { Section } from '@clerk/mosaic/components/section';
import { Text } from '@clerk/mosaic/components/text';
import { CreditCard } from '@clerk/mosaic/icons/glyphs/credit-card';
import { ShieldCheck } from '@clerk/mosaic/icons/glyphs/shield-check';
import { UserCircle } from '@clerk/mosaic/icons/glyphs/user-circle';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './profile.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Profile',
  layout: 'wide',
  source: 'packages/mosaic/src/components/profile/profile.tsx',
  styles: {
    _variants: {
      elevation: { card: {}, flush: {} },
      renderBranding: { true: {}, false: {} },
    },
    _defaultVariants: {
      elevation: 'card',
      renderBranding: true,
    },
  },
};

function knobsAsProps(props: Record<string, unknown>) {
  return props as unknown as Partial<ProfileRootProps>;
}

const pages = [
  { id: 'general', label: 'General', icon: UserCircle },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'billing', label: 'Billing', icon: CreditCard },
];

function Placeholder({ title }: { title: string }) {
  return (
    <Panel.Root>
      <Panel.Body>
        <Panel.Title>{title}</Panel.Title>
        <Text>Content for the {title.toLowerCase()} page.</Text>
      </Panel.Body>
    </Panel.Root>
  );
}

/** Stand-in content with the shape of a real page: a headline, then sections of rows. */
const stubSections: Record<string, { title: string; rows: { label: string; description: string }[] }[]> = {
  general: [
    {
      title: 'Profile',
      rows: [
        { label: 'Name', description: 'Preston Booth' },
        { label: 'Username', description: 'prestonxyz' },
        { label: 'Email addresses', description: 'preston@clerk.dev, preston.booth@gmail.com' },
      ],
    },
    {
      title: 'Preferences',
      rows: [
        { label: 'Language', description: 'English (US)' },
        { label: 'Time zone', description: 'Mountain Time' },
      ],
    },
  ],
  security: [
    {
      title: 'Sign in',
      rows: [
        { label: 'Password', description: 'Last changed 3 months ago' },
        { label: 'Passkeys', description: 'MacBook Pro · iPhone' },
        { label: 'Two-step verification', description: 'Authenticator app, SMS backup' },
      ],
    },
    {
      title: 'Devices',
      rows: [
        { label: 'Safari on macOS', description: 'This device · Salt Lake City, UT' },
        { label: 'Safari on iOS', description: 'Last seen 2 weeks ago · Orem, UT' },
        { label: 'Chrome on Windows', description: 'Last seen 3 months ago · Denver, CO' },
      ],
    },
  ],
  billing: [
    {
      title: 'Subscription',
      rows: [
        { label: 'Plan', description: 'Basic · $12 / month' },
        { label: 'Next payment', description: 'Aug 26' },
      ],
    },
    {
      title: 'Payment methods',
      rows: [{ label: 'Visa •••• 0644', description: 'Expires 02/2029 · Default' }],
    },
    {
      title: 'History',
      rows: [
        { label: 'May 26, 2026', description: '$25.00 · Paid' },
        { label: 'Apr 26, 2026', description: '$25.00 · Paid' },
        { label: 'Mar 26, 2026', description: '$12.00 · Paid' },
      ],
    },
  ],
};

function StubPage({ id, title }: { id: string; title: string }) {
  return (
    <Panel.Root>
      <Panel.Body>
        <Panel.Title>{title}</Panel.Title>
        <Panel.Sections>
          {stubSections[id]?.map(section => (
            <Section.Root key={section.title}>
              <Section.Group>
                <Section.Header>
                  <Section.Content>
                    <Section.Title>{section.title}</Section.Title>
                  </Section.Content>
                </Section.Header>
                <Section.Body>
                  {section.rows.map(row => (
                    <Section.Row key={row.label}>
                      <Section.Item>
                        <Section.Content>
                          <Section.Label>{row.label}</Section.Label>
                          <Section.Description>{row.description}</Section.Description>
                        </Section.Content>
                        <Section.Actions>
                          <Button
                            color='neutral'
                            size='sm'
                            variant='outline'
                          >
                            Edit
                          </Button>
                        </Section.Actions>
                      </Section.Item>
                    </Section.Row>
                  ))}
                </Section.Body>
              </Section.Group>
            </Section.Root>
          ))}
        </Panel.Sections>
      </Panel.Body>
    </Panel.Root>
  );
}

function Surface({ stub, ...props }: Partial<ProfileRootProps> & { stub?: boolean }) {
  const [page, setPage] = useState('general');
  return (
    <Profile.Root
      value={page}
      onValueChange={setPage}
      {...props}
    >
      <Profile.Title>Settings</Profile.Title>
      <Profile.Nav>
        {pages.map(item => (
          <Profile.NavItem
            key={item.id}
            value={item.id}
            icon={<Icon glyph={item.icon} />}
            badge={item.id === 'security' ? <Badge>2</Badge> : undefined}
          >
            {item.label}
          </Profile.NavItem>
        ))}
      </Profile.Nav>
      <Profile.Content>
        {pages.map(item => (
          <Profile.ContentPanel
            key={item.id}
            value={item.id}
          >
            {stub ? (
              <StubPage
                id={item.id}
                title={item.label}
              />
            ) : (
              <Placeholder title={item.label} />
            )}
          </Profile.ContentPanel>
        ))}
      </Profile.Content>
    </Profile.Root>
  );
}

export function Default(props: Record<string, unknown>) {
  return <Surface {...knobsAsProps(props)} />;
}

/**
 * Sliding selected and hover marks, in CSS alone: the selected item and the hovered item each
 * publish an anchor name, and two pseudo-elements of the tablist follow them through CSS anchor
 * positioning — no measuring, no script. Both are the neutral colour at a low opacity, so on the
 * selected item the hover mark stacks on the selected one and the fill deepens rather than
 * changing hue. Where anchors are unsupported the rules inside `@supports` never apply and the
 * items keep their own fills.
 *
 * `@scope` with no prelude scopes the sheet to the style element's parent, so it reaches this
 * example and nothing else on the page. Swingset injects the component's styles at a specificity a
 * plain rule cannot beat, hence the `!important`s on the two fills; an app importing the layered
 * stylesheet does not need them.
 */
export function Customized() {
  return (
    <>
      <style>{`
        @scope {
          .cl-profile-nav-item[data-selected] {
            anchor-name: --selected;
          }
          @media (hover: hover) {
            .cl-profile-nav-item:hover:not([data-selected]) {
              anchor-name: --hovered;
            }
            .cl-profile-nav-item[data-selected]:hover {
              anchor-name: --selected, --hovered;
            }
            /* A tab keeps its hover anchor for the length of the fade after the pointer leaves the
               LIST, so the mark fades out where the pointer left it rather than at its static
               position. Inside the list the name hands off at once, so moving between tabs slides. */
            .cl-profile-nav-item {
              --release: var(--cl-duration-fast);
              transition: anchor-name 0s var(--release) allow-discrete;
            }
            .cl-profile-nav-list:hover .cl-profile-nav-item {
              --release: 0s;
            }
          }

          @supports (anchor-name: --probe) {
            .cl-profile-nav-item[data-selected],
            .cl-profile-nav-item:hover:not(:active) {
              background-color: transparent !important;
            }

            .cl-profile-nav-list::before,
            .cl-profile-nav-list::after {
              content: '';
              position: absolute;
              z-index: -1;
              pointer-events: none;
              inset-block-start: anchor(start);
              inset-inline-start: anchor(start);
              inline-size: anchor-size(inline);
              block-size: anchor-size(block);
              border-radius: var(--cl-radius-md);
              background-color: var(--cl-color-neutral);
              opacity: 0.08;
              transition:
                inset-block-start var(--cl-duration-base) var(--cl-ease-default),
                inset-inline-start var(--cl-duration-base) var(--cl-ease-default),
                inline-size var(--cl-duration-base) var(--cl-ease-default),
                block-size var(--cl-duration-base) var(--cl-ease-default),
                opacity var(--cl-duration-fast);
            }
            .cl-profile-nav-list::after {
              position-anchor: --selected;
            }
            .cl-profile-nav-list::before {
              position-anchor: --hovered;
              opacity: 0;
            }
            @media (hover: hover) {
              .cl-profile-nav-list:hover::before {
                opacity: 0.08;
              }
            }
            @media (prefers-reduced-motion: reduce) {
              .cl-profile-nav-list::before,
              .cl-profile-nav-list::after {
                transition-duration: 0.01ms;
              }
            }
          }
        }
      `}</style>
      <Surface />
    </>
  );
}

/**
 * A page transition, in CSS alone — the CSS a customer can add against a `<UserProfile />` they do
 * not render themselves. The entering page carries `data-starting-style` for its first frame and
 * the leaving page carries `data-ending-style` until its exit finishes, then gains `hidden`. The
 * pages share one grid cell so the two cross-fade in place. Under `prefers-reduced-motion: reduce`
 * the swap is instant.
 */
export function Transitions() {
  return (
    <>
      <style>{`
        @scope {
          .cl-profile-content-body {
            display: grid;
          }
          .cl-profile-content-panel {
            grid-row: 2;
            grid-column: 1;
            /* Seven tenths of the scale's steps: quick enough to feel like a swap, slow enough to see. */
            --enter: calc(var(--cl-duration-slow) * 0.7);
            --exit: calc(var(--cl-duration-base) * 0.7);
            --wait: calc(var(--cl-duration-fast) * 0.7);
            transition:
              opacity var(--enter) var(--cl-ease-enter),
              scale var(--enter) var(--cl-ease-enter),
              filter var(--enter) var(--cl-ease-enter);
            /* The entering page waits for the leaving one to mostly clear — a hand-off, not a
               cross-fade. */
            transition-delay: var(--wait);
          }
          .cl-profile-content-panel[data-starting-style],
          .cl-profile-content-panel[data-ending-style] {
            opacity: 0;
            scale: 0.98;
            filter: blur(4px);
          }
          .cl-profile-content-panel[data-ending-style] {
            transition-duration: var(--exit);
            transition-timing-function: var(--cl-ease-exit);
            transition-delay: 0s;
          }
          @media (prefers-reduced-motion: reduce) {
            .cl-profile-content-panel {
              transition: none;
            }
          }
        }
      `}</style>
      <Surface stub />
    </>
  );
}

/**
 * A page with a sub-page: Security opens Passkeys, whose `Panel.Title` gets a back button to
 * Security. Going back focuses the Security title.
 */
export function SubPages() {
  const [page, setPage] = useState('security');
  const [subPage, setSubPage] = useState<string | null>(null);
  return (
    <Profile.Root
      value={page}
      onValueChange={setPage}
    >
      <Profile.Title>Settings</Profile.Title>
      <Profile.Nav>
        {pages.map(item => (
          <Profile.NavItem
            key={item.id}
            value={item.id}
            icon={<Icon glyph={item.icon} />}
          >
            {item.label}
          </Profile.NavItem>
        ))}
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='general'>
          <Placeholder title='General' />
        </Profile.ContentPanel>
        <Profile.ContentPanel value='security'>
          <Panel.Steps value={subPage ?? 'page'}>
            <Panel.Step ids={['page']}>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Security</Panel.Title>
                  <Section.Root>
                    <Section.Group>
                      <Section.Body>
                        <Section.Row>
                          <Section.Item>
                            <Section.Content>
                              <Section.Label>Passkeys</Section.Label>
                              <Section.Description>MacBook Pro · iPhone</Section.Description>
                            </Section.Content>
                            <Section.Actions>
                              <Button
                                color='neutral'
                                size='sm'
                                variant='outline'
                                onClick={() => setSubPage('passkeys')}
                              >
                                Manage
                              </Button>
                            </Section.Actions>
                          </Section.Item>
                        </Section.Row>
                      </Section.Body>
                    </Section.Group>
                  </Section.Root>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
            <Panel.Step ids={['passkeys']}>
              <Panel.Root back={{ label: 'Security', onClick: () => setSubPage(null) }}>
                <Panel.Body>
                  <Panel.Title>Passkeys</Panel.Title>
                  <Text>Your passkeys.</Text>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
          </Panel.Steps>
        </Profile.ContentPanel>
        <Profile.ContentPanel value='billing'>
          <Placeholder title='Billing' />
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

const footerSections = ['Domains', 'Authentication', 'Enrollment', 'Fallback rules', 'Audit notifications'];

export function Footer() {
  return <FooterSurface elevation='card' />;
}

export function FooterFlush() {
  return <FooterSurface elevation='flush' />;
}

function FooterSurface({ elevation }: { elevation: 'card' | 'flush' }) {
  const [page, setPage] = useState('security');
  const [step, setStep] = useState('policy');
  const [saving, setSaving] = useState(false);

  return (
    <Profile.Root
      value={page}
      onValueChange={setPage}
      elevation={elevation}
    >
      <Profile.Title>Settings</Profile.Title>
      <Profile.Nav>
        {pages.map(item => (
          <Profile.NavItem
            key={item.id}
            value={item.id}
            icon={<Icon glyph={item.icon} />}
          >
            {item.label}
          </Profile.NavItem>
        ))}
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='general'>
          <Placeholder title='General' />
        </Profile.ContentPanel>
        <Profile.ContentPanel value='security'>
          <Panel.Steps value={step}>
            <Panel.Step ids={['page']}>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Security</Panel.Title>
                  <Section.Root>
                    <Section.Group>
                      <Section.Body>
                        <Section.Row>
                          <Section.Item>
                            <Section.Content>
                              <Section.Label>Access policy</Section.Label>
                              <Section.Description>acme.com · SSO required</Section.Description>
                            </Section.Content>
                            <Section.Actions>
                              <Button
                                color='neutral'
                                size='sm'
                                variant='outline'
                                onClick={() => setStep('policy')}
                              >
                                Edit
                              </Button>
                            </Section.Actions>
                          </Section.Item>
                        </Section.Row>
                      </Section.Body>
                    </Section.Group>
                  </Section.Root>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
            <Panel.Step ids={['policy']}>
              <Panel.Root back={{ label: 'Security', onClick: () => setStep('page'), disabled: saving }}>
                <Panel.Body>
                  <Panel.Title>Edit policy</Panel.Title>
                  <Panel.Sections>
                    {footerSections.map(title => (
                      <Section.Root key={title}>
                        <Section.Group>
                          <Section.Header>
                            <Section.Content>
                              <Section.Title>{title}</Section.Title>
                              <Section.Description>
                                Scroll down to verify the footer stays pinned below the viewport.
                              </Section.Description>
                            </Section.Content>
                          </Section.Header>
                          <Section.Body>
                            <Section.Row>
                              <Section.Item>
                                <Section.Content>
                                  <Section.Label>{title} configuration</Section.Label>
                                  <Section.Description>Active for acme.com</Section.Description>
                                </Section.Content>
                                {title === 'Enrollment' ? (
                                  <Section.Actions>
                                    <Button
                                      color='neutral'
                                      size='sm'
                                      variant='outline'
                                      onClick={() => setStep('directory')}
                                    >
                                      Configure directory
                                    </Button>
                                  </Section.Actions>
                                ) : null}
                              </Section.Item>
                            </Section.Row>
                          </Section.Body>
                        </Section.Group>
                      </Section.Root>
                    ))}
                  </Panel.Sections>
                </Panel.Body>
                <Panel.Footer>
                  <Button
                    color='neutral'
                    variant='outline'
                    onClick={() => setSaving(current => !current)}
                  >
                    {saving ? 'Unlock back button' : 'Simulate saving'}
                  </Button>
                  <Button
                    disabled={saving}
                    onClick={() => setStep('page')}
                  >
                    Save policy
                  </Button>
                </Panel.Footer>
              </Panel.Root>
            </Panel.Step>
            <Panel.Step ids={['directory']}>
              <Panel.Root back={{ label: 'Edit policy', onClick: () => setStep('policy'), disabled: saving }}>
                <Panel.Body>
                  <Panel.Title>Directory sync</Panel.Title>
                  <Text>Nested sub-page with its own back label and pinned footer.</Text>
                </Panel.Body>
                <Panel.Footer>
                  <Button
                    color='neutral'
                    variant='outline'
                    onClick={() => setStep('policy')}
                  >
                    Cancel
                  </Button>
                  <Button onClick={() => setStep('policy')}>Save directory</Button>
                </Panel.Footer>
              </Panel.Root>
            </Panel.Step>
          </Panel.Steps>
        </Profile.ContentPanel>
        <Profile.ContentPanel value='billing'>
          <Placeholder title='Billing' />
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

const longNavGroups = [
  { label: 'Personal', pages: ['Account', 'Security', 'Notifications', 'Preferences', 'Connected apps'] },
  {
    label: 'Acme Inc',
    pages: ['General', 'Members', 'Roles', 'Domains', 'Single sign-on', 'API keys', 'Webhooks', 'Audit log', 'Billing'],
  },
  {
    label: 'Acme Labs',
    pages: ['General', 'Members', 'Roles', 'Domains', 'Single sign-on', 'API keys', 'Webhooks', 'Audit log', 'Billing'],
  },
];

export function LongNavigation() {
  return <LongNavigationSurface />;
}

export function LongNavigationDialog() {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button />}>Open settings</Dialog.Trigger>
      <Dialog.Popup variant='profile'>
        <LongNavigationSurface />
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function LongNavigationSurface() {
  const [page, setPage] = useState('Personal/Account');
  return (
    <Profile.Root
      value={page}
      onValueChange={setPage}
    >
      <Profile.Title>Settings</Profile.Title>
      <Profile.Nav>
        {longNavGroups.map(group => (
          <Profile.NavGroup
            key={group.label}
            label={group.label}
          >
            {group.pages.map(label => (
              <Profile.NavItem
                key={label}
                value={`${group.label}/${label}`}
              >
                {label}
              </Profile.NavItem>
            ))}
          </Profile.NavGroup>
        ))}
      </Profile.Nav>
      <Profile.Content>
        {longNavGroups.flatMap(group =>
          group.pages.map(label => (
            <Profile.ContentPanel
              key={`${group.label}/${label}`}
              value={`${group.label}/${label}`}
            >
              <Placeholder title={label} />
            </Profile.ContentPanel>
          )),
        )}
      </Profile.Content>
    </Profile.Root>
  );
}
