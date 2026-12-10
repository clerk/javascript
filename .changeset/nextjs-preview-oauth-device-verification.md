---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Export `OAuthDeviceVerification` and its `OAuthDeviceVerificationProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`. `<OAuthDeviceVerification />` lets the signed-in user approve or deny a device that started the OAuth device authorization flow. The user enters the code the device shows, or arrives with it in the `user_code` URL parameter, reviews the requested scopes, and picks an organization when the application reads organizations.

```tsx
import { OAuthDeviceVerification } from '@clerk/nextjs/preview';

<OAuthDeviceVerification />
```
