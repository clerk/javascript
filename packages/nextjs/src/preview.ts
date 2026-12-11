/* eslint-disable import/export */
// The star export carries Mosaic's SignUp. The named exports below replace it with the one that has Next.js routing
// defaults, and a named export wins over a star export.
export * from '@clerk/mosaic/ui';
export { SignUp } from './client-boundary/previewComponents';
export type { SignUpProps } from './client-boundary/previewComponents';
