import { defineModalSurface } from '../../modals/define-modal-surface';

export const inviteMembersModal = defineModalSurface<undefined>({
  id: 'inviteMembers',
  variant: 'card',
  canBeInUrl: false,
  load: () => import('./invite-members.modal-content'),
  key: 'modal.invite-members',
});
