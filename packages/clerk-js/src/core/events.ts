import type { ClerkError } from '@clerk/shared/error';
import { createEventBus } from '@clerk/shared/eventBus';
import type { TokenResource } from '@clerk/shared/types';

import type { BaseResource } from './resources/Base';

export const events = {
  TokenUpdate: 'token:update',
  UserSignOut: 'user:signOut',
  EnvironmentUpdate: 'environment:update',
  SessionTokenResolved: 'session:tokenResolved',
  ResourceUpdate: 'resource:update',
  ResourceError: 'resource:error',
  ResourceFetch: 'resource:fetch',
  ClientChanged: 'client:changed',
} as const;

type TokenUpdatePayload = { token: TokenResource | null };
export type ResourceUpdatePayload = { resource: BaseResource };
export type ResourceErrorPayload = { resource: BaseResource; error: ClerkError | null };
export type ResourceFetchPayload = { resource: BaseResource; status: 'idle' | 'fetching' };

type InternalEvents = {
  [events.TokenUpdate]: TokenUpdatePayload;
  [events.UserSignOut]: null;
  [events.EnvironmentUpdate]: null;
  [events.SessionTokenResolved]: null;
  [events.ResourceUpdate]: ResourceUpdatePayload;
  [events.ResourceError]: ResourceErrorPayload;
  [events.ResourceFetch]: ResourceFetchPayload;
  [events.ClientChanged]: null;
};

export const eventBus = createEventBus<InternalEvents>();
