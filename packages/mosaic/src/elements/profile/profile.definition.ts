import type { ProfileProps } from '../../features/profile/profile';
import type { ElementDefinition, Flat } from '../definition';
import { content, oneOf, property, string } from '../definition';

export const profileDefinition: ElementDefinition<'Profile'> = {
  tag: 'clerk-profile',
  component: 'Profile',
  props: {
    mode: oneOf(['combined', 'user', 'organization']),
    path: string(),
    routing: oneOf(['virtual', 'path', 'hash', 'query']),
    customPages: property({ icon: true, content: true }),
    pageOrder: property(),
    additionalOAuthScopes: property(),
    apiKeysProps: property(),
    afterLeaveOrganizationUrl: string(),
    organizationProfileProps: property({ 'customPages.icon': true, 'customPages.content': true }),
    fallback: content(),
  },
  toProps: toProfileProps,
};

function toProfileProps({
  mode,
  customPages,
  additionalOAuthScopes,
  afterLeaveOrganizationUrl,
  organizationProfileProps,
  ...shared
}: Flat<ProfileProps>): ProfileProps {
  switch (mode) {
    case 'organization':
      return { ...shared, customPages, afterLeaveOrganizationUrl, mode };
    case 'user':
      return { ...shared, customPages, additionalOAuthScopes, mode };
    case 'combined':
    case undefined:
      return { ...shared, customPages, additionalOAuthScopes, organizationProfileProps, mode };
  }
}
