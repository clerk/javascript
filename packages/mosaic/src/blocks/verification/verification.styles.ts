import * as stylex from '@stylexjs/stylex';

export const styles = stylex.create({
  // A start-aligned card, like reverification's, still centers the "Get help" prompt, as the task screens' footers do.
  footer: {
    justifyContent: 'center',
    textAlign: 'center',
  },
});
