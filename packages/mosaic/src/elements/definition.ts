import type { ReactElement, ReactNode } from 'react';

import type { ComponentName, MountableComponents } from './root/root';

/** Content the host renders: `mount` gets an empty node once it is placed, `unmount` gets it back on removal. */
export interface HostContent {
  mount: (el: HTMLDivElement) => void;
  unmount?: (el: HTMLDivElement) => void;
}

type Primitive = string | number | bigint | boolean | symbol | null | undefined;

/** `Value` with every React node in it, at any depth, replaced by `Node`. Functions are kept as they are. */
export type WithContent<Value, Node> = Value extends Primitive
  ? Value
  : Value extends (...args: never[]) => unknown
    ? Value
    : Value extends readonly (infer Item)[]
      ? WithContent<Item, Node>[]
      : Value extends ReactElement | Iterable<ReactNode> | PromiseLike<unknown>
        ? Node
        : { [Key in keyof Value]: WithContent<Value[Key], Node> };

type NotNode = Primitive | readonly unknown[] | ((...args: never[]) => unknown);
type IsNode<Value> = [
  Extract<Exclude<Value, NotNode>, ReactElement | Iterable<ReactNode> | PromiseLike<unknown>>,
] extends [never]
  ? false
  : true;

/** Every dotted path in `Value` that holds a React node. Arrays are stepped through, as `mapPaths` does. */
export type ContentPath<Value> = Value extends readonly (infer Item)[]
  ? ContentPath<Item>
  : Value extends NotNode
    ? never
    : {
        [Key in keyof Value & string]-?: IsNode<Value[Key]> extends true
          ? Key
          : `${Key}.${ContentPath<NonNullable<Value[Key]>>}`;
      }[keyof Value & string];

type Matching<Pattern extends string> = Pattern extends `${infer Head}*${infer Tail}`
  ? `${Head}${string}${Matching<Tail>}`
  : Pattern;
type Uncovered<Value, Paths extends readonly string[]> = Exclude<ContentPath<Value>, Matching<Paths[number]>>;

/**
 * Checks at compile time that `paths` name every React node in `Value`, where `*` stands for any key.
 *
 * @example
 * ```ts
 * const paths = contentPaths<ProviderOptions>()(['icons.*', 'profile.userProfileProps.customPages.icon']);
 * ```
 */
export function contentPaths<Value>(): <const Paths extends readonly string[]>(
  paths: Paths & ([Uncovered<Value, Paths>] extends [never] ? unknown : { missing: Uncovered<Value, Paths> }),
) => Paths {
  return paths => paths;
}

/** The spec a prop of type `Value` must have: `content()` for a node, a property naming every node inside it, or any other. */
type SpecFor<Value> =
  IsNode<Value> extends true
    ? { kind: 'content' }
    : [ContentPath<NonNullable<Value>>] extends [never]
      ? Exclude<PropSpec, ContentSpec>
      : { kind: 'property'; content: { readonly [Path in ContentPath<NonNullable<Value>>]: true } };

type KeysOf<Union> = Union extends unknown ? keyof Union : never;
type ValueAt<Union, Key extends PropertyKey> = Union extends unknown
  ? Key extends keyof Union
    ? Union[Key]
    : never
  : never;

/** Every prop of every member of a union of props, each optional: what a host passes without knowing which member it means. */
export type Flat<Union> = { [Key in KeysOf<Union>]?: Exclude<ValueAt<Union, Key>, undefined> };

/**
 * How one component crosses into a custom element. `props` lists every prop the component takes, so
 * a prop added to the component fails to compile until it says how the element reads it. `toProps`
 * turns the flat props a host passes into the component's own.
 *
 * @example
 * ```ts
 * export const waitlist: ElementDefinition<'Waitlist'> = {
 *   tag: 'clerk-waitlist',
 *   component: 'Waitlist',
 *   props: { signInUrl: string(), afterJoinWaitlistUrl: string(), elevation: oneOf(['card', 'flush']), fallback: content() },
 *   toProps: props => props,
 * };
 * ```
 */
export interface ElementDefinition<Name extends ComponentName> {
  tag: `clerk-${string}`;
  component: Name;
  props: { readonly [Key in keyof Flat<MountableComponents[Name]>]-?: SpecFor<Flat<MountableComponents[Name]>[Key]> };
  toProps: (props: Flat<MountableComponents[Name]>) => MountableComponents[Name];
}

/**
 * What a component's element takes in `props`: every prop of the component, with `Content` in place
 * of React nodes. An SDK passes its own content type, such as a Vue `Component`, to type its wrapper.
 */
export type ElementProps<Name extends ComponentName, Content = HostContent> = WithContent<
  Flat<MountableComponents[Name]>,
  Content
>;

/** The props of `Value` that are themselves React nodes, such as `fallback` and `children`. */
export type ContentKeys<Value> = Extract<
  { [Key in keyof Value]-?: IsNode<Value[Key]> extends true ? Key : never }[keyof Value],
  keyof Value
>;

/**
 * Every key of a record that names each key of `Value`, typed as those keys.
 *
 * @example
 * ```ts
 * const names = keysOf<{ a?: string; b: number }>({ a: true, b: true }); // ('a' | 'b')[]
 * ```
 */
export function keysOf<Value>(record: { readonly [Key in keyof Value]-?: true }): (keyof Value & string)[] {
  return Object.keys(record).filter((key): key is keyof Value & string => key in record);
}

