import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { ApplicationLogo } from '../application-logo';

const svg = (width: number, height: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}"/></svg>`,
  )}`;

function box(element: HTMLElement) {
  const { width, height } = element.getBoundingClientRect();
  return { width, height };
}

describe('ApplicationLogo sizing', () => {
  afterEach(cleanup);

  it('reserves its height before the image loads', () => {
    render(
      <ApplicationLogo
        src='https://img.clerk.com/never-loads.png'
        alt='Acme'
      />,
    );
    expect(box(screen.getByRole('img', { name: 'Acme' })).height).toBe(48);
  });

  it('scales a square logo to the reserved height', async () => {
    render(
      <ApplicationLogo
        src={svg(200, 200)}
        alt='Acme'
      />,
    );
    const image = screen.getByRole('img', { name: 'Acme' });
    await waitFor(() => expect(box(image)).toEqual({ width: 48, height: 48 }));
  });

  it('caps the width of a wide logo', async () => {
    render(
      <ApplicationLogo
        src={svg(1000, 100)}
        alt='Acme'
      />,
    );
    const image = screen.getByRole('img', { name: 'Acme' });
    await waitFor(() => expect(box(image)).toEqual({ width: 160, height: 48 }));
  });

  it('centers a linked wide logo in the card media', async () => {
    render(
      <ApplicationLogo
        src={svg(1000, 100)}
        alt='Acme'
        href='https://example.com'
      />,
    );
    const image = screen.getByRole('img', { name: 'Acme' });
    await waitFor(() => expect(box(image).width).toBe(160));
    const media = image.closest('.cl-card-media');
    if (!(media instanceof HTMLElement)) {
      throw new Error('no card media');
    }
    const center = (rect: DOMRect) => rect.left + rect.width / 2;
    expect(center(image.getBoundingClientRect())).toBeCloseTo(center(media.getBoundingClientRect()), 0);
  });
});

describe('ApplicationLogo hydration', () => {
  it('removes a logo whose image failed before hydration', async () => {
    const ui = (
      <ApplicationLogo
        src='data:image/png;base64,broken'
        alt='Acme'
      />
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(ui);
    document.body.append(container);
    const image = container.querySelector('img');
    if (!image) {
      throw new Error('no image');
    }
    await new Promise(resolve => image.addEventListener('error', resolve, { once: true }));

    const root = await act(() => hydrateRoot(container, ui));
    expect(container.querySelector('img')).toBeNull();

    act(() => root.unmount());
    container.remove();
  });

  it('keeps a logo that loaded before hydration, including an SVG sized only by its viewBox', async () => {
    const src = `data:image/svg+xml,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 1"><rect width="4" height="1"/></svg>',
    )}`;
    const ui = (
      <ApplicationLogo
        src={src}
        alt='Acme'
      />
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(ui);
    document.body.append(container);
    const image = container.querySelector('img');
    if (!image) {
      throw new Error('no image');
    }
    await new Promise(resolve => image.addEventListener('load', resolve, { once: true }));

    const root = await act(() => hydrateRoot(container, ui));
    await act(() => image.decode());
    expect(container.querySelector('img')).toBe(image);

    act(() => root.unmount());
    container.remove();
  });
});
