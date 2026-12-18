/* eslint-disable import/export */
// The star export carries Mosaic's SignIn and SignUp. The named exports below replace them with the ones that have
// Next.js routing defaults, and a named export wins over a star export.
export * from '@clerk/mosaic/ui';
export { SignIn, SignUp } from './client-boundary/previewComponents';
export type { SignInProps, SignUpProps } from './client-boundary/previewComponents';
