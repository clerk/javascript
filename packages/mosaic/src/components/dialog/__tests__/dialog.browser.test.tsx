import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { Card } from '../../card';
import { Flow } from '../../flow';
import { Dialog } from '../index';

afterEach(cleanup);

function Setup({ step }: { step: string }) {
  return (
    <Dialog.Root defaultOpen>
      <Dialog.Popup height={400}>
        <Card.Root>
          <Flow.Root
            value={step}
            state={step}
          >
            {() => (
              <>
                <Flow.Step ids={['intro']}>
                  <Card.Header>
                    <Card.Title>Setup</Card.Title>
                  </Card.Header>
                  <Card.Actions>
                    <button>Next</button>
                  </Card.Actions>
                </Flow.Step>
                <Flow.Step ids={['details']}>
                  <Card.Header>
                    <Card.Title>Details</Card.Title>
                  </Card.Header>
                  <Card.Content tabIndex={0}>
                    Instructions
                    <div style={{ height: 900 }} />
                  </Card.Content>
                  <Card.Actions>
                    <button>Finish</button>
                  </Card.Actions>
                </Flow.Step>
              </>
            )}
          </Flow.Root>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

it('keeps actions in place across steps and scrolls the content within the available height', async () => {
  await page.viewport(900, 700);
  const { rerender } = render(<Setup step='intro' />);
  const dialog = await screen.findByRole('dialog');
  expect(dialog.offsetHeight).toBe(400);
  const actionTop = screen.getByText('Next').offsetTop;

  rerender(<Setup step='details' />);
  const content = await screen.findByText('Instructions');
  expect(dialog.offsetHeight).toBe(400);
  expect(screen.getByText('Finish').offsetTop).toBe(actionTop);
  content.focus();
  await userEvent.keyboard('{PageDown}');
  await expect.poll(() => content.scrollTop).toBeGreaterThan(0);

  await page.viewport(390, 844);
  const branding = screen.getByRole('link');
  await expect.poll(() => branding.getBoundingClientRect().bottom).toBeGreaterThan(800);
  expect(branding.getBoundingClientRect().bottom).toBeLessThanOrEqual(844);
  expect(dialog.offsetTop).toBeLessThan(40);
  expect(dialog.scrollHeight).toBe(dialog.clientHeight);

  const finish = screen.getByText('Finish');
  for (const width of [900, 375]) {
    await page.viewport(width, 320);
    await expect.poll(() => branding.getBoundingClientRect().bottom).toBeLessThanOrEqual(320);
    expect(dialog.scrollHeight).toBe(dialog.clientHeight);
    expect(content.clientHeight).toBeGreaterThan(0);
    expect(finish.getBoundingClientRect().bottom).toBeLessThanOrEqual(branding.getBoundingClientRect().top);
  }

  await page.viewport(844, 180);
  await expect.poll(() => dialog.offsetHeight).toBeLessThanOrEqual(180);
  expect(content.clientHeight).toBeGreaterThanOrEqual(48);
  expect(finish.getBoundingClientRect().bottom).toBeLessThanOrEqual(branding.getBoundingClientRect().top);
});
