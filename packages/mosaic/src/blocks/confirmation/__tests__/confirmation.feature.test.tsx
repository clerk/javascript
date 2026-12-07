import { reverificationError } from '@clerk/shared/authorization-errors';
import { act, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../__tests__/async';
import { clerkApiError } from '../../../__tests__/clerk-errors';
import { openDialog } from '../../../__tests__/feature/dialog';
import { holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { click, press, query, type } from '../../../__tests__/testing';
import { Button } from '../../../components/button';
import { Menu } from '../../../components/menu';
import { useReverificationFlow } from '../../../features/reverification';
import type { MosaicLocalization } from '../../../localization';
import type { ConfirmController, ConfirmControllerOptions } from '../../confirm';
import { useConfirmController } from '../../confirm';
import { Confirmation } from '../confirmation';

const session = fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) });
const VERIFY = '/v1/client/sessions/sess_1/verify';
const TITLE = 'Remove connected account';

function Host<Payload>({
  options,
  children,
}: {
  options: ConfirmControllerOptions<Payload>;
  children: (controller: ConfirmController<Payload>) => ReactNode;
}) {
  const controller = useConfirmController<Payload>(options);
  return <>{children(controller)}</>;
}

async function renderAccount(
  options: ConfirmControllerOptions<void>,
  { localization, description }: { localization?: MosaicLocalization; description?: ReactNode } = {},
) {
  const ref: { current: ConfirmController | undefined } = { current: undefined };
  serveFapi({ client: fapiClient([session]) });
  await renderWithClerk(
    <Host<void> options={options}>
      {controller => {
        ref.current = controller;
        return (
          <Confirmation
            controller={controller}
            trigger={<Button color='negative'>Remove Google</Button>}
            title={TITLE}
            description={description ?? 'Google will be removed from this account.'}
            actionLabel='Remove'
          />
        );
      }}
    </Host>,
    undefined,
    localization,
  );
  const trigger = () => query.button('Remove Google');
  const open = () => openDialog(trigger(), { role: 'alertdialog', name: TITLE });
  const closed = () => waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  return { ref, trigger, open, closed };
}

const confirmButton = () => query.button('Remove');

