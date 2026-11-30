import { useCallback, useState } from 'react';

import { Button } from '../../../components/button';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { useMessages } from '../../../localization';
import type { RenderProfilePage } from '../../profile-pages/profile-pages.view';
import { useAccessPanelModel } from './access.model';
import { AccessPanelSkeleton } from './access.skeleton';
import { AccessPanel } from './access.view';

export function OrganizationProfileAccessPanel({ render }: { render: RenderProfilePage }) {
  const [directoryParentId, setDirectoryParentId] = useState<string | null>(null);
  const [sessionVerifiedDomains, setSessionVerifiedDomains] = useState<string[]>([]);
  const onDomainVerified = useCallback((domain: string) => {
    setSessionVerifiedDomains(current => (current.includes(domain) ? current : [...current, domain]));
  }, []);
  const model = useAccessPanelModel({
    directoryParentId,
    onManageDirectory: setDirectoryParentId,
    sessionVerifiedDomains,
    onDomainVerified,
  });
  const m = useMessages('organizationProfile').access;

  switch (model.status) {
    case 'hidden':
      return render(null);
    case 'loading':
      return render(<AccessPanelSkeleton />);
    case 'error':
      return render(
        <Panel.Root>
          <Panel.Title>{m.title}</Panel.Title>
          <Section.Root>
            <Section.Error>{m.loadPoliciesError}</Section.Error>
            <Button onClick={() => void model.retry()}>{m.retry}</Button>
          </Section.Root>
        </Panel.Root>,
      );
    case 'ready':
      return (
        <AccessPanel
          data={model.data}
          render={render}
        />
      );
  }
}
