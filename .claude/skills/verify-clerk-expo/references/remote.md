# Remote devices

When a machine cannot run a local iOS simulator or Android emulator, `control-clerk-expo` starts a session on GitHub Actions via `.github/workflows/verify-remote.yml` and drives it over a tunnel. Workflow contracts and limits are tested in `integration/expo-native/test/remote-contract.test.ts` and `scripts/verify-attach.test.mjs`.

## Cloud and machine prerequisites

- Node `>=24.8.0 <25`, `npm ci --prefix integration/expo-native`, `ffmpeg` (for `attach --video`), and egress to `api.github.com`, `*.trycloudflare.com`, `api.clerk.com`, and `*.clerk.accounts.dev`.
- `gh >= 2.99.0` (so `gh pr edit` supports `--attach`). Without it, `attach` hands evidence to the session runner and `.github/workflows/verify-attach.yml` posts it from the default branch.
- Cloud Platform API credential for `api.clerk.com` MUST use path prefix `/v1/platform/`. Without the path prefix, the proxy overwrites the instance's own secret key on Backend API calls and fails with `401`.
- In Claude Code cloud sandboxes, REST and `git push` can use different credentials; a `403` on push means the sandbox GitHub integration needs repository write access.

## Repository setup for runner hand-off

- `VERIFY_EVIDENCE_TOKEN` (fine-grained PAT with `Pull requests: read and write` on this repo) must live in the `verify-evidence` GitHub environment restricted to the default branch. Never store it as a repository secret, because any branch workflow can read repository secrets.
- `verify-attach.yml` only runs from the default branch and refuses manifests from older branch code or PRs with more than 250 commits.

## Runners and operational gotchas

- Default GitHub-hosted labels (`macos-26`, `ubuntu-24.04`) are free on public repos but take tens of minutes to build. Paid Blacksmith labels (`blacksmith-6vcpu-macos-26`, `blacksmith-8vcpu-ubuntu-2204`) are faster (`--runner <label>`).
- Sessions build commits GitHub already has on your branch (never detached HEAD). After a rebase or amend, run `down`, then `up`. Uncommitted JS/native patches under app sources work on feature branches (refused on `main`), but `attach` refuses patched runs; commit and push before taking final evidence.
- If `Start the session agent and tunnel` fails with `quick tunnel provisioning failed with status 429`, Cloudflare rate-limited the quick tunnel; run `doctor`, then `up` again.
- `VERIFY_REMOTE_IDLE_MINUTES` (default 15) and `VERIFY_REMOTE_CAP_MINUTES` (default 60) control session timeouts.
