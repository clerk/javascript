import { requireNativeView } from 'expo';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

type AuthEvent = Readonly<{ type: string }>;

interface NativeProps extends ViewProps {
  mode?: string;
  isDismissible?: boolean;
  preferredEmailStrategy?: string;
  persistIdentifiers?: boolean;
  unsafeMetadata?: Record<string, unknown>;
  logoMaxHeight?: number;
  enableRestoreCredentials?: boolean;
  hostBackButton?: boolean;
  onAuthEvent?: (event: NativeSyntheticEvent<AuthEvent>) => void;
  onHostBack?: (event: NativeSyntheticEvent<object>) => void;
}

export default requireNativeView<NativeProps>('ClerkAuthView');
