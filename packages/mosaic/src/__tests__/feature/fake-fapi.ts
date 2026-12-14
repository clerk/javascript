import { OAUTH_PROVIDERS } from '@clerk/shared/oauth';
import type {
  ApiKeyJSON,
  EnterpriseConnectionJSON,
  OAuthConsentInfoJSON,
  OAuthProvider,
  OrganizationCreationDefaultsJSON,
  OrganizationInvitationJSON,
  OrganizationJSON,
  OrganizationMembershipJSON,
  OrganizationSuggestionJSON,
  PublicUserDataJSON,
  RoleJSON,
  UserOrganizationInvitationJSON,
  WaitlistJSON,
} from '@clerk/shared/types';
import { http, HttpResponse } from 'msw';
import { setupWorker } from 'msw/browser';
import { expect, onTestFinished } from 'vitest';

import { deferred } from '../async';
import { enterpriseHandlers, type FakeEnterpriseLinking } from './fake-fapi/enterprise';
import { createMfaState, type FakeMfaState, mfaHandlers } from './fake-fapi/mfa';
import {
  createOAuthDeviceState,
  type FakeOAuthDeviceSeed,
  type FakeOAuthDeviceState,
  oauthDeviceHandlers,
} from './fake-fapi/oauth-device';
import { organizationMemberHandlers } from './fake-fapi/organization-members';
import {
  createSSOBypassState,
  type FakeSSOBypassState,
  organizationSecurityHandlers,
} from './fake-fapi/organization-security';
import { type FakePasskeysSeed, passkeyHandlers } from './fake-fapi/passkeys';
import {
  envelope,
  error,
  type ErrorDetails,
  errorResponse,
  failure,
  findSession,
  missing,
  requestUser,
  updateUser,
  VERIFICATION_CODE,
} from './fake-fapi/shared';
import { createSignInState, type FakeSignInSeed, type FakeSignInState, signInHandlers } from './fake-fapi/sign-in';
import { createSignUpState, type FakeSignUpSeed, type FakeSignUpState, signUpHandlers } from './fake-fapi/sign-up';
import {
  createVerificationState,
  type FakeVerificationSeed,
  type FakeVerificationState,
  verificationHandlers,
} from './fake-fapi/verification';
import {
  fapiApiKey,
  fapiClient,
  fapiEmailAddress,
  type FapiEnvironment,
  fapiEnvironment,
  fapiExternalAccount,
  fapiMembership,
  fapiOrganization,
  fapiPage,
  fapiPhoneNumber,
  fapiToken,
  fapiVerification,
  fapiWeb3Wallet,
} from './fapi';
import { isolateFapiTraffic } from './isolate-fapi';
import type {
  ClientJSON,
  EmailAddressJSON,
  OrganizationMembershipRequestJSON,
  PhoneNumberJSON,
  SessionJSON,
  SessionWithActivitiesJSON,
  UserJSON,
  Web3WalletJSON,
} from './wire';

const FAPI_DOMAIN = '12345.prod.lclclerk.com';
let fapiRun = 0;
let fapiHost = `clerk.run${fapiRun}.${FAPI_DOMAIN}`;
let keyPrefix = 'pk_live';
let servedHost: string | undefined;

export function switchFapiHost() {
  fapiRun += 1;
  fapiHost = `clerk.run${fapiRun}.${FAPI_DOMAIN}`;
  keyPrefix = 'pk_live';
}

export const publishableKey = () => `${keyPrefix}_${btoa(`${fapiHost}$`)}`;

export const fapiUrl = (path: string) => `https://${fapiHost}${path}`;

export interface FakeFapiState {
  environment: FapiEnvironment;
  client: ClientJSON;
  country?: string;
  memberships: Array<OrganizationMembershipJSON & { public_user_data: PublicUserDataJSON }>;
  roles: RoleJSON[];
  hasRoleSetMigration: boolean;
  invitations: UserOrganizationInvitationJSON[];
  organizationInvitations: OrganizationInvitationJSON[];
  organizationMembershipRequests: Array<
    Omit<OrganizationMembershipRequestJSON, 'status'> & { status: 'pending' | 'accepted' | 'rejected' }
  >;
  suggestions: OrganizationSuggestionJSON[];
  apiKeys: ApiKeyJSON[];
  verification: FakeVerificationState;
  passwordUpdates: URLSearchParams[];
  passwords: Record<string, string>;
  waitlistEntries: string[];
  enterpriseConnections: EnterpriseConnectionJSON[];
  enterpriseLinking: FakeEnterpriseLinking;
  ssoBypass: FakeSSOBypassState;
  mfa: FakeMfaState;
  signIn: FakeSignInState;
  signUp: FakeSignUpState;
  activeDevices?: ActiveDeviceRecord[];
  deviceTrackingEnabled: boolean;
  organizationCreationDefaults?: OrganizationCreationDefaultsJSON;
  oauthConsent?: OAuthConsentInfoJSON;
  oauthConsentRequests: URL[];
  oauthDevice: FakeOAuthDeviceState;
}

export interface ActiveDeviceRecord extends SessionWithActivitiesJSON {
  ownerUserId: string;
  replacementSessionId?: string;
  inactivityTimeoutSeconds?: number;
  touchedAt?: number;
  tokenIssuedAt?: number;
}

export type FakeFapiSeed = Partial<
  Omit<
    FakeFapiState,
    'verification' | 'enterpriseLinking' | 'ssoBypass' | 'signIn' | 'signUp' | 'oauthDevice' | 'memberships'
  >
> & {
  memberships?: Record<string, OrganizationMembershipJSON[]>;
  signIn?: FakeSignInSeed;
  signUp?: FakeSignUpSeed;
  verification?: FakeVerificationSeed;
  enterpriseLinking?: Partial<FakeEnterpriseLinking>;
  ssoBypass?: Partial<FakeSSOBypassState>;
  passkeys?: FakePasskeysSeed;
  oauthDevice?: FakeOAuthDeviceSeed;
};

