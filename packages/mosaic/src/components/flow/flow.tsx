'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { Flow as HeadlessFlow, type FlowDirection } from '../../primitives/flow';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { styles } from './flow.styles';

type FlowAnimation = 'scale' | 'none';

const FlowAnimationContext = React.createContext<FlowAnimation>('scale');

export interface FlowRootProps<State> extends Omit<MosaicComponentProps<'div'>, 'children'> {
  /** Controlled value used to select the active step. */
  value: string;
  /** Direction of travel between steps. */
  direction?: FlowDirection;
  animation?: FlowAnimation;
  /** Opaque state supplied to the active step. */
  state: State;
  children: (state: State) => React.ReactNode;
}

export interface FlowStepProps extends Omit<MosaicComponentProps<'div'>, 'id'> {
  /** Controlled values rendered by this step. */
  ids: readonly string[];
}

function FlowRoot<State>(
  { value, direction, animation = 'scale', state, render, xstyle, children, ...rest }: FlowRootProps<State>,
  ref: React.ForwardedRef<HTMLDivElement>,
): React.JSX.Element {
  return (
    <FlowAnimationContext.Provider value={animation}>
      <HeadlessFlow.Root
        {...mergeStyleProps(
          themeProps('flow-root', { value, animation }),
          stylex.props(reset.base, styles.root, animation === 'scale' && styles.rootScale, xstyle),
          rest,
        )}
        ref={ref}
        render={render}
        value={value}
        direction={direction}
      >
        {children(state)}
      </HeadlessFlow.Root>
    </FlowAnimationContext.Provider>
  );
}

type FlowRootComponent = <State>(
  props: FlowRootProps<State> & React.RefAttributes<HTMLDivElement>,
) => React.ReactElement;

// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper preserves the component signature at this polymorphic boundary.
const Root = React.forwardRef(FlowRoot) as FlowRootComponent;

const Step = React.forwardRef<HTMLDivElement, FlowStepProps>(function FlowStep(
  { ids, render, xstyle, children, ...rest },
  ref,
) {
  const animation = React.useContext(FlowAnimationContext);
  return (
    <HeadlessFlow.Step
      {...mergeStyleProps(
        themeProps('flow-step', { step: ids[0] }),
        stylex.props(reset.base, styles.step, animation === 'scale' && styles.stepScale, xstyle),
        rest,
      )}
      ref={ref}
      render={render}
      ids={ids}
    >
      {children}
    </HeadlessFlow.Step>
  );
});

export { Root as FlowRoot, Step as FlowStep };

export type { FlowDirection };
