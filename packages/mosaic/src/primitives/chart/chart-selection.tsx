'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { visuallyHidden } from '../utils/visually-hidden';
import { ChartContext, hasArea, SelectionContext, type SelectionContextValue } from './chart-context';
import type { ChartInstance } from './types';

export type ChartSelectionProps = ComponentProps<'div'>;

function KeyboardInstructions({
  id,
  instructions,
  announcement,
}: Readonly<{ id: string; instructions: string; announcement: string }>) {
  return (
    <>
      <span
        id={id}
        style={visuallyHidden}
      >
        {instructions}
      </span>
      <span
        role='status'
        style={visuallyHidden}
      >
        {announcement}
      </span>
    </>
  );
}

export const ChartSelection = React.forwardRef<HTMLDivElement, ChartSelectionProps>(
  function ChartSelection(props, ref) {
    const { chart, ariaLabel, registerInteraction } = useRequiredContext(ChartContext, 'Chart.Root');
    React.useLayoutEffect(registerInteraction, [registerInteraction]);
    if (!hasArea(chart.size) || chart.categories.length === 0) {
      return null;
    }
    return (
      <SelectionSurface
        {...props}
        ref={ref}
        chart={chart}
        ariaLabel={ariaLabel}
      />
    );
  },
);

type SurfaceProps = ChartSelectionProps & {
  chart: ChartInstance;
  ariaLabel: string;
};

export const SelectionSurface = React.forwardRef<HTMLDivElement, SurfaceProps>(function SelectionSurface(
  { chart, ariaLabel, children, render, ...otherProps },
  ref,
) {
  const chartBoxRef = React.useRef<HTMLDivElement | null>(null);
  const keyboardInstructionsId = React.useId();
  const [tooltipCount, setTooltipCount] = React.useState(0);
  const registerTooltip = React.useCallback(() => {
    setTooltipCount(count => count + 1);
    return () => setTooltipCount(count => count - 1);
  }, []);
  const selectionContext = React.useMemo<SelectionContextValue>(
    () => ({ chartBoxRef, registerTooltip }),
    [registerTooltip],
  );

  const interaction = chart.getInteractionProps();
  const focusable = !interaction['aria-disabled'] && (interaction.tabIndex === 0 || tooltipCount > 0);
  const surfaceProps = { ...interaction, tabIndex: focusable ? 0 : undefined };
  const { plot } = chart;

  const ownProps = {
    style: { position: 'absolute', inset: 0, pointerEvents: 'none' },
    children: (
      <>
        <div
          {...surfaceProps}
          style={{
            position: 'absolute',
            left: plot.x,
            top: plot.y,
            width: plot.width,
            height: plot.height,
            pointerEvents: 'auto',
            touchAction:
              chart.zoom && chart.categories.length > 2 && !interaction['aria-disabled']
                ? 'pan-y pinch-zoom'
                : undefined,
          }}
          aria-describedby={keyboardInstructionsId}
          aria-label={focusable || surfaceProps['aria-disabled'] ? ariaLabel : undefined}
        >
          {children}
        </div>
        <KeyboardInstructions
          id={keyboardInstructionsId}
          instructions={chart.keyboardInstructions}
          announcement={chart.announcement}
        />
      </>
    ),
  } satisfies DefaultProps<'div'>;

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [chartBoxRef, ref],
    props: mergeProps<'div'>(ownProps, otherProps),
  });

  return <SelectionContext.Provider value={selectionContext}>{element}</SelectionContext.Provider>;
});
