import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../../../mosaic-provider';
import type { AgentsPanelViewProps } from '../organization-profile-agents-panel.types';
import { OrganizationProfileAgentsPanelView } from '../organization-profile-agents-panel.view';

function makeProps(overrides: Partial<AgentsPanelViewProps> = {}): AgentsPanelViewProps {
  return {
    agents: [
      {
        id: 'agt_123',
        name: 'Support Bot',
        createdAtLabel: 'Dec 9, 2026',
        scopes: ['openid', 'profile', 'notes:read'],
      },
    ],
    pageSize: 10,
    totalCount: 1,
    page: 1,
    searchValue: '',
    onSearchChange: vi.fn(),
    onPageChange: vi.fn(),
    isLoading: false,
    isFetching: false,
    isError: false,
    onRetry: vi.fn(),
    searchInputRef: createRef<HTMLInputElement>(),
    createButtonRef: createRef<HTMLButtonElement>(),
    onCreate: vi.fn(),
    ...overrides,
  };
}

describe('OrganizationProfileAgentsPanelView', () => {
  it('renders listed agents with id, badge, and granted scopes', () => {
    render(
      <MosaicProvider>
        <OrganizationProfileAgentsPanelView {...makeProps()} />
      </MosaicProvider>,
    );

    expect(screen.getByText('Support Bot')).toBeInTheDocument();
    expect(screen.getByText('agt_123')).toBeInTheDocument();
    expect(screen.getByText('notes:read')).toBeInTheDocument();
  });

  it('invokes onCreate when clicking Create agent', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(
      <MosaicProvider>
        <OrganizationProfileAgentsPanelView {...makeProps({ onCreate })} />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Create agent' }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('shows empty state when no agents exist', () => {
    render(
      <MosaicProvider>
        <OrganizationProfileAgentsPanelView {...makeProps({ agents: [], totalCount: 0 })} />
      </MosaicProvider>,
    );

    expect(screen.getByText('No agents created yet.')).toBeInTheDocument();
  });
});