describe('Confirmation', () => {
  it('opens from its trigger, confirms, closes once the action lands, and hands focus back', async () => {
    const run = deferred<void>();
    const onConfirm = vi.fn(() => run.promise);
    const { trigger, open, closed } = await renderAccount({ onConfirm });
    expect(query.alertdialog.maybe()).toBeNull();

    const dialog = await open();
    expect(dialog).toHaveAccessibleDescription('Google will be removed from this account.');

    await click(confirmButton());
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(confirmButton()).toHaveAttribute('aria-busy', 'true');
    expect(confirmButton()).toHaveFocus();

    run.resolve();
    await closed();
    expect(trigger()).toHaveFocus();
  });

  it('renders markup in the description', async () => {
    const { open } = await renderAccount(
      { onConfirm: () => Promise.resolve() },
      {
        description: (
          <>
            <strong>preston@clerk.dev</strong> will be removed from this account.
          </>
        ),
      },
    );

    const dialog = await open();

    expect(dialog).toHaveAccessibleDescription('preston@clerk.dev will be removed from this account.');
    expect(query.text('preston@clerk.dev').tagName).toBe('STRONG');
  });

  it.each([
    ['Cancel', () => click(query.button('Cancel'))],
    ['Escape', () => press.Escape()],
  ])('cancels from %s without running the action', async (_, dismiss) => {
    const onConfirm = vi.fn(() => Promise.resolve());
    const { open, closed } = await renderAccount({ onConfirm });
    await open();

    await dismiss();

    await closed();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('is an alert dialog: no corner dismiss, and an outside press leaves it open', async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    const { open } = await renderAccount({ onConfirm });
    const dialog = await open();
    expect(query.button.maybe('Close')).toBeNull();

    await click(document.body);

    expect(dialog).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('holds the dialog and ignores every way out while the action is pending', async () => {
    const run = deferred<void>();
    const onConfirm = vi.fn(() => run.promise);
    const { ref, open, closed } = await renderAccount({ onConfirm });
    await open();
    await click(confirmButton());
    expect(confirmButton()).toHaveAttribute('aria-busy', 'true');

    await click(query.button('Cancel'));
    await press.Escape();
    await click(document.body);
    act(() => ref.current?.onOpenChange(false));

    expect(query.alertdialog()).toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledOnce();

    run.resolve();
    await closed();
  });

  it('keeps the dialog open and explains a Clerk failure, then lets the retry succeed', async () => {
    const onConfirm = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(clerkApiError('connected_account_required', 'Google is your only way to sign in.'))
      .mockResolvedValueOnce(undefined);
    const { open, closed } = await renderAccount({ onConfirm });
    await open();

    await click(confirmButton());

    await waitFor(() => expect(query.alert()).toHaveTextContent('Google is your only way to sign in.'));
    expect(query.alertdialog()).toBeInTheDocument();
    expect(confirmButton()).not.toHaveAttribute('aria-busy', 'true');

    await click(confirmButton());
    await closed();
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it('shows the localized copy for the code a refusal carries', async () => {
    const { open } = await renderAccount(
      { onConfirm: () => Promise.reject(clerkApiError('action_blocked', 'Raw server sentence.')) },
      { localization: { overrides: { 'errors.action_blocked': 'Acción bloqueada.' } } },
    );
    await open();

    await click(confirmButton());

    await waitFor(() => expect(query.alert()).toHaveTextContent('Acción bloqueada.'));
  });

  it('shows the fallback for an error Clerk cannot describe', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { open } = await renderAccount({
      onConfirm: () => Promise.reject(new TypeError('Cannot read properties of undefined')),
      errorFallback: 'Unable to remove this account.',
    });
    await open();

    await click(confirmButton());

    await waitFor(() => expect(query.alert()).toHaveTextContent('Unable to remove this account.'));
  });

  it('shows the generic error when no fallback is given', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { open } = await renderAccount({ onConfirm: () => Promise.reject(new Error('internal')) });
    await open();

    await click(confirmButton());

    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
  });

  it('starts the next open clean after a failure', async () => {
    const { open, closed } = await renderAccount({
      onConfirm: () => Promise.reject(clerkApiError('action_blocked', 'nope')),
    });
    await open();
    await click(confirmButton());
    await waitFor(() => expect(query.alert()).not.toBeEmptyDOMElement());

    await click(query.button('Cancel'));
    await closed();
    await open();

    expect(query.alert().textContent).toBe('');
  });
});

interface Member {
  id: string;
  name: string;
}

describe('Confirmation shared by rows', () => {
  it('opens from any row with that row, derives its copy, confirms with it, and hands focus back', async () => {
    const members: Member[] = [
      { id: 'mem_1', name: 'Preston' },
      { id: 'mem_2', name: 'Jane' },
    ];
    const onConfirm = vi.fn<(member: Member) => Promise<void>>(() => Promise.resolve());
    serveFapi({ client: fapiClient([session]) });
    await renderWithClerk(
      <Host<Member> options={{ onConfirm }}>
        {controller => (
          <>
            {members.map(member => (
              <Menu.Root key={member.id}>
                <Menu.Trigger render={<Button>Actions for {member.name}</Button>} />
                <Menu.Popup>
                  <Menu.Item
                    label='Remove'
                    onClick={() => controller.open(member)}
                  >
                    <Menu.Label>Remove</Menu.Label>
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Root>
            ))}
            <Confirmation
              controller={controller}
              title={member => `Remove ${member.name}?`}
              description={member => (
                <>
                  <strong>{member.name}</strong> will be removed from the organization.
                </>
              )}
              actionLabel='Remove member'
            />
          </>
        )}
      </Host>,
    );
    expect(query.alertdialog.maybe()).toBeNull();

    const firstTrigger = query.button('Actions for Preston');
    await click(firstTrigger);
    await click(query.menuitem('Remove'));
    expect(await query.alertdialog.wait()).toHaveAccessibleName('Remove Preston?');
    await click(query.button('Cancel'));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    await waitFor(() => expect(firstTrigger).toHaveFocus());

    const secondTrigger = query.button('Actions for Jane');
    await click(secondTrigger);
    await click(query.menuitem('Remove'));
    const dialog = await query.alertdialog.wait();
    expect(dialog).toHaveAccessibleName('Remove Jane?');
    expect(dialog).toHaveAccessibleDescription('Jane will be removed from the organization.');
    expect(query.text('Jane').tagName).toBe('STRONG');
    await click(query.button('Remove member'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(members[1]);
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(secondTrigger).toHaveFocus();
  });
});

function ReverifiedHost({
  action,
  cleanup,
  beforeRun,
}: {
  action: () => Promise<unknown>;
  cleanup?: () => Promise<unknown>;
  beforeRun?: () => Promise<unknown>;
}) {
  const [run, reverification] = useReverificationFlow(action);
  const controller = useConfirmController({
    onConfirm: async () => {
      await beforeRun?.();
      try {
        return await run();
      } catch (error) {
        await cleanup?.();
        throw error;
      }
    },
    reverification,
  });

  return (
    <>
      <output aria-label='Outcome'>{controller.isOpen ? 'open' : 'closed'}</output>
      <Confirmation
        controller={controller}
        trigger={<Button color='negative'>Remove Google</Button>}
        title={TITLE}
        description='This action asks for verification first.'
        actionLabel='Remove'
      />
    </>
  );
}

const passwordVerification = {
  client: fapiClient([session]),
  verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' as const }] },
};

async function renderReverified(props: Parameters<typeof ReverifiedHost>[0]) {
  await renderWithClerk(<ReverifiedHost {...props} />);
}

async function confirmIntoVerification() {
  await openDialog(query.button('Remove Google'), { role: 'alertdialog', name: TITLE });
  await click(confirmButton());
}

async function untilConfirmStepIsGone() {
  await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
}

function watchForConfirmStep() {
  const log: string[] = [];
  const inspect = (records: MutationRecord[]) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.textContent?.includes(TITLE)) {
          log.push(`added: ${(node as Element).outerHTML?.slice(0, 120) ?? node.textContent}`);
        }
      }
    }
  };
  const observer = new MutationObserver(inspect);
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    inspect(observer.takeRecords());
    observer.disconnect();
    return log;
  };
}