const unhandled: string[] = [];

export const worker = setupWorker(
  http.all(`https://*.${FAPI_DOMAIN}/*`, ({ request }) => {
    if (new URL(request.url).host === fapiHost) {
      unhandled.push(`${request.method} ${request.url}`);
    }
    return HttpResponse.error();
  }),
);

function dropFapiTrafficFromEarlierTests() {
  window.fetch = isolateFapiTraffic(window.fetch.bind(window), {
    domain: FAPI_DOMAIN,
    origin: window.location.href,
    currentHost: () => fapiHost,
  });
}

export function startWorker() {
  worker.events.on('unhandledException', ({ request, error }) => {
    if (new URL(request.url).host === fapiHost) {
      unhandled.push(`${request.method} ${request.url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  dropFapiTrafficFromEarlierTests();
  return worker.start({
    quiet: true,
    onUnhandledRequest: request => {
      if (new URL(request.url).host === fapiHost) {
        unhandled.push(`${request.method} ${request.url}`);
      }
    },
  });
}

export function takeUnhandledRequests(): string[] {
  return unhandled.splice(0);
}

function page<T>(items: T[], url: URL) {
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = Number(url.searchParams.get('limit') ?? items.length);
  return fapiPage(items.slice(offset, offset + limit), items.length);
}

function withStatus<T extends { status: string }>(items: T[], url: URL): T[] {
  const statuses = url.searchParams.getAll('status').flatMap(status => status.split(','));
  return statuses.length ? items.filter(item => statuses.includes(item.status)) : items;
}

function activeUser(state: FakeFapiState, request?: Request): UserJSON | undefined {
  return request ? requestUser(state, request) : activeSession(state)?.user;
}

function leaveOrganization(state: FakeFapiState, organizationId: string, userId: string): void {
  state.memberships = state.memberships.filter(
    m => m.organization.id !== organizationId || m.public_user_data?.user_id !== userId,
  );
}

function deleteOrganization(state: FakeFapiState, organizationId: string): void {
  state.memberships = state.memberships.filter(m => m.organization.id !== organizationId);
}

function updateOrganization(state: FakeFapiState, organization: OrganizationJSON): void {
  state.memberships = state.memberships.map(membership =>
    membership.organization.id === organization.id ? { ...membership, organization } : membership,
  );
}

function findWeb3Wallet(state: FakeFapiState, id: unknown, request?: Request): Web3WalletJSON | undefined {
  return activeUser(state, request)?.web3_wallets.find(wallet => wallet.id === id);
}

function updateWeb3Wallet(state: FakeFapiState, wallet: Web3WalletJSON, request?: Request): void {
  const user = activeUser(state, request);
  if (user) {
    updateUser(state, {
      ...user,
      web3_wallets: user.web3_wallets.map(current => (current.id === wallet.id ? wallet : current)),
    });
  }
}

function requestingSession(state: FakeFapiState, request: Request): SessionJSON | undefined {
  const sessionId = new URL(request.url).searchParams.get('_clerk_session_id') ?? state.client.last_active_session_id;
  return findSession(state, sessionId);
}

function canRevokeDevice(record: ActiveDeviceRecord): boolean {
  const now = Date.now();
  const lastActivity = Math.max(record.touchedAt ?? record.last_active_at, record.tokenIssuedAt ?? 0);
  return (
    record.status === 'active' &&
    !record.replacementSessionId &&
    record.expire_at > now &&
    record.abandon_at > now &&
    (!record.inactivityTimeoutSeconds || now - lastActivity <= record.inactivityTimeoutSeconds * 1000)
  );
}

function deviceSessionPayload(record: ActiveDeviceRecord) {
  const {
    ownerUserId: _ownerUserId,
    replacementSessionId: _replacementSessionId,
    inactivityTimeoutSeconds: _inactivityTimeoutSeconds,
    touchedAt: _touchedAt,
    tokenIssuedAt: _tokenIssuedAt,
    latest_activity: _latestActivity,
    ...session
  } = record;
  return session;
}

function rejected(code: string, message: string) {
  return errorResponse({ errors: [{ code, message, long_message: message }] }, { status: 400 });
}

export { VERIFICATION_CODE } from './fake-fapi/shared';
export const PROFILE_IMAGE_URL = 'https://img.clerk.com/uploaded.png';

const USER_FIELDS = [
  'first_name',
  'last_name',
  'username',
  'primary_email_address_id',
  'primary_phone_number_id',
  'primary_web3_wallet_id',
] as const satisfies readonly (keyof UserJSON)[];

function patchUser(user: UserJSON, body: URLSearchParams): UserJSON {
  const patch: Partial<Pick<UserJSON, (typeof USER_FIELDS)[number]>> = {};
  for (const field of USER_FIELDS) {
    if (body.has(field)) {
      patch[field] = body.get(field) || null;
    }
  }
  return { ...user, ...patch };
}

function activeSession(state: FakeFapiState): SessionJSON | undefined {
  return state.client.sessions.find(session => session.id === state.client.last_active_session_id);
}

function updateRequestUser(
  state: FakeFapiState,
  request: Request | undefined,
  next: (user: UserJSON) => UserJSON,
): UserJSON | undefined {
  const current = activeUser(state, request);
  if (!current) {
    return undefined;
  }
  const user = next(current);
  updateUser(state, user);
  return user;
}

function findPhone(state: FakeFapiState, id: unknown, request?: Request): PhoneNumberJSON | undefined {
  return activeUser(state, request)?.phone_numbers.find(phone => phone.id === id);
}

function replacePhone(state: FakeFapiState, phone: PhoneNumberJSON, request?: Request) {
  updateRequestUser(state, request, user => ({
    ...user,
    phone_numbers: user.phone_numbers.map(p => (p.id === phone.id ? phone : p)),
  }));
}

function findEmail(state: FakeFapiState, id: unknown, request?: Request): EmailAddressJSON | undefined {
  return activeUser(state, request)?.email_addresses.find(email => email.id === id);
}

function replaceEmail(state: FakeFapiState, email: EmailAddressJSON, request?: Request) {
  updateRequestUser(state, request, user => ({
    ...user,
    email_addresses: user.email_addresses.map(e => (e.id === email.id ? email : e)),
  }));
}

export function verifyEmailOutOfBand(state: FakeFapiState, id: string): void {
  const email = findEmail(state, id);
  if (!email) {
    throw new Error(`No email address ${id} to verify`);
  }
  replaceEmail(state, {
    ...email,
    verification: { ...(email.verification ?? fapiVerification('email_code')), status: 'verified' },
  });
}

export function reseedFapi(seed: FakeFapiSeed = {}): FakeFapiState {
  if (servedHost !== fapiHost) {
    throw new Error('Call serveFapi before reseedFapi.');
  }
  worker.resetHandlers();
  servedHost = undefined;
  return serveFapi(seed);
}

export function serveFapi(seed: FakeFapiSeed = {}): FakeFapiState {
  if (servedHost === fapiHost) {
    throw new Error('serveFapi was already called for this test. Use reseedFapi for an intentional replacement.');
  }
  servedHost = fapiHost;
  const {
    verification,
    enterpriseLinking,
    passkeys,
    ssoBypass,
    signIn,
    signUp,
    oauthDevice,
    memberships: seededMemberships,
    client: seededClient,
    passwords: seededPasswords,
    ...rest
  } = seed;
  let client = seededClient ?? fapiClient();
  let projectionsReady = false;
  let liveMemberships: FakeFapiState['memberships'] = [];
  const state: FakeFapiState = {
    environment: fapiEnvironment(),
    get client() {
      return client;
    },
    set client(value: ClientJSON) {
      if (projectionsReady) {
        for (const session of value.sessions) {
          expect(
            session.user.organization_memberships,
            `Memberships for ${session.user.id} are derived. Edit fapi.memberships before assigning fapi.client.`,
          ).toEqual(state.memberships.filter(item => item.public_user_data.user_id === session.user.id));
        }
      }
      client = {
        ...value,
        sessions: value.sessions.map(session => ({
          ...session,
          user: {
            ...session.user,
            get organization_memberships() {
              return state.memberships.filter(item => item.public_user_data?.user_id === session.user.id);
            },
          },
        })),
      };
    },
    get memberships() {
      for (const membership of liveMemberships) {
        const user = client.sessions.find(session => session.user.id === membership.public_user_data.user_id)?.user;
        if (user) {
          membership.public_user_data = {
            ...membership.public_user_data,
            first_name: user.first_name ?? null,
            last_name: user.last_name ?? null,
            identifier:
              user.email_addresses.find(email => email.id === user.primary_email_address_id)?.email_address ??
              user.username ??
              '',
            image_url: user.image_url,
            has_image: user.has_image,
          };
        }
      }
      return liveMemberships;
    },
    set memberships(value) {
      liveMemberships = value;
    },
    roles: [],
    hasRoleSetMigration: false,
    invitations: [],
    organizationInvitations: [],
    organizationMembershipRequests: [],
    suggestions: [],
    apiKeys: [],
    passwordUpdates: [],
    passwords: { ...seededPasswords },
    waitlistEntries: [],
    enterpriseConnections: [],
    deviceTrackingEnabled: true,
    oauthConsentRequests: [],
    mfa: createMfaState(),
    ...rest,
    verification: createVerificationState(verification),
    ssoBypass: createSSOBypassState(ssoBypass),
    signIn: createSignInState(signIn),
    signUp: createSignUpState(signUp),
    oauthDevice: createOAuthDeviceState(oauthDevice),
    enterpriseLinking: {
      enabled: false,
      preparations: {},
      verifiedLinks: [],
      pendingExternalAccounts: [],
      ...enterpriseLinking,
    },
  };
  const users = new Map(client.sessions.map(session => [session.user.id, session.user]));
  const memberships = Object.fromEntries([...users].map(([id, user]) => [id, user.organization_memberships]));
  state.memberships = Object.entries({ ...memberships, ...seededMemberships }).flatMap(([userId, items]) =>
    items.map(membership => ({
      ...membership,
      id:
        membership.id === `orgmem_${membership.organization.id}`
          ? `orgmem_${membership.organization.id}_${userId}`
          : membership.id,
      public_user_data: {
        first_name: users.get(userId)?.first_name ?? '',
        last_name: users.get(userId)?.last_name ?? '',
        identifier: users.get(userId)?.email_addresses[0]?.email_address ?? '',
        image_url: users.get(userId)?.image_url ?? '',
        has_image: users.get(userId)?.has_image ?? false,
        ...membership.public_user_data,
        user_id: userId,
      },
    })),
  );
  state.client = client;
  projectionsReady = true;
  let identifications = 0;
  let organizationsCreated = 0;
  keyPrefix = state.environment.display_config.instance_environment_type === 'development' ? 'pk_test' : 'pk_live';

  worker.use(
    ...organizationMemberHandlers(state, fapiUrl),
    ...verificationHandlers(state, fapiUrl),
    ...enterpriseHandlers(state, fapiUrl),
    ...organizationSecurityHandlers(state, fapiUrl),
    ...passkeyHandlers(state, fapiUrl, passkeys),
    ...mfaHandlers(state, fapiUrl),
    ...signInHandlers(state, fapiUrl),
    ...signUpHandlers(state, fapiUrl),
    ...oauthDeviceHandlers(state, fapiUrl),
    http.get(fapiUrl('/v1/environment'), () =>
      HttpResponse.json(state.environment, state.country ? { headers: { 'x-country': state.country } } : undefined),
    ),
    http.get(fapiUrl('/v1/client'), () => envelope(state.client, null)),
    http.get(fapiUrl('/v1/me'), ({ request }) => {
      const user = requestUser(state, request);
      return user ? envelope(user, state.client) : missing();
    }),
    http.post(fapiUrl('/v1/me/external_accounts'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const user = activeUser(state, request);
      if (!user) {
        return missing();
      }
      const strategy = body.get('strategy');
      if (!strategy) {
        return missing();
      }
      const provider: OAuthProvider | undefined = OAUTH_PROVIDERS.find(item => item.strategy === strategy)?.provider;
      if (!provider) {
        return missing();
      }
      const account = fapiExternalAccount({
        id: `idn_${crypto.randomUUID()}`,
        approved_scopes: '',
        provider,
        verification: fapiVerification(strategy, {
          status: 'unverified',
          external_verification_redirect_url: 'https://accounts.example/authorize',
        }),
      });
      updateRequestUser(state, request, current => ({
        ...current,
        external_accounts: [
          ...current.external_accounts.filter(
            item => item.provider !== provider || item.verification?.status === 'verified',
          ),
          account,
        ],
      }));
      return envelope(account, state.client);
    }),
    http.post(fapiUrl('/v1/me/external_accounts/:id/reauthorize'), ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'PATCH') {
        return undefined;
      }
      const user = activeUser(state, request);
      const account = user?.external_accounts.find(item => item.id === params.id);
      if (!user || !account) {
        return missing();
      }
      const pending = {
        ...account,
        verification: fapiVerification(`oauth_${account.provider}`, {
          status: 'unverified',
          external_verification_redirect_url: 'https://accounts.example/consent',
        }),
      };
      updateRequestUser(state, request, current => ({
        ...current,
        external_accounts: current.external_accounts.map(item => (item.id === pending.id ? pending : item)),
      }));
      return envelope(pending, state.client);
    }),
    http.post(fapiUrl('/v1/me/external_accounts/:id'), ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      const user = activeUser(state, request);
      const account = user?.external_accounts.find(item => item.id === params.id);
      if (!user || !account) {
        return missing();
      }
      updateRequestUser(state, request, current => ({
        ...current,
        external_accounts: current.external_accounts.filter(item => item.id !== account.id),
      }));
      return envelope({ ...account, object: 'external_account' }, state.client);
    }),
    http.post(fapiUrl('/v1/me/web3_wallets'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const user = activeUser(state, request);
      if (!user) {
        return missing();
      }
      const address = body.get('web3_wallet');
      if (!address) {
        return missing();
      }
      const wallet = fapiWeb3Wallet({
        id: `wallet_${user.web3_wallets.length + 1}`,
        web3_wallet: address,
        verification: fapiVerification('', { expire_at: 0 }),
      });
      updateUser(state, { ...user, web3_wallets: [...user.web3_wallets, wallet] });
      return envelope(wallet, state.client);
    }),
    http.post(fapiUrl('/v1/me/web3_wallets/:id/prepare_verification'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      const wallet = findWeb3Wallet(state, params.id, request);
      if (!wallet) {
        return missing();
      }
      const prepared = fapiWeb3Wallet({
        ...wallet,
        verification: fapiVerification(body.get('strategy') ?? '', {
          message: 'Sign this wallet challenge',
          expire_at: 0,
        }),
      });
      updateWeb3Wallet(state, prepared, request);
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/me/web3_wallets/:id/attempt_verification'), ({ params, request }) => {
      const wallet = findWeb3Wallet(state, params.id, request);
      if (!wallet) {
        return missing();
      }
      const verified = fapiWeb3Wallet({
        ...wallet,
        verification: fapiVerification(wallet.verification?.strategy ?? '', {
          ...wallet.verification,
          status: 'verified',
          verified_at_client: '',
          attempts: 1,
        }),
      });
      updateWeb3Wallet(state, verified, request);
      const user = activeUser(state, request);
      if (user && !user.primary_web3_wallet_id) {
        updateUser(state, { ...user, primary_web3_wallet_id: verified.id });
      }
      return envelope(verified, state.client);
    }),
    http.post(fapiUrl('/v1/me/web3_wallets/:id'), ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      const user = activeUser(state, request);
      const wallet = findWeb3Wallet(state, params.id, request);
      if (!user || !wallet) {
        return missing();
      }
      const remainingWallets = user.web3_wallets.filter(current => current.id !== wallet.id);
      updateUser(state, {
        ...user,
        web3_wallets: remainingWallets,
        primary_web3_wallet_id:
          user.primary_web3_wallet_id === wallet.id
            ? (remainingWallets.find(current => current.verification?.status === 'verified')?.id ?? null)
            : user.primary_web3_wallet_id,
      });
      return envelope({ object: 'web3_wallet', id: wallet.id, deleted: true }, state.client);
    }),
    http.post(fapiUrl('/v1/client/sessions/:id/tokens'), ({ params }) => {
      const session = findSession(state, params.id);
      return session
        ? HttpResponse.json(
            fapiToken({ sid: session.id, sub: session.user.id, org_id: session.last_active_organization_id }),
          )
        : missing();
    }),
    http.post(fapiUrl('/v1/client/sessions/:id/touch'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      const session = findSession(state, params.id);
      if (!session) {
        return missing();
      }
      const organizationId = body.get('active_organization_id') || null;
      const choosesOrganization = organizationId !== null && session.tasks?.[0]?.key === 'choose-organization';
      const remainingTasks = choosesOrganization ? (session.tasks?.slice(1) ?? []) : session.tasks;
      const touched = {
        ...session,
        ...(choosesOrganization && {
          tasks: remainingTasks?.length ? remainingTasks : null,
          status: remainingTasks?.length ? session.status : ('active' as const),
        }),
        last_active_organization_id: organizationId,
        last_active_token: fapiToken({ sid: session.id, sub: session.user.id, org_id: organizationId }),
      };
      state.client = {
        ...state.client,
        last_active_session_id: touched.id,
        sessions: state.client.sessions.map(s => (s.id === touched.id ? touched : s)),
      };
      return envelope(touched, state.client);
    }),
    http.post(fapiUrl('/v1/client/sessions/:id/remove'), ({ params }) => {
      const session = findSession(state, params.id);
      if (!session) {
        return missing();
      }
      const sessions = state.client.sessions.filter(s => s.id !== session.id);
      state.client = { ...state.client, sessions, last_active_session_id: sessions[0]?.id ?? null };
      return envelope({ ...session, status: 'removed' }, state.client);
    }),
    http.get(fapiUrl('/v1/me/sessions/active'), ({ request }) => {
      if (!state.activeDevices) {
        return undefined;
      }
      const requester = requestingSession(state, request);
      if (!requester) {
        return missing();
      }
      if (!state.deviceTrackingEnabled) {
        const { user: _user, ...session } = requester;
        return HttpResponse.json([{ ...session, user: null }]);
      }
      const records = state.activeDevices.filter(
        item => item.ownerUserId === requester.user.id && canRevokeDevice(item) && (!item.actor || requester.actor),
      );
      return HttpResponse.json(
        records.map(item => ({
          ...deviceSessionPayload(item),
          status: item.tasks?.length ? 'pending' : item.status,
          latest_activity: item.latest_activity,
        })),
      );
    }),
    http.post(fapiUrl('/v1/me/sessions/:id/revoke'), ({ params, request }) => {
      if (!state.activeDevices) {
        return undefined;
      }
      const requester = requestingSession(state, request);
      if (!requester) {
        return missing();
      }
      const target = state.activeDevices.find(item => item.id === params.id);
      if (target?.id === requester.id) {
        const code = 'invalid_action_for_session';
        return errorResponse({ errors: [{ code, message: code }] }, { status: 400 });
      }
      if (!target || target.ownerUserId !== requester.user.id) {
        const code = 'action_for_session_not_authorized';
        return errorResponse({ errors: [{ code, message: code }] }, { status: 401 });
      }
      if (!canRevokeDevice(target)) {
        const code = 'invalid_action_for_session';
        return errorResponse({ errors: [{ code, message: code }] }, { status: 400 });
      }
      target.status = 'revoked';
      return envelope({ ...deviceSessionPayload(target), user: requester.user, status: 'revoked' }, state.client);
    }),
    http.post(fapiUrl('/v1/waitlist'), async ({ request }) => {
      const emailAddress = new URLSearchParams(await request.text()).get('email_address') ?? '';
      if (!/^[^\s@]+@[^\s@]+$/.test(emailAddress)) {
        return errorResponse(
          {
            errors: [
              {
                code: 'form_param_format_invalid',
                message: 'is invalid',
                long_message: 'email_address must be a valid email address.',
                meta: { param_name: 'email_address' },
              },
            ],
          },
          { status: 422 },
        );
      }
      state.waitlistEntries.push(emailAddress);
      const now = Date.now();
      const entry: WaitlistJSON = {
        object: 'waitlist',
        id: `wle_${state.waitlistEntries.length}`,
        created_at: now,
        updated_at: now,
      };
      return envelope(entry, null);
    }),
    http.post(fapiUrl('/v1/me/change_password'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const session = requestingSession(state, request);
      if (!session) {
        return missing();
      }
      if (!body.get('new_password')) {
        const code = body.has('new_password') ? 'form_param_nil' : 'form_param_missing';
        return errorResponse(
          { errors: [{ code, message: code, meta: { param_name: 'new_password' } }] },
          { status: 422 },
        );
      }
      const currentPassword = body.get('current_password');
      if (currentPassword === '') {
        return failure({ status: 422, code: 'form_param_nil', meta: { param_name: 'current_password' } });
      }
      const needsCurrentPassword =
        session.user.password_enabled && !session.tasks?.some(task => task.key === 'reset-password');
      if (!needsCurrentPassword && currentPassword !== null) {
        return failure({ status: 422, code: 'form_param_unknown', meta: { param_name: 'current_password' } });
      }
      if (needsCurrentPassword && (currentPassword !== null || !state.environment.auth_config.reverification)) {
        if (currentPassword === null) {
          return failure({
            status: 422,
            code: 'form_param_missing',
            meta: { param_name: 'current_password' },
          });
        }
        const expected = state.passwords[session.user.id];
        if (expected === undefined) {
          throw new Error(`Seed passwords.${session.user.id} to verify current_password.`);
        }
        if (currentPassword !== expected) {
          return failure({
            status: 422,
            code: 'form_password_validation_failed',
            meta: { param_name: 'current_password' },
          });
        }
      }
      state.passwords[session.user.id] = body.get('new_password') ?? '';
      state.passwordUpdates.push(body);
      const updatedUser = { ...session.user, password_enabled: true };
      const tasks = session.tasks?.filter(task => task.key !== 'reset-password') ?? [];
      const updatedSession = {
        ...session,
        user: updatedUser,
        tasks: tasks.length ? tasks : null,
        status: tasks.length ? session.status : ('active' as const),
      };
      const sessions = state.client.sessions
        .filter(
          item =>
            body.get('sign_out_of_other_sessions') !== 'true' ||
            item.user.id !== session.user.id ||
            item.id === session.id,
        )
        .map(item =>
          item.id === session.id
            ? updatedSession
            : item.user.id === session.user.id
              ? { ...item, user: updatedUser }
              : item,
        );
      state.client = {
        ...state.client,
        sessions,
        last_active_session_id: sessions.some(item => item.id === state.client.last_active_session_id)
          ? state.client.last_active_session_id
          : session.id,
      };
      return envelope(updatedUser, state.client);
    }),
    http.post(fapiUrl('/v1/client/sessions'), ({ request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      state.client = { ...state.client, sessions: [], last_active_session_id: null };
      return envelope(state.client, state.client);
    }),
    http.post(fapiUrl('/v1/me'), async ({ request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'PATCH') {
        return undefined;
      }
      const body = new URLSearchParams(await request.text());
      const currentUser = requestUser(state, request);
      const user = currentUser ? patchUser(currentUser, body) : undefined;
      if (user) {
        updateUser(state, user);
      }
      return user ? envelope(user, state.client) : missing();
    }),
    http.post(fapiUrl('/v1/me'), ({ request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      const user = activeUser(state, request);
      if (!user) {
        return missing();
      }
      const sessions = state.client.sessions.filter(session => session.user.id !== user.id);
      state.client = { ...state.client, sessions, last_active_session_id: sessions[0]?.id ?? null };
      return envelope({ object: 'user', id: user.id, deleted: true }, state.client);
    }),
    http.post(fapiUrl('/v1/me/profile_image'), async ({ request }) => {
      if (new URL(request.url).searchParams.get('_method') === 'DELETE') {
        const user = updateRequestUser(state, request, user => ({ ...user, image_url: '', has_image: false }));
        return user ? envelope({ id: 'img_1', name: null, public_url: null }, state.client) : missing();
      }
      const file = (await request.formData()).get('file');
      if (!(file instanceof File)) {
        return rejected('form_param_missing', 'file is required');
      }
      const user = updateRequestUser(state, request, user => ({
        ...user,
        image_url: PROFILE_IMAGE_URL,
        has_image: true,
      }));
      return user ? envelope({ id: 'img_1', name: file.name, public_url: PROFILE_IMAGE_URL }, state.client) : missing();
    }),
    http.post(fapiUrl('/v1/me/email_addresses'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const email = fapiEmailAddress({
        id: `idn_${++identifications}`,
        email_address: body.get('email_address') ?? '',
      });
      const user = updateRequestUser(state, request, user => ({
        ...user,
        email_addresses: [...user.email_addresses, email],
      }));
      return user ? envelope(email, state.client) : missing();
    }),
    http.get(fapiUrl('/v1/me/email_addresses/:id'), ({ params, request }) => {
      const email = findEmail(state, params.id, request);
      return email ? envelope(email, state.client) : missing();
    }),
    http.post(fapiUrl('/v1/me/email_addresses/:id/prepare_verification'), async ({ params, request }) => {
      const strategy = new URLSearchParams(await request.text()).get('strategy');
      const email = findEmail(state, params.id, request);
      if (!email) {
        return missing();
      }
      if (strategy !== 'email_code' && strategy !== 'email_link' && strategy !== 'enterprise_sso') {
        return rejected('strategy_invalid', `Unsupported strategy ${strategy}`);
      }
      const domain = email.email_address.split('@')[1] ?? 'acme.co';
      const prepared: EmailAddressJSON = {
        ...email,
        verification: fapiVerification(strategy, {
          external_verification_redirect_url: strategy === 'enterprise_sso' ? `https://idp.${domain}/sso` : undefined,
        }),
      };
      replaceEmail(state, prepared, request);
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/me/email_addresses/:id/attempt_verification'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      const email = findEmail(state, params.id, request);
      if (!email) {
        return missing();
      }
      if (body.get('code') !== VERIFICATION_CODE) {
        return rejected('form_code_incorrect', 'Incorrect code');
      }
      const verified: EmailAddressJSON = {
        ...email,
        verification: fapiVerification('email_code', { status: 'verified' }),
      };
      replaceEmail(state, verified, request);
      return envelope(verified, state.client);
    }),
    http.post(fapiUrl('/v1/me/email_addresses/:id'), ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      const email = findEmail(state, params.id, request);
      if (!email) {
        return missing();
      }
      updateRequestUser(state, request, user => ({
        ...user,
        email_addresses: user.email_addresses.filter(e => e.id !== email.id),
        primary_email_address_id: user.primary_email_address_id === email.id ? null : user.primary_email_address_id,
      }));
      return envelope({ object: 'email_address', id: email.id, deleted: true }, state.client);
    }),
    http.post(fapiUrl('/v1/me/phone_numbers'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const phone = fapiPhoneNumber({ id: `idn_${++identifications}`, phone_number: body.get('phone_number') ?? '' });
      const user = updateRequestUser(state, request, user => ({
        ...user,
        phone_numbers: [...user.phone_numbers, phone],
      }));
      return user ? envelope(phone, state.client) : missing();
    }),
    http.post(fapiUrl('/v1/me/phone_numbers/:id/prepare_verification'), ({ params, request }) => {
      const phone = findPhone(state, params.id, request);
      if (!phone) {
        return missing();
      }
      const prepared = { ...phone, verification: fapiVerification('phone_code') };
      replacePhone(state, prepared, request);
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/me/phone_numbers/:id/attempt_verification'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      const phone = findPhone(state, params.id, request);
      if (!phone) {
        return missing();
      }
      if (body.get('code') !== VERIFICATION_CODE) {
        return rejected('form_code_incorrect', 'Incorrect code');
      }
      const verified = { ...phone, verification: fapiVerification('phone_code', { status: 'verified' }) };
      replacePhone(state, verified, request);
      return envelope(verified, state.client);
    }),
    http.post(fapiUrl('/v1/me/phone_numbers/:id'), ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      const phone = findPhone(state, params.id, request);
      if (!phone) {
        return missing();
      }
      updateRequestUser(state, request, user => ({
        ...user,
        phone_numbers: user.phone_numbers.filter(p => p.id !== phone.id),
        primary_phone_number_id: user.primary_phone_number_id === phone.id ? null : user.primary_phone_number_id,
      }));
      return envelope({ object: 'phone_number', id: phone.id, deleted: true }, state.client);
    }),
    http.get(fapiUrl('/v1/me/organization_memberships'), ({ request }) =>
      envelope(page(requestUser(state, request)?.organization_memberships ?? [], new URL(request.url)), null),
    ),
    http.get(fapiUrl('/v1/me/organization_invitations'), ({ request }) => {
      const url = new URL(request.url);
      return envelope(page(withStatus(state.invitations, url), url), null);
    }),
    http.get(fapiUrl('/v1/me/organization_suggestions'), ({ request }) => {
      const url = new URL(request.url);
      return envelope(page(withStatus(state.suggestions, url), url), null);
    }),
    http.post(fapiUrl('/v1/me/organization_memberships/:organizationId'), ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'DELETE') {
        return undefined;
      }
      const user = requestUser(state, request);
      const membership = user?.organization_memberships.find(m => m.organization.id === params.organizationId);
      if (!user || !membership) {
        return missing();
      }
      leaveOrganization(state, membership.organization.id, user.id);
      return envelope({ object: 'organization_membership', id: membership.id, deleted: true }, state.client);
    }),
    http.post(fapiUrl('/v1/organizations'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      const name = body.get('name') ?? '';
      const slug = body.get('slug');
      if (!name) {
        return errorResponse(
          {
            errors: [
              {
                code: 'form_param_missing',
                message: 'name must be included.',
                long_message: 'Enter name.',
                meta: { param_name: 'name' },
              },
            ],
          },
          { status: 422 },
        );
      }
      if (slug && state.memberships.some(m => m.organization.slug === slug)) {
        return errorResponse(
          {
            errors: [
              {
                code: 'form_identifier_exists',
                message: 'is taken',
                long_message: 'This slug is taken. Please try another.',
                meta: { param_name: 'slug' },
              },
            ],
          },
          { status: 422 },
        );
      }
      const user = requestUser(state, request);
      if (!user) {
        return missing();
      }
      const organizationId = `org_created_${++organizationsCreated}`;
      const organization = fapiOrganization({
        id: organizationId,
        name,
        slug: slug ?? '',
        max_allowed_memberships: state.environment.organization_settings.max_allowed_memberships,
      });
      const membership = fapiMembership(organization, {
        public_user_data: {
          user_id: user.id,
          first_name: user.first_name ?? null,
          last_name: user.last_name ?? null,
          identifier: user.email_addresses[0]?.email_address ?? '',
          image_url: user.image_url,
          has_image: user.has_image,
        },
        role: 'org:admin',
        role_name: 'Admin',
        permissions: ['org:sys_memberships:manage', 'org:sys_memberships:read', 'org:sys_profile:manage'],
      });
      state.memberships = [...state.memberships, membership];
      return envelope(organization, state.client);
    }),
    http.get(fapiUrl('/v1/me/organization_creation_defaults'), () =>
      state.organizationCreationDefaults ? envelope(state.organizationCreationDefaults, state.client) : missing(),
    ),
    http.get(fapiUrl('/v1/organizations/:organizationId'), ({ params }) => {
      const membership = state.memberships.find(m => m.organization.id === params.organizationId);
      return membership ? envelope(membership.organization, null) : missing();
    }),
    http.post(fapiUrl('/v1/organizations/:organizationId'), async ({ params, request }) => {
      const method = new URL(request.url).searchParams.get('_method');
      if (method === 'PATCH') {
        const body = new URLSearchParams(await request.text());
        const membership = state.memberships.find(m => m.organization.id === params.organizationId);
        if (!membership) {
          return missing();
        }
        const organization = {
          ...membership.organization,
          ...(body.has('name') ? { name: body.get('name') ?? '' } : {}),
          ...(body.has('slug') ? { slug: body.get('slug') ?? '' } : {}),
        };
        updateOrganization(state, organization);
        return envelope(organization, state.client);
      }
      if (method !== 'DELETE') {
        return undefined;
      }
      const membership = state.memberships.find(m => m.organization.id === params.organizationId);
      if (!membership) {
        return missing();
      }
      deleteOrganization(state, membership.organization.id);
      return envelope({ object: 'organization', id: membership.organization.id, deleted: true }, state.client);
    }),
    http.post(fapiUrl('/v1/organizations/:organizationId/logo'), ({ params, request }) => {
      const method = new URL(request.url).searchParams.get('_method');
      if (method !== 'PUT' && method !== 'DELETE') {
        return undefined;
      }
      const membership = state.memberships.find(m => m.organization.id === params.organizationId);
      if (!membership) {
        return missing();
      }
      const organization = {
        ...membership.organization,
        has_image: method === 'PUT',
        image_url: method === 'PUT' ? `https://example.com/${membership.organization.id}/logo.png` : '',
      };
      updateOrganization(state, organization);
      return envelope(
        method === 'DELETE' ? { object: 'image', id: `img_${organization.id}`, deleted: true } : organization,
        state.client,
      );
    }),
    http.post(fapiUrl('/v1/me/organization_invitations/:id/accept'), ({ params, request }) => {
      const user = requestUser(state, request);
      const invitation = state.invitations.find(i => i.id === params.id);
      if (!invitation || !user) {
        return missing();
      }
      const accepted = { ...invitation, status: 'accepted' as const };
      state.invitations = state.invitations.map(i => (i.id === accepted.id ? accepted : i));
      state.memberships = [
        ...state.memberships,
        fapiMembership(
          fapiOrganization({
            ...invitation.public_organization_data,
            slug: invitation.public_organization_data.slug ?? '',
          }),
          {
            public_user_data: {
              user_id: user.id,
              first_name: user.first_name ?? null,
              last_name: user.last_name ?? null,
              identifier: user.email_addresses[0]?.email_address ?? '',
              image_url: user.image_url,
              has_image: user.has_image,
            },
            role: invitation.role,
            role_name: state.roles.find(role => role.key === invitation.role)?.name ?? invitation.role,
          },
        ),
      ];
      return envelope(accepted, state.client);
    }),
    http.post(fapiUrl('/v1/me/organization_suggestions/:id/accept'), ({ params }) => {
      const suggestion = state.suggestions.find(s => s.id === params.id);
      if (!suggestion) {
        return missing();
      }
      const accepted = { ...suggestion, status: 'accepted' as const };
      state.suggestions = state.suggestions.map(s => (s.id === accepted.id ? accepted : s));
      return envelope(accepted, state.client);
    }),
    http.get(fapiUrl('/api_keys'), ({ request }) => {
      const url = new URL(request.url);
      const subject = url.searchParams.get('subject');
      const query = (url.searchParams.get('query') ?? '').toLowerCase();
      const keys = state.apiKeys.filter(
        key => !key.revoked && key.subject === subject && key.name.toLowerCase().includes(query),
      );
      return HttpResponse.json(page(keys, url));
    }),
    http.post<never, { name: string; subject: string; description?: string; seconds_until_expiration?: number }>(
      fapiUrl('/api_keys'),
      async ({ request }) => {
        const body: { name: string; subject: string; description?: string; seconds_until_expiration?: number } =
          await request.json();
        if (state.apiKeys.some(key => !key.revoked && key.subject === body.subject && key.name === body.name)) {
          return error('token_creation_conflict', 409);
        }
        const now = Date.now();
        const created = fapiApiKey({
          id: `ak_${state.apiKeys.length + 1}`,
          name: body.name,
          subject: body.subject,
          description: body.description ?? null,
          expiration: body.seconds_until_expiration ? now + body.seconds_until_expiration * 1000 : null,
          created_at: now,
          updated_at: now,
        });
        state.apiKeys = [created, ...state.apiKeys];
        return HttpResponse.json({ ...created, secret: `ak_secret_${created.id}` });
      },
    ),
    http.post(fapiUrl('/api_keys/:id/revoke'), ({ params }) => {
      const key = state.apiKeys.find(k => k.id === params.id);
      if (!key) {
        return missing();
      }
      const revoked = { ...key, revoked: true };
      state.apiKeys = state.apiKeys.map(k => (k.id === revoked.id ? revoked : k));
      return HttpResponse.json(revoked);
    }),
    http.get(fapiUrl('/v1/me/oauth/consent/:clientId'), ({ request, params }) => {
      state.oauthConsentRequests.push(new URL(request.url));
      const consent = state.oauthConsent;
      return consent?.client_id === params.clientId ? envelope(consent, null) : missing();
    }),
  );

  return state;
}

