---
'@clerk/mosaic': minor
---

Add an `elevation` prop to `SignUp`, `Waitlist`, `CreateOrganization`, `OrganizationList`, `OAuthConsent`, `OAuthDeviceVerification`, `TaskChooseOrganization`, `TaskResetPassword` and `TaskSetupMFA`. `'card'`, the default, draws the card's border and shadow. `'flush'` removes them so the component blends into the page. The prop's type is exported as `CardElevationProps` from `@clerk/mosaic/components/card`.

```tsx
<SignUp elevation='flush' />
```
