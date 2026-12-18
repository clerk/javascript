import { Card } from '../../../components/card';
import { Spinner } from '../../../components/spinner';
import { useMessages } from '../../../localization';
import { styles } from './sign-in-reset-password.styles';

/** Says the password changed while the session activates, as `ui`'s reset success screen does. */
export function SignInResetPasswordSuccessView() {
  const m = useMessages('signIn');

  return (
    <>
      <Card.Header>
        <Card.Title>{m.resetPassword.title}</Card.Title>
        <Card.Description>{m.resetPassword.successMessage}</Card.Description>
      </Card.Header>
      <Card.Content xstyle={styles.success}>
        <Spinner label={m.loading} />
      </Card.Content>
    </>
  );
}
