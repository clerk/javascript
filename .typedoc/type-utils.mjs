// @ts-check — JSDoc-typed plugin helpers shared between custom-theme.mjs and extract-methods.mjs.

import { ReflectionFlag, ReflectionFlags, ReflectionKind } from 'typedoc';

/**
 * Strip one (or, with `{ deep: true }`, all) `OptionalType` layers and return the inner type. Returns `t` unchanged when it isn't an `OptionalType`, or when `t` is nullish.
 *
 * Typed loosely (`Type` ⊕ `SomeType`) so callers in either type domain can use the same helper; the runtime check is structural (`type === 'optional' && 'elementType' in t`).
 *
 * @template {import('typedoc').Type | import('typedoc').SomeType | undefined} T
 * @param {T} t
 * @param {{ deep?: boolean }} [options]
 * @returns {T}
 */
export function unwrapOptional(t, options) {
  let cur = t;
  while (
    cur &&
    typeof cur === 'object' &&
    /** @type {{ type?: string }} */ (cur).type === 'optional' &&
    'elementType' in cur
  ) {
    cur = /** @type {T} */ (/** @type {{ elementType: import('typedoc').Type }} */ (cur).elementType);
    if (!options?.deep) {
      break;
    }
  }
  return cur;
}

/**
 * @param {import('typedoc').DeclarationReflection} prop
 */
export function propertyReflectionTypeIsNever(prop) {
  const ty = unwrapOptional(prop.type, { deep: true });
  return ty?.type === 'intrinsic' && ty.name === 'never';
}

/**
 * Whether a union arm can contribute properties. Literal and primitive arms such as `null`, `undefined` or `false` make the whole value an alternative, not its properties optional. `object` counts, because it accepts a value without any of the other arms' properties.
 *
 * @param {import('typedoc').Type | import('typedoc').SomeType | undefined} t
 */
function isObjectLikeUnionArm(t) {
  const u = unwrapOptional(t);
  if (!u) {
    return false;
  }
  if (u.type === 'literal') {
    return false;
  }
  if (u.type === 'intrinsic') {
    return /** @type {import('typedoc').IntrinsicType} */ (u).name === 'object';
  }
  return true;
}

/**
 * Whether `t` is an object type TypeDoc resolved, even if it declares no properties. Collectors report an empty interface the same way as a reference they cannot resolve, so this tells the two apart.
 *
 * @param {import('typedoc').Type | import('typedoc').SomeType | undefined} t
 * @param {(name: string) => import('typedoc').DeclarationReflection | undefined} findDeclaration
 * @param {Set<number>} [visitedIds]
 * @returns {boolean}
 */
function isResolvedObjectType(t, findDeclaration, visitedIds = new Set()) {
  const u = unwrapOptional(t);
  if (!u) {
    return false;
  }
  if (u.type === 'reflection') {
    return true;
  }
  if (u.type === 'intrinsic') {
    return /** @type {import('typedoc').IntrinsicType} */ (u).name === 'object';
  }
  if (u.type !== 'reference') {
    return false;
  }
  const ref = /** @type {import('typedoc').ReferenceType} */ (u);
  const decl = /** @type {import('typedoc').DeclarationReflection | undefined} */ (
    ref.reflection ?? findDeclaration(ref.name)
  );
  if (!decl || visitedIds.has(decl.id)) {
    return false;
  }
  if (decl.kind === ReflectionKind.Interface || decl.kind === ReflectionKind.Class) {
    return true;
  }
  return isResolvedObjectType(decl.type, findDeclaration, new Set([...visitedIds, decl.id]));
}

/**
 * Collect one union arm, visiting each intersection member once. An arm is complete when every member resolved.
 *
 * @param {import('typedoc').Type | import('typedoc').SomeType} t
 * @param {(t: any) => import('typedoc').DeclarationReflection[] | undefined} collect
 * @param {(name: string) => import('typedoc').DeclarationReflection | undefined} findDeclaration
 * @returns {{ properties: import('typedoc').DeclarationReflection[], isComplete: boolean }}
 */
function collectUnionArm(t, collect, findDeclaration) {
  const u = unwrapOptional(t);
  if (u.type === 'intersection') {
    const members = /** @type {import('typedoc').IntersectionType} */ (u).types.map(inner =>
      collectUnionArm(inner, collect, findDeclaration),
    );
    return {
      properties: members.flatMap(member => member.properties),
      isComplete: members.every(member => member.isComplete),
    };
  }
  const properties = collect(u);
  return {
    properties: properties ?? [],
    isComplete: properties !== undefined || isResolvedObjectType(u, findDeclaration),
  };
}

/**
 * Collect the properties of each object-like union arm. `arms` is every arm, for merging. `requirednessArms` leaves out arms with a member that could not be resolved, for {@link markOptionalUnlessRequiredInEveryArm}: an `Omit` reference TypeDoc leaves unresolved says nothing about which properties are required.
 *
 * @param {import('typedoc').UnionType} union
 * @param {(t: any) => import('typedoc').DeclarationReflection[] | undefined} collect Returns `undefined` for a type it cannot resolve, and an empty list for one it resolved to no properties.
 * @param {(name: string) => import('typedoc').DeclarationReflection | undefined} findDeclaration The lookup `collect` uses when a reference has no `reflection`.
 */
export function collectUnionArms(union, collect, findDeclaration) {
  const collected = union.types.filter(isObjectLikeUnionArm).map(t => collectUnionArm(t, collect, findDeclaration));
  return {
    arms: collected.map(arm => [...new Map(arm.properties.map(p => [p.name, p])).values()]),
    requirednessArms: collected.filter(arm => arm.isComplete).map(arm => arm.properties),
  };
}

/**
 * Mark each merged union property optional unless every object-like arm requires it. Optional rows are shallow copies, so other pages that render the same reflection keep its flag.
 *
 * @param {import('typedoc').DeclarationReflection[]} merged
 * @param {import('typedoc').DeclarationReflection[][]} armProperties One entry per fully collected object-like union arm.
 * @returns {import('typedoc').DeclarationReflection[]}
 */
export function markOptionalUnlessRequiredInEveryArm(merged, armProperties) {
  return merged.map(prop => {
    const requiredInEveryArm = armProperties.every(arm =>
      arm.some(p => p.name === prop.name && !p.flags.isOptional && !propertyReflectionTypeIsNever(p)),
    );
    if (requiredInEveryArm || prop.flags.isOptional) {
      return prop;
    }
    const flags = new ReflectionFlags();
    flags.flags = prop.flags.flags;
    flags.setFlag(ReflectionFlag.Optional, true);
    const copy = Object.create(Object.getPrototypeOf(prop), Object.getOwnPropertyDescriptors(prop));
    copy.flags = flags;
    return copy;
  });
}
