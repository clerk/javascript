---
'@clerk/clerk-js': minor
'@clerk/mosaic': minor
'@clerk/shared': minor
---

Add the `OrganizationProfileAccessPanel` in `@clerk/mosaic` for viewing, creating, and managing organization access policies, self-serve SSO connections, and Directory Sync connections. Add optional `status` (`'active' | 'draft'`) filtering to `organization.getAccessPolicies()` and the experimental `useOrganizationAccessPolicies()` hook, and expose the optional `directory` summary on `EnterpriseConnection` resources.