const interruptedOnce = () => vi.fn().mockResolvedValueOnce(reverificationError()).mockResolvedValue({ done: true });

describe('Confirmation with reverification', () => {
  it('keeps the confirm step pending while the challenge starts, then swaps in the factor card', async () => {
    serveFapi(passwordVerification);
    await renderReverified({ action: interruptedOnce() });
    const start = holdRequests('post', VERIFY);

    await confirmIntoVerification();

    expect(screen.getByText(TITLE)).toBeVisible();
    expect(confirmButton()).toHaveAttribute('aria-busy', 'true');
    expect(query.labeled.maybe('Password')).toBeNull();

    start.release();
    expect(await query.labeled.wait('Password')).toBeVisible();
    expect(query.alertdialog.all()).toHaveLength(1);
    await untilConfirmStepIsGone();
  });

  it('closes from the error card without going back to the confirm step', async () => {
    serveFapi({ client: fapiClient([session]) });
    const cleanupDone = deferred<void>();
    const cleanup = vi.fn(() => cleanupDone.promise);
    await renderReverified({ action: interruptedOnce(), cleanup });
    holdRequests('post', VERIFY).fail('some_new_error', 'Nope');

    await confirmIntoVerification();

    expect(await query.text.wait('Something went wrong')).toBeVisible();
    await untilConfirmStepIsGone();
    const stopWatching = watchForConfirmStep();
    const buttons = query.button.all('Close');
    await click(buttons[buttons.length - 1]);
    await waitFor(() => expect(cleanup).toHaveBeenCalledOnce());
    cleanupDone.resolve();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(stopWatching()).toEqual([]);
    expect(query.labeled('Outcome')).toHaveTextContent('closed');
  });

  for (const cleansUpLater of [false, true]) {
    it(`closes from the factor card's corner dismiss without going back to the confirm step (host cleans up ${cleansUpLater ? 'later' : 'at once'})`, async () => {
      serveFapi(passwordVerification);
      const cleanupDone = deferred<void>();
      if (!cleansUpLater) {
        cleanupDone.resolve();
      }
      const cleanup = vi.fn(() => cleanupDone.promise);
      await renderReverified({ action: interruptedOnce(), cleanup });
      await confirmIntoVerification();

      expect(await query.labeled.wait('Password')).toBeVisible();
      await untilConfirmStepIsGone();
      const stopWatching = watchForConfirmStep();
      await click(query.button.all('Close')[0]);
      await waitFor(() => expect(cleanup).toHaveBeenCalledOnce());
      cleanupDone.resolve();
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      expect(stopWatching()).toEqual([]);
      expect(query.labeled('Outcome')).toHaveTextContent('closed');
    });
  }

  for (const settlesLater of [false, true]) {
    it(`does not go back to the confirm step after a successful verification (action settles ${settlesLater ? 'later' : 'at once'})`, async () => {
      serveFapi(passwordVerification);
      const retry = deferred<{ done: true }>();
      if (!settlesLater) {
        retry.resolve({ done: true });
      }
      const action = vi.fn().mockResolvedValueOnce(reverificationError()).mockReturnValueOnce(retry.promise);
      await renderReverified({ action });
      await confirmIntoVerification();

      const field = await query.labeled.wait('Password');
      await untilConfirmStepIsGone();
      const stopWatching = watchForConfirmStep();
      await type('hunter2\n', field);
      await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
      retry.resolve({ done: true });
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      expect(stopWatching()).toEqual([]);
      expect(query.labeled('Outcome')).toHaveTextContent('closed');
    });
  }

  it('cannot be closed while the verified action is retrying, and withholds the corner dismiss', async () => {
    const retry = deferred<{ done: true }>();
    const action = vi.fn().mockResolvedValueOnce(reverificationError()).mockReturnValueOnce(retry.promise);
    serveFapi(passwordVerification);
    await renderReverified({ action });
    await confirmIntoVerification();
    const field = await query.labeled.wait('Password');

    await type('hunter2\n', field);
    await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    expect(query.button.maybe('Close')).toBeNull();
    await press.Escape();
    await click(document.body);
    expect(query.alertdialog()).toBeInTheDocument();
    expect(query.labeled('Outcome')).toHaveTextContent('open');

    retry.resolve({ done: true });
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });

  it('does not show the previous attempt again when the host starts the next run after a delay', async () => {
    const action = vi
      .fn()
      .mockResolvedValueOnce(reverificationError())
      .mockResolvedValueOnce(reverificationError())
      .mockResolvedValue({ done: true });
    serveFapi(passwordVerification);
    const secondRun = deferred<void>();
    const beforeRun = vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(secondRun.promise);
    await renderReverified({ action, beforeRun });
    await confirmIntoVerification();
    expect(await query.labeled.wait('Password')).toBeVisible();
    await click(query.button.all('Close')[0]);
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());

    await openDialog(query.button('Remove Google'), { role: 'alertdialog', name: TITLE });
    const stopWatching = watchForConfirmStep();
    await click(confirmButton());
    await waitFor(() => expect(beforeRun).toHaveBeenCalledTimes(2));
    expect(query.labeled.maybe('Password')).toBeNull();
    secondRun.resolve();
    expect(await query.labeled.wait('Password')).toBeVisible();
    expect(stopWatching()).toEqual([]);
  });
});
