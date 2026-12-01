import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';

import { Card } from '../../components/card';
import { Heading } from '../../components/heading';

afterEach(() => cleanup());

describe('Programmatic focus targets', () => {
  it.each([
    ['Card.Title', <Card.Title tabIndex={-1}>Thanks for joining</Card.Title>],
    ['Heading', <Heading tabIndex={-1}>Profile</Heading>],
  ])('draws no ring on a %s focused after a key press', async (_name, element) => {
    render(
      <>
        <button type='button'>Before</button>
        {element}
      </>,
    );
    await userEvent.keyboard('{Tab}');
    const heading = screen.getByRole('heading');
    heading.focus();

    expect(heading.matches(':focus-visible')).toBe(true);
    expect(getComputedStyle(heading).outlineStyle).toBe('none');
  });
});
