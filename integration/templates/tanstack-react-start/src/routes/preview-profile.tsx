import '@clerk/tanstack-react-start/preview/styles.css';
import { createFileRoute } from '@tanstack/react-router';
import { Profile, UIProvider } from '@clerk/tanstack-react-start/preview';

export const Route = createFileRoute('/preview-profile')({
  component: PreviewProfile,
});

function PreviewProfile() {
  return (
    <UIProvider>
      <Profile />
    </UIProvider>
  );
}
