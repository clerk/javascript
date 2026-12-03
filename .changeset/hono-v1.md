---
'@clerk/hono': major
---

`@clerk/hono` is now stable. This release has no breaking changes.

## Basic usage

```ts
import { Hono } from 'hono';
import { clerkMiddleware, getAuth } from '@clerk/hono';

const app = new Hono();

app.use('*', clerkMiddleware());

app.get('/protected', c => {
  const { userId } = getAuth(c);

  if (!userId) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  return c.json({ userId });
});

export default app;
```
