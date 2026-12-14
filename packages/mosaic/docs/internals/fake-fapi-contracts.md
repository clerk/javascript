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

## Additional independently checked contracts

- `api/serialize/sign_up.go`, `SignUpResponse` and `SignUpVerifications`: absent email, phone, wallet and external-account verifications serialize as null. External accounts use `VerificationResponse`, without `next_action` or `supported_strategies`. The password flag is `password_enabled`. The fake now uses these wire shapes; scenario bookkeeping remains separate in `FakeSignUpState` and handler-local maps.
- `tests/fapi/users_password_test.go`, `TestMeChangePassword`, `TestMeChangePasswordForUserWithoutPassword` and `TestMeChangePassword_SessionReverification_Native`: missing, empty and incorrect current passwords produce distinct 422 errors; incorrect current passwords use `form_password_validation_failed`, distinct from reverification's `form_password_incorrect`. The fake stores seeded/current passwords by user and requires a seeded secret when checking an existing password. Successful changes replace it. Reset-password session tasks and enabled browser reverification use the existing modeled bypass of current-password entry.
- `tests/fapi/organizations_update_membership_role_test.go`, `TestOrganizationsUpdateMembership_MissingPermission`, and `tests/fapi/organizations_delete_membership_test.go`, `TestOrganizationsDeleteMembership`: membership mutations without the manage permission return 403 with `missing_organization_permission` and `meta.permissions`. The fake checks the requesting session's membership before mutating the target.
- `api/serialize/organization_membership.go`, `OrganizationMembership`: public-user fields come from the user, not a frozen membership copy. Profile updates now refresh canonical session-user projections while preserving independently seeded non-session members.

All backend paths above refer to the same pinned commit listed earlier. Assertions are limited to those named fields and effects; the backend suite itself was not run.

## SDK and harness evidence

`fake-fapi-requests.feature.test.tsx` exercises the actual SDK with structured 401, 422 and 429 mutation failures, field metadata, long messages and `Retry-After: 7`. It verifies rejection and no mutation retry; the 429 SDK error exposes `retryAfter`. These are consumer checks grounded in `packages/clerk-js/src/core/resources/Base.ts`, not claims that every backend endpoint returns those synthetic codes.

`fake-fapi-contracts.feature.test.tsx` controls a request-body read while a second profile update completes, then checks that both updates survive in all sessions for the same user. It also checks requested-user identifier mutation, rejection of another user's identifier, and preservation of a separate user. `isolate-fapi.test.ts` controls transport and body completion, including rejection, after the host changes. Browser isolation tests create both generations in one test, so filtering cannot skip their setup. Teardown retires the host before releasing outstanding gates and removes per-test response listeners. MSW handler exceptions are recorded alongside unhandled requests and fail teardown, even when MSW converts the exception into a 500 response; unsupported fixture scenarios cannot silently pass as ordinary API errors.

`serveFapi` rejects accidental duplicate setup. Intentional retries use `reseedFapi`, which replaces handlers and state; it is not a simulated backend reset transaction. Callers must finish the old SDK operation first. Request holds expose request-received and mocked-response milestones; a response is not proof of a React commit. Stale-result feature checks await the actual SDK promise before asserting absence.

## Intentional exclusions

The fake is a bounded scenario model, not a backend clone. Password policy/hashing, email delivery, cross-client device storage, native-client policy and automatic session-age reverification are not modeled. Browser reverification challenges remain explicitly injected. Unseeded current-password verification throws instead of accepting an unknown secret. Synthetic multiple sessions for one user test filtering and projection; they do not establish which real sign-ins may coexist.

Membership permissions are explicitly seeded. Role-derived permission recalculation, quotas, billing, events, and minimum-permission protection are not cloned. Self membership mutation through the organization-members endpoint throws because it requires those minimum-permission rules. Legacy unpaginated membership response arrays are excluded. Other endpoint families retain their existing scenario scope; changing their shared error construction preserves existing statuses but does not independently certify every backend error.

The pinned backend emits `password_enabled`; the current SDK's `SignUp.fromJSON` still reads `has_password`. The fake now follows backend serialization and Mosaic's sign-up flows remain covered through field requirements, but this work does not repair or certify the SDK's `hasPassword` property. That production SDK discrepancy requires a separate change. No production UI or SDK files were changed here.

## Ownership and contract map

