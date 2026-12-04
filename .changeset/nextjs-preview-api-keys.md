---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
---

Export `APIKeys` and its `APIKeysProps` type from `@clerk/nextjs/preview`. `<APIKeys />` lists the active organization's API keys, or the signed-in user's when no organization is active, with search, create and revoke.

```tsx
import { APIKeys } from '@clerk/nextjs/preview';

<APIKeys perPage={20} showDescription />
```
