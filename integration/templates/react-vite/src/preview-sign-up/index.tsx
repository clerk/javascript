import '@clerk/react/preview/styles.css';
import { SignUp, UIProvider } from '@clerk/react/preview';

export default function PreviewSignUp() {
  return (
    <UIProvider>
      <SignUp />
    </UIProvider>
  );
}
