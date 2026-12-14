import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { Card } from '../../components/card';
import { Heading } from '../../components/heading';

afterEach(() => cleanup());

function CardTitleTarget() {
  return <Card.Title tabIndex={-1}>Thanks for joining</Card.Title>;
}

function HeadingTarget() {
  return <Heading tabIndex={-1}>Profile</Heading>;
}

function CardTitleTabStop() {
  return <Card.Title tabIndex={0}>Thanks for joining</Card.Title>;
}

function HeadingTabStop() {
  return <Heading tabIndex={0}>Profile</Heading>;
}

describe('Programmatic focus targets', () => {
  it.each([
    ['Card.Title', CardTitleTarget],
    ['Heading', HeadingTarget],
  ])('draws no ring on a %s focused after a key press', async (_name, Target) => {
    render(
      <>
        <button type='button'>Before</button>
        <Target />
      </>,
    );
    await userEvent.keyboard('{Tab}');
    const heading = screen.getByRole('heading');
    heading.focus();

    expect(heading.matches(':focus-visible')).toBe(true);
    expect(getComputedStyle(heading).outlineStyle).toBe('none');
  });

  it.each([
    ['Card.Title', CardTitleTabStop],
    ['Heading', HeadingTabStop],
  ])('keeps the ring on a %s in the tab order', async (_name, Target) => {
    render(<Target />);
    await userEvent.keyboard('{Tab}');
    const heading = screen.getByRole('heading');

    expect(heading).toHaveFocus();
    expect(getComputedStyle(heading).outlineStyle).not.toBe('none');
  });
});
