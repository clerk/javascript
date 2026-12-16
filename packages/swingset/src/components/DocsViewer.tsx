'use client';

import dynamic from 'next/dynamic';

import { getModule } from '@/lib/registry';

import { PlaygroundProvider } from './PlaygroundContext';

// MDX docs keyed by `group` slug → `component` slug. Group-aware so identically-named
// entries (the headless `Dialog` primitive vs. the styled `Dialog` component) stay distinct.
const docModules: Record<string, Record<string, React.ComponentType>> = {
  switcher: {
    switcher: dynamic(() => import('../stories/switcher.mdx')),
  },
  profile: {
    profile: dynamic(() => import('../stories/profile.mdx')),
  },
  'user-profile': {
    'user-profile': dynamic(() => import('../stories/user-profile.mdx')),
    'user-profile-profile-panel': dynamic(() => import('../stories/user-profile-profile-panel.mdx')),
    'user-profile-security-panel': dynamic(() => import('../stories/user-profile-security-panel.mdx')),
    'user-profile-billing-panel': dynamic(() => import('../stories/user-profile-billing-panel.mdx')),
    'user-profile-api-keys-panel': dynamic(() => import('../stories/user-profile-api-keys-panel.mdx')),
    'user-profile-profile-section': dynamic(() => import('../stories/user-profile-profile-section.mdx')),
    'user-profile-email-section': dynamic(() => import('../stories/user-profile-email-section.mdx')),
    'user-profile-phone-section': dynamic(() => import('../stories/user-profile-phone-section.mdx')),
    'user-profile-password-section': dynamic(() => import('../stories/user-profile-password-section.mdx')),
    'user-profile-passkeys-section': dynamic(() => import('../stories/user-profile-passkeys-section.mdx')),
    'user-profile-mfa-section': dynamic(() => import('../stories/user-profile-mfa-section.mdx')),
    'user-profile-active-devices-section': dynamic(() => import('../stories/user-profile-active-devices-section.mdx')),
    'user-profile-subscription-section': dynamic(() => import('../stories/user-profile-subscription-section.mdx')),
    'user-profile-payment-methods-section': dynamic(
      () => import('../stories/user-profile-payment-methods-section.mdx'),
    ),
    'user-profile-billing-history-section': dynamic(
      () => import('../stories/user-profile-billing-history-section.mdx'),
    ),
    'user-profile-enterprise-accounts-section': dynamic(
      () => import('../stories/user-profile-enterprise-accounts-section.mdx'),
    ),
    'user-profile-connected-accounts-section': dynamic(
      () => import('../stories/user-profile-connected-accounts-section.mdx'),
    ),
    'user-profile-web3wallets-section': dynamic(() => import('../stories/user-profile-web3-wallets-section.mdx')),
    'user-profile-danger-section': dynamic(() => import('../stories/user-profile-danger-section.mdx')),
  },
  'organization-profile': {
    'organization-profile-access-panel': dynamic(() => import('../stories/organization-profile-access-panel.mdx')),
    'organization-profile-members-panel': dynamic(() => import('../stories/organization-profile-members-panel.mdx')),
    'organization-profile': dynamic(() => import('../stories/organization-profile.mdx')),
    'organization-profile-general-panel': dynamic(() => import('../stories/organization-profile-general-panel.mdx')),
    'organization-profile-profile-section': dynamic(
      () => import('../stories/organization-profile-profile-section.mdx'),
    ),
    'organization-profile-danger-section': dynamic(() => import('../stories/organization-profile-danger-section.mdx')),
    'organization-profile-api-keys-panel': dynamic(() => import('../stories/organization-profile-api-keys-panel.mdx')),
    'organization-profile-security-panel': dynamic(() => import('../stories/organization-profile-security-panel.mdx')),
  },
  misc: {
    'mosaic-provider': dynamic(() => import('../stories/mosaic-provider.mdx')),
    'user-button': dynamic(() => import('../stories/user-button.mdx')),
    'organization-switcher': dynamic(() => import('../stories/organization-switcher.mdx')),
    'create-organization': dynamic(() => import('../stories/create-organization.mdx')),
    'organization-list': dynamic(() => import('../stories/organization-list.mdx')),
    'task-choose-organization': dynamic(() => import('../stories/task-choose-organization.mdx')),
    'user-avatar': dynamic(() => import('../stories/user-avatar.mdx')),
    'invite-members-button': dynamic(() => import('../stories/invite-members-button.mdx')),
    'api-keys-table': dynamic(() => import('../stories/api-keys-table.mdx')),
    'o-auth-consent': dynamic(() => import('../stories/oauth-consent.mdx')),
    'o-auth-device-verification': dynamic(() => import('../stories/oauth-device-verification.mdx')),
    reverification: dynamic(() => import('../stories/reverification.mdx')),
    waitlist: dynamic(() => import('../stories/waitlist.mdx')),
    'task-setup-mfa': dynamic(() => import('../stories/task-setup-mfa.mdx')),
    'task-reset-password': dynamic(() => import('../stories/task-reset-password.mdx')),
    'sign-in-button': dynamic(() => import('../stories/sign-in-button.mdx')),
    'sign-in-with-metamask-button': dynamic(() => import('../stories/sign-in-with-metamask-button.mdx')),
    'sign-up-button': dynamic(() => import('../stories/sign-up-button.mdx')),
    'sign-out-button': dynamic(() => import('../stories/sign-out-button.mdx')),
  },
  authentication: {
    'sign-in': dynamic(() => import('../stories/sign-in.mdx')),
    'sign-up': dynamic(() => import('../stories/sign-up.mdx')),
  },
  blocks: {
    'application-logo': dynamic(() => import('../stories/application-logo.mdx')),
    confirmation: dynamic(() => import('../stories/confirmation.mdx')),
    destructive: dynamic(() => import('../stories/destructive.mdx')),
  },
  components: {
    'action-bar': dynamic(() => import('../stories/action-bar.mdx')),
    avatar: dynamic(() => import('../stories/avatar.mdx')),
    'avatar-group': dynamic(() => import('../stories/avatar-group.mdx')),
    badge: dynamic(() => import('../stories/badge.mdx')),
    chart: dynamic(() => import('../stories/chart.component.mdx')),
    link: dynamic(() => import('../stories/link.mdx')),
    'middle-truncate': dynamic(() => import('../stories/middle-truncate.mdx')),
    skeleton: dynamic(() => import('../stories/skeleton.mdx')),
    banner: dynamic(() => import('../stories/banner.mdx')),
    button: dynamic(() => import('../stories/button.mdx')),
    card: dynamic(() => import('../stories/card.component.mdx')),
    checkbox: dynamic(() => import('../stories/checkbox.mdx')),
    combobox: dynamic(() => import('../stories/combobox.mdx')),
    'copy-button': dynamic(() => import('../stories/copy-button.mdx')),
    'provider-button': dynamic(() => import('../stories/provider-button.mdx')),
    'data-list': dynamic(() => import('../stories/data-list.mdx')),
    input: dynamic(() => import('../stories/input.mdx')),
    'input-group': dynamic(() => import('../stories/input-group.mdx')),
    pagination: dynamic(() => import('../stories/pagination.mdx')),
    'password-input': dynamic(() => import('../stories/password-input.mdx')),
    'phone-input': dynamic(() => import('../stories/phone-input.mdx')),
    span: dynamic(() => import('../stories/span.mdx')),
    stepper: dynamic(() => import('../stories/stepper.mdx')),
    item: dynamic(() => import('../stories/item.mdx')),
    dialog: dynamic(() => import('../stories/dialog.component.mdx')),
    drawer: dynamic(() => import('../stories/drawer.component.mdx')),
    'empty-state': dynamic(() => import('../stories/empty-state.mdx')),
    entity: dynamic(() => import('../stories/entity.mdx')),
    heading: dynamic(() => import('../stories/heading.mdx')),
    icon: dynamic(() => import('../stories/icon.mdx')),
    'icon-frame': dynamic(() => import('../stories/icon-frame.mdx')),
    menu: dynamic(() => import('../stories/menu.component.mdx')),
    otp: dynamic(() => import('../stories/otp.component.mdx')),
    panel: dynamic(() => import('../stories/panel.component.mdx')),
    popover: dynamic(() => import('../stories/popover.component.mdx')),
    profile: dynamic(() => import('../stories/profile.component.mdx')),
    radio: dynamic(() => import('../stories/radio.mdx')),
    reveal: dynamic(() => import('../stories/reveal.component.mdx')),
    section: dynamic(() => import('../stories/section.mdx')),
    separator: dynamic(() => import('../stories/separator.mdx')),
    'segmented-control': dynamic(() => import('../stories/segmented-control.mdx')),
    select: dynamic(() => import('../stories/select.component.mdx')),
    switch: dynamic(() => import('../stories/switch.mdx')),
    table: dynamic(() => import('../stories/table.mdx')),
    tabs: dynamic(() => import('../stories/tabs.component.mdx')),
    'tag-input': dynamic(() => import('../stories/tag-input.component.mdx')),
    toast: dynamic(() => import('../stories/toast.mdx')),
    text: dynamic(() => import('../stories/text.mdx')),
    textarea: dynamic(() => import('../stories/textarea.mdx')),
    tooltip: dynamic(() => import('../stories/tooltip.component.mdx')),
    field: dynamic(() => import('../stories/field.component.mdx')),
    flow: dynamic(() => import('../stories/flow.component.mdx')),
    captcha: dynamic(() => import('../stories/captcha.mdx')),
    'visually-hidden': dynamic(() => import('../stories/visually-hidden.mdx')),
  },
  primitives: {
    // Headless primitives — alphabetical.
    accordion: dynamic(() => import('../stories/accordion.mdx')),
    autocomplete: dynamic(() => import('../stories/autocomplete.mdx')),
    chart: dynamic(() => import('../stories/chart.mdx')),
    combobox: dynamic(() => import('../stories/combobox.primitive.mdx')),
    collapsible: dynamic(() => import('../stories/collapsible.mdx')),
    dialog: dynamic(() => import('../stories/dialog.mdx')),
    drawer: dynamic(() => import('../stories/drawer.mdx')),
    'file-upload': dynamic(() => import('../stories/file-upload.mdx')),
    flow: dynamic(() => import('../stories/flow.mdx')),
    'image-cropper': dynamic(() => import('../stories/image-cropper.mdx')),
    menu: dynamic(() => import('../stories/menu.mdx')),
    otp: dynamic(() => import('../stories/otp.mdx')),
    popover: dynamic(() => import('../stories/popover.mdx')),
    portal: dynamic(() => import('../stories/portal.mdx')),
    select: dynamic(() => import('../stories/select.mdx')),
    table: dynamic(() => import('../stories/table.primitive.mdx')),
    tabs: dynamic(() => import('../stories/tabs.mdx')),
    'tag-input': dynamic(() => import('../stories/tag-input.mdx')),
    toast: dynamic(() => import('../stories/toast.primitive.mdx')),
    tooltip: dynamic(() => import('../stories/tooltip.mdx')),
  },
  styles: {
    // Atomic styles — shipped as StyleX atoms rather than components.
    'scroll-area': dynamic(() => import('../stories/scroll-area.mdx')),
  },
  hooks: {
    // Headless hooks — alphabetical.
    'use-form': dynamic(() => import('../stories/use-form.mdx')),
  },
  localization: {
    localization: dynamic(() => import('../stories/localization.mdx')),
  },
};

interface DocsViewerProps {
  group: string;
  slug: string;
}

export function DocsViewer({ group, slug }: DocsViewerProps) {
  const DocContent = docModules[group]?.[slug];
  if (!DocContent) {
    return (
      <div className='text-muted-foreground p-3 text-sm sm:p-8'>
        No docs found for &quot;{group}/{slug}&quot;.
      </div>
    );
  }
  const meta = getModule(group, slug)?.meta;
  return (
    // Keyed by group/slug so navigating between components resets the playground state.
    <PlaygroundProvider
      key={`${group}/${slug}`}
      meta={meta}
    >
      <article
        className={`prose prose-headings:scroll-mt-16 prose-headings:wrap-anywhere prose-p:wrap-anywhere prose-li:wrap-anywhere mx-auto w-full min-w-0 p-3 sm:p-8 ${meta?.layout === 'wide' ? 'max-w-7xl' : 'max-w-3xl'}`}
      >
        <DocContent />
      </article>
    </PlaygroundProvider>
  );
}
