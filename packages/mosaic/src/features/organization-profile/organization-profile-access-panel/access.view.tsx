import type { ReactNode } from 'react';

import { SubmitButton } from '../../../components/button';
import { Profile } from '../../../components/profile';
import { useMessages } from '../../../localization';
import type { RenderProfilePage } from '../../profile-pages/profile-pages.view';
import type { AccessController } from './access.controller';
import { useAccessController } from './access.controller';
import type { AccessConnection, AccessData } from './access.types';
import { useAccessDirectorySetupController } from './access-directory-setup.controller';
import { AccessDirectorySetupFooter, AccessDirectorySetupView } from './access-directory-setup.view';
import { AccessDomainsView } from './access-domains.view';
import { useAccessManageConnectionController } from './access-manage-connection.controller';
import { AccessManageConnectionView } from './access-manage-connection.view';
import { AccessOverview } from './access-overview.view';
import { AccessPolicyFooter, AccessPolicyView } from './access-policy.view';
import { AccessPolicySsoEditDialog } from './access-policy-sso-edit.dialog';
import { AccessSsoSetupDialog } from './access-sso-setup.view';

export function AccessPanel({ data, render }: { data: AccessData; render: RenderProfilePage }) {
  const controller = useAccessController(data);

  if (controller.subPage === 'directory') {
    return (
      <AccessDirectoryScreen
        controller={controller}
        render={render}
      />
    );
  }

  if (
    (controller.subPage === 'manageSso' || controller.subPage === 'manageDirectory') &&
    controller.managedConnection
  ) {
    return (
      <AccessManageConnectionScreen
        key={controller.managedConnection.id}
        controller={controller}
        connection={controller.managedConnection}
        render={render}
      />
    );
  }

  return render(<AccessSubPages controller={controller} />, {
    subPage: controller.subPage,
    onSubPageChange: controller.onSubPageChange,
    contentFooter: controller.subPage === 'editor' ? <AccessPolicyFooter policy={controller.policy} /> : undefined,
  });
}

function AccessDirectoryScreen({ controller, render }: { controller: AccessController; render: RenderProfilePage }) {
  const directory = useAccessDirectorySetupController({
    data: controller.data,
    onComplete: controller.onCompleteDirectorySetup,
    onClose: controller.onCloseDirectorySetup,
  });

  return render(
    <AccessSubPages
      controller={controller}
      backDisabled={directory.pending}
      directorySlot={<AccessDirectorySetupView controller={directory} />}
    />,
    {
      subPage: controller.subPage,
      onSubPageChange: next => {
        if (!directory.pending) {
          controller.onSubPageChange(next);
        }
      },
      contentFooter: <AccessDirectorySetupFooter controller={directory} />,
    },
  );
}

function AccessManageConnectionScreen({
  controller,
  connection,
  render,
}: {
  controller: AccessController;
  connection: AccessConnection;
  render: RenderProfilePage;
}) {
  const m = useMessages('organizationProfile').access;
  const manage = useAccessManageConnectionController({
    data: controller.data,
    connection,
    onClose: controller.onCloseManage,
  });

  return render(
    <AccessSubPages
      controller={controller}
      backDisabled={manage.pending}
      manageSlot={<AccessManageConnectionView controller={manage} />}
    />,
    {
      subPage: controller.subPage,
      onSubPageChange: next => {
        if (!manage.pending) {
          controller.onSubPageChange(next);
        }
      },
      contentFooter: (
        <SubmitButton
          form={manage.form.id}
          isPending={manage.form.isSubmitting}
          disabled={!manage.form.isDirty || !manage.form.canSubmit || manage.pending}
        >
          {m.saveConnection}
        </SubmitButton>
      ),
    },
  );
}

function AccessSubPages({
  controller,
  directorySlot,
  manageSlot,
  backDisabled,
}: {
  controller: AccessController;
  directorySlot?: ReactNode;
  manageSlot?: ReactNode;
  backDisabled?: boolean;
}) {
  return (
    <>
      <Profile.SubPage value={null}>
        <AccessOverview controller={controller} />
      </Profile.SubPage>
      <Profile.SubPage
        value='editor'
        backLabel={controller.backLabel}
        backDisabled={backDisabled ?? controller.backDisabled}
        onBack={controller.onBack}
      >
        <AccessPolicyView controller={controller} />
      </Profile.SubPage>
      <Profile.SubPage
        value='directory'
        backLabel={controller.backLabel}
        backDisabled={backDisabled}
        onBack={controller.onBack}
      >
        {directorySlot}
      </Profile.SubPage>
      <Profile.SubPage
        value='manageSso'
        backLabel={controller.backLabel}
        backDisabled={backDisabled}
        onBack={controller.onBack}
      >
        {manageSlot}
      </Profile.SubPage>
      <Profile.SubPage
        value='manageDirectory'
        backLabel={controller.backLabel}
        backDisabled={backDisabled}
        onBack={controller.onBack}
      >
        {manageSlot}
      </Profile.SubPage>
      <AccessDomainsView domains={controller.policy.domains} />
      <AccessPolicySsoEditDialog
        data={controller.data}
        connection={controller.policySsoEditConnection}
        onClose={controller.onClosePolicySsoEdit}
      />
      <AccessSsoSetupDialog
        open={controller.ssoSetupOpen}
        data={controller.data}
        onComplete={controller.onCompleteSsoSetup}
        onClose={controller.onCloseSsoSetup}
      />
    </>
  );
}
