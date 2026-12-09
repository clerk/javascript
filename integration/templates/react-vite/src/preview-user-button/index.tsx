import '@clerk/react/preview/styles.css';
import { UIProvider, UserButton } from '@clerk/react/preview';

export default function PreviewUserButton() {
  return (
    <UIProvider>
      <UserButton />
    </UIProvider>
  );
}
