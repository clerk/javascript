import type { EmailAddressResource, UserResource } from '@clerk/shared/types';

import type { MosaicRouter } from '../../../hooks/use-mosaic-router';
import { useMosaicRouter } from '../../../hooks/use-mosaic-router';
import { useReturnUrl } from '../../../routing/use-router';
import { readWindowUrl, useWindowUrl, writeWindowUrl } from '../../../routing/window-location';
import { allowsIdentificationCreation } from '../../../utils/allows-identification-creation';
import { save } from '../../../utils/errors';
import { useReverificationFlow } from '../../reverification';
import type { UserProfileEmailVerification, UserProfileEmailVerifier } from '../user-profile-contact.types';
import { byId, toContactAccess, toContacts } from '../user-profile-contact.utils';
import { useUserProfileUserModel } from '../user-profile-user.model';
import type { UserProfileAddEmailField } from './user-profile-add-email.controller';
import type {
  UserProfileEmailLinkReturn,
  UserProfileEmailLinkStatus,
  UserProfileEmailSectionModel,
} from './user-profile-email-section.types';

const ADD_EMAIL_FIELDS: readonly UserProfileAddEmailField[] = ['emailAddress', 'code'];

const LINK_RETURN_PARAM = '__clerk_mosaic_user_profile';
const LINK_RETURN = 'verify';
const LINK_STATUS_PARAM = '__clerk_status';
const LINK_STATUSES = new Map<string, UserProfileEmailLinkStatus>([
  ['verified', 'signed-in-other-tab'],
  ['expired', 'expired'],
  ['client_mismatch', 'client-mismatch'],
]);

export function useUserProfileEmailLinkReturn(): UserProfileEmailLinkReturn {
  const search = useWindowUrl(true)?.search;
  return {
    status: search === undefined ? undefined : linkStatusOf(new URLSearchParams(search)),
    forget: forgetLinkReturn,
  };
}

function linkStatusOf(query: URLSearchParams): UserProfileEmailLinkStatus | undefined {
  if (query.get(LINK_RETURN_PARAM) !== LINK_RETURN) {
    return undefined;
  }
  return LINK_STATUSES.get(query.get(LINK_STATUS_PARAM) ?? '') ?? 'failed';
}

function forgetLinkReturn(): void {
  writeWindowUrl(withoutLinkReturn, true);
}

function withoutLinkReturn(): string | undefined {
  const page = readWindowUrl();
  if (page === undefined) {
    return undefined;
  }
  const query = new URLSearchParams(page.search);
  if (!query.has(LINK_RETURN_PARAM)) {
    return undefined;
  }
  query.delete(LINK_RETURN_PARAM);
  query.delete(LINK_STATUS_PARAM);
  const search = query.toString();
  return `${page.pathname}${search ? `?${search}` : ''}${page.hash ? `#${page.hash}` : ''}`;
}

function linkReturnUrl(returnUrl: string): string {
  const url = new URL(returnUrl);
  url.searchParams.set(LINK_RETURN_PARAM, LINK_RETURN);
  return url.toString();
}

function startEmailVerification(
  email: EmailAddressResource,
  verifiesByLink: boolean,
  router: MosaicRouter,
  returnUrl: () => string,
): UserProfileEmailVerification {
  if (email.matchesSsoConnection) {
    return {
      method: 'sso',
      /*
        Prepared on the click rather than on entering the step, so the redirect URL the server
        answers with is in hand by the time we navigate. Preparing on entry leaves the button live
        before the response lands, and an early click has nowhere to go.
      */
      connect: () =>
        save(async () => {
          const prepared = await email.prepareVerification({
            strategy: 'enterprise_sso',
            redirectUrl: returnUrl(),
          });
          const url = prepared.verification.externalVerificationRedirectURL;
          if (!url) {
            throw new Error('Enterprise SSO verification did not return a redirect URL');
          }
          await router.navigate(url.href);
        }),
    };
  }
  if (!verifiesByLink) {
    return { method: 'code', sent: save(() => email.prepareVerification({ strategy: 'email_code' })) };
  }
  const { startEmailLinkFlow, cancelEmailLinkFlow } = email.createEmailLinkFlow();
  return {
    method: 'link',
    verified: save(() => startEmailLinkFlow({ redirectUrl: linkReturnUrl(returnUrl()) })),
    cancel: cancelEmailLinkFlow,
  };
}

function toEmailVerifier(
  email: EmailAddressResource,
  verifiesByLink: boolean,
  router: MosaicRouter,
  returnUrl: () => string,
): UserProfileEmailVerifier {
  return {
    start: () => startEmailVerification(email, verifiesByLink, router, returnUrl),
    verifyCode: code => save(() => email.attemptVerification({ code }), ADD_EMAIL_FIELDS),
  };
}

export function useUserProfileEmailSectionModel(): UserProfileEmailSectionModel {
  const model = useUserProfileUserModel();
  const router = useMosaicRouter();
  const returnUrl = useReturnUrl();
  const [removeEmail, removeReverification] = useReverificationFlow((user: UserResource, id: string) =>
    byId(user.emailAddresses, id, 'email address').destroy(),
  );
  const [setPrimaryEmail, setPrimaryReverification] = useReverificationFlow((user: UserResource, id: string) =>
    user.update({ primaryEmailAddressId: id }),
  );
  const [createEmail, createReverification] = useReverificationFlow(
    (currentUser: () => UserResource, emailAddress: string) =>
      currentUser().createEmailAddress({ email: emailAddress }),
  );
  if (model.status !== 'ready') {
    return model;
  }

  const { user, environment, currentUser, saveAsUser } = model;
  const { attributes, enterpriseSSO } = environment.userSettings;
  const access = toContactAccess(
    attributes.email_address,
    user.emailAddresses.length,
    allowsIdentificationCreation(user, enterpriseSSO),
  );

  if (!access.show) {
    return { status: 'hidden' };
  }

  const verifiesByLink = Boolean(attributes.email_address?.verifications.includes('email_link'));
  const verifierFor = (email: EmailAddressResource) =>
    toEmailVerifier(email, verifiesByLink, router, () => returnUrl());

  return {
    status: 'ready',
    userId: user.id,
    emails: toContacts(user.emailAddresses, user.primaryEmailAddressId, email => email.emailAddress),
    username: user.username ?? undefined,
    onCreateEmail: access.canCreate
      ? async emailAddress => {
          const request = createEmail(currentUser, emailAddress);
          await save(() => request, ADD_EMAIL_FIELDS);
          return verifierFor(await request);
        }
      : undefined,
    getEmailVerifier: id => verifierFor(byId(user.emailAddresses, id, 'email address')),
    onSetPrimaryEmail: id => saveAsUser(current => setPrimaryEmail(current, id)),
    onRemoveEmail: access.canRemove ? id => saveAsUser(current => removeEmail(current, id)) : undefined,
    removeReverification,
    setPrimaryReverification,
    createReverification,
  };
}
