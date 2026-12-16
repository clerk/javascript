import type { ClerkAPIErrorJSON } from '@clerk/shared/types';
import { HttpResponse, type JsonBodyType } from 'msw';

import type { ClientJSON, SessionJSON, UserJSON } from '../wire';

export type WireError = Omit<ClerkAPIErrorJSON, 'meta'> & { meta?: Record<string, unknown> };

type ErrorBody = { errors: WireError[]; meta?: { client: ClientJSON } };

export interface ErrorDetails {
  status: number;
  code: string;
  message?: string;
  longMessage?: string;
  meta?: WireError['meta'];
  headers?: HeadersInit;
}

export function errorResponse(
  body: ErrorBody,
  init: { status: number; headers?: HeadersInit },
): HttpResponse<ErrorBody> {
  return HttpResponse.json(body, init);
}

export function failure({
  status,
  code,
  message = code,
  longMessage = message,
  meta,
  headers,
}: ErrorDetails): HttpResponse<ErrorBody> {
  return errorResponse(
    { errors: [{ code, message, long_message: longMessage, ...(meta ? { meta } : {}) }] },
    { status, headers },
  );
}

export const VERIFICATION_CODE = '424242';

type ClientState = { client: ClientJSON };

export function envelope(response: JsonBodyType, client: ClientJSON | null) {
  return HttpResponse.json({ response, client });
}

export function findSession(state: ClientState, id: unknown): SessionJSON | undefined {
  return state.client.sessions.find(session => session.id === id);
}

export function error(code: string, status = 400) {
  return errorResponse({ errors: [{ code, message: code, long_message: code }] }, { status });
}

export function requestUser(state: ClientState, request: Request): UserJSON | undefined {
  const sessionId = new URL(request.url).searchParams.get('_clerk_session_id') ?? state.client.last_active_session_id;
  return findSession(state, sessionId)?.user;
}

export function updateUser(state: ClientState, user: UserJSON): void {
  state.client = {
    ...state.client,
    sessions: state.client.sessions.map(session => (session.user.id === user.id ? { ...session, user } : session)),
  };
}

export function missing() {
  return errorResponse({ errors: [{ code: 'resource_not_found', message: 'not found' }] }, { status: 404 });
}

const paginationParams = ['limit', 'offset', 'paginated'];

export function rejectUnknownParams(url: URL, allowed: readonly string[]) {
  const unknown = [...url.searchParams.keys()].find(
    key => !key.startsWith('_') && !paginationParams.includes(key) && !allowed.includes(key),
  );
  return unknown
    ? errorResponse(
        {
          errors: [
            {
              code: 'form_param_unknown',
              message: `${unknown} is not a valid parameter for this request.`,
              meta: { param_name: unknown },
            },
          ],
        },
        { status: 422 },
      )
    : undefined;
}
