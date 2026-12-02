---
'@clerk/clerk-js': minor
'@clerk/shared': minor
'@clerk/ui': minor
'@clerk/localizations': minor
---

Add a "Trusted identity providers" section to the Security page of `<OrganizationProfile />`. Members with the `org:sys_trusted_issuers:manage` permission can trust their company's identity provider as an ID-JAG issuer, so AI clients can reach the application on behalf of the organization's members without a consent screen. Admins can cap how long access tokens from a provider live, and can skip typing the issuer when they link an OIDC enterprise connection that has a discovery URL. Trusting a Claude organization's issuer (`https://identity.anthropic.com/issuers/<id>`) hides the tenant, JWKS URL and connection fields, since Claude matches members by their verified email. Each provider shows whether it is working, when it was last used, and why its last token was refused.

For custom flows, `organization.oauthTrustedIssuers` exposes `getIssuers()`, `getIssuer(issuerId)`, `createIssuer(params)`, `updateIssuer(issuerId, params)` and `deleteIssuer(issuerId)`.
