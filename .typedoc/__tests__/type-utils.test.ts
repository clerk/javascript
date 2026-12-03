import {
  DeclarationReflection,
  FileRegistry,
  ProjectReflection,
  ReferenceType,
  ReflectionKind,
  ReflectionType,
} from 'typedoc';
import { describe, expect, it, vi } from 'vitest';

import { collectUnionArms, markOptionalUnlessRequiredInEveryArm } from '../type-utils.mjs';

const project = new ProjectReflection('project', new FileRegistry());
const parent = new DeclarationReflection('Params', ReflectionKind.TypeAlias, project);
const findNothing = () => undefined;
const property = (name: string) => new DeclarationReflection(name, ReflectionKind.Property, parent);

describe('union property merging', () => {
  it('ignores an arm whose properties could not be collected', () => {
    const strategy = property('strategy');
    const collected = { type: 'reference', name: 'EmailCodeConfig' };
    const unresolved = { type: 'reference', name: 'Omit' };
    const union = { type: 'union', types: [collected, unresolved] } as any;

    const { arms, requirednessArms } = collectUnionArms(
      union,
      t => (t === collected ? [strategy] : undefined),
      findNothing,
    );

    expect(arms).toHaveLength(2);
    expect(markOptionalUnlessRequiredInEveryArm([strategy], requirednessArms)[0].flags.isOptional).toBe(false);
  });

  it('ignores an intersection arm with an uncollected member', () => {
    const strategy = property('strategy');
    const collected = { type: 'reference', name: 'EmailCodeConfig' };
    const unresolved = { type: 'reference', name: 'Omit' };
    const partial = { type: 'intersection', types: [{ type: 'reference', name: 'Other' }, unresolved] };
    const union = { type: 'union', types: [collected, partial] } as any;

    const { requirednessArms } = collectUnionArms(
      union,
      t => {
        if (t === collected) {
          return [strategy];
        }
        return t === unresolved ? undefined : [property('other')];
      },
      findNothing,
    );

    expect(markOptionalUnlessRequiredInEveryArm([strategy], requirednessArms)[0].flags.isOptional).toBe(false);
  });

  it('counts an arm that resolved to no properties', () => {
    const x = property('x');
    const base = { type: 'reference', name: 'X' };
    const omitted = { type: 'reference', name: 'Omit' };
    const union = { type: 'union', types: [base, omitted] } as any;

    const { requirednessArms } = collectUnionArms(union, t => (t === base ? [x] : []), findNothing);

    expect(markOptionalUnlessRequiredInEveryArm([x], requirednessArms)[0].flags.isOptional).toBe(true);
  });

  it.each([
    ['an empty interface', ReflectionKind.Interface],
    ['an alias of an empty object type', ReflectionKind.TypeAlias],
  ])('counts %s that the collector reports as undefined', (_, kind) => {
    const a = property('a');
    const empty = new DeclarationReflection('Empty', kind, project);
    project.registerReflection(empty, undefined, undefined);
    if (kind === ReflectionKind.TypeAlias) {
      empty.type = new ReflectionType(new DeclarationReflection('__type', ReflectionKind.TypeLiteral, empty));
    }
    const base = { type: 'reference', name: 'A' };
    const union = {
      type: 'union',
      types: [base, ReferenceType.createResolvedReference('Empty', empty, project)],
    } as any;

    const { requirednessArms } = collectUnionArms(union, t => (t === base ? [a] : undefined), findNothing);

    expect(markOptionalUnlessRequiredInEveryArm([a], requirednessArms)[0].flags.isOptional).toBe(true);
  });

  it.each([
    ['counts an empty declaration found by name', true],
    ['ignores a reference not found by name', false],
  ])('%s', (_, isFound) => {
    const a = property('a');
    const empty = new DeclarationReflection('EmptyByName', ReflectionKind.Interface, project);
    const base = { type: 'reference', name: 'A' };
    const union = { type: 'union', types: [base, { type: 'reference', name: 'EmptyByName' }] } as any;

    const { requirednessArms } = collectUnionArms(
      union,
      t => (t === base ? [a] : undefined),
      name => (isFound && name === 'EmptyByName' ? empty : undefined),
    );

    expect(markOptionalUnlessRequiredInEveryArm([a], requirednessArms)[0].flags.isOptional).toBe(isFound);
  });

  it('collects each arm and intersection member once', () => {
    const a = { type: 'reference', name: 'A' };
    const b = { type: 'reference', name: 'B' };
    const c = { type: 'reference', name: 'C' };
    const union = { type: 'union', types: [a, { type: 'intersection', types: [b, c] }] } as any;
    const collect = vi.fn(() => [property('x')]);

    collectUnionArms(union, collect, findNothing);

    expect(collect.mock.calls).toEqual([[a], [b], [c]]);
  });

  it('treats `object` as an arm that requires nothing, and ignores null', () => {
    const digest = property('passwordDigest');
    const hashing = { type: 'reference', name: 'UserPasswordHashingParams' };
    const collect = (t: unknown) => (t === hashing ? [digest] : undefined);
    const withObject = { type: 'union', types: [hashing, { type: 'intrinsic', name: 'object' }] } as any;
    const withNull = { type: 'union', types: [hashing, { type: 'literal', value: null }] } as any;
    const isOptional = (union: any) =>
      markOptionalUnlessRequiredInEveryArm([digest], collectUnionArms(union, collect, findNothing).requirednessArms)[0]
        .flags.isOptional;

    expect(isOptional(withObject)).toBe(true);
    expect(isOptional(withNull)).toBe(false);
  });

  it('changes only the optional flag on the copy and leaves the original alone', () => {
    const original = property('organizationId');

    const [copy] = markOptionalUnlessRequiredInEveryArm([original], [[original], []]);

    expect(copy).not.toBe(original);
    expect(copy.flags.isOptional).toBe(true);
    expect(original.flags.isOptional).toBe(false);
    expect(copy.parent).toBe(parent);
    expect(copy.project).toBe(project);
    expect(copy.getFullName()).toBe(original.getFullName());
  });
});
