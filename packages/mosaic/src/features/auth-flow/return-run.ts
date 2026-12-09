interface ReturnRun<Result> {
  result: Promise<Result>;
  activation: Promise<void> | undefined;
}

export interface ReturnRuns<Result> {
  join: (clerk: object, complete: () => Promise<Result>) => Promise<Result>;
  activate: (clerk: object, activate: () => Promise<void>) => Promise<void>;
}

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
