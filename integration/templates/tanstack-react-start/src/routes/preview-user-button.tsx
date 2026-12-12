import '@clerk/tanstack-react-start/preview/styles.css';
import { createFileRoute } from '@tanstack/react-router';
import { UIProvider, UserButton } from '@clerk/tanstack-react-start/preview';

export const Route = createFileRoute('/preview-user-button')({
  component: PreviewUserButton,
});

function PreviewUserButton() {
  return (
    <UIProvider>
      <UserButton />
    </UIProvider>
  );
}
