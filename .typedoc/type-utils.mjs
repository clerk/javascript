// @ts-check — JSDoc-typed plugin helpers shared between custom-theme.mjs and extract-methods.mjs.

import { ReflectionFlag, ReflectionFlags } from 'typedoc';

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
export function isObjectLikeUnionArm(t) {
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
 * Mark each merged union property optional unless every object-like arm requires it. Optional rows are shallow copies, so other pages that render the same reflection keep its flag.
 *
 * @param {import('typedoc').DeclarationReflection[]} merged
 * @param {Array<import('typedoc').DeclarationReflection[] | undefined>} armProperties One entry per object-like union arm.
 * @returns {import('typedoc').DeclarationReflection[]}
 */
export function markOptionalUnlessRequiredInEveryArm(merged, armProperties) {
  return merged.map(prop => {
    const requiredInEveryArm = armProperties.every(arm =>
      arm?.some(p => p.name === prop.name && !p.flags.isOptional && !propertyReflectionTypeIsNever(p)),
    );
    if (requiredInEveryArm || prop.flags.isOptional) {
      return prop;
    }
    const flags = new ReflectionFlags();
    flags.flags = prop.flags.flags;
    flags.setFlag(ReflectionFlag.Optional, true);
    return Object.assign(Object.create(Object.getPrototypeOf(prop)), prop, { flags });
  });
}
