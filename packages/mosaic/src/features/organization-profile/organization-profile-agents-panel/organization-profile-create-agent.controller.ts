import type { OrganizationAgentResource } from '@clerk/shared/types';
import type { MouseEventHandler } from 'react';
import { useRef, useState } from 'react';

import { useForm } from '../../../components/form';
import { useToastManager } from '../../../components/toast';
import { fill, useMessages } from '../../../localization';
import type { CreateAgentDialogProps, CreateAgentFormValues } from './organization-profile-agents-panel.types';

export function useCreateAgentController({
  onCreate,
}: {
  onCreate?: (input: { name: string }) => Promise<OrganizationAgentResource>;
}): {
  onOpen?: MouseEventHandler<HTMLButtonElement>;
  dialog?: CreateAgentDialogProps;
} {
  const m = useMessages('organizationProfile').agents.createDialog;
  const toast = useToastManager();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);

  const form = useForm<CreateAgentFormValues, OrganizationAgentResource | undefined>({
    initialValues: { name: '' },
    errorFallback: m.createError,
    canSubmit: values => values.name.trim().length > 0,
    onSubmit: async values => {
      if (!onCreate) {
        return undefined;
      }
      return onCreate({ name: values.name.trim() });
    },
    onSuccess: created => {
      if (created) {
        setOpen(false);
        toast.add({ type: 'success', label: fill(m.createSuccess, { name: created.name }) });
      }
    },
  });

  if (!onCreate) {
    return {};
  }

  return {
    onOpen: event => {
      trigger.current = event.currentTarget;
      form.reset();
      setOpen(true);
    },
    dialog: {
      open,
      onOpenChange: next => {
        if (!next && !form.isSubmitting) {
          setOpen(false);
        }
      },
      finalFocus: trigger,
      form,
    },
  };
}
