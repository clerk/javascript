import { describe, test } from 'vitest';

import { SignUp } from './sign-up';

describe('SignUp props', () => {
  test('takes virtual and path routing', () => {
    void (<SignUp />);
    void (<SignUp routing='virtual' />);
    void (
      <SignUp
        routing='path'
        path='/register'
      />
    );
  });

  test('rejects hash and query routing', () => {
    // @ts-expect-error hash routing is not supported for sign-up yet
    void (<SignUp routing='hash' />);
    // @ts-expect-error query routing is not supported for sign-up yet
    void (<SignUp routing='query' />);
  });
});
