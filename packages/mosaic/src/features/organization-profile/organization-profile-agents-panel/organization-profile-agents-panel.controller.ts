import { useRef, useState } from 'react';

import { useConfirmController } from '../../../blocks/confirm';
import { useDebouncedAsync } from '../../../hooks/use-debounced-async';
import { useListRemovalFocus } from '../../../hooks/use-list-removal-focus';
import { useLocale, useMessages } from '../../../localization';
import { formatDate } from '../../../utils/format-date';
import type { useAgentsPanelModel } from './organization-profile-agents-panel.model';
import type { AgentsPanelViewProps, OrganizationProfileAgent } from './organization-profile-agents-panel.types';
import { useCreateAgentController } from './organization-profile-create-agent.controller';

export function useAgentsPanelSearchController() {
  const [searchValue, setSearchValue] = useState('');
  const [page, setPage] = useState(1);
  const query = useDebouncedAsync(searchValue, value => Promise.resolve(value.trim()), { delayMs: 500 });

  return {
    searchValue,
    page,
    onSearchChange: (value: string) => {
      setSearchValue(value);
      setPage(1);
    },
    onPageChange: setPage,
    query: searchValue.trim() === '' ? '' : (query.data ?? ''),
  };
}

export function useAgentsPanelController(
  model: ReturnType<typeof useAgentsPanelModel>,
  search: ReturnType<typeof useAgentsPanelSearchController>,
): AgentsPanelViewProps {
  const locale = useLocale();
  const messages = useMessages('organizationProfile').agents;

  const agents: OrganizationProfileAgent[] = model.rows.map(({ createdAt, ...agent }) => ({
    ...agent,
    createdAtLabel: formatDate(createdAt, locale),
  }));

  const searchInputRef = useRef<HTMLInputElement>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);

  const removalFocus = useListRemovalFocus({
    ids: agents.map(agent => agent.id),
    onRemove: model.removeAgent,
    fallback: () => createButtonRef.current ?? searchInputRef.current,
  });

  const remove = useConfirmController<OrganizationProfileAgent>({
    onConfirm: agent => removalFocus.remove(agent.id),
    errorFallback: messages.removeError,
  });

  const create = useCreateAgentController({
    onCreate: model.createAgent,
  });

  return {
    agents,
    pageSize: model.pageSize,
    totalCount: model.totalCount,
    page: model.page,
    searchValue: search.searchValue,
    onSearchChange: search.onSearchChange,
    onPageChange: search.onPageChange,
    isLoading: model.isLoading,
    isFetching: model.isFetching,
    isError: model.isError,
    onRetry: model.retry,
    searchInputRef,
    createButtonRef,
    onCreate: create.onOpen,
    createDialog: create.dialog,
    registerTrigger: removalFocus.registerTrigger,
    remove: model.removeAgent ? remove : undefined,
    finalFocus: removalFocus.finalFocus,
  };
}
