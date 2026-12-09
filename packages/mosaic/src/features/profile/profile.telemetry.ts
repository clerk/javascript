import type { ComponentMountedTelemetry } from '../../hooks/use-component-mounted-telemetry';
import type { ComponentOpenedTelemetry } from '../../hooks/use-component-opened-telemetry';
import type { OrganizationProfileProps } from '../organization-profile/organization-profile';
import type { UserProfileProps } from '../user-profile/user-profile';

export function profileTelemetry({
  routing = 'virtual',
  customPages = [],
  pageOrder,
  apiKeysProps,
}: Pick<
  UserProfileProps | OrganizationProfileProps,
  'routing' | 'customPages' | 'pageOrder' | 'apiKeysProps'
>): ComponentMountedTelemetry {
  return {
    routing,
    customPageCount: customPages.length,
    pageOrder: pageOrder !== undefined,
    hideAPIKeys: apiKeysProps?.hide ?? false,
  };
}

export function customPagesTelemetry(
  ...sources: ({ customPages?: readonly unknown[] } | undefined)[]
): ComponentOpenedTelemetry {
  return sources.some(source => (source?.customPages?.length ?? 0) > 0) ? { customPages: true } : {};
}
