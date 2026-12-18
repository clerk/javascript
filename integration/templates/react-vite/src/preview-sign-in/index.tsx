import '@clerk/react/preview/styles.css';
import { SignIn, UIProvider } from '@clerk/react/preview';

export default function PreviewSignIn() {
  return (
    <UIProvider>
      <SignIn />
    </UIProvider>
  );
}
