import { loadProofPageKey, runProofPage, signProofPageGet } from './browserDeviceProofPage';

declare global {
  var __clerkDeviceBindingProofPage:
    | {
        readonly loadProofPageKey: typeof loadProofPageKey;
        readonly signProofPageGet: typeof signProofPageGet;
        readonly runProofPage: typeof runProofPage;
      }
    | undefined;
}

globalThis.__clerkDeviceBindingProofPage = Object.freeze({
  loadProofPageKey,
  signProofPageGet,
  runProofPage,
});
