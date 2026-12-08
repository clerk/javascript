interface ReturnRun<Result> {
  result: Promise<Result>;
  activation: Promise<void> | undefined;
}

export interface ReturnRuns<Result> {
  /** Starts the return, or joins the one in flight on this Clerk instance. */
  join: (clerk: object, complete: () => Promise<Result>) => Promise<Result>;
  /** Activates the session a return ended in, or joins that activation. The run ends when it settles. */
  activate: (clerk: object, activate: () => Promise<void>) => Promise<void>;
}

/**
 * One redirect return per Clerk instance, from its first request to the session it activates, as clerk-js keeps
 * handleRedirectCallback in #redirectCallbackInFlight. A flow that mounts again during it joins it. A result
 * that `endsInActivation` keeps the run open until `activate` settles.
 */
export function createReturnRuns<Result>(endsInActivation: (result: Result) => boolean): ReturnRuns<Result> {
  const runs = new WeakMap<object, ReturnRun<Result>>();
  const end = (clerk: object, run: ReturnRun<Result>) => {
    if (runs.get(clerk) === run) {
      runs.delete(clerk);
    }
  };

  return {
    join: (clerk, complete) => {
      const running = runs.get(clerk);
      if (running) {
        return running.result;
      }
      const result = complete().then(
        completed => {
          if (!endsInActivation(completed)) {
            end(clerk, run);
          }
          return completed;
        },
        (cause: unknown) => {
          end(clerk, run);
          throw cause;
        },
      );
      const run: ReturnRun<Result> = { result, activation: undefined };
      runs.set(clerk, run);
      return result;
    },
    activate: (clerk, activate) => {
      const run = runs.get(clerk);
      if (!run) {
        return activate();
      }
      run.activation ??= activate().finally(() => end(clerk, run));
      return run.activation;
    },
  };
}
