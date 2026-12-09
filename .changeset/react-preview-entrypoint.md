---
'@clerk/react': minor
---

Add the `@clerk/react/preview` entry point, which exports the new components and `UIProvider`, matching what `@clerk/nextjs/preview` exports. Import the stylesheet from `@clerk/react/preview/styles.css`. The entry point is ESM-only.

```tsx
import '@clerk/react/preview/styles.css';
import { UIProvider, UserButton } from '@clerk/react/preview';

<UIProvider>
  <UserButton />
</UIProvider>
```
