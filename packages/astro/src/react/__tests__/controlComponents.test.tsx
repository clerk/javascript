import { act, cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { $csrState } from '../../stores/internal';
import { ClerkLoaded, ClerkLoading } from '../controlComponents';

vi.mock('../hooks', () => ({ useAuth: vi.fn() }));

describe('Clerk loading controls', () => {
  afterEach(() => {
    cleanup();
    $csrState.setKey('isLoaded', false);
  });

  it('shows loaded content when Clerk is loaded before hydration', () => {
    $csrState.setKey('isLoaded', true);

    render(
      <>
        <ClerkLoading>Loading auth</ClerkLoading>
        <ClerkLoaded>Auth ready</ClerkLoaded>
      </>,
    );

    expect(screen.queryByText('Loading auth')).toBeNull();
    expect(screen.queryByText('Auth ready')).not.toBeNull();
  });

  it('continues loading after hydration until Clerk is actually loaded', () => {
    render(
      <>
        <ClerkLoading>Loading auth</ClerkLoading>
        <ClerkLoaded>Auth ready</ClerkLoaded>
      </>,
    );

    expect(screen.queryByText('Loading auth')).not.toBeNull();
    expect(screen.queryByText('Auth ready')).toBeNull();

    act(() => $csrState.setKey('isLoaded', true));

    expect(screen.queryByText('Loading auth')).toBeNull();
    expect(screen.queryByText('Auth ready')).not.toBeNull();
  });
});
