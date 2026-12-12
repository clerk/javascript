import '@clerk/tanstack-react-start/preview/styles.css';
import { createFileRoute } from '@tanstack/react-router';
import { Switcher, UIProvider } from '@clerk/tanstack-react-start/preview';

export const Route = createFileRoute('/preview-switcher')({
  component: PreviewSwitcher,
});

function PreviewSwitcher() {
  return (
    <UIProvider>
      <Switcher />
    </UIProvider>
  );
}
