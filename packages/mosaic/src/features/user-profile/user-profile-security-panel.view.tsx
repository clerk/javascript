import type { ReactElement, ReactNode } from 'react';

import { Panel } from '../../components/panel';
import { useMessages } from '../../localization';
import { themeProps } from '../../props';

export interface UserProfileSecurityPanelViewProps {
  children?: ReactNode;
}

export function UserProfileSecurityPanelView({ children }: UserProfileSecurityPanelViewProps): ReactElement {
  const m = useMessages('userProfile');
  return (
    <Panel.Root render={<div {...themeProps('user-profile-security-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.pages.security}</Panel.Title>
        <Panel.Sections>{children}</Panel.Sections>
      </Panel.Body>
    </Panel.Root>
  );
}
