import { execFileSync } from 'node:child_process';
import * as path from 'node:path';

import type { AccountlessApplication } from '@clerk/backend';

import { constants, TRUSTED_OVERRIDES } from '../constants';
import { PKGLAB } from '../presets/utils';
import { createLogger, fs } from '../scripts';
import { application } from './application';
import type { EnvironmentConfig } from './environment';
import type { Helpers } from './helpers';
import { hash, helpers } from './helpers';

export type ApplicationConfig = ReturnType<typeof applicationConfig>;
type Scripts = { dev: string; build: string; setup: string; serve: string };

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const INHERITED_PNPM_SETTINGS = [
  'minimumReleaseAge',
  'minimumReleaseAgeExclude',
  'trustPolicy',
  'trustPolicyExclude',
  'blockExoticSubdeps',
] as const;

let rootPnpmSettings: Record<string, unknown> | undefined;
const getRootPnpmSettings = () => {
  rootPnpmSettings ??= Object.fromEntries(
    INHERITED_PNPM_SETTINGS.map(key => {
      const value = execFileSync('pnpm', ['config', 'get', key, '--json'], { cwd: REPO_ROOT, encoding: 'utf-8' });
      return [key, JSON.parse(value)];
    }),
  );
  return rootPnpmSettings;
};

export const applicationConfig = () => {
  let name = '';
  let serverUrl = '';
  let template: string;
  const files = new Map<string, string>();
  const scripts: Scripts = { dev: 'pnpm dev', serve: 'pnpm serve', build: 'pnpm build', setup: 'pnpm install' };
  const envFormatters = { public: (key: string) => key, private: (key: string) => key };
  const logger = createLogger({ prefix: 'appConfig', color: 'yellow' });
  const dependencies = new Map<string, string>();
  const self = {
    clone: () => {
      const clone = applicationConfig();
      clone.setName(name);
      clone.setEnvFormatter('public', envFormatters.public);
      clone.setEnvFormatter('private', envFormatters.private);
      if (template) {
        clone.useTemplate(template);
      }
      dependencies.forEach((v, k) => clone.addDependency(k, v));
      Object.entries(scripts).forEach(([k, v]) => clone.addScript(k as keyof typeof scripts, v));
      files.forEach((v, k) => clone.addFile(k, () => v));
      return clone;
    },
    setName: (_name: string) => {
      name = _name;
      return self;
    },
    setServerUrl: (_serverUrl: string) => {
      serverUrl = _serverUrl;
      return self;
    },
    addFile: (filePath: string, cbOrPath: (helpers: Helpers) => string) => {
      files.set(filePath, cbOrPath(helpers));
      return self;
    },
    removeFile: (filePath: string) => {
      files.set(filePath, '');
      return self;
    },
    useTemplate: (path: string) => {
      template = path;
      return self;
    },
    setEnvFormatter: (type: keyof typeof envFormatters, formatter: typeof envFormatters.public) => {
      envFormatters[type] = formatter;
      return self;
    },
    addScript: (name: keyof typeof scripts, cmd: string) => {
      if (!Object.keys(scripts).includes(name)) {
        throw new Error(`Invalid script name: ${name}, must be one of ${Object.keys(scripts).join(', ')}`);
      }
      scripts[name] = cmd;
      return self;
    },
    /**
     * Adds a dependency to the template's `package.json` file. If the version is undefined, the dependency is not added. If the dependency already exists, the version is overwritten.
     */
    addDependency: (name: string, version: string | undefined) => {
      if (version) {
        dependencies.set(name, version);
      }
      return self;
    },
    /**
     * Creates a new application directory and copies the template files (and any overrides) to it.
     * The application directory is created in the `constants.TMP_DIR` directory.
     */
    commit: async (opts?: { stableHash?: string }) => {
      const { stableHash } = opts || {};
      logger.info(`Creating project "${name}"`);

      const appDirName = stableHash || `${name}__${Date.now()}__${hash()}`;
      const appDirPath = path.resolve(constants.TMP_DIR, appDirName);

      // Copy template files
      if (template) {
        logger.info(`Copying template "${path.basename(template)}" -> ${appDirPath}`);
        await fs.ensureDir(appDirPath);
        await fs.copy(template, appDirPath, { overwrite: true, filter: (p: string) => !p.includes('node_modules') });
      }

      await Promise.all(
        [...files]
          .filter(([, contents]) => !contents)
          .map(async ([pathname]) => {
            const dest = path.resolve(appDirPath, pathname);
            logger.info(`Deleting file ${dest}`);
            await fs.remove(dest);
          }),
      );

      // Create individual files
      await Promise.all(
        [...files]
          .filter(([, contents]) => contents)
          .map(async ([pathname, contents]) => {
            const dest = path.resolve(appDirPath, pathname);
            logger.info(`Copying file "${pathname}" -> ${dest}`);
            await fs.ensureFile(dest);
            await fs.writeFile(dest, contents);
          }),
      );

      // When E2E_SDK_SOURCE=latest, install pkglab deps from npm instead of local registry
      const usePkglab = process.env.E2E_SDK_SOURCE !== 'latest';
      const npmDeps = [...dependencies.entries()]
        .filter(([, version]) => version !== PKGLAB)
        .concat(
          usePkglab
            ? []
            : [...dependencies.entries()].filter(([, version]) => version === PKGLAB).map(([name]) => [name, 'latest']),
        );
      const packageJsonPath = path.resolve(appDirPath, 'package.json');
      const contents = await fs.readJSON(packageJsonPath);
      if (npmDeps.length > 0) {
        logger.info(`Modifying dependencies in "${packageJsonPath}"`);
        contents.dependencies = { ...contents.dependencies, ...Object.fromEntries(npmDeps) };
      }
      const templateOverrides = contents.pnpm?.overrides ?? {};
      delete contents.pnpm;
      contents.packageManager ??= (await fs.readJSON(path.join(REPO_ROOT, 'package.json'))).packageManager;
      await fs.writeJSON(packageJsonPath, contents, { spaces: 2 });

      const rootSettings = getRootPnpmSettings();
      const installsFromPkglab = usePkglab && [...dependencies.values()].includes(PKGLAB);
      await fs.writeJSON(
        path.join(appDirPath, 'pnpm-workspace.yaml'),
        {
          ...rootSettings,
          trustPolicyExclude: [
            ...((rootSettings.trustPolicyExclude as string[] | undefined) ?? []),
            ...(installsFromPkglab ? ['@clerk/*'] : []),
          ],
          overrides: { ...templateOverrides, ...TRUSTED_OVERRIDES },
        },
        { spaces: 2 },
      );

      return application(self, appDirPath, appDirName, serverUrl);
    },
    setEnvWriter: () => {
      throw new Error('not implemented');
    },
    get name() {
      return name;
    },
    get scripts() {
      return scripts;
    },
    get pkglabDependencies() {
      return [...dependencies.entries()].filter(([, version]) => version === PKGLAB).map(([name]) => name);
    },
    get template() {
      return template;
    },
    get copyKeylessToEnv() {
      const writer = async (appDir: string) => {
        const CONFIG_PATH = path.join(appDir, '.clerk', '.tmp', 'keyless.json');
        try {
          const fileAsString = await fs.readFile(CONFIG_PATH, { encoding: 'utf-8' });
          const maybeAccountlessApplication: AccountlessApplication = JSON.parse(fileAsString);
          if (maybeAccountlessApplication.publishableKey) {
            await fs.writeFile(
              path.join(appDir, '.env'),
              `${envFormatters.public('CLERK_PUBLISHABLE_KEY')}=${maybeAccountlessApplication.publishableKey}\n` +
                `${envFormatters.private('CLERK_SECRET_KEY')}=${maybeAccountlessApplication.secretKey}`,
              {
                flag: 'a',
              },
            );
          }
        } catch (e) {
          throw new Error('unable to copy keys from .clerk/', e);
        }
      };
      return writer;
    },
    get envWriter() {
      const defaultWriter = async (appDir: string, env: EnvironmentConfig) => {
        // Create env files
        const envDest = path.join(appDir, '.env');
        await fs.ensureFile(envDest);
        logger.info(`Creating env file ".env" -> ${envDest}`);
        await fs.writeFile(
          path.join(appDir, '.env'),
          [...env.publicVariables]
            .filter(([_, v]) => v)
            .map(([k, v]) => `${envFormatters.public(k)}=${v}`)
            .join('\n') +
            '\n' +
            [...env.privateVariables]
              .filter(([_, v]) => v)
              .map(([k, v]) => `${envFormatters.private(k)}=${v}`)
              .join('\n') +
            '\n',
        );
      };
      return defaultWriter;
    },
  };

  return self;
};
