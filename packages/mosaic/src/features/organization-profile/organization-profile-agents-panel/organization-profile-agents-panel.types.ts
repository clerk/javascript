import type { MouseEventHandler, Ref, RefObject } from 'react';

import type { ConfirmController } from '../../../blocks/confirm';
import type { DialogFocusTarget } from '../../../components/dialog';
import type { UseFormResult } from '../../../components/form';

export interface OrganizationProfileAgent {
  id: string;
  name: string;
  createdAtLabel: string;
  scopes: string[];
}

export interface CreateAgentFormValues {
  name: string;
}

export interface CreateAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: DialogFocusTarget;
  form: UseFormResult<CreateAgentFormValues>;
}

export interface AgentsPanelViewProps {
  agents: OrganizationProfileAgent[];
  pageSize: number;
  totalCount: number;
  page: number;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
  searchInputRef: RefObject<HTMLInputElement>;
  createButtonRef: RefObject<HTMLButtonElement>;
  onCreate?: MouseEventHandler<HTMLButtonElement>;
  createDialog?: CreateAgentDialogProps;
  registerTrigger?: (id: string) => Ref<HTMLButtonElement>;
  remove?: ConfirmController<OrganizationProfileAgent>;
  finalFocus?: () => HTMLElement | null;
}
