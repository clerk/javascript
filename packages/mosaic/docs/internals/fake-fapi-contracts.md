# Fake FAPI contract evidence

Read this when changing the feature-test fake’s wire types or the contract regressions in `src/__tests__/feature/fake-fapi-contracts.feature.test.tsx`. For test authoring and handler ownership, follow [Testing](../testing.md#extending-the-fake).

Worked example: the membership mutation regression checks the response envelope, the addressed user’s subsequent membership projection, and preservation of another member.

## Rules

- Ground a wire assertion in backend source or a sanitized response independent of the fake. A test and fake that agree do not establish a backend contract.
- Keep the fake limited to the feature scenarios it supports. An omitted backend behavior is a limitation, not a promise that the backend behaves the same way.
- Preserve endpoint-specific HTTP statuses. A code alone does not determine its status.

## Evidence used

These sources were read from the local `clerk_go` checkout at commit `53fcfc0e19cc137299841846ea72ef5fe984d6fe`. The backend tests were not executed and no live backend requests were made.

| Behavior                                                                                                                                | Independent source                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing and empty `new_password` return 422 with different codes and `meta.param_name`; successful password creation returns the user   | [users_password_test.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/tests/fapi/users_password_test.go), `TestMeChangePasswordWithoutNewPassword`, `TestMeChangePasswordForUserWithoutPassword`                         |
| Password changes retain the requesting session and optionally end other sessions belonging to that user                                 | [users_password_test.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/tests/fapi/users_password_test.go), `TestMeChangePasswordEndsSessionsInOtherDevices` and `TestMeChangePassword_SignOutOfOtherSessions_EndsThemAll` |
| Reverification starts with a `session_reverification` envelope; a wrong first-factor password returns 422 and `form_password_incorrect` | [session_reverification_test.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/tests/fapi/session_reverification_test.go), `TestSessionReverification_FirstFactor_Password`                                               |
| Role changes return the membership; an unknown role returns 404 with `meta.param_name: role`                                            | [organizations_update_membership_role_test.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/tests/fapi/organizations_update_membership_role_test.go), `TestOrganizationsUpdateMembership`                                |
| Removing a member returns the removed membership and removes that user’s subsequent membership read                                     | [organizations_delete_membership_test.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/tests/fapi/organizations_delete_membership_test.go), `TestOrganizationsDeleteMembership`                                          |
| User membership reads are user-scoped; paginated reads return `data` and `total_count`                                                  | [users_organization_memberships_test.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/tests/fapi/users_organization_memberships_test.go), `TestMeGetOrganizationMemberships`                                             |
| Verification ID, error, and verified client fields can be omitted                                                                       | [verification.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/api/serialize/verification.go), `VerificationResponse`                                                                                                    |
| Sign-in factors can serialize as null                                                                                                   | [sign_in.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/api/serialize/sign_in.go), `SignInResponse`                                                                                                                    |
| Membership-request statuses include rejected; sessions can be pending activation                                                        | [constants.go](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/pkg/constants/constants.go)                                                                                                                                  |

## Limits

The password fake does not implement password policy, current-password verification, password persistence, email delivery, or cross-client device storage. Its contract tests establish the modeled request validation, response shape, and local client-session effects only. Reverification’s wrong-password error is distinct from changing a password with an incorrect current password, which the backend tests call `form_password_validation_failed`.

Membership mutation tests assume an authorized requester. They do not establish complete authorization, quotas, billing effects, role-derived permissions, or event delivery. The fake models the SDK’s paginated user-membership reads; legacy unpaginated response arrays are outside these tests.

The fake’s unprepared sign-up verification objects and sign-up fields on external-account verification remain inherited modeling differences. [The current sign-up serializer](https://github.com/clerk/clerk_go/blob/53fcfc0e19cc137299841846ea72ef5fe984d6fe/api/serialize/sign_up.go) emits null for an absent verification and a plain verification for external accounts. The test-local types preserve those existing fake sentinels without claiming they are verified server responses. Correcting that endpoint family requires a separate migration of its state and serialization.
