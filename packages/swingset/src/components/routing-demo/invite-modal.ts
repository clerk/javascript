import { defineModalSurface } from '@clerk/mosaic/modals/define-modal-surface';

/** The invite flow in a modal: the same component as on the page, routed under the modal's key instead. */
export const inviteModal = defineModalSurface<undefined>({
  id: 'invite',
  key: 'invite',
  variant: 'card',
  canBeInUrl: true,
  load: () => import('./invite-modal-content'),
});
