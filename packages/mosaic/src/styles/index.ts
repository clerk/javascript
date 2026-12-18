// StyleX-only barrel: the entry for the isolated CSS tsdown config.
// It re-exports every Mosaic component plus the tokens and helpers, so the
// StyleX rollup plugin can walk this graph and extract one static `styles.css`.

export type { MosaicComponentProps, MosaicElementProps } from '../props';
export { ActionBar } from '../components/action-bar';
export type {
  ActionBarActionProps,
  ActionBarCountProps,
  ActionBarDismissProps,
  ActionBarRootProps,
  ActionBarSeparatorProps,
} from '../components/action-bar';
export { Avatar } from '../components/avatar';
export type { AvatarProps, AvatarImageProps, AvatarFallbackProps, AvatarIconProps } from '../components/avatar';
export { AvatarGroup } from '../components/avatar-group';
export type { AvatarGroupProps, AvatarGroupOverflowProps } from '../components/avatar-group';
export { Badge } from '../components/badge';
export type { BadgeProps } from '../components/badge';
export { Banner } from '../components/banner';
export { Branding } from '../components/branding';
export type { BrandingProps } from '../components/branding';
export type {
  BannerActionsProps,
  BannerContentProps,
  BannerDescriptionProps,
  BannerLabelProps,
  BannerRootProps,
} from '../components/banner';
export { Button, SubmitButton } from '../components/button';
export type { ButtonProps, SpinDelayOptions, SubmitButtonProps } from '../components/button';
export { Captcha } from '../components/captcha';
export type { CaptchaProps } from '../components/captcha';
export { Card } from '../components/card';
export { Checkbox } from '../components/checkbox';
export type { CheckboxProps } from '../components/checkbox';
export type { CardProps } from '../components/card';
export { Drawer } from '../components/drawer';
export type {
  DrawerCloseProps,
  DrawerDescriptionProps,
  DrawerPopupProps,
  DrawerRootProps,
  DrawerTitleProps,
  DrawerTriggerProps,
} from '../components/drawer';
export { EmptyState } from '../components/empty-state';
export type {
  EmptyStateActionsProps,
  EmptyStateDescriptionProps,
  EmptyStateIconProps,
  EmptyStateProps,
  EmptyStateLabelProps,
} from '../components/empty-state';
export { Combobox } from '../components/combobox';
export type {
  ComboboxDetailProps,
  ComboboxEmptyProps,
  ComboboxInputProps,
  ComboboxItemIndicatorProps,
  ComboboxItemProps,
  ComboboxLabelProps,
  ComboboxListProps,
  ComboboxMediaProps,
  ComboboxPopupProps,
  ComboboxRootProps,
  ComboboxSize,
} from '../components/combobox';
export { DataList } from '../components/data-list';
export type { DataListProps } from '../components/data-list';
export { Dialog } from '../components/dialog';
export type {
  DialogCloseButtonProps,
  DialogCloseProps,
  DialogCompactPlacement,
  DialogPopupProps,
  DialogRootProps,
  DialogVariant,
  DialogTriggerProps,
} from '../components/dialog';
export { Entity } from '../components/entity';
export { Field } from '../components/field';
export type { FieldDescriptionProps, FieldErrorProps, FieldLabelProps, FieldRootProps } from '../components/field';
export { Flow } from '../components/flow';
export type { FlowRootProps, FlowStepProps } from '../components/flow';
export { Heading, HeadingContext } from '../components/heading';
export type { HeadingProps } from '../components/heading';
export { Icon, IconFrame } from '../components/icon';
export type { IconFrameProps, IconProps } from '../components/icon';
export { Input } from '../components/input';
export type { InputProps, InputVariant } from '../components/input';
export { InputGroup } from '../components/input-group';
export type { InputGroupAddonProps, InputGroupRootProps } from '../components/input-group';
export { Pagination } from '../components/pagination';
export type { PaginationProps } from '../components/pagination';
export { PasswordInput } from '../components/password-input';
export type { PasswordInputProps } from '../components/password-input';
export { PhoneInput } from '../components/phone-input';
export type { CountryIso, PhoneInputProps } from '../components/phone-input';
export { Item } from '../components/item';
export type { ItemProps } from '../components/item';
export { Link } from '../components/link';
export type { LinkProps } from '../components/link';
export { Menu } from '../components/menu';
export { TagInput } from '../components/tag-input';
export type { TagInputProps } from '../components/tag-input';
export { Otp } from '../components/otp';
export type { OtpProps, OtpStatus } from '../components/otp';
export type {
  MenuCheckboxItemIndicatorProps,
  MenuCheckboxItemProps,
  MenuItemProps,
  MenuLabelProps,
  MenuMediaProps,
  MenuPopupProps,
  MenuProps,
  MenuRadioGroupProps,
  MenuRadioItemIndicatorProps,
  MenuRadioItemProps,
  MenuSeparatorProps,
  MenuTriggerProps,
} from '../components/menu';
export { MiddleTruncate } from '../components/middle-truncate';
export type { MiddleTruncateProps } from '../components/middle-truncate';
export { scrollAreaRoot, scrollAreaVars, scrollAreaViewport } from '../components/scroll-area';
export type { ScrollAreaAxis, ScrollAreaGutter } from '../components/scroll-area';
export { ProviderButton, ProviderButtonGroup } from '../components/provider-button';
export type { ProviderButtonGroupProps, ProviderButtonProps } from '../components/provider-button';
export { Radio } from '../components/radio';
export type { RadioGroupProps, RadioItemProps } from '../components/radio';
export { Select } from '../components/select';
export type {
  SelectItem,
  SelectItemIndicatorProps,
  SelectItemProps,
  SelectPopupProps,
  SelectProps,
  SelectSelectAllProps,
  SelectSeparatorProps,
  SelectTriggerProps,
  SelectTriggerVariant,
  SelectValueProps,
} from '../components/select';
export { Filter } from '../components/filter';
export type {
  FilterAddProps,
  FilterBarProps,
  FilterChipFieldProps,
  FilterChipOperatorProps,
  FilterChipProps,
  FilterChipRemoveProps,
  FilterChipValueProps,
  FilterClearProps,
  FilterCondition,
  FilterEditorProps,
  FilterField,
  FilterListProps,
  FilterRootProps,
} from '../components/filter';
export { Table } from '../components/table';
export type {
  TableAlign,
  TableBodyProps,
  TableCellProps,
  TableColumnProps,
  TableExpandButtonProps,
  TableHeaderProps,
  TableRootProps,
  TableRowProps,
  TableSelectionCellProps,
  TableSelectionColumnProps,
  TableSort,
} from '../components/table';
export { Stepper } from '../components/stepper';
export type { StepperProps } from '../components/stepper';
export { Switch } from '../components/switch';
export type { SwitchProps } from '../components/switch';
export { SegmentedControl } from '../components/segmented-control';
export type { SegmentedControlItemProps, SegmentedControlRootProps } from '../components/segmented-control';
export { Separator } from '../components/separator';
export type { SeparatorProps } from '../components/separator';
export { Tabs } from '../components/tabs';
export type {
  TabsListProps,
  TabsPanelProps,
  TabsPanelsProps,
  TabsRootProps,
  TabsTabProps,
  TabsTriggerProps,
} from '../components/tabs';
export { Section } from '../components/section';
export type {
  SectionActionsProps,
  SectionContentProps,
  SectionDescriptionProps,
  SectionGroupProps,
  SectionItemProps,
  SectionItemsProps,
  SectionLabelProps,
  SectionMediaProps,
  SectionMediaSize,
  SectionRootProps,
  SectionRowProps,
  SectionTitleProps,
} from '../components/section';
export { Span } from '../components/span';
export type { SpanProps } from '../components/span';
export { Spinner } from '../components/spinner';
export type { SpinnerProps } from '../components/spinner';
export { Text, TextContext } from '../components/text';
export type { TextProps } from '../components/text';
export { Textarea } from '../components/textarea';
export type { TextareaProps } from '../components/textarea';
export { useToastManager } from '../components/toast';
export type { ToastType } from '../components/toast';
export { Tooltip } from '../components/tooltip';
export type { TooltipPopupProps, TooltipRootProps, TooltipTriggerProps } from '../components/tooltip';
export { VisuallyHidden } from '../components/visually-hidden';
export type { VisuallyHiddenProps } from '../components/visually-hidden';
export { Popover } from '../components/popover';
export type {
  PopoverCloseProps,
  PopoverDescriptionProps,
  PopoverPopupProps,
  PopoverRootProps,
  PopoverSize,
  PopoverTitleProps,
  PopoverTriggerProps,
} from '../components/popover';
export { Panel } from '../components/panel';
export type { PanelRootProps, PanelSectionsProps, PanelTitleProps } from '../components/panel';
export { Reveal } from '../components/reveal';
export type { RevealProps } from '../components/reveal';
export { Profile } from '../components/profile';
export type {
  ProfileContentProps,
  ProfileElevation,
  ProfileNavItemProps,
  ProfileNavProps,
  ProfileContentPanelProps,
  ProfileRootProps,
  ProfileTitleProps,
} from '../components/profile';
// Aliased: `Switcher` below is the feature.
export { Switcher as SwitcherParts } from '../components/switcher';
export { OAuthConsent } from '../features/oauth-consent/oauth-consent';
export { OAuthDeviceVerification } from '../features/oauth-device-verification/oauth-device-verification';
export { CreateOrganization } from '../features/create-organization/create-organization';
export { OrganizationList } from '../features/organization-list/organization-list';
export { OrganizationSwitcher } from '../features/organization-switcher/organization-switcher';
export { SignUp } from '../features/sign-up/sign-up';
export { Switcher } from '../features/switcher/switcher';
export { TaskChooseOrganization } from '../features/task-choose-organization/task-choose-organization';
export { TaskResetPassword } from '../features/task-reset-password/task-reset-password';
export { TaskSetupMFA } from '../features/task-setup-mfa/task-setup-mfa';
export { UserButton } from '../features/user-button/user-button';
export { Waitlist } from '../features/waitlist/waitlist';

