import { DeclarationReflection, FileRegistry, ProjectReflection, ReflectionKind } from 'typedoc';
import { describe, expect, it } from 'vitest';

import { collectUnionArms, markOptionalUnlessRequiredInEveryArm } from '../type-utils.mjs';

const project = new ProjectReflection('project', new FileRegistry());
const parent = new DeclarationReflection('Params', ReflectionKind.TypeAlias, project);
const property = (name: string) => new DeclarationReflection(name, ReflectionKind.Property, parent);

describe('union property merging', () => {
  it('ignores an arm whose properties could not be collected', () => {
    const strategy = property('strategy');
    const collected = { type: 'reference', name: 'EmailCodeConfig' };
    const unresolved = { type: 'reference', name: 'Omit' };
    const union = { type: 'union', types: [collected, unresolved] } as any;

    const { arms, requirednessArms } = collectUnionArms(union, t => (t === collected ? [strategy] : []));

    expect(arms).toHaveLength(2);
    expect(markOptionalUnlessRequiredInEveryArm([strategy], requirednessArms)[0].flags.isOptional).toBe(false);
  });

  it('ignores an intersection arm with an uncollected member', () => {
    const strategy = property('strategy');
    const collected = { type: 'reference', name: 'EmailCodeConfig' };
    const unresolved = { type: 'reference', name: 'Omit' };
    const partial = { type: 'intersection', types: [{ type: 'reference', name: 'Other' }, unresolved] };
    const union = { type: 'union', types: [collected, partial] } as any;

    const { requirednessArms } = collectUnionArms(union, t => {
      if (t === collected) {
        return [strategy];
      }
      return t === unresolved ? [] : [property('other')];
    });

    expect(markOptionalUnlessRequiredInEveryArm([strategy], requirednessArms)[0].flags.isOptional).toBe(false);
  });

  it('treats `object` as an arm that requires nothing, and ignores null', () => {
    const digest = property('passwordDigest');
    const hashing = { type: 'reference', name: 'UserPasswordHashingParams' };
    const collect = (t: unknown) => (t === hashing ? [digest] : []);
    const withObject = { type: 'union', types: [hashing, { type: 'intrinsic', name: 'object' }] } as any;
    const withNull = { type: 'union', types: [hashing, { type: 'literal', value: null }] } as any;
    const isOptional = (union: any) =>
      markOptionalUnlessRequiredInEveryArm([digest], collectUnionArms(union, collect).requirednessArms)[0].flags
        .isOptional;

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
