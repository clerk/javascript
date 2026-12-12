---
'@clerk/react-router': minor
'@clerk/tanstack-react-start': minor
---

Add `@clerk/react-router/preview` and `@clerk/tanstack-react-start/preview` entry points, which export the new components and `UIProvider`, matching what `@clerk/react/preview` exports. Import the stylesheet from `/preview/styles.css` of the same package.

```tsx
import '@clerk/react-router/preview/styles.css';
import { UIProvider, UserButton } from '@clerk/react-router/preview';

<UIProvider>
  <UserButton />
</UIProvider>
```
