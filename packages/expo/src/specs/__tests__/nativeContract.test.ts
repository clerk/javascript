import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, test } from 'vitest';

import { NATIVE_BRIDGE_VERSION } from '../../constants';
import {
  NATIVE_MODULES,
  nativeModuleContractErrors,
  parseBridgeVersion,
  shippedNativeFunctions,
} from './nativeModuleContract';

const root = resolve(__dirname, '../../../../..');

test.each(NATIVE_MODULES)('$spec matches $native and every $release release', ({ module, release, spec, native }) => {
  const releases = shippedNativeFunctions(root, release, native).filter(
    shipped => module !== 'ClerkExpo' || shipped.bridgeVersion === NATIVE_BRIDGE_VERSION,
  );
  expect(nativeModuleContractErrors({ root, module, spec, native, releases })).toEqual([]);
});

test.each(NATIVE_MODULES.filter(({ module }) => module === 'ClerkExpo'))(
  '$native exports the bridge version @clerk/expo expects',
  ({ native }) => {
    expect(parseBridgeVersion(readFileSync(join(root, native), 'utf8'))).toBe(NATIVE_BRIDGE_VERSION);
  },
);
