---
"@clerk/clerk-js": patch
---

End the local session when a request for the current session returns a 404 `resource_not_found`, as happens after the signed-in user is deleted. The client is refreshed the same way as for a 401, so `clerk.session` and `clerk.user` clear and listeners are notified instead of the deleted user's session staying active until a restart.