import {
  colorVars,
  durationVars,
  easingVars,
  focusVars,
  fontFamilyVars,
  fontWeightVars,
  radiusVars,
  scrollbarVars,
  scrollFadeVars,
  shadowVars,
  space,
  spacingVars,
  targetVars,
  typeScaleVars,
} from '../tokens.stylex';

export {
  colorVars,
  durationVars,
  easingVars,
  focusVars,
  fontFamilyVars,
  fontWeightVars,
  radiusVars,
  scrollbarVars,
  scrollFadeVars,
  shadowVars,
  space,
  spacingVars,
  targetVars,
  typeScaleVars,
};

// Derived here, not in `tokens.stylex.ts`: `@stylexjs/enforce-extension` requires a
// `.stylex.ts` file to export nothing but its `defineVars` results. The vars are keyed
// by the same `--cl-*` names, so `keyof typeof …Vars` reproduces each token union.
export type ColorVarName = keyof typeof colorVars;
export type DurationVarName = keyof typeof durationVars;
export type EasingVarName = keyof typeof easingVars;
export type FocusVarName = keyof typeof focusVars;
export type ShadowVarName = keyof typeof shadowVars;
export type FontFamilyVarName = keyof typeof fontFamilyVars;
export type FontWeightVarName = keyof typeof fontWeightVars;
export type RadiusVarName = keyof typeof radiusVars;
export type ScrollbarVarName = keyof typeof scrollbarVars;
export type ScrollFadeVarName = keyof typeof scrollFadeVars;
export type SpacingVarName = keyof typeof spacingVars;
export type TargetVarName = keyof typeof targetVars;
export type TypeScaleVarName = keyof typeof typeScaleVars;
export { mergeStyleProps, themeProps } from '../props';
export { UserProfileMfaSectionView } from '../features/user-profile/user-profile-mfa-section/user-profile-mfa-section.view';
export { UserProfileMfaSetupView } from '../features/user-profile/user-profile-mfa-section/user-profile-mfa-setup.view';

export { APIKeysTableView } from '../features/api-keys/api-keys-table.view';
export { UserProfileEnterpriseAccountsSectionView } from '../features/user-profile/user-profile-enterprise-accounts-section/user-profile-enterprise-accounts-section.view';

export { MembersTableTabView } from '../features/organization-profile/organization-profile-members-panel/members-table-tab.view';
export { InvitationsTableTabView } from '../features/organization-profile/organization-profile-members-panel/invitations-table-tab.view';
export { RequestsTableTabView } from '../features/organization-profile/organization-profile-members-panel/requests-table-tab.view';
