import { describe, expect, it } from 'vitest';

import { INITIAL_CROP } from '../../primitives/image-cropper/crop';
import { AVATAR_UPLOAD, cropAvatar } from '../avatar-upload';

async function noise(side: number, type: string, quality?: number, height = side): Promise<string> {
  const canvas = new OffscreenCanvas(side, height);
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('expected a 2D canvas');
  }
  const image = context.createImageData(side, height);
  for (let at = 0; at < image.data.length; at += 65536) {
    crypto.getRandomValues(image.data.subarray(at, at + 65536));
  }
  for (let at = 3; at < image.data.length; at += 4) {
    image.data[at] = 255;
  }
  context.putImageData(image, 0, 0);
  return URL.createObjectURL(await canvas.convertToBlob({ type, quality }));
}

async function solid(side: number): Promise<string> {
  const canvas = new OffscreenCanvas(side, side);
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('expected a 2D canvas');
  }
  context.fillStyle = 'rgb(255 0 0)';
  context.fillRect(0, 0, side, side);
  return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/png' }));
}

/**
 * Noise does not compress, so each 2000 pixel PNG encode takes about a second on a CI runner. Tests of the size
 * limit pass a small `maxSize` with a small image instead of encoding past the real 10 MB limit.
 */
const SMALL_LIMIT = { maxSize: 200_000 };

/** Tests that must draw at the real 4096 pixel cap or against the real limit still encode full size images. */
const FULL_SIZE_TIMEOUT = 20_000;

async function side(blob: Blob): Promise<number> {
  const image = await createImageBitmap(blob);
  return image.width;
}

describe('cropAvatar', () => {
  it('keeps a crop that fits at the size of the square in the image', async () => {
    const blob = await cropAvatar(await solid(300), INITIAL_CROP, 'image/png');

    expect(await side(blob)).toBe(300);
  });

  it(
    'shrinks a large image to 4096 pixels a side',
    async () => {
      const blob = await cropAvatar(await solid(6000), INITIAL_CROP, 'image/png');

      expect(await side(blob)).toBe(4096);
    },
    FULL_SIZE_TIMEOUT,
  );

  it('shrinks a crop that encodes over the size limit until it fits', async () => {
    const blob = await cropAvatar(await noise(400, 'image/png'), INITIAL_CROP, 'image/png', SMALL_LIMIT);

    expect(blob.size).toBeLessThanOrEqual(SMALL_LIMIT.maxSize);
    expect(blob.type).toBe('image/png');
    expect(await side(blob)).toBeGreaterThan(200);
    expect(await side(blob)).toBeLessThan(400);
  });

  it('fits a crop the browser saves as PNG because it cannot encode the picked type', async () => {
    const blob = await cropAvatar(await noise(400, 'image/jpeg', 0.5), INITIAL_CROP, 'image/webp', SMALL_LIMIT);

    expect(blob.size).toBeLessThanOrEqual(SMALL_LIMIT.maxSize);
  });

  it(
    'fits a heavily compressed photo at the largest size',
    async () => {
      const blob = await cropAvatar(await noise(4096, 'image/jpeg', 0.3), INITIAL_CROP, 'image/jpeg');

      expect(blob.size).toBeLessThanOrEqual(AVATAR_UPLOAD.maxSize);
      expect(blob.type).toBe('image/jpeg');
    },
    FULL_SIZE_TIMEOUT,
  );

  it('saves a zoomed out JPEG as PNG, so the frame around it stays transparent', async () => {
    const blob = await cropAvatar(await solid(300), { ...INITIAL_CROP, zoom: 0.5 }, 'image/jpeg');

    expect(blob.type).toBe('image/png');
  });

  it(
    'fits a large zoomed out photo saved as PNG',
    async () => {
      const src = await noise(4096, 'image/jpeg', 0.8, 2048);
      const blob = await cropAvatar(src, { ...INITIAL_CROP, zoom: 0.5 }, 'image/jpeg');

      expect(blob.type).toBe('image/png');
      expect(blob.size).toBeLessThanOrEqual(AVATAR_UPLOAD.maxSize);
    },
    FULL_SIZE_TIMEOUT,
  );
});
