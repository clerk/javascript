import { describe, test } from 'vitest';

import type { ElementDefinition } from './definition';
import { boolean, content, property } from './definition';
import { profileDefinition } from './profile/profile.definition';

function define(_definition: ElementDefinition<'Profile'>): void {}

describe('ElementDefinition', () => {
  test('requires a spec for every prop the component takes', () => {
    const { mode: _mode, ...props } = profileDefinition.props;
    // @ts-expect-error `mode` is missing
    define({ ...profileDefinition, props });
  });

  test('requires every React node inside a property to be named', () => {
    define({
      ...profileDefinition,
      // @ts-expect-error `content` inside each custom page is not named
      props: { ...profileDefinition.props, customPages: property({ icon: true }) },
    });
  });

  test('requires a React node prop to be content', () => {
    define({
      ...profileDefinition,
      // @ts-expect-error `fallback` is a React node
      props: { ...profileDefinition.props, fallback: boolean() },
    });
  });

  test('rejects content for a prop that is not a React node', () => {
    define({
      ...profileDefinition,
      // @ts-expect-error `path` is a string
      props: { ...profileDefinition.props, path: content() },
    });
  });
});
