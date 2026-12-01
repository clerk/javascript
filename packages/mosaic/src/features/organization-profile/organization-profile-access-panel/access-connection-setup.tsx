import type { DialogFocusTarget } from '../../../components/dialog';
import type { ConnectionSetupControllerOptions } from './access-connection-setup.controller';
import { useConnectionSetupController } from './access-connection-setup.controller';
import { AccessConnectionSetupDialog } from './access-connection-setup.dialog';

export interface AccessConnectionSetupProps extends ConnectionSetupControllerOptions {
  open: boolean;
  finalFocus?: DialogFocusTarget;
}

export function AccessConnectionSetup({ open, finalFocus, ...options }: AccessConnectionSetupProps) {
  const controller = useConnectionSetupController(options);
  return (
    <AccessConnectionSetupDialog
      open={open}
      finalFocus={finalFocus}
      controller={controller}
    />
  );
}
