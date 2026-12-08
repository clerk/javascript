import { describe, expect, it, vi } from 'vitest';

import { createReturnRuns } from '../return-run';

interface Deferred<Value> {
  promise: Promise<Value>;
  resolve: (value: Value) => void;
  reject: (cause: unknown) => void;
}

function deferred<Value>(): Deferred<Value> {
  let resolve: Deferred<Value>['resolve'] = () => {};
  let reject: Deferred<Value>['reject'] = () => {};
  const promise = new Promise<Value>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const returnRuns = () => createReturnRuns<string>(result => result === 'signed_in');

describe('joining a return', () => {
  it('runs the return once for two callers on one Clerk instance while it is in flight', async () => {
    const runs = returnRuns();
    const clerk = {};
    const request = deferred<string>();
    const complete = vi.fn(() => request.promise);

    const first = runs.join(clerk, complete);
    const second = runs.join(clerk, complete);
    request.resolve('fields');

    expect(await first).toBe('fields');
    expect(await second).toBe('fields');
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('runs a return on another Clerk instance on its own', async () => {
    const runs = returnRuns();
    const complete = vi.fn(() => Promise.resolve('fields'));

    await Promise.all([runs.join({}, complete), runs.join({}, complete)]);

    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('starts a new return once one that needed no activation is done', async () => {
    const runs = returnRuns();
    const clerk = {};
    const complete = vi.fn(() => Promise.resolve('fields'));

    await runs.join(clerk, complete);
    await runs.join(clerk, complete);

    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('starts a new return once one has failed', async () => {
    const runs = returnRuns();
    const clerk = {};
    const offline = new Error('offline');
    const complete = vi.fn<() => Promise<string>>().mockRejectedValueOnce(offline).mockResolvedValue('fields');

    await expect(runs.join(clerk, complete)).rejects.toBe(offline);

    expect(await runs.join(clerk, complete)).toBe('fields');
  });

  it('hands a later caller the result of a return whose session is not active yet', async () => {
    const runs = returnRuns();
    const clerk = {};
    const complete = vi.fn(() => Promise.resolve('signed_in'));

    await runs.join(clerk, complete);

    expect(await runs.join(clerk, complete)).toBe('signed_in');
    expect(complete).toHaveBeenCalledTimes(1);
  });
});

describe('activating the session a return ended in', () => {
  it('activates once for two callers while the activation is in flight', async () => {
    const runs = returnRuns();
    const clerk = {};
    const activation = deferred<void>();
    const activate = vi.fn(() => activation.promise);
    await runs.join(clerk, () => Promise.resolve('signed_in'));

    const first = runs.activate(clerk, activate);
    const second = runs.activate(clerk, activate);
    activation.resolve();
    await Promise.all([first, second]);

    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('ends the return when the activation is done, so the next one runs', async () => {
    const runs = returnRuns();
    const clerk = {};
    const complete = vi.fn(() => Promise.resolve('signed_in'));
    await runs.join(clerk, complete);

    await runs.activate(clerk, () => Promise.resolve());
    await runs.join(clerk, complete);

    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('ends the return when the activation fails, and tells every caller', async () => {
    const runs = returnRuns();
    const clerk = {};
    const activation = deferred<void>();
    const failure = new Error('The session could not be activated.');
    const complete = vi.fn(() => Promise.resolve('signed_in'));
    await runs.join(clerk, complete);

    const first = runs.activate(clerk, () => activation.promise);
    const second = runs.activate(clerk, () => activation.promise);
    activation.reject(failure);

    await expect(first).rejects.toBe(failure);
    await expect(second).rejects.toBe(failure);
    await runs.join(clerk, complete);
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('activates on its own when no return is open', async () => {
    const runs = returnRuns();
    const activate = vi.fn(() => Promise.resolve());

    await runs.activate({}, activate);
    await runs.activate({}, activate);

    expect(activate).toHaveBeenCalledTimes(2);
  });
});
