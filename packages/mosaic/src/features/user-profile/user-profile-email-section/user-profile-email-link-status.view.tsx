import { AuthEmailLinkStatus } from '../../../blocks/auth';
import { Card } from '../../../components/card';
import { useMessages } from '../../../localization';
import type { UserProfileEmailLinkStatus } from './user-profile-email-section.types';

export function UserProfileEmailLinkStatusView({ status }: { status: UserProfileEmailLinkStatus }) {
  const messages = useMessages('signUp').emailLinkStatus;
  const { linkClientMismatch } = useMessages('userProfile').email;

  return (
    <Card.Root>
      <AuthEmailLinkStatus
        messages={{ ...messages, clientMismatch: { ...messages.clientMismatch, description: linkClientMismatch } }}
        status={status}
      />
    </Card.Root>
  );
}
