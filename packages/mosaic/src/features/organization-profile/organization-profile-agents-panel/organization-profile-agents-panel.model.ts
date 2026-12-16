import { ClerkRuntimeError } from '@clerk/shared/error';
import { useOrganization, useSession } from '@clerk/shared/react';
import type { OrganizationAgentResource } from '@clerk/shared/types';

import { useMosaicEnvironment } from '../../../hooks/use-mosaic-environment';
import { useOrganizationAgentsQuery } from '../../../queries/use-organization-agents-query';
import { save } from '../../../utils/errors';
import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';

const PAGE_SIZE = 10;

export function useAgentsPanelAccessModel() {
  const { isLoaded, organization } = useOrganization();
  const { isLoaded: isSessionLoaded, session } = useSession();
  const environment = useMosaicEnvironment();

  if (!isLoaded || !isSessionLoaded || !environment) {
    return { status: 'loading' as const };
  }

  const canCreate = session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.agentsCreate }) ?? false;
  const canConnect = session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.agentsConnect }) ?? false;
  const canRead =
    canCreate ||
    canConnect ||
    (session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.membershipsRead }) ?? false);

  if (!organization || !session || !canRead) {
    return { status: 'hidden' as const };
  }

  return {
    status: 'ready' as const,
    organizationId: organization.id,
    sessionId: session.id,
    canRead,
    canCreate,
  };
}

export function useAgentsPanelModel({
  canRead,
  canCreate,
  page,
  query,
}: {
  canRead: boolean;
  canCreate: boolean;
  page: number;
  query: string;
}) {
  const { organization } = useOrganization();
  const agentsQuery = useOrganizationAgentsQuery({
    enabled: canRead,
    pageSize: PAGE_SIZE,
    initialPage: page,
    query,
  });

  const rows = (agentsQuery.data?.data ?? [])
    .filter(agent => agent.organizationId === organization?.id)
    .map(toAgentRow);

  return {
    rows,
    pageSize: PAGE_SIZE,
    totalCount: agentsQuery.data?.total_count ?? 0,
    page,
    isLoading: canRead && agentsQuery.isLoading,
    isFetching: agentsQuery.isFetching,
    isError: agentsQuery.isError,
    retry: () => {
      agentsQuery.revalidate();
    },
    createAgent: canCreate
      ? async (input: { name: string }): Promise<OrganizationAgentResource> => {
          if (!organization) {
            throw new ClerkRuntimeError('Organization unavailable.', { code: 'organization_unavailable' });
          }
          let created: OrganizationAgentResource | undefined;
          await save(
            async () => {
              created = await organization.createAgent({ name: input.name });
            },
            ['name'],
            { name: 'name' },
          );
          if (!created) {
            throw new ClerkRuntimeError('Agent creation failed.', { code: 'generic' });
          }
          agentsQuery.revalidate();
          return created;
        }
      : undefined,
    removeAgent: canCreate
      ? async (agentId: string) => {
          if (!organization) {
            throw new ClerkRuntimeError('Organization unavailable.', { code: 'organization_unavailable' });
          }
          await organization.removeAgent(agentId);
          agentsQuery.revalidate();
        }
      : undefined,
  };
}

function toAgentRow(agent: OrganizationAgentResource) {
  return {
    id: agent.id,
    name: agent.name,
    createdAt: agent.createdAt,
    scopes: [...agent.scopes],
  };
}
