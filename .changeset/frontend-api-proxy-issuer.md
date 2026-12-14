---
'@clerk/backend': patch
---

Fix the first request after sign-in returning signed-out when `frontendApiProxy` is enabled. Session tokens issued under the configured proxy URL are now recognised as belonging to the instance, so the un-suffixed session cookie is used instead of falling back to suffixed cookies that may not be set yet.
