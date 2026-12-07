import { type ByRoleMatcher, type ByRoleOptions, screen, within } from '@testing-library/react';

type Name = string | RegExp;

/**
 * One way to find an element. Calling it returns the single match and throws when there is none
 * or more than one; `maybe` returns null when there is none, `all` returns every match, and `wait`
 * resolves once the match appears.
 */
export interface Query<Arg> {
  (arg?: Arg): HTMLElement;
  maybe(arg?: Arg): HTMLElement | null;
  all(arg?: Arg): HTMLElement[];
  wait(arg?: Arg): Promise<HTMLElement>;
}

const roles = [
  'alert',
  'alertdialog',
  'application',
  'button',
  'cell',
  'checkbox',
  'columnheader',
  'combobox',
  'dialog',
  'form',
  'grid',
  'gridcell',
  'group',
  'heading',
  'img',
  'link',
  'list',
  'listbox',
  'listitem',
  'main',
  'menu',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'navigation',
  'option',
  'progressbar',
  'radio',
  'radiogroup',
  'region',
  'row',
  'rowgroup',
  'rowheader',
  'searchbox',
  'separator',
  'slider',
  'spinbutton',
  'status',
  'switch',
  'tab',
  'table',
  'tablist',
  'tabpanel',
  'textbox',
  'toolbar',
  'tooltip',
  'treegrid',
] as const;

/**
 * A role query. `hidden` on each variant also finds elements a user cannot reach: inside an
 * `inert` subtree, `hidden`, or `aria-hidden`.
 */
export interface RoleQuery extends Query<Name> {
  hidden(name?: Name): HTMLElement;
  maybe: Query<Name>['maybe'] & { hidden(name?: Name): HTMLElement | null };
  all: Query<Name>['all'] & { hidden(name?: Name): HTMLElement[] };
  wait: Query<Name>['wait'] & { hidden(name?: Name): Promise<HTMLElement> };
}

type Role = (typeof roles)[number];

export type Queries = { [R in Role]: RoleQuery } & {
  /** Finds by visible text. */
  text: Query<Name>;
  /** Finds a form field by its label. */
  labeled: Query<Name>;
  /** The same queries, scoped to an element. */
  within(element: HTMLElement): Queries;
};

/**
 * Queries the page the way a user finds things: by role and accessible name, by label, or by text.
 * The name matches the whole accessible name; pass a RegExp to match part of it. Role queries skip
 * elements inside an `inert` subtree, which a user cannot reach.
 *
 * @example
 * ```ts
 * await click(query.button('Open account menu'));
 * await click(query.menuitem('Sign out'));
 * expect(query.dialog.maybe('Account')).toBeNull();
 * const row = query.within(query.row(/ada@example.com/));
 * ```
 */
export const query: Queries = queriesFor(screen);

type BoundQueries = Pick<
  typeof screen,
  | 'getByRole'
  | 'queryByRole'
  | 'queryAllByRole'
  | 'findByRole'
  | 'getByText'
  | 'queryByText'
  | 'queryAllByText'
  | 'findByText'
  | 'getByLabelText'
  | 'queryByLabelText'
  | 'queryAllByLabelText'
  | 'findByLabelText'
>;

function queriesFor(bound: BoundQueries): Queries {
  const byRole = mapRoles(role => roleQuery(bound, role));
  return {
    ...byRole,
    text: createQuery({
      get: name => bound.getByText(name ?? /.*/),
      maybe: name => bound.queryByText(name ?? /.*/),
      all: name => bound.queryAllByText(name ?? /.*/),
      wait: name => bound.findByText(name ?? /.*/),
    }),
    labeled: createQuery({
      get: name => bound.getByLabelText(name ?? /.*/),
      maybe: name => bound.queryByLabelText(name ?? /.*/),
      all: name => bound.queryAllByLabelText(name ?? /.*/),
      wait: name => bound.findByLabelText(name ?? /.*/),
    }),
    within: element => queriesFor(within(element)),
  };
}

function roleQuery(bound: BoundQueries, role: ByRoleMatcher): RoleQuery {
  const options = (name: Name | undefined, hidden: boolean): ByRoleOptions => ({
    hidden,
    name: (accessibleName, element) => (hidden || !element.closest('[inert]')) && matchesName(name, accessibleName),
  });
  const variants = (hidden: boolean) => ({
    get: (name?: Name) => bound.getByRole(role, options(name, hidden)),
    maybe: (name?: Name) => bound.queryByRole(role, options(name, hidden)),
    all: (name?: Name) => bound.queryAllByRole(role, options(name, hidden)),
    wait: (name?: Name) => bound.findByRole(role, options(name, hidden)),
  });
  const shown = variants(false);
  const hidden = variants(true);
  return Object.assign((name?: Name) => shown.get(name), {
    hidden: hidden.get,
    maybe: Object.assign(shown.maybe, { hidden: hidden.maybe }),
    all: Object.assign(shown.all, { hidden: hidden.all }),
    wait: Object.assign(shown.wait, { hidden: hidden.wait }),
  });
}

function matchesName(name: Name | undefined, accessibleName: string) {
  if (name === undefined) {
    return true;
  }
  return typeof name === 'string' ? accessibleName === name : accessibleName.search(name) !== -1;
}

function createQuery<Arg>(by: {
  get: (arg?: Arg) => HTMLElement;
  maybe: (arg?: Arg) => HTMLElement | null;
  all: (arg?: Arg) => HTMLElement[];
  wait: (arg?: Arg) => Promise<HTMLElement>;
}): Query<Arg> {
  return Object.assign((arg?: Arg) => by.get(arg), { maybe: by.maybe, all: by.all, wait: by.wait });
}

function mapRoles<T>(build: (role: Role) => T): { [R in Role]: T } {
  const entries = new Map(roles.map(role => [role, build(role)]));
  return Object.fromEntries(entries) as { [R in Role]: T };
}
