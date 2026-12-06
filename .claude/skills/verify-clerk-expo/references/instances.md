# Test instances

Each worktree leases one throwaway Clerk application (`verify-throwaway-until-...`, default 6h TTL, override via `VERIFY_THROWAWAY_HOURS`) configured from `src/core/instances/base.json` in `@clerk/internal-mobile-e2e`. Run `integration/expo-native/bin/control-clerk-expo settings <prefix>` to inspect live config leaves.

## Rules and quirks

- Do not edit `base.json` as part of unrelated work; three repositories share it. If `INSTANCE_MISCONFIGURED` persists after `down` and `up`, report it.
- Call `host.launch()` after `host.useSettings()` unless testing an already-running app; Android native screens cache launch-time settings.
- The Platform API cannot toggle reverification, the development-mode banner, test mode, or PII protection.
- Array leaves replace the whole array; include every value you want to keep.
- Development instances hold 100 users and rotate automatically at 60 users; the verification workspace shares a 100 req/min Platform API quota.
- Required Platform API key scopes: `applications:read`, `applications:manage`, `applications:delete`, `application_secret_keys:read`. Never print the key.

## Common `host.useSettings` config leaves

| Setting                           | Config leaf                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| MFA required at sign-up / sign-in | `auth_multi_factor.required_for_sign_up`, `auth_multi_factor.required_for_sign_in`     |
| Authenticator app / backup codes  | `auth_multi_factor.authenticator_app.enabled`, `auth_multi_factor.backup_code.enabled` |
| Email link                        | `auth_email.sign_in_strategies`, `auth_email.verification_strategies`                  |
| Password                          | `auth_password.enabled`, `auth_password.required`                                      |
| Username                          | `auth_username.used_for_sign_in`, `auth_username.required_for_sign_up`                 |
| Organizations / forced selection  | `organization_settings.enabled`, `organization_settings.force_organization_selection`  |
| Native to Web SSO                 | `session_transfers.enabled`                                                            |

Use `host.useMinimumAppVersion({ minimumVersion, updateUrl })` instead of `host.useSettings` for minimum app version tests (requires `native_app_force_update`).
