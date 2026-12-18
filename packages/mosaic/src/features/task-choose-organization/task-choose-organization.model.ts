import { buildTaskUrl } from '@clerk/shared/internal/clerk-js/sessionTasks';
import { useClerk, useOrganizationCreationDefaults, useSession, useUser } from '@clerk/shared/react';
import type { DecorateUrl, SessionResource, SessionTask } from '@clerk/shared/types';

import { applicationLogo } from '../../blocks/application-logo';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { type Landing, landingOf, navigateWhileActivating, signOutOfTask } from '../../utils/redirect';
import { useCreateOrganizationModel } from '../create-organization/create-organization.model';
import type { OrganizationListReadyModel } from '../organization-list/organization-list.controller';
import { unavailableOrganization, useOrganizationListEntries } from '../organization-list/organization-list.model';
import type { TaskChooseOrganizationData, TaskChooseOrganizationProps } from './task-choose-organization.types';

export type TaskChooseOrganizationModelOptions = Pick<TaskChooseOrganizationProps, 'redirectUrlComplete'> & {
  /**
   * Whether the flow that draws this task in its card also draws the session's next task. When it does, finishing this
   * task leaves the next one to that flow and does not navigate to the next task's URL.
   */
  hostsTask?: (task: SessionTask) => boolean;
};

export type TaskChooseOrganizationReadyModel = OrganizationListReadyModel &
  TaskChooseOrganizationData & {
    onSignOut: () => Promise<unknown>;
  };

export type TaskChooseOrganizationModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | { status: 'complete'; onContinue: () => Promise<unknown> }
  | TaskChooseOrganizationReadyModel;

const TASK_KEY = 'choose-organization';
const ABSOLUTE_URL = /^https?:\/\//;

export function useTaskChooseOrganizationModel({
  redirectUrlComplete,
  hostsTask,
  enabled = true,
}: TaskChooseOrganizationModelOptions & { enabled?: boolean }): TaskChooseOrganizationModel {
  const { isLoaded: isUserLoaded, user } = useUser();
  const { isLoaded: isSessionLoaded, session } = useSession();
  const clerk = useClerk();
  const environment = useMosaicEnvironment();
  const router = useMosaicRouter();

  const continueAfterTask = async (current: SessionResource, decorateUrl?: DecorateUrl): Promise<Landing> => {
    const task = current.currentTask;
    if (task && hostsTask?.(task)) {
      return 'stay';
    }
    if (task) {
      const opened = await navigateWhileActivating(
        router,
        clerk.__internal_getOption('taskUrls')?.[task.key] ?? buildTaskUrl(task, { base: clerk.buildSignInUrl() }),
      );
      return opened ? 'leave' : 'stay';
    }
    const decorated = decorateUrl ? decorateUrl(redirectUrlComplete) : redirectUrlComplete;
    if (decorated !== redirectUrlComplete && ABSOLUTE_URL.test(decorated)) {
      router.windowNavigate(decorated);
      return 'leave';
    }
    const landing = landingOf(redirectUrlComplete);
    const opened = await navigateWhileActivating(router, redirectUrlComplete);
    return opened ? landing : 'stay';
  };

  const createOrganization = useCreateOrganizationModel({
    skipInvitationScreen: true,
    enabled,
    navigate: ({ session: next, decorateUrl }) => continueAfterTask(next, decorateUrl),
  });
  const { findOrganization: _findOrganization, ...entries } = useOrganizationListEntries({ enabled });
  const creationDefaults = useOrganizationCreationDefaults({ enabled });

  if (!isUserLoaded || !isSessionLoaded || !environment) {
    return { status: 'loading' };
  }

  if (!user || !session) {
    return { status: 'hidden' };
  }

  const task = session.currentTask;
  if (!task || (task.key !== TASK_KEY && !clerk.__internal_setActiveInProgress)) {
    return { status: 'complete', onContinue: () => continueAfterTask(session) };
  }

  if (createOrganization.status === 'loading') {
    return { status: 'loading' };
  }

  const advisory = creationDefaults.data?.advisory;

  return {
    status: 'ready',
    applicationName: environment.displayConfig.applicationName,
    renderBranding: environment.displayConfig.branded,
    applicationLogo: applicationLogo(environment.displayConfig),
    hidePersonal: true,
    ...entries,
    organizationsLoading: entries.organizationsLoading || creationDefaults.isLoading,
    identifier: user.primaryEmailAddress?.emailAddress ?? user.username ?? undefined,
    exclusiveOrganizationId:
      user.organizationMemberships.find(m => m.organization.exclusiveMembership)?.organization.id ?? null,
    creationDefaults: creationDefaults.data?.form
      ? { name: creationDefaults.data.form.name, slug: creationDefaults.data.form.slug }
      : undefined,
    advisory:
      advisory?.code === 'organization_already_exists'
        ? {
            organizationName: advisory.meta['organization_name'] ?? '',
            organizationDomain: advisory.meta['organization_domain'] ?? '',
          }
        : undefined,
    createOrganization:
      createOrganization.status === 'ready' && user.createOrganizationEnabled
        ? { ...createOrganization, onComplete: () => Promise.resolve() }
        : undefined,
    onSelectOrganization: async organizationId => {
      let landing: Landing = 'stay';
      try {
        await clerk.setActive({
          organization: organizationId,
          navigate: async ({ session: next, decorateUrl }) => {
            landing = await continueAfterTask(next, decorateUrl);
          },
        });
        return landing;
      } catch (error) {
        throw unavailableOrganization(error, user.createOrganizationEnabled);
      }
    },
    onSignOut: () => signOutOfTask(clerk, session.id),
  };
}
