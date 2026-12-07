import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, press, query, render } from '../../__tests__/testing';
import { Stepper } from './stepper';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

function stepper(container: HTMLElement) {
  const element = container.querySelector('.cl-stepper');
  if (!(element instanceof HTMLElement)) {
    throw new Error('Stepper did not render');
  }
  return element;
}

function progressText(container: HTMLElement) {
  return container.querySelector('.cl-stepper-text')?.textContent;
}

function segmentStates(container: HTMLElement) {
  return Array.from(container.querySelectorAll('.cl-stepper-segment')).map(segment =>
    segment.getAttribute('data-state'),
  );
}

describe('Mosaic Stepper', () => {
  it('shows the current step out of the total', async () => {
    const { container } = await render(
      <Stepper
        value={2}
        max={3}
      />,
    );
    expect(progressText(container)).toBe('Step 2 of 3');
    expect(query.text('Step')).toHaveClass('cl-stepper-label');
    expect(query.text('2 of 3')).toHaveClass('cl-stepper-count');
    expect(stepper(container)).toHaveAttribute('data-value', '2');
    expect(stepper(container)).toHaveAttribute('data-max', '3');
  });

  it('marks earlier steps complete, the current step current and later steps upcoming', async () => {
    const { container } = await render(
      <Stepper
        value={2}
        max={4}
      />,
    );
    expect(segmentStates(container)).toEqual(['complete', 'current', 'upcoming', 'upcoming']);
  });

  it('keeps the step inside the range', async () => {
    const { container, rerender } = await render(
      <Stepper
        value={9}
        max={3}
      />,
    );
    expect(progressText(container)).toBe('Step 3 of 3');

    await rerender(
      <Stepper
        value={0}
        max={3}
      />,
    );
    expect(progressText(container)).toBe('Step 1 of 3');

    await rerender(
      <Stepper
        value={2.7}
        max={0}
      />,
    );
    expect(progressText(container)).toBe('Step 1 of 1');
    expect(segmentStates(container)).toEqual(['current']);
  });

  it('renders the segments as decorative when the steps cannot be changed', async () => {
    const { container } = await render(
      <Stepper
        value={1}
        max={3}
      />,
    );
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(container.querySelector('.cl-stepper-segments')).toHaveAttribute('aria-hidden', 'true');
  });

  it('moves to the step whose segment is clicked', async () => {
    const onValueChange = vi.fn();
    await render(
      <Stepper
        value={2}
        max={3}
        onValueChange={onValueChange}
      />,
    );
    await click(query.button('Step 1'));
    expect(onValueChange).toHaveBeenLastCalledWith(1);
    await click(query.button('Step 3'));
    expect(onValueChange).toHaveBeenLastCalledWith(3);
  });

  it('marks the current step button as the current step', async () => {
    await render(
      <Stepper
        value={2}
        max={3}
        onValueChange={vi.fn()}
      />,
    );
    expect(query.button('Step 2')).toHaveAttribute('aria-current', 'step');
    expect(query.button('Step 1')).not.toHaveAttribute('aria-current');
  });

  it('reaches every step from the keyboard', async () => {
    const onValueChange = vi.fn();
    await render(
      <Stepper
        value={1}
        max={3}
        onValueChange={onValueChange}
      />,
    );
    await press.Tab();
    await press.Tab();
    await press.Tab();
    expect(query.button('Step 3')).toHaveFocus();
    await press.Enter();
    expect(onValueChange).toHaveBeenLastCalledWith(3);
  });

  it('uses custom labels', async () => {
    const { container } = await render(
      <Stepper
        value={1}
        max={2}
        label='Étape'
        countLabel='{step} sur {total}'
        stepLabel='Aller à l’étape {step}'
        onValueChange={vi.fn()}
      />,
    );
    expect(progressText(container)).toBe('Étape 1 sur 2');
    expect(query.button('Aller à l’étape 2')).toBeInTheDocument();
  });

  it('merges xstyle atoms after the slot atoms and forwards the ref', async () => {
    const ref = React.createRef<HTMLDivElement>();
    const { container } = await render(
      <Stepper
        ref={ref}
        value={1}
        max={3}
        xstyle={atoms.spaced}
      />,
    );
    expect(ref.current).toBe(stepper(container));
    expect(stepper(container)).toHaveClass('cl-stepper', stylex.props(atoms.spaced).className ?? '');
  });
});
