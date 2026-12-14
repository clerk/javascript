import type {
  ComponentName,
  ContentKeys,
  ElementDefinition,
  ElementProps,
  Flat,
  MountableComponents,
  PropSpec,
} from '@clerk/mosaic/internal/elements';
import { contentPathsOf, mapPaths } from '@clerk/mosaic/internal/elements';
import type { Component, DefineSetupFnComponent, SlotsType, VNode } from 'vue';
import { defineComponent, h } from 'vue';

import { useDomBridge } from './domBridge';
import { assertInsideUIProvider } from './UIProvider';

type SlotProps<Name extends ComponentName> = ContentKeys<Flat<MountableComponents[Name]>>;

/** A wrapper's props: every prop of the component, with a Vue component in place of each React node inside one. */
export type ElementComponentProps<Name extends ComponentName> = Omit<ElementProps<Name, Component>, SlotProps<Name>>;

/** A wrapper's slots: one for each prop that is itself a React node, with `children` as the default slot. */
export type ElementComponentSlots<Name extends ComponentName> = {
  [Key in SlotProps<Name> as Key extends 'children' ? 'default' : Key]?: () => VNode[];
};

export type ElementComponent<Name extends ComponentName> = DefineSetupFnComponent<
  ElementComponentProps<Name>,
  Record<never, never>,
  SlotsType<ElementComponentSlots<Name>>
>;

const booleanProp = { type: [Boolean, Function], default: undefined };

/**
 * Wraps a component's custom element as a Vue component, from the same definition the element reads.
 *
 * @example
 * ```ts
 * export const Switcher = defineElementComponent('Switcher', switcherDefinition);
 * ```
 */
export function defineElementComponent<Name extends ComponentName>(
  name: string,
  definition: ElementDefinition<Name>,
): ElementComponent<Name> {
  const schema: Readonly<Record<string, PropSpec>> = definition.props;
  const paths = contentPathsOf(schema);
  const slotProps = paths.filter(path => !path.includes('.'));
  const nestedPaths = paths.filter(path => path.includes('.'));
  const props = Object.fromEntries(
    Object.entries(schema).flatMap(([prop, spec]) => {
      if (spec.kind === 'content') {
        return [];
      }
      return [[prop, spec.kind === 'boolean' ? booleanProp : null]];
    }),
  );

  const component = defineComponent({
    name,
    props,
    setup(props, { slots }) {
      assertInsideUIProvider(name);
      const bridge = useDomBridge();
      const content = slotProps.map(prop => {
        const slot = prop === 'children' ? 'default' : prop;
        return { prop, slot, host: bridge.slot(() => slots[slot]) };
      });

      return () => {
        const fromSlots = content.flatMap(({ prop, slot, host }) => (slots[slot] ? [[prop, host]] : []));
        const elementProps = mapPaths({ ...props, ...Object.fromEntries(fromSlots) }, nestedPaths, bridge.content);
        return [h(definition.tag, { '.props': elementProps }), bridge.portals()];
      };
    },
  });
  return typedFromSchema<Name>(component);
}

/**
 * Vue infers props from literal options, not from ones built at runtime, so the wrapper is typed from
 * the definition its runtime props are built from. This is the one cast between the two.
 */
function typedFromSchema<Name extends ComponentName>(component: Component): ElementComponent<Name> {
  return component as ElementComponent<Name>;
}