type BooleanSpec = { kind: 'boolean'; attribute?: string; inverted?: boolean };
type StringSpec = { kind: 'string'; attribute?: string };
type NumberSpec = { kind: 'number'; attribute?: string };
type EnumSpec = { kind: 'enum'; attribute?: string; values: readonly string[] };
type PropertySpec = { kind: 'property'; content?: Readonly<Record<string, true>> };
type ContentSpec = { kind: 'content' };

export type PropSpec = BooleanSpec | StringSpec | NumberSpec | EnumSpec | PropertySpec | ContentSpec;

/** A prop read from a boolean attribute: present is `true`, or `false` when `inverted`, as for `hide-trigger-label`. */
export function boolean(options: { attribute?: string; inverted?: boolean } = {}): BooleanSpec {
  return { kind: 'boolean', ...options };
}

/** A prop read from a text attribute. It may also take a function, set as a property. */
export function string(options: { attribute?: string } = {}): StringSpec {
  return { kind: 'string', ...options };
}

/** A prop read from a numeric attribute. A value that is not a number is ignored. */
export function number(options: { attribute?: string } = {}): NumberSpec {
  return { kind: 'number', ...options };
}

/** A prop read from an attribute that takes one of `values`. Any other value is ignored. */
export function oneOf(values: readonly string[], options: { attribute?: string } = {}): EnumSpec {
  return { kind: 'enum', values, ...options };
}

/**
 * A prop set only as a property: an object, an array or a function. `content` names every path in it
 * that holds a React node, and the compiler requires each one.
 *
 * @example
 * ```ts
 * customMenuItems: property({ icon: true }),
 * ```
 */
export function property(): { kind: 'property' };
export function property<const Content extends Readonly<Record<string, true>>>(
  content: Content,
): { kind: 'property'; content: Content };
export function property(content?: Readonly<Record<string, true>>): PropertySpec {
  return content ? { kind: 'property', content } : { kind: 'property' };
}

/** A prop that is itself a React node, such as `fallback` or `children`. */
export function content(): ContentSpec {
  return { kind: 'content' };
}

/** The attribute a prop is read from: its own name, or its prop name in kebab case. */
export function attributeOf(prop: string, spec: PropSpec): string | undefined {
  if (spec.kind === 'property' || spec.kind === 'content') {
    return undefined;
  }
  return spec.attribute ?? prop.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
}

/** Every attribute the schema reads. */
export function attributesOf(schema: Readonly<Record<string, PropSpec>>): string[] {
  return Object.entries(schema).flatMap(([prop, spec]) => attributeOf(prop, spec) ?? []);
}

/** Props read from attributes, with each prop set in `props` winning over its attribute. */
export function readProps(
  schema: Readonly<Record<string, PropSpec>>,
  attribute: (name: string) => string | null,
  props: object,
): Record<string, unknown> {
  const fromAttributes: Record<string, unknown> = {};
  for (const [prop, spec] of Object.entries(schema)) {
    const name = attributeOf(prop, spec);
    const value = name === undefined ? undefined : parse(spec, attribute(name));
    if (value !== undefined) {
      fromAttributes[prop] = value;
    }
  }
  const own = Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
  return { ...fromAttributes, ...own };
}

/** Every path in the schema that holds a React node: `fallback`, or `customMenuItems.icon` for the node in each item. */
export function contentPathsOf(schema: Readonly<Record<string, PropSpec>>): string[] {
  return Object.entries(schema).flatMap(([prop, spec]) => {
    if (spec.kind === 'content') {
      return [prop];
    }
    if (spec.kind === 'property') {
      return Object.keys(spec.content ?? {}).map(path => `${prop}.${path}`);
    }
    return [];
  });
}

/**
 * Returns `value` with `replace` applied at each path. A path steps into each item of an array it
 * meets, and `*` steps into every value of an object. Nothing else is copied.
 */
export function mapPaths(value: unknown, paths: readonly string[], replace: (node: unknown) => unknown): unknown {
  return paths.reduce((current, path) => mapPath(current, path.split('.'), replace), value);
}

function mapPath(value: unknown, keys: readonly string[], replace: (node: unknown) => unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(item => mapPath(item, keys, replace));
  }
  const [key, ...rest] = keys;
  if (key === undefined) {
    return value === undefined ? value : replace(value);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  const entries = Object.entries(value);
  if (key === '*') {
    return Object.fromEntries(entries.map(([name, item]) => [name, mapPath(item, rest, replace)]));
  }
  if (!(key in value)) {
    return value;
  }
  return Object.fromEntries(entries.map(([name, item]) => [name, name === key ? mapPath(item, rest, replace) : item]));
}

/** Whether `value` is content the host renders, as an element's props carry it. */
export function isHostContent(value: unknown): value is HostContent {
  return typeof value === 'object' && value !== null && 'mount' in value && typeof value.mount === 'function';
}

function parse(spec: PropSpec, value: string | null): unknown {
  if (value === null) {
    return undefined;
  }
  switch (spec.kind) {
    case 'boolean':
      return !spec.inverted;
    case 'string':
      return value;
    case 'number': {
      const number = Number(value);
      return value.trim() === '' || Number.isNaN(number) ? undefined : number;
    }
    case 'enum':
      return spec.values.find(candidate => candidate === value);
    case 'property':
    case 'content':
      return undefined;
  }
}
