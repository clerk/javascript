import { describe, test } from 'vitest';

import { SignUp } from './sign-up';

describe('SignUp props', () => {
  test('takes virtual, path and hash routing', () => {
    void (<SignUp />);
    void (<SignUp routing='virtual' />);
    void (
      <SignUp
        routing='path'
        path='/register'
      />
    );
    void (<SignUp routing='hash' />);
  });

  test('rejects query routing', () => {
    // @ts-expect-error query routing is not supported for sign-up yet
    void (<SignUp routing='query' />);
  });
});
