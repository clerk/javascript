import { act, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../__tests__/async';
import { click, query, render } from '../../__tests__/testing';
import { assign } from '../assign';
import { createActor, mockActor } from '../create-actor';
import { createMachine } from '../create-machine';
import { useActor, useMachine, useSelector } from '../use-machine';
import { createDeleteOrgMachine } from './delete-organization-machine';

describe('useMachine — drives a flow from a component', () => {
  it('re-renders as send advances the machine through its states', async () => {
    const gate = deferred<void>();

    function DeleteOrg() {
      const [snapshot, send] = useMachine(createDeleteOrgMachine(() => gate.promise));
      return (
        <div>
          <output data-testid='state'>{snapshot.value}</output>
          <button onClick={() => send({ type: 'OPEN' })}>Open</button>
          <button onClick={() => send({ type: 'TYPE', value: 'Acme Inc' })}>Type name</button>
          <button onClick={() => send({ type: 'CONFIRM' })}>Confirm</button>
        </div>
      );
    }

    await render(<DeleteOrg />);
    expect(screen.getByTestId('state')).toHaveTextContent('idle');

    await click(query.text('Open'));
    expect(screen.getByTestId('state')).toHaveTextContent('confirming');

    // Guard blocks confirm until the name is typed.
    await click(query.text('Confirm'));
    expect(screen.getByTestId('state')).toHaveTextContent('confirming');

    await click(query.text('Type name'));
    await click(query.text('Confirm'));
    expect(screen.getByTestId('state')).toHaveTextContent('deleting');

    await act(async () => {
      gate.resolve();
    });
    expect(screen.getByTestId('state')).toHaveTextContent('deleted');
  });

  it('exposes the actor so components can ask whether a transition is available', async () => {
    function DeleteOrg() {
      const [, send, actor] = useMachine(createDeleteOrgMachine(() => Promise.resolve()));
      return (
        <div>
          <output data-testid='can-confirm'>{String(actor.can({ type: 'CONFIRM' }))}</output>
          <button onClick={() => send({ type: 'OPEN' })}>Open</button>
          <button onClick={() => send({ type: 'TYPE', value: 'Acme Inc' })}>Type name</button>
        </div>
      );
    }

    await render(<DeleteOrg />);

    await click(query.text('Open'));
    expect(screen.getByTestId('can-confirm')).toHaveTextContent('false');

    await click(query.text('Type name'));
    expect(screen.getByTestId('can-confirm')).toHaveTextContent('true');
  });
});

describe('useMachine — context init option', () => {
  it('passes runtime context through to the actor', async () => {
    type Ctx = { label: string };
    const machine = createMachine<Ctx, { type: never }>({
      initial: 'idle',
      context: { label: 'default' },
      states: { idle: {} },
    });

    function Comp() {
      const [snapshot] = useMachine(machine, { context: { label: 'runtime' } });
      return <output>{snapshot.context.label}</output>;
    }

    await render(<Comp />);
    expect(query.text('runtime')).toBeInTheDocument();
  });
});

describe('useActor + mockActor — render a teleported step', () => {
  it('shows the content for a state reached only by teleport', async () => {
    // `deleting` sits behind a 2s mutation — unreachable by clicking. Teleport in.
    const actor = mockActor(
      createDeleteOrgMachine(() => Promise.resolve()),
      {
        value: 'deleting',
        context: { name: 'Acme Inc', confirmValue: 'Acme Inc' },
      },
    );

    function Step() {
      const [snapshot] = useActor(actor);
      return <div>{snapshot.value === 'deleting' ? 'Deleting…' : `state: ${snapshot.value}`}</div>;
    }

    await render(<Step />);
    expect(query.text('Deleting…')).toBeInTheDocument();
  });
});

describe('useSelector — re-renders only on the selected slice', () => {
  type Ctx = { a: number; b: number };
  type Ev = { type: 'INC_A' } | { type: 'INC_B' };

  const makeMachine = () =>
    createMachine<Ctx, Ev>({
      initial: 'active',
      context: { a: 0, b: 0 },
      states: {
        active: {
          on: {
            INC_A: { actions: assign<Ctx, Ev>(c => ({ a: c.a + 1 })) },
            INC_B: { actions: assign<Ctx, Ev>(c => ({ b: c.b + 1 })) },
          },
        },
      },
    });

  it('does not re-render when an unrelated slice changes', async () => {
    const actor = createActor(makeMachine());
    actor.start();

    const renders = vi.fn();
    function ReadsA() {
      const a = useSelector(actor, s => s.context.a);
      renders();
      return <output>{a}</output>;
    }

    await render(<ReadsA />);
    renders.mockClear();

    // Unrelated change → selected slice (`a`) is unchanged → no re-render.
    act(() => actor.send({ type: 'INC_B' }));
    expect(renders).not.toHaveBeenCalled();

    // Selected change → re-render.
    act(() => actor.send({ type: 'INC_A' }));
    expect(renders).toHaveBeenCalled();
    expect(query.text('1')).toBeInTheDocument();
  });

  it('honors a custom equality function', async () => {
    const actor = createActor(makeMachine());
    actor.start();

    const renders = vi.fn();
    function ReadsA() {
      // Equality always true → treat every selection as equal → never re-renders.
      const a = useSelector(
        actor,
        s => s.context.a,
        () => true,
      );
      renders();
      return <output>{a}</output>;
    }

    await render(<ReadsA />);
    renders.mockClear();

    act(() => actor.send({ type: 'INC_A' }));
    act(() => actor.send({ type: 'INC_A' }));
    expect(renders).not.toHaveBeenCalled();
    // Still shows the stale (first) value because the equality fn suppressed updates.
    expect(query.text('0')).toBeInTheDocument();
  });
});

describe('subscription cleanup', () => {
  it('unsubscribes from the actor on unmount', async () => {
    const actor = createActor(createDeleteOrgMachine(() => Promise.resolve()));
    actor.start();

    // Wrap subscribe to count live subscriptions.
    let live = 0;
    const realSubscribe = actor.subscribe;
    actor.subscribe = listener => {
      live++;
      const unsubscribe = realSubscribe(listener);
      return () => {
        live--;
        unsubscribe();
      };
    };

    function Reader() {
      const [snapshot] = useActor(actor);
      return <output>{snapshot.value}</output>;
    }

    const { unmount } = await render(<Reader />);
    expect(live).toBe(1);

    unmount();
    expect(live).toBe(0);
  });
});

describe('useMachine — onDone', () => {
  it('calls onDone exactly once when the machine reaches a final state', async () => {
    const gate = deferred<void>();
    const onDone = vi.fn();

    type Ctx = { fn: () => Promise<void> };
    type Ev = { type: 'GO' };
    const machine = createMachine<Ctx, Ev>({
      initial: 'idle',
      context: { fn: async () => {} },
      states: {
        idle: { on: { GO: 'running' } },
        running: { invoke: { src: (ctx: Ctx) => ctx.fn(), onDone: 'done', onError: 'done' } },
        done: { type: 'final' },
      },
    });

    function Comp() {
      const [snapshot, send] = useMachine(machine, {
        context: { fn: () => gate.promise },
        onDone,
      });
      return (
        <div>
          <output data-testid='state'>{snapshot.value}</output>
          <button onClick={() => send({ type: 'GO' })}>Go</button>
        </div>
      );
    }

    await render(<Comp />);
    expect(onDone).not.toHaveBeenCalled();

    await click(query.text('Go'));
    await act(async () => gate.resolve());

    expect(screen.getByTestId('state')).toHaveTextContent('done');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onDone once when the actor restarts in a final state', async () => {
    const onDone = vi.fn();
    const machine = createMachine<object, { type: 'GO' }>({
      initial: 'done',
      context: {},
      states: { done: { type: 'final' } },
    });

    function Comp() {
      const [snapshot] = useMachine(machine, { onDone });
      return <output>{snapshot.value}</output>;
    }

    await render(<Comp />, { reactStrictMode: true });

    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('always invokes the latest onDone prop, not a stale closure', async () => {
    const gate = deferred<void>();
    const staleCallback = vi.fn();
    const freshCallback = vi.fn();

    type Ctx = { fn: () => Promise<void> };
    type Ev = { type: 'GO' };
    const machine = createMachine<Ctx, Ev>({
      initial: 'idle',
      context: { fn: async () => {} },
      states: {
        idle: { on: { GO: 'running' } },
        running: { invoke: { src: (ctx: Ctx) => ctx.fn(), onDone: 'done', onError: 'done' } },
        done: { type: 'final' },
      },
    });

    function Comp({ onDone }: { onDone: () => void }) {
      const [, send] = useMachine(machine, { context: { fn: () => gate.promise }, onDone });
      return <button onClick={() => send({ type: 'GO' })}>Go</button>;
    }

    const { rerender } = await render(<Comp onDone={staleCallback} />);
    await rerender(<Comp onDone={freshCallback} />);

    await click(query.text('Go'));
    await act(async () => gate.resolve());

    expect(freshCallback).toHaveBeenCalledTimes(1);
    expect(staleCallback).not.toHaveBeenCalled();
  });
});

describe('useMachine — live context keeps injected functions current', () => {
  it('invokes the latest fn from options.context even when the prop changes between renders', async () => {
    const gate = deferred<void>();
    const staleFn = vi.fn(() => gate.promise);
    const freshFn = vi.fn(() => gate.promise);

    type Ctx = { fn: () => Promise<void> };
    type Ev = { type: 'GO' };
    const machine = createMachine<Ctx, Ev>({
      initial: 'idle',
      context: { fn: async () => {} },
      states: {
        idle: { on: { GO: 'running' } },
        running: { invoke: { src: (ctx: Ctx) => ctx.fn(), onDone: 'done', onError: 'done' } },
        done: { type: 'final' },
      },
    });

    function Runner({ run }: { run: () => Promise<void> }) {
      // No refs — options.context is synced into the actor on every render.
      const [snapshot, send] = useMachine(machine, { context: { fn: run } });
      return (
        <div>
          <output data-testid='state'>{snapshot.value}</output>
          <button onClick={() => send({ type: 'GO' })}>Go</button>
        </div>
      );
    }

    const { rerender } = await render(<Runner run={staleFn} />);
    await rerender(<Runner run={freshFn} />);

    await click(query.text('Go'));
    expect(screen.getByTestId('state')).toHaveTextContent('running');

    await act(async () => gate.resolve());
    expect(screen.getByTestId('state')).toHaveTextContent('done');

    expect(freshFn).toHaveBeenCalledTimes(1);
    expect(staleFn).not.toHaveBeenCalled();
  });
});
