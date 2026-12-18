import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, dispatch, expectAccessible, focus, press, query, render } from '../../../__tests__/testing';
import type { Crop } from '../crop';
import { ImageCropper, type ImageCropperRootProps } from '../index';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Harness(props: Partial<ImageCropperRootProps>) {
  return (
    <ImageCropper.Root
      src='photo.png'
      {...props}
    >
      <ImageCropper.Viewport aria-label='Crop'>
        <ImageCropper.Image alt='' />
      </ImageCropper.Viewport>
      <ImageCropper.Zoom aria-label='Zoom' />
      <ImageCropper.ZoomOut aria-label='Zoom out' />
      <ImageCropper.ZoomIn aria-label='Zoom in' />
      <ImageCropper.Rotate>Rotate</ImageCropper.Rotate>
      <ImageCropper.Reset>Reset</ImageCropper.Reset>
    </ImageCropper.Root>
  );
}

async function load(width: number, height: number) {
  const image = document.querySelector('img');
  if (!image) {
    throw new Error('no image');
  }
  Object.defineProperty(image, 'naturalWidth', { value: width });
  Object.defineProperty(image, 'naturalHeight', { value: height });
  await dispatch.load(image);
  return image;
}

function lastCrop(onValueChange: ReturnType<typeof vi.fn<(crop: Crop) => void>>): Crop | undefined {
  return onValueChange.mock.lastCall?.[0];
}

