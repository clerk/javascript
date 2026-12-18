'use client';

import type { ReactElement } from 'react';
import { useEffect, useMemo } from 'react';

import { ApplicationLogo } from '../../blocks/application-logo';
import { Card, CardContext } from '../../components/card';
import { fill, useMessages } from '../../localization';
import type { AuthTaskStatus } from '../auth-flow/auth-flow.types';
import { useCreateOrganizationFlow } from '../create-organization/create-organization';
import type { CreateOrganizationReadyModel } from '../create-organization/create-organization.controller';
import {
  CreateOrganizationSteps,
  type CreateOrganizationStepsProps,
} from '../create-organization/create-organization.view';
import { organizationListBusyKeys } from '../organization-list/organization-list.types';
import type {
  TaskChooseOrganizationController,
  TaskChooseOrganizationReadyController,
} from './task-choose-organization.controller';
import {
  useTaskChooseOrganizationController,
  useTaskChooseOrganizationScreenController,
} from './task-choose-organization.controller';
import type { TaskChooseOrganizationModelOptions } from './task-choose-organization.model';
import { useTaskChooseOrganizationModel } from './task-choose-organization.model';
import { TaskChooseOrganizationSkeletonSteps } from './task-choose-organization.skeleton';
import type { TaskChooseOrganizationData, TaskChooseOrganizationProps } from './task-choose-organization.types';
import { TaskChooseOrganizationSteps } from './task-choose-organization.view';

/**
 * A card where a signed-in user who must belong to an Organization picks one to continue with. It
 * lists the Organizations they belong to, and the ones they're invited to or can ask to join. If
 * they're allowed to create Organizations, a button opens the create-organization form in place of
 * the list. Once the user chooses an Organization, they go on to their next task, or to
 * `redirectUrlComplete` when none is left. A user who doesn't need to choose an Organization is redirected
 * right away.
 *
 * @example
 * ```tsx
 * <TaskChooseOrganization redirectUrlComplete='/dashboard' />
 * ```
 */
export function TaskChooseOrganization({
  fallback,
  elevation,
  ...options
}: TaskChooseOrganizationProps): ReactElement | null {
  const task = useTaskChooseOrganizationFlow(options);
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);

  if (task.status === 'loading') {
    return <>{fallback}</>;
  }

  return (
    <CardContext.Provider value={cardDefaults}>
      {task.status === 'ready' ? (
        <Card.Root
          density='relaxed'
          renderBranding={task.renderBranding}
        >
          {task.applicationLogo ? <ApplicationLogo {...task.applicationLogo} /> : null}
          <TaskChooseOrganizationContent controller={task} />
        </Card.Root>
      ) : (
        <TaskChooseOrganizationContent controller={task} />
      )}
    </CardContext.Provider>
  );
}

export type TaskChooseOrganizationFlowController =
  | TaskChooseOrganizationController
  | { status: 'complete'; onContinue: () => Promise<unknown> };

export function useTaskChooseOrganizationFlow(
  options: TaskChooseOrganizationModelOptions & { enabled?: boolean },
): TaskChooseOrganizationFlowController {
  const model = useTaskChooseOrganizationModel(options);
  const controller = useTaskChooseOrganizationController(model);

  if (controller.status !== 'ready' && model.status === 'complete') {
    return { status: 'complete', onContinue: model.onContinue };
  }
  return controller;
}

export function taskChooseOrganizationStatus(controller: TaskChooseOrganizationFlowController): AuthTaskStatus {
  if (controller.status === 'loading' || (controller.status === 'ready' && controller.organizationsLoading)) {
    return 'loading';
  }
  return controller.status === 'ready' && controller.isPending ? 'busy' : 'ready';
}

export function TaskChooseOrganizationContent({
  controller,
}: {
  controller: TaskChooseOrganizationFlowController;
}): ReactElement | null {
  if (controller.status === 'ready') {
    if (controller.organizationsLoading) {
      return (
        <TaskChooseOrganizationSkeletonSteps
          canCreate={Boolean(controller.createOrganization)}
          identifier={controller.identifier}
        />
      );
    }
    return <ConnectedTaskChooseOrganizationSteps controller={controller} />;
  }
  if (controller.status === 'complete') {
    return <ContinueAfterTask onContinue={controller.onContinue} />;
  }
  return null;
}

function ContinueAfterTask({ onContinue }: { onContinue: () => Promise<unknown> }): null {
  useEffect(() => {
    void onContinue();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- The session leaves this task once; a later render must not navigate again.
  }, []);

  return null;
}

function ConnectedTaskChooseOrganizationSteps({ controller }: { controller: TaskChooseOrganizationReadyController }) {
  const screen = useTaskChooseOrganizationScreenController(controller);
  const { createOrganization } = controller;

  return (
    <TaskChooseOrganizationSteps
      {...controller}
      step={screen.step}
      createSteps={
        createOrganization ? (
          <TaskChooseOrganizationCreateSteps
            model={createOrganization}
            creationDefaults={controller.creationDefaults}
            advisory={controller.advisory}
            onCancel={screen.onCancelCreate}
            isCreating={controller.pendingKey === organizationListBusyKeys.createOrganization()}
            isDisabled={controller.isPending}
          />
        ) : undefined
      }
      onCreateOrganization={screen.onCreateOrganization}
    />
  );
}

function TaskChooseOrganizationCreateSteps({
  model,
  creationDefaults,
  advisory,
  ...props
}: Pick<TaskChooseOrganizationData, 'creationDefaults' | 'advisory'> &
  Pick<CreateOrganizationStepsProps, 'onCancel' | 'isCreating' | 'isDisabled'> & {
    model: CreateOrganizationReadyModel;
  }) {
  const m = useMessages('taskChooseOrganization');
  const steps = useCreateOrganizationFlow(model, { initialValues: creationDefaults });

  return (
    <CreateOrganizationSteps
      {...steps}
      {...props}
      notice={advisory ? fill(m.organizationAlreadyExists, { ...advisory }) : undefined}
    />
  );
}
