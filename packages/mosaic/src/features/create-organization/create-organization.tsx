'use client';

import type { ReactElement, ReactNode } from 'react';
import { useMemo, useState } from 'react';

import type { CardElevationProps } from '../../components/card';
import { CardContext } from '../../components/card';
import { useMembersPanelRolesModel } from '../organization-profile/organization-profile-members-panel/organization-profile-members-panel.model';
import type {
  CreateOrganizationControllerOptions,
  CreateOrganizationReadyModel,
} from './create-organization.controller';
import {
  useCreateOrganizationController,
  useCreateOrganizationInviteController,
} from './create-organization.controller';
import type { CreateOrganizationModelOptions } from './create-organization.model';
import { useCreateOrganizationModel } from './create-organization.model';
import type { CreateOrganizationStepsProps } from './create-organization.view';
import { CreateOrganizationView } from './create-organization.view';

/** Everything `<CreateOrganization />` takes: where to go once the organization exists, and whether to offer invitations first. */
export type CreateOrganizationProps = CreateOrganizationModelOptions &
  CardElevationProps & {
    /**
     * Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in.
     */
    fallback?: ReactNode;
  };

/**
 * A form that creates an organization: a logo, a name and, where your app uses them, a slug.
 * The new organization becomes the active one. The next step invites members to it, unless
 * `skipInvitationScreen` turns it off. When `skipInvitationScreen` is unset, the step is skipped only
 * when the organization can hold just one member. It renders
 * `fallback` until Clerk answers, and nothing at all when nobody is signed in.
 *
 * @example
 * ```tsx
 * <CreateOrganization />
 * ```
 *
 * @example
 * `afterCreateOrganizationUrl` is where the flow lands once it finishes, and takes a `:param`
 * template, a plain path, or a function of the new organization.
 * ```tsx
 * <CreateOrganization
 *   afterCreateOrganizationUrl='/orgs/:slug'
 *   skipInvitationScreen
 * />
 * ```
 */
export function CreateOrganization({
  fallback,
  elevation,
  ...options
}: CreateOrganizationProps = {}): ReactElement | null {
  const model = useCreateOrganizationModel(options);
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (model.status === 'hidden') {
    return null;
  }

  return (
    <CardContext.Provider value={cardDefaults}>
      <RestartableCreateOrganization model={model} />
    </CardContext.Provider>
  );
}

function RestartableCreateOrganization({ model }: { model: CreateOrganizationReadyModel }) {
  const [round, setRound] = useState(0);

  return (
    <ConnectedCreateOrganization
      key={round}
      model={model}
      onRestart={() => setRound(current => current + 1)}
    />
  );
}

function ConnectedCreateOrganization({
  model,
  onRestart,
}: {
  model: CreateOrganizationReadyModel;
  onRestart: () => void;
}) {
  const steps = useCreateOrganizationFlow(model, { onRestart });

  return (
    <CreateOrganizationView
      {...steps}
      renderBranding={model.renderBranding}
    />
  );
}

export function useCreateOrganizationFlow(
  model: CreateOrganizationReadyModel,
  options: CreateOrganizationControllerOptions = {},
): CreateOrganizationStepsProps {
  const controller = useCreateOrganizationController(model, options);
  const organizationId = controller.step.step === 'create' ? null : controller.step.organizationId;
  const roles = useMembersPanelRolesModel(controller.step.step === 'invite');
  const invite = useCreateOrganizationInviteController({
    organizationId,
    roles: roles.roles,
    defaultRole: roles.defaultRole,
    onInvite: model.onInvite,
    onSent: controller.onInvitationsSent,
  });

  return { ...controller, slugEnabled: model.slugEnabled, invite };
}