export interface HeldRequests {
  received: Promise<Request>;
  responded: Promise<Response>;
  requests: Request[];
  release: () => void;
  fail: (details?: ErrorDetails) => void;
}

interface Hold {
  name: string;
  release: () => void;
}

const unsettledHolds = new Set<Hold>();

export function takeUnsettledHolds(): string[] {
  const holds = [...unsettledHolds];
  unsettledHolds.clear();
  for (const hold of holds) {
    hold.release();
  }
  return holds.map(hold => hold.name);
}

/** Answers the next POST to `path` with a reverification demand, then lets later requests through. */
export function demandReverificationOnce(path: string): void {
  let demanded = false;
  worker.use(
    http.post(fapiUrl(path), () => {
      if (demanded) {
        return undefined;
      }
      demanded = true;
      return errorResponse(
        {
          errors: [
            {
              code: 'session_reverification_required',
              message: 'Verification required',
              long_message: 'Verification required',
            },
          ],
        },
        { status: 403 },
      );
    }),
  );
}

export function failOnce(method: 'get' | 'post', path: string, details: ErrorDetails): void {
  worker.use(http[method](fapiUrl(path), () => failure(details), { once: true }));
}

export function holdRequests(
  method: 'get' | 'post',
  path: string,
  query: Record<string, string> = {},
  { once = false }: { once?: boolean } = {},
): HeldRequests {
  const requests: Request[] = [];
  const received = deferred<Request>();
  const responded = deferred<Response>();
  let firstRequestId: string | undefined;
  const onResponse = ({ requestId, response }: { requestId: string; response: Response }) => {
    if (requestId === firstRequestId) {
      responded.resolve(response.clone());
      worker.events.removeListener('response:mocked', onResponse);
    }
  };
  worker.events.on('response:mocked', onResponse);
  onTestFinished(() => worker.events.removeListener('response:mocked', onResponse));
  let resolveGate: (response: Response | undefined) => void = () => {};
  const gate = new Promise<Response | undefined>(resolve => {
    resolveGate = resolve;
  });
  const hold: Hold = { name: `${method.toUpperCase()} ${path}`, release: () => resolveGate(undefined) };
  const settle = (response: Response | undefined) => {
    unsettledHolds.delete(hold);
    resolveGate(response);
  };
  unsettledHolds.add(hold);

  worker.use(
    http[method](fapiUrl(path), ({ request, requestId }) => {
      if (once && firstRequestId !== undefined) {
        return undefined;
      }
      const { searchParams } = new URL(request.url);
      if (Object.entries(query).some(([key, value]) => searchParams.get(key) !== value)) {
        return undefined;
      }
      requests.push(request.clone());
      if (firstRequestId === undefined) {
        firstRequestId = requestId;
        received.resolve(request.clone());
      }
      return gate;
    }),
  );

  return {
    received: received.promise,
    responded: responded.promise,
    requests,
    release: () => settle(undefined),
    fail: (details = { status: 400, code: 'form_param_invalid' }) => settle(failure(details)),
  };
}
