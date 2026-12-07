import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { hover, query, render } from '.';

describe('the real pointer between tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('is left over a button by a test that moves the real mouse', async () => {
    await render(<button>Info</button>);
    await userEvent.hover(query.button('Info'));

    expect(query.button('Info').matches(':hover')).toBe(true);
  });

  it('does not enter a button the next test renders in the same spot', async () => {
    const onPointerEnter = vi.fn();
    await render(<button onPointerEnter={onPointerEnter}>Info</button>);

    await hover(query.button('Info'));

    expect(onPointerEnter).toHaveBeenCalledOnce();
  });
});
