import '@clerk/internal-mobile-e2e/testing/git-env';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFixture, mustStep, nativeInputs, simulatorArch } from '../src/fixture.ts';
import { host, metroPort, withCleanup } from '../src/host.ts';
import { devClientEntry } from '../specs/app.ts';
import { selectBackend } from '@clerk/internal-mobile-e2e/core/devices';
import { encodeLaunchArguments } from '@clerk/internal-mobile-e2e/specs/support/launch';
import {
  VerifyFailure,
  type BuildKey,
  type LaunchId,
  type PublishableKey,
  type RunId,
  type ScratchPath,
  type StorageScope,
} from '@clerk/internal-mobile-e2e/core/types';
import { localAndroidBackend } from '../src/platform/android/local.ts';
import { localIosBackend } from '../src/platform/ios/local.ts';

const WORKTREE = join(import.meta.dirname, '..', '..', '..');

describe('nativeInputs', () => {
  it('rebuilds the dev client for the native code of its own platform and for the fixture config, and not for the other platform', () => {
    for (const input of [
      'packages/expo-native-components/ios',
      'packages/expo-native-components/app.plugin.js',
      'packages/expo-native-components/src/specs',
      'packages/expo/app.plugin.js',
      'integration/templates/expo-native/app.json',
      'integration/templates/expo-native/modules',
    ]) {
      assert.ok(nativeInputs('ios').includes(input), input);
    }
    assert.ok(nativeInputs('android').includes('packages/expo-native-components/android'));
    assert.deepEqual(
      nativeInputs('ios').filter(input => input.endsWith('/android')),
      [],
    );
    assert.deepEqual(
      nativeInputs('android').filter(input => input.endsWith('/ios')),
      [],
    );
    assert.deepEqual(
      [...nativeInputs('ios'), ...nativeInputs('android')].filter(
        input => /^packages\/[^/]+\/src\//.test(input) && input !== 'packages/expo-native-components/src/specs',
      ),
      [],
    );
  });

  it('names only paths this repository has, so a moved directory cannot stop triggering a rebuild unseen', () => {
    for (const input of new Set([...nativeInputs('ios'), ...nativeInputs('android')]))
      assert.ok(existsSync(join(WORKTREE, input)), input);
  });
});

describe('the iOS build of the test app', () => {
  it('compiles for the one architecture that a simulator on this machine runs', async () => {
    assert.equal(simulatorArch('arm64'), 'arm64');
    assert.equal(simulatorArch('x64'), 'x86_64');
    const worktree = mkdtempSync(join(tmpdir(), 'verify-fixture-'));
    const fixture = join(worktree, 'fixture');
    mkdirSync(join(worktree, 'node_modules'));
    mkdirSync(join(fixture, 'node_modules'), { recursive: true });
    mkdirSync(join(fixture, 'ios'));
    writeFileSync(join(fixture, 'ios', '.verify-native-project'), 'dev-client k1');
    const ran: (readonly string[])[] = [];
    await buildFixture(
      { platform: 'ios', product: 'dev-client', nativeKey: 'k1', buildPackages: false, progress: () => undefined },
      { worktree, fixture, must: async (what, command, args) => void ran.push([what, command, ...args]) },
    );
    assert.deepEqual(ran, [
      [
        'xcodebuild',
        'xcodebuild',
        'build',
        '-quiet',
        '-workspace',
        'ios/ClerkExpoNativeBuildFixture.xcworkspace',
        '-scheme',
        'ClerkExpoNativeBuildFixture',
        '-configuration',
        'Debug',
        '-sdk',
        'iphonesimulator',
        '-derivedDataPath',
        join(fixture, 'ios', 'build'),
        'CODE_SIGN_IDENTITY=-',
        process.arch === 'arm64' ? 'ARCHS=arm64' : 'ARCHS=x86_64',
      ],
    ]);
  });
});

