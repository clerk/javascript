export const runAfterLast =
  (commands: Array<string | false>) =>
  <T extends { onSuccess?: unknown }>(...configs: T[]): T[] => {
    const [last, ...rest] = configs.reverse();
    return [...rest.reverse(), { ...last, onSuccess: [last.onSuccess, ...commands].filter(Boolean).join(' && ') }];
  };
