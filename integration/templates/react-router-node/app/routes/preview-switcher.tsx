import '@clerk/react-router/preview/styles.css';
import { Switcher, UIProvider } from '@clerk/react-router/preview';

export default function PreviewSwitcher() {
  return (
    <UIProvider>
      <Switcher />
    </UIProvider>
  );
}
