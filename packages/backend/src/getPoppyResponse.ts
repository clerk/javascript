import { createClerkRequest } from './tokens/clerkRequest';
import type { AuthenticateRequestOptions } from './tokens/types';

export async function getPoppyResponse(
  request: Request,
  poppy: NonNullable<AuthenticateRequestOptions['poppy']>,
  getPoppyJson: () => Promise<unknown>,
): Promise<Response | undefined> {
  const { pathname } = createClerkRequest(request).clerkUrl;
  if (!poppy || (pathname !== '/.well-known/poppy.json' && pathname !== '/.well-known/oauth-protected-resource')) {
    return;
  }

  if (request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  }
  const metadata = (await getPoppyJson()) as {
    organization: { domain: string; name?: string };
    auth: { issuer: string; scopes: Record<string, unknown> };
  };
  const headers = { 'Cache-Control': 'no-store' };
  if (pathname === '/.well-known/poppy.json') {
    if (poppy === true || !poppy.apis?.length) {
      return Response.json(metadata, { headers });
    }
    const apis = new Map(poppy.apis.map(api => [api.url, api]));
    return Response.json({ ...metadata, apis: [...apis.values()] }, { headers });
  }
  const { organization, auth } = metadata;
  return Response.json(
    {
      resource: `https://${organization.domain}`,
      resource_name: organization.name?.trim() ? organization.name : undefined,
      authorization_servers: [auth.issuer],
      scopes_supported: Object.keys(auth.scopes),
      bearer_methods_supported: ['header'],
    },
    { headers },
  );
}