describe('a step of the test app build', () => {
  it('runs without the Clerk and agent keys of the environment, and with the rest of it', async () => {
    const scratch = mkdtempSync(join(tmpdir(), 'verify-build-step-'));
    const before = { ...process.env };
    const set = {
      MOBILE_VERIFICATION_PLATFORM_API_KEY: 'ak_platform',
      MOBILE_VERIFICATION_PLATFORM_API_KEY_FILE: '/home/x/key',
      MOBILE_VERIFICATION_PLATFORM_API_KEY_REFERENCE: 'op://vault/item',
      CLERK_SECRET_KEY: 'sk_test_instance',
      AI_GATEWAY_API_KEY: 'vck_gateway',
      AI_GATEWAY_API_KEY_FILE: '/home/x/gateway',
      VERIFY_BUILD_STEP_MARK: 'kept',
    };
    Object.assign(process.env, set);
    try {
      await mustStep('print the environment', 'sh', ['-c', 'env > "$SEEN"'], scratch, { SEEN: join(scratch, 'env') });
      const seen = readFileSync(join(scratch, 'env'), 'utf8').split('\n');
      assert.deepEqual(
        seen.filter(line => Object.keys(set).includes(line.split('=')[0]!)),
        ['VERIFY_BUILD_STEP_MARK=kept'],
      );
    } finally {
      for (const name of Object.keys(process.env)) if (!(name in before)) delete process.env[name];
      Object.assign(process.env, before);
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});

describe('the clerk-expo host', () => {
  it('says what a machine without the device would need', () => {
    const empty = mkdtempSync(join(tmpdir(), 'verify-expo-host-'));
    const elsewhere = {
      ...host,
      backends: [
        localIosBackend({ os: 'linux' }),
        localAndroidBackend({ machine: { os: 'linux', arch: 'x64', home: empty, env: {}, kvm: join(empty, 'kvm') } }),
      ],
    };
    assert.throws(
      () => selectBackend(elsewhere, 'ios', undefined, null),
      (error: VerifyFailure) =>
        error.code === 'UNSUPPORTED' &&
        /^no ios backend runs on this machine \(local: the iOS simulator needs macOS and this machine runs linux/.test(
          error.message,
        ) &&
        error.fix === 'run on a Mac with Xcode',
    );
    assert.throws(
      () => selectBackend(elsewhere, 'android', undefined, null),
      (error: VerifyFailure) =>
        error.code === 'UNSUPPORTED' &&
        /^no android backend runs on this machine \(local: there is no .*kvm/.test(error.message),
    );
  });

  it('names the home links the fixture shows, and no other', () => {
    const screens = join(WORKTREE, 'integration', 'templates', 'expo-native', 'screens');
    const homeLinkIds = (text: string): string[] =>
      [...text.matchAll(/'(e2e\.home\.[A-Za-z]+)'/g)].map(match => match[1] ?? '').sort();
    const shown = homeLinkIds(
      ['Home.tsx', 'destinations.ts'].map(file => readFileSync(join(screens, file), 'utf8')).join('\n'),
    );
    assert.ok(shown.length > 0);
    assert.deepEqual(homeLinkIds(readFileSync(join(import.meta.dirname, '..', 'specs', 'native.ts'), 'utf8')), shown);
  });
});

describe('metroPort', () => {
  it('gives every lane on the Mac its own port', () => {
    const ports = [
      ...[1, 2, 3, 4].map(slot => metroPort({ platform: 'ios', slot })),
      ...[1, 2].map(slot => metroPort({ platform: 'android', slot })),
    ];
    assert.deepEqual(ports, [8082, 8083, 8084, 8085, 8086, 8087]);
  });
});

describe('devClientEntry', () => {
  it('opens the iOS dev client on the lane Metro with the dev menu out of the way', () => {
    const entry = devClientEntry('ios', 'http://localhost:8083');
    assert.equal(entry.kind, 'dev-client');
    if (entry.kind !== 'dev-client') return;
    assert.deepEqual(entry.launchArguments.slice(0, 2), ['--initialUrl', 'http://localhost:8083']);
    assert.ok(entry.launchArguments.includes('-EXDevMenuIsOnboardingFinished'));
    assert.equal(entry.openLink, null);
  });

  it('opens the Android dev client through the exp+ link to the lane Metro', () => {
    const entry = devClientEntry('android', 'http://localhost:8086');
    assert.equal(entry.kind, 'dev-client');
    if (entry.kind !== 'dev-client') return;
    assert.equal(
      entry.openLink,
      'exp+clerk-expo-native-build-fixture://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8086',
    );
    assert.deepEqual(entry.launchArguments, []);
  });

  it('keeps the iOS dev-client arguments compatible with the verify launch arguments', () => {
    const verify = encodeLaunchArguments('ios', {
      verifyPublishableKey: 'pk_test_x' as PublishableKey,
      verifyRunId: 'r20261003-000000-abcd' as RunId,
      verifyStorageScope: 'aa' as StorageScope,
      verifyLaunchId: 'bb' as LaunchId,
    });
    const entry = devClientEntry('ios', 'http://localhost:8082');
    if (entry.kind !== 'dev-client') return assert.fail('not a dev client');
    const keys = new Set([...entry.launchArguments, ...verify].filter(arg => arg.startsWith('-')));
    assert.equal(
      keys.size,
      entry.launchArguments.filter(a => a.startsWith('-')).length + verify.filter(a => a.startsWith('-')).length,
    );
  });
});

describe('withCleanup', () => {
  it('stops exactly what the failed call started, then rethrows', async () => {
    const stopped: string[][] = [];
    await assert.rejects(
      withCleanup(
        names => stopped.push([...names]),
        async started => {
          started.names.push('watch', 'metro-8082');
          throw new Error('warm-up failed');
        },
        () => undefined,
      ),
      /warm-up failed/,
    );
    assert.deepEqual(stopped, [['watch', 'metro-8082']]);
  });

  it('stops nothing when the call succeeds or started nothing', async () => {
    const stopped: string[][] = [];
    assert.equal(
      await withCleanup(
        names => stopped.push([...names]),
        async started => {
          started.names.push('watch');
          return 7;
        },
        () => undefined,
      ),
      7,
    );
    await assert.rejects(
      withCleanup(
        names => stopped.push([...names]),
        async () => {
          throw new Error('refused');
        },
        () => undefined,
      ),
    );
    assert.deepEqual(stopped, []);
  });
});

describe('VERIFY_PREBUILT_APP', () => {
  it('copies a prebuilt app bundle without running fixture builds', async () => {
    const work = mkdtempSync(join(tmpdir(), 'verify-expo-prebuilt-'));
    const prebuilt = join(work, 'ClerkExpoNativeBuildFixture.app');
    mkdirSync(prebuilt, { recursive: true });
    writeFileSync(join(prebuilt, 'main.jsbundle'), 'fake-bundle');
    const before = process.env.VERIFY_PREBUILT_APP;
    process.env.VERIFY_PREBUILT_APP = prebuilt;
    try {
      const built = await host.build('ios', 'ios-0000' as BuildKey, join(work, 'out') as ScratchPath, () => undefined);
      assert.equal(built.platform, 'ios');
      assert.ok(built.path !== null);
      assert.equal(readFileSync(join(built.path, 'main.jsbundle'), 'utf8'), 'fake-bundle');
    } finally {
      if (before === undefined) delete process.env.VERIFY_PREBUILT_APP;
      else process.env.VERIFY_PREBUILT_APP = before;
      rmSync(work, { recursive: true, force: true });
    }
  });

  it('fails with NOT_READY when VERIFY_PREBUILT_APP does not exist', async () => {
    const work = mkdtempSync(join(tmpdir(), 'verify-expo-prebuilt-missing-'));
    const missing = join(work, 'missing.apk');
    const before = process.env.VERIFY_PREBUILT_APP;
    process.env.VERIFY_PREBUILT_APP = missing;
    try {
      await assert.rejects(
        host.build('android', 'android-0000' as BuildKey, join(work, 'out') as ScratchPath, () => undefined),
        (error: VerifyFailure) => error.code === 'NOT_READY' && error.message.includes(missing),
      );
    } finally {
      if (before === undefined) delete process.env.VERIFY_PREBUILT_APP;
      else process.env.VERIFY_PREBUILT_APP = before;
      rmSync(work, { recursive: true, force: true });
    }
  });
});
