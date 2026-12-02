import { Button } from '@clerk/mosaic/components/button';
import { Input } from '@clerk/mosaic/components/input';
import { Panel } from '@clerk/mosaic/components/panel';
import { Section } from '@clerk/mosaic/components/section';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './panel.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Panel',
  source: 'packages/mosaic/src/components/panel/panel.tsx',
};

const sections = [
  { title: 'Email addresses', label: 'preston@clerk.dev', description: 'Primary' },
  { title: 'Phone numbers', label: '+1 (555) 010-0199', description: 'Used for sign-in' },
];

export function Default() {
  return (
    <Panel.Root>
      <Panel.Body>
        <Panel.Title>Account</Panel.Title>
        <Panel.Sections>
          {sections.map(section => (
            <Section.Root key={section.title}>
              <Section.Group>
                <Section.Header>
                  <Section.Content>
                    <Section.Title>{section.title}</Section.Title>
                  </Section.Content>
                </Section.Header>
                <Section.Body>
                  <Section.Row>
                    <Section.Item>
                      <Section.Content>
                        <Section.Label>{section.label}</Section.Label>
                        <Section.Description>{section.description}</Section.Description>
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
                </Section.Body>
              </Section.Group>
            </Section.Root>
          ))}
        </Panel.Sections>
      </Panel.Body>
    </Panel.Root>
  );
}

export function Steps() {
  const [step, setStep] = useState<{ value: string; direction: 1 | -1 }>({ value: 'page', direction: 1 });
  return (
    <Panel.Steps
      value={step.value}
      direction={step.direction}
    >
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
                          onClick={() => setStep({ value: 'passkeys', direction: 1 })}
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
        <Panel.Root back={{ label: 'Security', onClick: () => setStep({ value: 'page', direction: -1 }) }}>
          <Panel.Body>
            <Panel.Title>Passkeys</Panel.Title>
            <Section.Root>
              <Section.Group>
                <Section.Body>
                  {['MacBook Pro', 'iPhone'].map(name => (
                    <Section.Row key={name}>
                      <Section.Item>
                        <Section.Content>
                          <Section.Label>{name}</Section.Label>
                          <Section.Description>Added in March</Section.Description>
                        </Section.Content>
                      </Section.Item>
                    </Section.Row>
                  ))}
                </Section.Body>
              </Section.Group>
            </Section.Root>
          </Panel.Body>
        </Panel.Root>
      </Panel.Step>
    </Panel.Steps>
  );
}

export function Footer() {
  return (
    <Panel.Root>
      <Panel.Body>
        <Panel.Title>Display name</Panel.Title>
        <Input
          aria-label='Display name'
          defaultValue='Preston'
        />
      </Panel.Body>
      <Panel.Footer>
        <Button
          color='neutral'
          variant='outline'
        >
          Cancel
        </Button>
        <Button>Save</Button>
      </Panel.Footer>
    </Panel.Root>
  );
}
