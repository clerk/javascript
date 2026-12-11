import { isOrganizationId } from '@clerk/shared/internal/clerk-js/organization';
import type { ReactNode } from 'react';

import { useMessages } from '../../localization';
import type { APIKeysProps } from './api-keys.types';
import { useAPIKeysTableController, useAPIKeysTableSearchController } from './api-keys-table.controller';
import { resolveAPIKeysTableMessages } from './api-keys-table.messages';
import { PAGE_SIZE, useAPIKeysTableModel } from './api-keys-table.model';
import { APIKeysTableSkeleton } from './api-keys-table.skeleton';
import type { APIKeysTableMessages } from './api-keys-table.types';
import { APIKeysTableView } from './api-keys-table.view';

export interface APIKeysTableProps extends Pick<APIKeysProps, 'perPage' | 'showDescription'> {
  subject: string;
  messages?: Partial<APIKeysTableMessages>;
  fallback?: ReactNode;
}

export function APIKeysTable(props: APIKeysTableProps) {
  return (
    <SubjectAPIKeysTable
      key={props.subject}
      {...props}
    />
  );
}

function SubjectAPIKeysTable({
  subject,
  perPage,
  showDescription = false,
  messages: overrides,
  fallback,
}: APIKeysTableProps) {
  const messages = resolveAPIKeysTableMessages(
    useMessages('apiKeys'),
    isOrganizationId(subject) ? 'organization' : 'user',
    overrides,
  );
  const pageSize = perPage !== undefined && Number.isInteger(perPage) && perPage > 0 ? perPage : PAGE_SIZE;
  const search = useAPIKeysTableSearchController();
  const model = useAPIKeysTableModel(subject, pageSize, search.query);
  const { isLoaded, isAvailable, isLoading, manage, ...controller } = useAPIKeysTableController(model, {
    showDescription,
    messages,
  });

  if (!isLoaded || !isAvailable) {
    return fallback ?? null;
  }
  if (isLoading) {
    return (
      <APIKeysTableSkeleton
        messages={messages}
        canManage={Boolean(manage)}
      />
    );
  }

  return (
    <APIKeysTableView
      messages={messages}
      pageSize={pageSize}
      {...controller}
      searchValue={search.searchValue}
      onSearchChange={search.onSearchChange}
      {...manage}
    />
  );
}
