import * as stylex from '@stylexjs/stylex';

export const styles = stylex.create({
  // A start-aligned card, like reverification's, still centers the "Get help" prompt, as the task screens' footers do.
  footer: {
    justifyContent: 'center',
    textAlign: 'center',
  },
  // Text under the code boxes lines up with them, and `Otp` follows the card's alignment.
  belowCode: {
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Card.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-card-text-align, start)',
  },
});