describe('ImageCropper', () => {
  it('keeps the controls disabled until the image has loaded', async () => {
    await render(<Harness />);

    expect(query.slider('Zoom')).toBeDisabled();
    expect(query.button('Rotate')).toBeDisabled();

    await load(200, 100);

    expect(query.slider('Zoom')).toBeEnabled();
    expect(query.button('Rotate')).toBeEnabled();
  });

  it('takes the size of an image that finished loading before it mounted', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(200);
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(100);

    await render(<Harness />);

    expect(query.slider('Zoom')).toBeEnabled();
    expect(document.querySelector('img')?.style.width).toBe('200%');
  });

  it('sizes the image to cover the frame', async () => {
    await render(<Harness />);
    const image = await load(200, 100);

    expect(image.style.width).toBe('200%');
    expect(image.style.height).toBe('100%');
    expect(image.style.left).toBe('50%');
  });

  it('zooms from the slider', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(100, 100);

    await dispatch.change(query.slider('Zoom'), { target: { value: '2' } });

    expect(lastCrop(onValueChange)?.zoom).toBe(2);
  });

  it('steps the zoom from the zoom in and out buttons, and stops at each end', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <Harness
        maxZoom={2}
        onValueChange={onValueChange}
      />,
    );
    await load(100, 100);
    const zoomIn = query.button('Zoom in');
    const zoomOut = query.button('Zoom out');
    expect(zoomOut).toBeDisabled();

    await click(zoomIn);
    expect(lastCrop(onValueChange)?.zoom).toBeGreaterThan(1);
    expect(zoomOut).toBeEnabled();

    await click(zoomIn);
    await click(zoomIn);
    await click(zoomIn);
    expect(lastCrop(onValueChange)?.zoom).toBe(2);
    expect(zoomIn).toBeDisabled();

    await click(zoomOut);
    expect(lastCrop(onValueChange)?.zoom).toBeLessThan(2);
  });

  it('zooms out until a wide image fits in the frame', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(200, 100);
    const zoomOut = query.button('Zoom out');
    expect(query.slider('Zoom')).toHaveAttribute('min', '0.5');
    expect(zoomOut).toBeEnabled();

    for (let step = 0; step < 4; step++) {
      await click(zoomOut);
    }

    expect(lastCrop(onValueChange)?.zoom).toBe(0.5);
    expect(zoomOut).toBeDisabled();
    expect(document.querySelector('img')?.style.width).toBe('100%');
  });

  it('turns the image a quarter clockwise', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(100, 100);

    await click(query.button('Rotate'));

    expect(lastCrop(onValueChange)?.rotation).toBe(90);
  });

  it('resets the crop', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <Harness
        defaultValue={{ x: 0.2, y: 0, zoom: 2, rotation: 180 }}
        onValueChange={onValueChange}
      />,
    );
    await load(100, 100);

    await click(query.button('Reset'));

    expect(lastCrop(onValueChange)).toEqual({ x: 0, y: 0, zoom: 1, rotation: 0 });
  });

  it('pans and zooms from the keyboard', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(200, 100);

    await focus(query.application('Crop'));
    await press.ArrowRight();
    expect(lastCrop(onValueChange)?.x).toBeGreaterThan(0);

    await press('+');
    expect(lastCrop(onValueChange)?.zoom).toBeGreaterThan(1);

    await press('-');
    expect(lastCrop(onValueChange)?.zoom).toBeCloseTo(1);

    await press('0');
    expect(lastCrop(onValueChange)).toEqual({ x: 0, y: 0, zoom: 1, rotation: 0 });
  });

  it('pans by dragging, in fractions of the frame', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <Harness
        defaultValue={{ x: 0, y: 0, zoom: 2, rotation: 0 }}
        onValueChange={onValueChange}
      />,
    );
    await load(100, 100);
    const viewport = query.application('Crop');
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 200, height: 200 }));

    await dispatch.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    await dispatch.pointerMove(viewport, { pointerId: 1, clientX: 150, clientY: 80 });
    expect(viewport).toHaveAttribute('data-dragging');
    await dispatch.pointerUp(viewport, { pointerId: 1, clientX: 150, clientY: 80 });

    expect(lastCrop(onValueChange)).toEqual({ x: 0.25, y: -0.1, zoom: 2, rotation: 0 });
    expect(viewport).not.toHaveAttribute('data-dragging');
  });

  it('pans in fractions of the crop area when the frame is larger than it', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <ImageCropper.Root
        src='photo.png'
        defaultValue={{ x: 0, y: 0, zoom: 2, rotation: 0 }}
        onValueChange={onValueChange}
      >
        <ImageCropper.Viewport aria-label='Crop'>
          <ImageCropper.Area data-testid='area'>
            <ImageCropper.Image alt='' />
          </ImageCropper.Area>
        </ImageCropper.Viewport>
      </ImageCropper.Root>,
    );
    await load(100, 100);
    const viewport = query.application('Crop');
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 200, height: 200 }));
    vi.spyOn(screen.getByTestId('area'), 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 100, height: 100 }),
    );

    await dispatch.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    await dispatch.pointerMove(viewport, { pointerId: 1, clientX: 120, clientY: 100 });

    expect(lastCrop(onValueChange)).toEqual({ x: 0.2, y: 0, zoom: 2, rotation: 0 });
  });

  it('ends a drag when the pointer is cancelled', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <Harness
        defaultValue={{ x: 0, y: 0, zoom: 2, rotation: 0 }}
        onValueChange={onValueChange}
      />,
    );
    await load(100, 100);
    const viewport = query.application('Crop');
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 200, height: 200 }));

    await dispatch.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    await dispatch.pointerCancel(viewport, { pointerId: 1 });
    await dispatch.pointerMove(viewport, { pointerId: 1, clientX: 150, clientY: 100 });

    expect(onValueChange).not.toHaveBeenCalled();
    expect(viewport).not.toHaveAttribute('data-dragging');
  });

  it('zooms with a two-finger pinch', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(100, 100);
    const viewport = query.application('Crop');
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 200, height: 200 }));

    await dispatch.pointerDown(viewport, { pointerId: 1, clientX: 50, clientY: 100, button: 0 });
    await dispatch.pointerDown(viewport, { pointerId: 2, clientX: 150, clientY: 100, button: 0 });
    await dispatch.pointerMove(viewport, { pointerId: 2, clientX: 250, clientY: 100 });

    expect(lastCrop(onValueChange)?.zoom).toBe(2);
  });

  it('keeps a pinch that starts with both fingers on one point from breaking the crop', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(100, 100);
    const viewport = query.application('Crop');
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 200, height: 200 }));

    await dispatch.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    await dispatch.pointerDown(viewport, { pointerId: 2, clientX: 100, clientY: 100, button: 0 });
    await dispatch.pointerMove(viewport, { pointerId: 2, clientX: 200, clientY: 100 });

    expect(lastCrop(onValueChange)?.zoom).toBe(1);
  });

  it('zooms the same amount whether the wheel reports pixels or lines', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(<Harness onValueChange={onValueChange} />);
    await load(100, 100);
    const viewport = query.application('Crop');

    await dispatch.wheel(viewport, { deltaY: -48, deltaMode: WheelEvent.DOM_DELTA_PIXEL });
    const byPixels = lastCrop(onValueChange)?.zoom;
    await dispatch.keyDown(viewport, { key: '0' });
    await dispatch.wheel(viewport, { deltaY: -3, deltaMode: WheelEvent.DOM_DELTA_LINE });

    expect(lastCrop(onValueChange)?.zoom).toBeCloseTo(byPixels ?? Number.NaN);
  });

  it('leaves the wheel and touch to the page until the image has loaded', async () => {
    await render(<Harness />);
    const viewport = query.application('Crop');

    expect(await dispatch.wheel(viewport, { deltaY: -48 })).toBe(true);
    expect(viewport.style.touchAction).toBe('');

    await load(100, 100);

    expect(await dispatch.wheel(viewport, { deltaY: -48 })).toBe(false);
    expect(viewport.style.touchAction).toBe('none');
  });

  it('leaves arrow keys to a slider placed inside the frame', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <ImageCropper.Root
        src='photo.png'
        onValueChange={onValueChange}
      >
        <ImageCropper.Viewport aria-label='Crop'>
          <ImageCropper.Image alt='' />
          <ImageCropper.Zoom aria-label='Zoom' />
        </ImageCropper.Viewport>
      </ImageCropper.Root>,
    );
    await load(100, 100);

    expect(await dispatch.keyDown(query.slider('Zoom'), { key: 'ArrowLeft' })).toBe(true);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('clamps a crop passed in, so the image still covers the frame', async () => {
    await render(<Harness value={{ x: 0.5, y: 0, zoom: 1, rotation: 0 }} />);
    const image = await load(100, 100);

    expect(image.style.left).toBe('50%');
  });

  it('ignores every gesture while disabled', async () => {
    const onValueChange = vi.fn<(crop: Crop) => void>();
    await render(
      <Harness
        disabled
        onValueChange={onValueChange}
      />,
    );
    await load(100, 100);

    expect(query.button('Reset')).toBeDisabled();
    await focus(query.application('Crop'));
    await press('+');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('has no axe violations', async () => {
    const { container } = await render(<Harness />);
    await load(100, 100);

    await expectAccessible(container);
  });
});
