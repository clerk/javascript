import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { click, hover, query, render } from '../../__tests__/testing';
import { Dialog } from '../dialog/index';
import { Popover } from '../popover/index';
import { Select } from '../select/index';
import { Tooltip } from '../tooltip/index';

afterEach(() => {
  cleanup();
});

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry' },
];

describe('FloatingTree integration', () => {
  describe('Select inside Popover', () => {
    function SelectInPopover() {
      return (
        <Popover.Root>
          <Popover.Trigger>Open Popover</Popover.Trigger>
          <Popover.Positioner>
            <Popover.Popup>
              <Popover.Title>Pick a fruit</Popover.Title>
              <Select.Root>
                <Select.Trigger>
                  <Select.Value placeholder='Choose...' />
                </Select.Trigger>
                <Select.Positioner>
                  <Select.Popup>
                    {fruits.map(f => (
                      <Select.Item
                        key={f.value}
                        value={f.value}
                        label={f.label}
                      >
                        {f.label}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>
      );
    }

    it('popover stays open when select dropdown opens', async () => {
      await render(<SelectInPopover />);

      await click(query.text('Open Popover'));
      expect(query.text('Pick a fruit')).toBeInTheDocument();

      await click(query.text('Choose...'));

      // Popover should still be open
      expect(query.text('Pick a fruit')).toBeInTheDocument();
      // Select dropdown should be visible
      expect(query.text('Apple')).toBeInTheDocument();
    });

    it('popover stays open when clicking select option', async () => {
      await render(<SelectInPopover />);

      await click(query.text('Open Popover'));
      await click(query.text('Choose...'));
      await click(query.text('Banana'));

      // Popover should still be open after selecting
      expect(query.text('Pick a fruit')).toBeInTheDocument();
    });
  });

  describe('Select inside Dialog', () => {
    function SelectInDialog() {
      return (
        <Dialog.Root>
          <Dialog.Trigger>Open Dialog</Dialog.Trigger>
          <Dialog.Backdrop>
            <Dialog.Popup>
              <Dialog.Title>Select a fruit</Dialog.Title>
              <Select.Root>
                <Select.Trigger>
                  <Select.Value placeholder='Choose...' />
                </Select.Trigger>
                <Select.Positioner>
                  <Select.Popup>
                    {fruits.map(f => (
                      <Select.Item
                        key={f.value}
                        value={f.value}
                        label={f.label}
                      >
                        {f.label}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Root>
            </Dialog.Popup>
          </Dialog.Backdrop>
        </Dialog.Root>
      );
    }

    it('dialog stays open when select dropdown opens', async () => {
      await render(<SelectInDialog />);

      await click(query.text('Open Dialog'));
      expect(query.text('Select a fruit')).toBeInTheDocument();

      await click(query.text('Choose...'));

      // Dialog should still be open
      expect(query.text('Select a fruit')).toBeInTheDocument();
      // Select options visible
      expect(query.text('Apple')).toBeInTheDocument();
    });
  });

  describe('Popover inside Popover', () => {
    function NestedPopover() {
      return (
        <Popover.Root>
          <Popover.Trigger>Outer</Popover.Trigger>
          <Popover.Positioner>
            <Popover.Popup>
              <Popover.Title>Outer Content</Popover.Title>
              <Popover.Root>
                <Popover.Trigger>Inner</Popover.Trigger>
                <Popover.Positioner>
                  <Popover.Popup>
                    <Popover.Title>Inner Content</Popover.Title>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>
      );
    }

    it('outer popover stays open when inner popover opens', async () => {
      await render(<NestedPopover />);

      await click(query.text('Outer'));
      expect(query.text('Outer Content')).toBeInTheDocument();

      await click(query.text('Inner'));

      // Both should be visible
      expect(query.text('Outer Content')).toBeInTheDocument();
      expect(query.text('Inner Content')).toBeInTheDocument();
    });
  });

  describe('Tooltip inside Popover', () => {
    function TooltipInPopover() {
      return (
        <Popover.Root>
          <Popover.Trigger>Open Popover</Popover.Trigger>
          <Popover.Positioner>
            <Popover.Popup>
              <Popover.Title>Content</Popover.Title>
              <Tooltip.Root>
                <Tooltip.Trigger>Hover me</Tooltip.Trigger>
                <Tooltip.Positioner>
                  <Tooltip.Popup>Tooltip text</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>
      );
    }

    it('popover stays open when tooltip trigger is hovered', async () => {
      await render(<TooltipInPopover />);

      await click(query.text('Open Popover'));
      expect(query.text('Content')).toBeInTheDocument();

      await hover(query.text('Hover me'));

      // Popover should remain open
      expect(query.text('Content')).toBeInTheDocument();
    });
  });

  describe('Popover inside Dialog', () => {
    function PopoverInDialog() {
      return (
        <Dialog.Root>
          <Dialog.Trigger>Open Dialog</Dialog.Trigger>
          <Dialog.Backdrop>
            <Dialog.Popup>
              <Dialog.Title>Dialog Content</Dialog.Title>
              <Popover.Root>
                <Popover.Trigger>Open Popover</Popover.Trigger>
                <Popover.Positioner>
                  <Popover.Popup>
                    <Popover.Title>Popover Content</Popover.Title>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Root>
            </Dialog.Popup>
          </Dialog.Backdrop>
        </Dialog.Root>
      );
    }

    it('dialog stays open when popover opens inside it', async () => {
      await render(<PopoverInDialog />);

      await click(query.text('Open Dialog'));
      expect(query.text('Dialog Content')).toBeInTheDocument();

      await click(query.text('Open Popover'));

      // Both should be visible
      expect(query.text('Dialog Content')).toBeInTheDocument();
      expect(query.text('Popover Content')).toBeInTheDocument();
    });
  });
});
