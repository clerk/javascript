---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Export `TaskResetPassword` and its `TaskResetPasswordProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`. `<TaskResetPassword />` resolves the `reset-password` session task: the user sets a new password, chooses whether to sign out of their other devices, and continues to their next task or to `redirectUrlComplete`.

```tsx
import { TaskResetPassword } from '@clerk/nextjs/preview';

<TaskResetPassword redirectUrlComplete='/dashboard' />
```
