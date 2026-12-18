import { Button } from '@clerk/mosaic/components/button';
import { Card } from '@clerk/mosaic/components/card';
import { Flow, type FlowDirection, type FlowRootProps } from '@clerk/mosaic/components/flow';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './flow.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Flow',
  source: 'packages/mosaic/src/components/flow/flow.tsx',
};

function FlowDemo({ animation }: Pick<FlowRootProps<unknown>, 'animation'>) {
  const [step, setStep] = useState('details');
  const [direction, setDirection] = useState<FlowDirection>(1);

  const navigate = (nextStep: string, nextDirection: FlowDirection) => {
    setDirection(nextDirection);
    setStep(nextStep);
  };

  return (
    <Card.Root renderBranding={false}>
      <Flow.Root
        value={step}
        animation={animation}
        direction={direction}
        state={{ step }}
      >
        {state => (
          <>
            <Flow.Step ids={['details', 'details-pending']}>
              <Card.Header>
                <Card.Title>Account details</Card.Title>
                <Card.Description>Current controller state: {state.step}</Card.Description>
              </Card.Header>
              <Card.Actions>
                <Button onClick={() => navigate('confirm', 1)}>Continue</Button>
              </Card.Actions>
            </Flow.Step>
            <Flow.Step ids={['confirm']}>
              <Card.Header>
                <Card.Title>Confirm changes</Card.Title>
                <Card.Description>
                  Review the final step before submitting. Changes apply to every session on this account, and members
                  are notified by email once they take effect.
                </Card.Description>
              </Card.Header>
              <Card.Actions>
                <Button
                  variant='outline'
                  color='neutral'
                  onClick={() => navigate('details', -1)}
                >
                  Back
                </Button>
                <Button>Submit</Button>
              </Card.Actions>
            </Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}

export function Default() {
  return <FlowDemo />;
}

export function WithoutAnimation() {
  return <FlowDemo animation='none' />;
}

export function Customized() {
  return (
    <div>
      <style>{`
        @scope {
          .cl-flow-root {
            overflow: clip;
          }
          .cl-flow-step {
            transform: translateX(0);
            transition-duration: var(--cl-duration-slow);
            transition-property: transform;
            transition-timing-function: var(--cl-ease-enter);
          }
          .cl-flow-step[data-starting-style] {
            transform: translateX(calc(var(--cl-flow-transition-direction) * 100%));
          }
          .cl-flow-step[data-ending-style] {
            transform: translateX(calc(var(--cl-flow-transition-direction) * -100%));
          }
          @media (prefers-reduced-motion: reduce) {
            .cl-flow-step,
            .cl-flow-step[data-starting-style],
            .cl-flow-step[data-ending-style] {
              transform: none;
              transition-property: none;
            }
          }
        }
      `}</style>
      <FlowDemo animation='none' />
    </div>
  );
}
