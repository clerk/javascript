---
'@clerk/backend': minor
---

`oauthApplications.__experimental_exchangeToken()` accepts an `organizationId` and sends it as `organization_id`. Clerk requires it when the subject token was granted for more than one Organization, so exchanging such a token no longer fails with `invalid_request` ("The subject token covers more than one organization; send organization_id"). The issued token is for that Organization.

```ts
const { accessToken } = await clerkClient.oauthApplications.__experimental_exchangeToken({
  publishableKey: process.env.CLERK_PUBLISHABLE_KEY!,
  clientId: process.env.OAUTH_CLIENT_ID!,
  clientSecret: process.env.OAUTH_CLIENT_SECRET!,
  subjectToken,
  resource: 'https://api.example.com',
  organizationId: 'org_123',
});
```
