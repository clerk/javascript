import {
  clerkHandlers,
  EnvironmentService,
  http,
  HttpResponse,
  type MockScenario,
  SessionService,
  setClerkState,
  UserService,
} from '@clerk/msw';

function createAccount(key: string, firstName: string, lastName: string, email: string) {
  const emailAddress = UserService.createEmailAddress({ id: `email_${key}`, emailAddress: email });
  const user = {
    ...UserService.create(),
    id: `user_${key}`,
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    username: null,
    emailAddresses: [emailAddress],
    primaryEmailAddress: emailAddress,
    primaryEmailAddressId: emailAddress.id,
  } as ReturnType<typeof UserService.create>;

  return { user, session: SessionService.create(user, `sess_${key}`) };
}

export function OAuthConsentMultiSession(): MockScenario {
  const accounts = [
    createAccount('cameron', 'Cameron', 'Walker', 'cameron@personal.com'),
    createAccount('cameron_work', 'Cameron', 'Walker', 'cameron@acme.com'),
    createAccount('riley', 'Riley', 'Chen', 'riley@example.com'),
  ];
  let active = accounts[0];

  const activate = (account: (typeof accounts)[number]) => {
    active = account;
    setClerkState({ environment: EnvironmentService.MULTI_SESSION, ...account });
  };
  const getClient = () => ({
    ...SessionService.getClientState(active.session).response,
    sessions: accounts.map(account => SessionService.serialize(account.session)),
  });

  activate(active);

  return {
    description: 'OAuthConsent component with three signed-in accounts',
    handlers: [
      http.get('*/v1/client', () => HttpResponse.json({ response: getClient() })),
      http.post('*/v1/client/sessions/:sessionId/touch', ({ params }) => {
        const account = accounts.find(({ session }) => session.id === params.sessionId);
        if (!account) {
          return HttpResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        activate(account);
        return HttpResponse.json({ client: getClient(), response: SessionService.serialize(account.session) });
      }),
      http.get('*/v1/me/oauth/consent/:clientId', ({ params }) =>
        HttpResponse.json({
          response: {
            client_id: params.clientId,
            oauth_application_logo_url: '',
            oauth_application_name: 'Clerk CLI',
            oauth_application_url: '',
            redirect_domain: 'example.com',
            scopes: [
              { scope: 'profile', description: 'View your profile', requires_consent: true },
              { scope: 'email', description: 'View your email address', requires_consent: true },
            ],
            state: '',
          },
        }),
      ),
      ...clerkHandlers,
    ],
    initialState: active,
    name: 'oauth-consent-multi-session',
  };
}