| Owner under `src/__tests__/feature/`                                            | Responsibility and evidence boundary                                                                                                                                                                                       |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fake-fapi.ts`, `fake-fapi/shared.ts`                                           | Setup/reseed, request gates, user/session mutations, membership projections, typed envelopes/errors. Password and membership contracts above; synthetic error transport checks separately.                                 |
| `fake-fapi/sign-up.ts`, `fake-fapi/sign-in.ts`                                  | Auth attempts and scenario controls. Sign-up wire serialization is backend-grounded above; OAuth callbacks, protect widgets and secrets are deterministic scenario inputs.                                                 |
| `fake-fapi/verification.ts`, `fake-fapi/mfa.ts`                                 | Session reverification and factor management. The password challenge contract above is independently checked; OTP delivery and cryptography are excluded.                                                                  |
| `fake-fapi/organization-members.ts`, `fake-fapi/organization-security.ts`       | Member/invitation/request and SSO-bypass scenarios. Role/member mutation contracts above; permission derivation and minimum-permission rules are excluded.                                                                 |
| `fake-fapi/passkeys.ts`, `fake-fapi/enterprise.ts`, `fake-fapi/oauth-device.ts` | Passkey, enterprise-link and device-consent scenarios. Existing focused feature contracts remain covered; this refactor preserves their error envelopes without claiming a fresh complete backend audit of these families. |
| `wire.ts`, `fapi.ts`                                                            | Wire types and fixture builders. Backend serializer evidence, not SDK types alone, establishes the wire corrections.                                                                                                       |

## Validation record

The first bounded shuffle run stopped on seed 941: the intentional cookie-writing Clerk test left global subscriptions alive for later cases in the same file. Moving that case to its own disposable file retained the cookie-cleanup assertion and made all three seeds pass. This is a discovered ordering defect and a verified local fix, not a claim of a measured long-term flake-rate reduction.

Deliberate mutations were applied one at a time and restored before validation:

| Mutation                                              | Regressions that failed                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Return stale successful transport/body results        | `isolate-fapi.test.ts`: stale transport success, stale JSON body, stale text body (3 failures) |
| Rethrow stale transport/body errors                   | `isolate-fapi.test.ts`: stale transport failure and stale body parsing error (2 failures)      |
| Remove the member manage-permission guard             | Unauthorized PATCH and DELETE contract cases (2 failures)                                      |
| Read the profile user before the awaited request body | Concurrent profile-update contract (1 failure)                                                 |

Final validation on 2026-12-13:

| Command (from the repository root)                                                                                                            | Result                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @clerk/mosaic test:feature --reporter=default --reporter=json --outputFile.json=.vitest/feature-results.json`                  | 91 files passed; 1,850 tests passed; 18 existing todo cases                                                                                          |
| `pnpm --filter @clerk/mosaic test`                                                                                                            | 245 files passed; 4,485 tests passed; 24 skipped and 3 todo cases retained                                                                           |
| `pnpm --filter @clerk/mosaic test:feature:confidence`                                                                                         | Seeds 173, 941 and 2027 each passed 96 tests across 10 files, with 1 todo and `--retry=0`; repeated successfully after the seed-ownership correction |
| `pnpm --filter @clerk/mosaic typecheck` and `typecheck:test`                                                                                  | Passed                                                                                                                                               |
| `pnpm --filter @clerk/mosaic lint` and `format:check`                                                                                         | Passed                                                                                                                                               |
| `pnpm exec prettier --check .github/workflows/ci.yml`, `node --check packages/mosaic/scripts/test-feature-confidence.mjs`, `git diff --check` | Passed                                                                                                                                               |

The dependency build (`pnpm turbo build --filter=@clerk/clerk-js`) completed with four cache hits. Generated JSON reports are excluded from source formatting and are retained under `.vitest/` for CI failure artifacts. Existing React act warnings and the Vite dynamic-import warning remain visible in command logs; none were silenced or converted into retries. Backend source paths in this document were checked against the pinned checkout. No backend tests or live backend requests were run.

## Orchestrator review verification

The independent review reran seeds 173, 941 and 2027 successfully (96 tests per seed), then added a handler-exception regression and teardown reporting. The updated full feature suite passed 1,851 tests across 91 files; test typechecking and lint passed. Removing the regression’s explicit acknowledgement of its intentional exception produced the expected teardown failure, proving that an unsupported handler scenario cannot pass merely because the UI handles MSW’s synthetic 500. The acknowledgement was restored before committing.

## Consolidated review branches

PR [#11331](https://github.com/clerk/javascript/pull/11331) owns the feature-test refactor, test typechecking, and deterministic waits. The earlier review branches are no longer separate test deliverables:

- `carp/mosaic-test-sleep-lint` at `7b46f547328789ad2ae61db0876d1d1af7da338d`: the delay lint rule and remaining retry-delay reductions are incorporated. Existing operation-completion guards in this PR supersede the older wait implementations. The lint rule applies to all feature tests, including FAPI isolation.
- `carp/typecheck-mosaic-tests` at `4a2f602cfad2193e40b1132e4ab67b377d07177c`: test typechecking and fixture corrections are covered here. CI invokes `typecheck:test` outside Turbo's cached build, so the older build-input override is unnecessary. The proposed public `Profile.ContentPanel.keepMounted` and `VerificationJSON.error` type changes remain preserved on that branch for separate review; they are not part of this test-only change.

The production sign-up password-field fix is independently scoped in PR [#11330](https://github.com/clerk/javascript/pull/11330).

Consolidation validation on 2026-12-14: the full feature suite passed 1,851 tests across 91 files; unit and lint-rule suites passed 4,520 tests across 246 files (24 skipped, 3 todo). The five changed feature files passed 219 tests for each shuffle seed 173, 941 and 2027 with retries disabled. Source and test typechecks, package lint, formatting, and diff checks passed. The new lint rule also rejected the pre-migration timeout overrides before they were removed.
