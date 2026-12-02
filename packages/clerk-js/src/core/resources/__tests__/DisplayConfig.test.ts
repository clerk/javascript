import { describe, expect, it } from 'vitest';

import { createBaseEnvironmentJSON } from '../../../test/fixtures';
import { DisplayConfig } from '../internal';

describe('DisplayConfig', () => {
  it('maps the logo image width and height', () => {
    const displayConfig = new DisplayConfig({
      ...createBaseEnvironmentJSON().display_config,
      logo_image_width: 320,
      logo_image_height: 80,
    });

    expect(displayConfig.logoImageWidth).toBe(320);
    expect(displayConfig.logoImageHeight).toBe(80);
  });

  it('defaults the logo image width and height to null when absent', () => {
    const displayConfig = new DisplayConfig(createBaseEnvironmentJSON().display_config);

    expect(displayConfig.logoImageWidth).toBeNull();
    expect(displayConfig.logoImageHeight).toBeNull();
  });

  it('keeps null logo image width and height from the API', () => {
    const displayConfig = new DisplayConfig({
      ...createBaseEnvironmentJSON().display_config,
      logo_image_width: null,
      logo_image_height: null,
    });

    expect(displayConfig.logoImageWidth).toBeNull();
    expect(displayConfig.logoImageHeight).toBeNull();
  });

  it('includes the logo image width and height in the snapshot', () => {
    const displayConfig = new DisplayConfig({
      ...createBaseEnvironmentJSON().display_config,
      logo_image_width: 320,
      logo_image_height: 80,
    });

    expect(displayConfig.__internal_toSnapshot()).toMatchObject({
      logo_image_width: 320,
      logo_image_height: 80,
    });
  });
});
