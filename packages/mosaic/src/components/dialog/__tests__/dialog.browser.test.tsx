import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { Card } from '../../card';
import { Flow } from '../../flow';
import { Dialog } from '../index';

afterEach(cleanup);

function Setup({ step }: { step: string }) {
  return (
    <Dialog.Root defaultOpen>
      <Dialog.Popup height={400}>
        <Card.Root renderBranding={false}>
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
                  <Card.Content>Introduction</Card.Content>
                  <Card.Actions>
                    <button>Next</button>
                  </Card.Actions>
                </Flow.Step>
                <Flow.Step ids={['details']}>
                  <Card.Header>
                    <Card.Title>Details</Card.Title>
                  </Card.Header>
                  <Card.Content
                    aria-label='Instructions'
                    role='region'
                  >
                    <div style={{ height: 900 }}>Instructions</div>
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
  const content = await screen.findByRole('region', { name: 'Instructions' });
  expect(dialog.offsetHeight).toBe(400);
  expect(screen.getByText('Finish').offsetTop).toBe(actionTop);
  content.scrollTop = 200;
  expect(content.scrollTop).toBe(200);

  await page.viewport(390, 844);
  await expect.poll(() => dialog.offsetHeight).toBeGreaterThan(800);
  expect(dialog.offsetHeight).toBeLessThanOrEqual(844);
  expect(dialog.scrollHeight).toBe(dialog.clientHeight);

  await page.viewport(375, 320);
  await expect.poll(() => dialog.offsetHeight).toBeLessThanOrEqual(320);
  expect(dialog.scrollHeight).toBe(dialog.clientHeight);
  expect(content.clientHeight).toBeGreaterThan(0);
});
