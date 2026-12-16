import type React from 'react';
import { useEffect } from 'react';

import { useModalCloseGuard } from '../../modals/use-modal-close-guard';
import { useCreateOrganizationFlow } from './create-organization';
import type { CreateOrganizationReadyModel } from './create-organization.controller';
import type { CreateOrganizationModalContentProps } from './create-organization.modal.types';
import { useCreateOrganizationModel } from './create-organization.model';
import { CreateOrganizationView } from './create-organization.view';

export default function CreateOrganizationModalContent({
  options,
  close,
}: CreateOrganizationModalContentProps): React.ReactElement | null {
  const model = useCreateOrganizationModel(options);
  const signedOut = model.status === 'hidden';

  useEffect(() => {
    if (signedOut) {
      close();
    }
  }, [signedOut, close]);

  if (model.status !== 'ready') {
    return null;
  }

  return (
    <ConnectedCreateOrganizationModal
      model={model}
      close={close}
    />
  );
}

function ConnectedCreateOrganizationModal({
  model,
  close,
}: {
  model: CreateOrganizationReadyModel;
  close: () => void;
}): React.ReactElement {
  const steps = useCreateOrganizationFlow(model, { onRestart: close });
  useModalCloseGuard(!steps.form.isSubmitting && !steps.invite.isPending);

  return (
    <CreateOrganizationView
      {...steps}
      renderBranding={model.renderBranding}
    />
  );
}
