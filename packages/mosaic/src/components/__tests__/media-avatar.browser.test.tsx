import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, expect, it } from 'vitest';

import { MosaicProvider } from '../../mosaic-provider';
import { Avatar } from '../avatar';
import { Combobox } from '../combobox';
import { Entity } from '../entity';
import { Item } from '../item';
import { Menu } from '../menu';
import { Section } from '../section';
import { Select } from '../select';

afterEach(cleanup);

it.each([
  ['Combobox', Combobox.Media],
  ['Entity', Entity.Media],
  ['Item', Item.Media],
  ['Menu', Menu.Media],
  ['Section', Section.Media],
  ['Select', Select.Media],
] as const)('%s.Media sizes avatars unless they specify a size', (_, Media) => {
  render(
    <MosaicProvider>
      <Media data-testid='media'>
        <Avatar.Root data-testid='avatar' />
      </Media>
      <Media>
        <Avatar.Root
          size='xs'
          data-testid='override'
        />
      </Media>
    </MosaicProvider>,
  );

  const media = screen.getByTestId('media');
  const avatar = screen.getByTestId('avatar');
  expect(media.offsetWidth).toBeGreaterThan(0);
  expect(avatar).toHaveAttribute('data-size', 'fit');
  expect(avatar.offsetWidth).toBe(media.offsetWidth);
  expect(avatar.offsetHeight).toBe(media.offsetHeight);
  expect(screen.getByTestId('override')).toHaveAttribute('data-size', 'xs');
});
