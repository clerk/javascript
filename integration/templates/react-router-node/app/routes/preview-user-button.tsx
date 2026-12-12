import '@clerk/react-router/preview/styles.css';
import { UIProvider, UserButton } from '@clerk/react-router/preview';

export default function PreviewUserButton() {
  return (
    <UIProvider>
      <UserButton />
    </UIProvider>
  );
}
