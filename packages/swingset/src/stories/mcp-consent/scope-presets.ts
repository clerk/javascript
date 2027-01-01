export const workspaces = ['Clerk', 'Personal', 'Acme Inc'] as const;
export type Workspace = (typeof workspaces)[number];
export const roles = { Clerk: 'Member', Personal: 'Owner', 'Acme Inc': 'Viewer' };
export const restrictions: Partial<Record<Workspace, string>> = {
  Clerk: 'This workspace allows access to apps, metrics and logs. You cannot change its settings.',
  'Acme Inc': 'Your Viewer role only allows you to view apps and metrics.',
};
export const tasks = ['View agent metrics', 'Debug sign-in errors', 'Configure sign-in'] as const;
export type Task = (typeof tasks)[number];

export const levels = ['Read only', 'Developer', 'Full access'] as const;
export type Level = (typeof levels)[number];

const requested = ['user:org:read', 'applications:read', 'application_logs:read', 'applications:manage'] as const;
export type Scope = (typeof requested)[number];
export const labels: Record<Scope, string> = {
  'user:org:read': 'View workspace membership',
  'applications:read': 'View apps and agent metrics',
  'application_logs:read': 'Read application logs',
  'applications:manage': 'Manage apps and sign-in settings',
};
export type Grant = { level: Level; scopes: readonly Scope[] };
export type Choices = Partial<Record<Workspace, Grant>>;

const read = ['user:org:read', 'applications:read'] as const;
export const presets: Record<Level, Grant> = {
  'Read only': { level: 'Read only', scopes: read },
  Developer: { level: 'Developer', scopes: [...read, 'application_logs:read'] },
  'Full access': { level: 'Full access', scopes: requested },
};

export function edited(grant: Grant) {
  const base = presets[grant.level];
  return requested.some(scope => grant.scopes.includes(scope) !== base.scopes.includes(scope));
}

export function countScopes({ scopes }: Grant) {
  return scopes.length === 1 ? '1 scope' : `${scopes.length} scopes`;
}

const maxLevel: Record<Workspace, Level> = {
  Clerk: 'Developer',
  Personal: 'Full access',
  'Acme Inc': 'Read only',
};

export function available(workspace: Workspace, level: Level) {
  const allowed = presets[maxLevel[workspace]].scopes;
  return presets[level].scopes.every(scope => allowed.includes(scope));
}

export function readSummary({ scopes }: Grant) {
  const logs = scopes.includes('application_logs:read');
  if (scopes.includes('applications:read')) {
    return logs ? 'Apps, metrics and logs' : 'Apps and metrics';
  }
  return logs ? 'Workspace and logs' : 'Workspace membership';
}

export function canEdit(grant: Grant) {
  return grant.scopes.includes('applications:manage');
}

export function description(grant: Grant) {
  if (canEdit(grant)) {
    return 'Manage apps, including production settings.';
  }
  if (grant.scopes.length === 1) {
    return 'View workspace membership only.';
  }
  return 'View ' + readSummary(grant).toLowerCase() + '.';
}

const required: Record<Task, Scope> = {
  'View agent metrics': 'applications:read',
  'Debug sign-in errors': 'application_logs:read',
  'Configure sign-in': 'applications:manage',
};

export function refusal(choices: Choices, task: Task, workspace: Workspace) {
  const grant = choices[workspace];
  if (!grant) {
    return 'Claude has no access to this workspace.';
  }
  const scope = required[task];
  if (!grant.scopes.includes(scope)) {
    if (!presets[maxLevel[workspace]].scopes.includes(scope)) {
      return restrictions[workspace];
    }
    return `This action requires ${scope} in ${workspace}.`;
  }
  return undefined;
}
