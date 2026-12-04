# Publishing packages

_Note: Only Clerk employees can trigger the actions described below._

## Publishing stable package versions (`@latest`)

We are using [changesets](https://github.com/changesets/changesets), so our CICD is using [`changesets/action`](https://github.com/changesets/action) to automate the release process when releasing stable package versions targeting the `@latest` tag.

**Important:** In order to merge PRs that include changesets with **major** version bumps, you need to comment `!allow-major` in the PR. This is to ensure that major version bumps are intentional and not accidental. **Note:** Ensure that your Clerk organization membership status is set to "Public". To set your status to "Public", follow [these steps](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-your-membership-in-organizations/publicizing-or-hiding-organization-membership).

Every time a PR is merged into `main`, the changesets action parses all changesets found in `.changeset` and updates the "ci(repo): Version packages" PR with the new package versions and the changelog for the next stable release.

To release a new stable version of all Clerk packages, find the "ci(repo): Version packages" PR, verify the changes, and merge it.

## Publishing canary package versions (`@canary`)

An automated canary release will be take place every time a PR gets merged into `main`.

- Staging versions use the format `@clerk/package@x.y.z-canary.v<datetime>` (configured via `prereleaseTemplate` in `.changeset/config.json`).
- Currently, canary version changes are _not_ committed to the repo and no git tags will be generated.
- During a canary release, every non-ignored package (including `@clerk/clerk-js` and `@clerk/ui`) is published via `scripts/canary.mjs`.

**Note:** If the `main` branch is in [prerelease mode](https://github.com/changesets/changesets/blob/main/docs/prereleases.md) merges into the latest `release/` branch will be released under the `@canary` tag.

## Publishing snapshot package versions (`@snapshot`)

Snapshot releases are a way to release your changes for testing without updating the versions or waiting for your PR to be merged into `main`. This is especially useful when you want to test your changes in a cloud environment that does not offer a way to upload prebuilt artifacts of your app or if you want to test the end-to-end flow as a user, without relying on local linking to test. Snapshot releases can also be used as a tool for customers to verify a fix on their machines.

**Important:** Before requesting a snapshot release, ensure that your Clerk organization membership status is set to "Public". Otherwise, the snapshot release will fail. To set your status to "Public", follow [these steps](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-your-membership-in-organizations/publicizing-or-hiding-organization-membership).

**Important:** When using a snapshot release, it's highly recommended you install a specific version directly (eg `npm i @clerk/nextjs@4.27.0-snapshot.v609cd23`). Do not use the `@snapshot` tag to get the most recent snapshot release, as this will result in unexpected behavior when another member publishes their own snapshot.

To perform a snapshot release, simply comment `!snapshot` in your PR. The comment gets an 👀 reaction once the request is validated and a separate `[Snapshot] Release` workflow run is started on your branch. Once the packages are built and published (~2mins), a bot will post a reply with the published versions ([example](https://github.com/clerk/javascript/pull/1329#issuecomment-1586970784)). Simply install the snap version using `npm install` as usual.

**Important:** The release runs from the workflow file on your branch, so the branch must include the current `release.yml` from `main`. If the request fails asking you to rebase, rebase on `main` and comment `!snapshot` again.

Notes:

- Snapshot versions use the format `@clerk/package@x.y.z-snapshot.v<datetime>` (or a custom tag via `!snapshot myname`). Always pin exact snapshot versions rather than `^` or `~`.
- Snapshot version changes are _not_ committed to the repo and no git tags will be generated.
- Every non-ignored package (including `@clerk/clerk-js` and `@clerk/ui`) is published via `scripts/snapshot.mjs`; tests are skipped for faster iteration.

## Backporting PRs

> Backporting is the action of taking parts from a newer version of a software system or software component and porting them to an older version of the same software.

If a PR got merged into `main` that should also be released in older versions (e.g. critical security fixes), you'll need to backport said PR. You can do this by using the [`backport` script](https://github.com/clerk/javascript/blob/main/scripts/backport.mjs) inside `scripts`.

Duplicate the `.env.example` file inside `scripts` and rename it to `.env`. Fill out the `GITHUB_ACCESS_TOKEN` variable. Afterwards, you'll be able to run the CLI like so:

```shell
node backport.mjs release/v4 1234
```

The command above will backport the PR `1234` to the branch `release/v4`.
