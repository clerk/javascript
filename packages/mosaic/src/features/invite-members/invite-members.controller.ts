import { useToastManager } from '../../components/toast';
import { plural, useLocale, useMessages } from '../../localization';
import type { MembersRoles } from '../organization-profile/organization-profile-members-panel/members-table-tab.types';
import type { InviteMembersForm } from '../organization-profile/organization-profile-members-panel/organization-profile-invite-members.controller';
import { useInviteMembersForm } from '../organization-profile/organization-profile-members-panel/organization-profile-invite-members.controller';
import type { InviteMembersInput } from '../organization-profile/organization-profile-members-panel/organization-profile-invite-members.model';

export interface InviteMembersModalControllerOptions {
  roles: MembersRoles | null;
  defaultRole: string | null;
  invite: ((input: InviteMembersInput) => Promise<void>) | undefined;
  close: () => void;
}

export function useInviteMembersModalController({
  roles,
  defaultRole,
  invite,
  close,
}: InviteMembersModalControllerOptions): InviteMembersForm {
  const m = useMessages('organizationProfile').members.invite;
  const locale = useLocale();
  const toast = useToastManager();

  return useInviteMembersForm({
    roles,
    defaultRole,
    errorFallback: m.error,
    send: invite,
    onSent: invited => {
      close();
      toast.add({ type: 'success', label: plural(m.sent, invited.length, locale) });
    },
  }).invite;
}
