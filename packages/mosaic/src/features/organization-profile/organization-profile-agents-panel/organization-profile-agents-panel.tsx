import type { ReactNode } from 'react';

import {
  useAgentsPanelController,
  useAgentsPanelSearchController,
} from './organization-profile-agents-panel.controller';
import { useAgentsPanelAccessModel, useAgentsPanelModel } from './organization-profile-agents-panel.model';
import { OrganizationProfileAgentsPanelView } from './organization-profile-agents-panel.view';

export function OrganizationProfileAgentsPanel({ fallback }: { fallback?: ReactNode }) {
  const access = useAgentsPanelAccessModel();
  if (access.status === 'loading') {
    return fallback ?? null;
  }
  if (access.status === 'hidden') {
    return null;
  }
  return (
    <ConnectedAgentsPanel
      key={`${access.organizationId}:${access.sessionId}:${access.canRead}:${access.canCreate}`}
      canRead={access.canRead}
      canCreate={access.canCreate}
    />
  );
}

function ConnectedAgentsPanel({ canRead, canCreate }: { canRead: boolean; canCreate: boolean }) {
  const search = useAgentsPanelSearchController();
  const model = useAgentsPanelModel({
    canRead,
    canCreate,
    page: search.page,
    query: search.query,
  });
  const props = useAgentsPanelController(model, search);
  return <OrganizationProfileAgentsPanelView {...props} />;
}
