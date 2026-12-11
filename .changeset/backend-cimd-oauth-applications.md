---
'@clerk/backend': minor
---

Add Client ID Metadata Document (CIMD) client support to `clerkClient.oauthApplications`. Pass `clientIdMetadataDocumentUrl` to `create()` to pre-register a client from its metadata document URL; `name` is optional in that case, and only `name` and `scopes` can be set. Pass `clientIdMetadataDocument: true` to `list()` to list only CIMD clients. `OAuthApplication` now exposes `clientIdMetadataDocument` and `clientIdMetadataDocumentDetails`, which holds the client's admission status and the state of its last metadata fetch.
