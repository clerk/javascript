import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- CJS plugin, no ESM export
const { withClerkExpoNativeComponents } = require('../../app.plugin.js')._testing;

const applyMod = (config, platform, mod, modResults, modRequest = {}) =>
  config.mods[platform][mod]({ ...config, modRequest, modResults });

describe('withClerkExpoNativeComponents', () => {
  let clerkExpoDir;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    clerkExpoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clerk-expo-'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(clerkExpoDir, { recursive: true, force: true });
  });

  describe('Podfile.properties.json', () => {
    let propertiesPath;
    let config;

    beforeEach(() => {
      propertiesPath = path.join(clerkExpoDir, 'Podfile.properties.json');
      config = withClerkExpoNativeComponents({ name: 'test', slug: 'test' }, {}, () => null);
    });

    const run = () => applyMod(config, 'ios', 'dangerous', {}, { platformProjectRoot: clerkExpoDir });

    test.each(['{"expo.jsEngine":"hermes",', '[]', 'null'])('leaves invalid content untouched (%s)', async content => {
      fs.writeFileSync(propertiesPath, content);

      await expect(run()).rejects.toThrow('Podfile.properties.json');
      expect(fs.readFileSync(propertiesPath, 'utf8')).toBe(content);
    });

    test('propagates read failures without overwriting the file', async () => {
      const content = '{"expo.jsEngine":"hermes"}';
      fs.writeFileSync(propertiesPath, content);
      const error = Object.assign(new Error('Permission denied'), { code: 'EACCES' });
      vi.spyOn(fs, 'readFileSync').mockImplementationOnce(() => {
        throw error;
      });

      await expect(run()).rejects.toThrow(error);
      expect(fs.readFileSync(propertiesPath, 'utf8')).toBe(content);
    });

    test('creates a missing file with the minimum deployment target', async () => {
      await run();

      expect(JSON.parse(fs.readFileSync(propertiesPath, 'utf8'))).toEqual({ 'ios.deploymentTarget': '17.0' });
    });

    test.each([
      ['16.0', '17.0'],
      ['18.0', '18.0'],
    ])('preserves other settings when the deployment target is %s', async (target, expected) => {
      fs.writeFileSync(propertiesPath, JSON.stringify({ 'expo.jsEngine': 'hermes', 'ios.deploymentTarget': target }));

      await run();

      expect(JSON.parse(fs.readFileSync(propertiesPath, 'utf8'))).toEqual({
        'expo.jsEngine': 'hermes',
        'ios.deploymentTarget': expected,
      });
    });
  });

  test('reports the installed @clerk/expo version on iOS and Android', async () => {
    const config = withClerkExpoNativeComponents({ name: 'test', slug: 'test' }, {}, () => ({
      dir: clerkExpoDir,
      version: '4.8.0',
    }));

    const infoPlist = await applyMod(config, 'ios', 'infoPlist', {});
    const gradleProperties = await applyMod(config, 'android', 'gradleProperties', [
      { type: 'property', key: 'clerkExpo.hostSdkVersion', value: '4.7.0' },
    ]);

    expect(infoPlist.modResults.ClerkExpoVersion).toBe('4.8.0');
    expect(gradleProperties.modResults).toEqual([
      { type: 'property', key: 'clerkExpo.hostSdkVersion', value: '4.8.0' },
    ]);
  });

  test('throws when the installed @clerk/expo still bundles the native module', () => {
    fs.writeFileSync(path.join(clerkExpoDir, 'expo-module.config.json'), '{}');

    expect(() =>
      withClerkExpoNativeComponents({ name: 'test', slug: 'test' }, {}, () => ({
        dir: clerkExpoDir,
        version: '4.7.1',
      })),
    ).toThrow('@clerk/expo@4.7.1 still bundles the Clerk native module');
  });
});
