---
'@clerk/backend': minor
---

Add `clerkClient.organizations.searchOrganizations()`, a cursor-paginated way to list and filter Organizations by metadata and other fields, and expose `missingMemberWithElevatedPermissions` on `Organization`.

```ts
const { data, cursor } = await clerkClient.organizations.searchOrganizations({
  metadata: [{ scope: 'public', key: 'plan', match: 'equals', value: 'pro' }],
});

// Next page: the same filters, plus the cursor
if (cursor.hasNextPage && cursor.startingAfter) {
  await clerkClient.organizations.searchOrganizations({
    metadata: [{ scope: 'public', key: 'plan', match: 'equals', value: 'pro' }],
    startingAfter: cursor.startingAfter,
  });
}
```

Compared with `getOrganizationList()`:

- It pages forward with a cursor (`startingAfter`) instead of an offset.
- It can filter on public and private metadata (`metadata`), member user IDs (`userId`), `name`, `slug`, `createdAtBefore`, `createdAtAfter`, and `filterBy`.
- It requires ordering by `created_at` (the default) and returns no `totalCount`.

`getOrganizationList()` is unchanged.
