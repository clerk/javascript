// @vitest-environment node

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MosaicProvider } from '../../mosaic-provider';
import { Profile } from '../profile';
import { Panel } from '.';

describe('Panel SSR', () => {
  it('renders the footer of the open step in the server markup', () => {
    const html = renderToString(
      <MosaicProvider>
        <Profile.Root value='security'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='security'>
              <Panel.Steps value='policy'>
                <Panel.Step ids={['page']}>
                  <Panel.Root>
                    <Panel.Body>
                      <Panel.Title>Security</Panel.Title>Page
                    </Panel.Body>
                  </Panel.Root>
                </Panel.Step>
                <Panel.Step ids={['policy']}>
                  <Panel.Root back={{ label: 'Security', onClick: () => {} }}>
                    <Panel.Body>
                      <Panel.Title>Policy</Panel.Title>Policy body
                    </Panel.Body>
                    <Panel.Footer>
                      <button type='button'>Save</button>
                    </Panel.Footer>
                  </Panel.Root>
                </Panel.Step>
              </Panel.Steps>
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>
      </MosaicProvider>,
    );

    expect(html).toContain('cl-panel-footer');
    expect(html).toContain('>Save</button>');
    expect(html).toContain('aria-label="Back to Security"');
  });
});
