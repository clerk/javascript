import type React from 'react';
import { useEffect } from 'react';

import type { ModalContentProps } from '../../modals/modal.types';
import { useModalCloseGuard } from '../../modals/use-modal-close-guard';
import {
  useInviteMembersButtonAccessModel,
  useInviteMembersButtonModel,
} from '../invite-members-button/invite-members-button.model';
import { OrganizationProfileInviteMembersCard } from '../organization-profile/organization-profile-members-panel/organization-profile-invite-members.dialog';
import { useInviteMembersModalController } from './invite-members.controller';

export default function InviteMembersModalContent({ close }: ModalContentProps<undefined>): React.ReactElement | null {
  const access = useInviteMembersButtonAccessModel();
  const hidden = access.status === 'hidden';

  useEffect(() => {
    if (hidden) {
      close();
    }
  }, [hidden, close]);

  if (access.status !== 'ready') {
    return null;
  }

  return (
    <ConnectedInviteMembersModal
      key={`${access.organizationId}:${access.sessionId}`}
      close={close}
    />
  );
}

function ConnectedInviteMembersModal({ close }: { close: () => void }): React.ReactElement {
  const model = useInviteMembersButtonModel();
  const invite = useInviteMembersModalController({ ...model, close });
  useModalCloseGuard(!invite.isPending);

  return <OrganizationProfileInviteMembersCard invite={invite} />;
}
