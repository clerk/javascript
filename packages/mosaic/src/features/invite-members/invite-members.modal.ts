import { defineModalSurface } from '../../modals/define-modal-surface';

export const inviteMembersModal = defineModalSurface<undefined>({
  id: 'inviteMembers',
  variant: 'card',
  load: () => import('./invite-members.modal-content'),
  path: '/modal/invite-members',
});
