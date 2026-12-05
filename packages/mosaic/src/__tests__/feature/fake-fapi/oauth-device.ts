import type { OAuthDeviceVerificationInfoJSON, OAuthDeviceVerificationResultJSON } from '@clerk/shared/types';
import { http, HttpResponse } from 'msw';

import type { FakeFapiState } from '../fake-fapi';
import { envelope, error, missing, requestUser } from './shared';

export interface FakeOAuthDeviceRequest {
  user_code: string;
  info: OAuthDeviceVerificationInfoJSON;
  user_id: string | null;
  organization_id: string | null;
}

export interface FakeOAuthDeviceState {
  requests: FakeOAuthDeviceRequest[];
  rateLimited: boolean;
  lookups: URLSearchParams[];
  decisions: URLSearchParams[];
}

export interface FakeOAuthDeviceSeed {
  requests?: Array<Pick<FakeOAuthDeviceRequest, 'user_code' | 'info'> & Partial<FakeOAuthDeviceRequest>>;
  rateLimited?: boolean;
}

export function createOAuthDeviceState(seed: FakeOAuthDeviceSeed = {}): FakeOAuthDeviceState {
  return {
    requests: (seed.requests ?? []).map(request => ({ user_id: null, organization_id: null, ...request })),
    rateLimited: seed.rateLimited ?? false,
    lookups: [],
    decisions: [],
  };
}

const normalizeUserCode = (userCode: string) => userCode.toUpperCase().replace(/[-\s]/g, '');

const tooManyRequests = () => error('too_many_requests', 429);

const notPending = () =>
  HttpResponse.json(
    { errors: [{ code: 'bad_request', message: 'The user code is no longer pending', long_message: '' }] },
    { status: 400 },
  );

export function oauthDeviceHandlers(state: FakeFapiState, fapiUrl: (path: string) => string) {
  const device = state.oauthDevice;

  const findRequest = (request: Request, body: URLSearchParams) => {
    const user = requestUser(state, request);
    if (!user) {
      return { response: missing() };
    }
    if (device.rateLimited) {
      return { response: tooManyRequests() };
    }
    const userCode = normalizeUserCode(body.get('user_code') ?? '');
    if (userCode === '') {
      return { response: error('bad_request') };
    }
    const found = device.requests.find(candidate => normalizeUserCode(candidate.user_code) === userCode);
    if (!found || (found.user_id !== null && found.user_id !== user.id)) {
      return { response: missing() };
    }
    if (found.info.status === 'pending' && found.info.expires_at < Date.now()) {
      return { response: error('oauth_device_code_expired') };
    }
    return { user, found };
  };

  const decide = (found: FakeOAuthDeviceRequest, patch: Partial<FakeOAuthDeviceRequest>) => {
    const decided = { ...found, ...patch };
    device.requests = device.requests.map(candidate => (candidate === found ? decided : candidate));
    const result: OAuthDeviceVerificationResultJSON = {
      object: 'oauth_device_verification',
      status: decided.info.status === 'approved' ? 'approved' : 'denied',
    };
    return envelope(result, null);
  };

  return [
    http.post(fapiUrl('/v1/me/oauth/device/lookup'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      device.lookups.push(body);
      const lookup = findRequest(request, body);
      return 'response' in lookup ? lookup.response : envelope(lookup.found.info, null);
    }),
    http.post(fapiUrl('/v1/me/oauth/device'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      device.decisions.push(body);
      const approved = body.get('approved');
      if (approved !== 'true' && approved !== 'false') {
        return error('bad_request');
      }
      const lookup = findRequest(request, body);
      if ('response' in lookup) {
        return lookup.response;
      }
      const { user, found } = lookup;
      if (found.info.status !== 'pending') {
        return notPending();
      }
      if (approved === 'false') {
        return decide(found, { user_id: user.id, info: { ...found.info, status: 'denied' } });
      }
      const organizationId = body.get('organization_id');
      if (organizationId && !user.organization_memberships?.some(item => item.organization.id === organizationId)) {
        return error('resource_forbidden', 403);
      }
      return decide(found, {
        user_id: user.id,
        organization_id: organizationId,
        info: { ...found.info, status: 'approved' },
      });
    }),
  ];
}
