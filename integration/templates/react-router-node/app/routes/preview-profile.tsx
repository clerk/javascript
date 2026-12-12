import '@clerk/react-router/preview/styles.css';
import { Profile, UIProvider } from '@clerk/react-router/preview';

export default function PreviewProfile() {
  return (
    <UIProvider>
      <Profile />
    </UIProvider>
  );
}
