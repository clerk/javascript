import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../mosaic-provider';
import { HeadingLevelProvider } from '../heading';
import { Profile } from '../profile';
import { Section } from '../section';
import { Panel } from '.';

function Account() {
  return (
    <Panel.Root data-testid='root'>
      <Panel.Title>Account</Panel.Title>
      <Panel.Sections data-testid='sections'>
        <Section.Root>
          <Section.Group>
            <Section.Header>
              <Section.Content>
                <Section.Title>Email addresses</Section.Title>
              </Section.Content>
            </Section.Header>
          </Section.Group>
        </Section.Root>
      </Panel.Sections>
    </Panel.Root>
  );
}

describe('Panel', () => {
  it('renders every part with its slot', () => {
    render(
      <MosaicProvider>
        <Account />
      </MosaicProvider>,
    );

    expect(screen.getByTestId('root')).toHaveClass('cl-panel');
    expect(screen.getByTestId('sections')).toHaveClass('cl-panel-sections');
    expect(screen.getByRole('heading', { name: 'Account' }).parentElement).toHaveClass('cl-panel-title');
  });

  it('titles the panel at level 2 and its sections one level below', () => {
    render(
      <MosaicProvider>
        <Account />
      </MosaicProvider>,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toHaveClass('cl-heading');
    expect(screen.getByRole('heading', { level: 3, name: 'Email addresses' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('starts from the level of an enclosing HeadingLevelProvider', () => {
    render(
      <MosaicProvider>
        <HeadingLevelProvider level={4}>
          <Account />
        </HeadingLevelProvider>
      </MosaicProvider>,
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Account' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 5, name: 'Email addresses' })).toBeInTheDocument();
  });

  it('labels the profile page from the open panel when hidden panels stay mounted', () => {
    render(
      <MosaicProvider>
        <Profile.Root value='security'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Nav>
            <Profile.NavItem value='account'>Account</Profile.NavItem>
            <Profile.NavItem value='security'>Security</Profile.NavItem>
          </Profile.Nav>
          <Profile.Content>
            <Profile.ContentPanel
              value='account'
              render={props => (
                <div {...props}>
                  <Account />
                </div>
              )}
            />
            <Profile.ContentPanel value='security'>
              <Panel.Root>
                <Panel.Title>Security</Panel.Title>
              </Panel.Root>
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>
      </MosaicProvider>,
    );

    expect(screen.getByTestId('root')).toBeInTheDocument();
    expect(screen.getByTestId('root')).not.toBeVisible();
    expect(screen.getByRole('tabpanel', { name: 'Security' })).toBeInTheDocument();
  });

  it('renders the profile page title in its place inside a profile page', () => {
    render(
      <MosaicProvider>
        <Profile.Root value='account'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Nav>
            <Profile.NavItem value='account'>Account</Profile.NavItem>
          </Profile.Nav>
          <Profile.Content>
            <Profile.ContentPanel value='account'>
              <Account />
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>
      </MosaicProvider>,
    );

    expect(document.querySelector('.cl-panel-title')).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Account' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Account' })).toHaveClass('cl-profile-page-title');
    expect(screen.getByTestId('root')).toContainElement(screen.getByRole('heading', { name: 'Account' }));
  });

  it('hands its ref to the page title inside a profile page', () => {
    const titleRef = React.createRef<HTMLDivElement>();
    render(
      <MosaicProvider>
        <Profile.Root value='account'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Nav>
            <Profile.NavItem value='account'>Account</Profile.NavItem>
          </Profile.Nav>
          <Profile.Content>
            <Profile.ContentPanel value='account'>
              <Panel.Root>
                <Panel.Title ref={titleRef}>Account</Panel.Title>
              </Panel.Root>
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>
      </MosaicProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Account' });
    expect(titleRef.current).toBe(title);
    expect(title).toHaveAttribute('tabindex', '-1');
  });
});

function SecurityPage({ step, onStep }: { step: string; onStep: (step: string) => void }) {
  return (
    <Panel.Steps value={step}>
      <Panel.Step ids={['page']}>
        <Panel.Root>
          <Panel.Body>
            <Panel.Title>Security</Panel.Title>
            <button
              type='button'
              onClick={() => onStep('policy')}
            >
              Manage
            </button>
          </Panel.Body>
        </Panel.Root>
      </Panel.Step>
      <Panel.Step ids={['policy']}>
        <Panel.Root back={{ label: 'Security', onClick: () => onStep('page') }}>
          <Panel.Body>
            <Panel.Title>Policy</Panel.Title>Policy body
          </Panel.Body>
          <Panel.Footer>
            <button type='button'>Save</button>
          </Panel.Footer>
        </Panel.Root>
      </Panel.Step>
    </Panel.Steps>
  );
}

function ProfileWith({ children }: { children: React.ReactNode }) {
  return (
    <Profile.Root value='security'>
      <Profile.Title>User profile</Profile.Title>
      <Profile.Nav>
        <Profile.NavItem value='security'>Security</Profile.NavItem>
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='security'>{children}</Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

describe('Panel body and footer', () => {
  it('renders plain body and footer parts outside a profile', () => {
    render(
      <MosaicProvider>
        <Panel.Root>
          <Panel.Body data-testid='body'>
            <Panel.Title>Account</Panel.Title>Body
          </Panel.Body>
          <Panel.Footer data-testid='footer'>
            <button type='button'>Save</button>
          </Panel.Footer>
        </Panel.Root>
      </MosaicProvider>,
    );

    expect(screen.getByTestId('body')).toHaveClass('cl-panel-body');
    expect(screen.getByTestId('footer')).toHaveClass('cl-panel-footer');
    expect(screen.getByTestId('footer')).toContainElement(screen.getByRole('button', { name: 'Save' }));
  });

  it('puts the title in the scrolling body and the footer after it, inside the page', () => {
    render(
      <MosaicProvider>
        <ProfileWith>
          <Panel.Root>
            <Panel.Body data-testid='body'>
              <Panel.Title>Security</Panel.Title>Body
            </Panel.Body>
            <Panel.Footer data-testid='footer'>
              <button type='button'>Save</button>
            </Panel.Footer>
          </Panel.Root>
        </ProfileWith>
      </MosaicProvider>,
    );

    const body = screen.getByTestId('body');
    const footer = screen.getByTestId('footer');
    expect(body).toHaveClass('cl-panel-body');
    expect(body).toHaveClass('cl-profile-content-viewport');
    expect(footer).toHaveClass('cl-profile-footer');
    expect(body).toContainElement(screen.getByRole('heading', { name: 'Security' }));
    expect(body).not.toContainElement(footer);
    expect(screen.getByRole('tabpanel', { name: 'Security' })).toContainElement(footer);
    expect(body.compareDocumentPosition(footer)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('warns when a panel in a profile page has no body', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <MosaicProvider>
        <ProfileWith>
          <Panel.Root>
            <Panel.Title>Security</Panel.Title>
          </Panel.Root>
        </ProfileWith>
      </MosaicProvider>,
    );
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Panel.Body'));
    warn.mockRestore();
  });
});

describe('Panel back', () => {
  it('puts a back button above a plain title', async () => {
    const onClick = vi.fn();
    render(
      <MosaicProvider>
        <Panel.Root back={{ label: 'Security', onClick }}>
          <Panel.Title>Policy</Panel.Title>
        </Panel.Root>
      </MosaicProvider>,
    );

    const back = screen.getByRole('button', { name: 'Back to Security' });
    const heading = screen.getByRole('heading', { level: 2, name: 'Policy' });
    expect(back).toHaveTextContent('Security');
    expect(back.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(back);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('can disable the back button', () => {
    render(
      <MosaicProvider>
        <Panel.Root back={{ label: 'Security', onClick: () => {}, disabled: true }}>
          <Panel.Title>Policy</Panel.Title>
        </Panel.Root>
      </MosaicProvider>,
    );

    expect(screen.getByRole('button', { name: 'Back to Security' })).toBeDisabled();
  });

  it('names the page by the open step and puts the back button before the page title', async () => {
    function Harness() {
      const [step, setStep] = React.useState('page');
      return (
        <ProfileWith>
          <SecurityPage
            step={step}
            onStep={setStep}
          />
        </ProfileWith>
      );
    }
    render(
      <MosaicProvider>
        <Harness />
      </MosaicProvider>,
    );

    expect(screen.queryByRole('button', { name: /Back to/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Manage' }));

    const heading = screen.getByRole('heading', { level: 3, name: 'Policy' });
    expect(heading).toHaveClass('cl-profile-page-title');
    expect(heading).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Policy' })).toBeInTheDocument();
    const back = screen.getByRole('button', { name: 'Back to Security' });
    expect(back.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await userEvent.click(back);
    expect(screen.getByRole('heading', { level: 3, name: 'Security' })).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Security' })).toBeInTheDocument();
  });
});

describe('Panel steps', () => {
  it.each([
    ['opening the sub-page', 'page', 'policy', 'Policy'],
    ['going back', 'policy', 'page', 'Security'],
  ])('focuses the open step title on %s outside a profile', (_name, from, to, title) => {
    const { rerender } = render(
      <MosaicProvider>
        <SecurityPage
          step={from}
          onStep={() => {}}
        />
      </MosaicProvider>,
    );
    rerender(
      <MosaicProvider>
        <SecurityPage
          step={to}
          onStep={() => {}}
        />
      </MosaicProvider>,
    );

    expect(screen.getByRole('heading', { name: title })).toHaveFocus();
  });

  it('shows only the open step outside a profile', () => {
    render(
      <MosaicProvider>
        <SecurityPage
          step='policy'
          onStep={() => {}}
        />
      </MosaicProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Policy' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Security' })).not.toBeInTheDocument();
  });

  it('keeps the active step footer and leaves the leaving one out of the page', () => {
    render(
      <MosaicProvider>
        <ProfileWith>
          <SecurityPage
            step='policy'
            onStep={() => {}}
          />
        </ProfileWith>
      </MosaicProvider>,
    );

    expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(1);
  });
});
