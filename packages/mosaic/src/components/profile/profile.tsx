'use client';

import { useSafeLayoutEffect } from '@clerk/shared/react';
import { useMergeRefs } from '@floating-ui/react';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useAccessibleNameWarning } from '../../hooks/use-accessible-name-warning';
import { ArrowLeft } from '../../icons/glyphs/arrow-left';
import { ChevronDown } from '../../icons/glyphs/chevron-down';
import { useMessages } from '../../localization';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { Select as SelectPrimitive } from '../../primitives/select';
import type { TabsProps } from '../../primitives/tabs';
import { Tabs } from '../../primitives/tabs';
import { useRender } from '../../primitives/utils';
import { autoUpdate, getDimensions } from '../../primitives/utils/dom';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { rtl } from '../../styles/rtl.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { BadgeContext } from '../badge/badge.context';
import { Branding } from '../branding';
import type { DialogContextValue } from '../dialog';
import { Dialog } from '../dialog';
import { DialogContext, isInDialog } from '../dialog/dialog';
import { Drawer } from '../drawer';
import { Heading, HeadingLevelProvider, useHeadingLevel } from '../heading';
import { Icon } from '../icon';
import type { PanelHostValue } from '../panel/panel.context';
import { PanelHostContext } from '../panel/panel.context';
import { SelectPopup } from '../select/select';
import { VisuallyHidden } from '../visually-hidden';
import type { ProfileContextValue, ProfileDismiss, ProfileNavLayout } from './profile.context';
import { ProfileContext } from './profile.context';
import { contentScroll, contentViewportScroll, styles } from './profile.styles';
import type { ProfileSearchPage } from './profile-search';
import { ProfileSearch } from './profile-search';
import { SearchIndexPage, SearchPageContext, useProfileSearch } from './profile-search-index';

// The sentinel's width (1/2/3px) carries the CSS breakpoints into JS; unmeasured is wide.
function navLayoutFor(sentinelWidth: number): ProfileNavLayout {
  if (sentinelWidth >= 3) {
    return 'sheet';
  }
  return sentinelWidth >= 2 ? 'select' : 'column';
}

function dismissOf(dialog: DialogContextValue | null, backInNav: boolean): ProfileDismiss {
  if (!isInDialog(dialog) || !dialog.showCloseButton) {
    return 'none';
  }
  return backInNav ? 'back' : 'corner';
}

function useProfileContext(part: string): ProfileContextValue {
  const context = React.useContext(ProfileContext);
  if (!context) {
    throw new Error(`${part} must be rendered inside Profile.Root`);
  }
  return context;
}

export type ProfileElevation = 'card' | 'flush';

export interface ProfileRootProps extends Omit<MosaicComponentProps<'div'>, 'children'> {
  value: string;
  onValueChange?: (value: string) => void;
  orientation?: TabsProps['orientation'];
  activationMode?: TabsProps['activationMode'];
  renderBranding?: boolean;
  elevation?: ProfileElevation;
  children: React.ReactNode;
}

const Root = React.forwardRef<HTMLDivElement, ProfileRootProps>(function ProfileRoot(
  {
    value,
    onValueChange,
    orientation = 'vertical',
    activationMode,
    renderBranding = true,
    elevation = 'card',
    children,
    render,
    xstyle,
    ...rest
  },
  ref,
) {
  const dialog = React.useContext(DialogContext);
  const inline = elevation === 'flush' && !isInDialog(dialog);
  const fullscreen = dialog?.variant === 'fullscreen';
  const generatedTitleId = React.useId();
  const titleId = dialog?.labelId ?? generatedTitleId;
  const [sentinel, setSentinel] = React.useState<HTMLSpanElement | null>(null);
  const [navLayout, setNavLayout] = React.useState<ProfileNavLayout>('column');
  useSafeLayoutEffect(() => {
    if (!sentinel) {
      return;
    }
    return autoUpdate(sentinel, () => setNavLayout(navLayoutFor(getDimensions(sentinel).width)));
  }, [sentinel]);
  const compact = navLayout !== 'column';
  const dismiss = dismissOf(dialog, fullscreen && !compact);
  const pageTitleId = React.useId();
  const pageTitleRef = React.useRef<HTMLHeadingElement | null>(null);
  const navTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const [navItems, setNavItems] = React.useState<React.ReactNode>(null);
  // Scoped to a layout so the replacement sheet never mounts open.
  const [navOpenIn, setNavOpenIn] = React.useState<ProfileNavLayout | null>(null);
  const navOpen = navOpenIn === navLayout;
  const openNav = React.useCallback(() => setNavOpenIn(navLayout), [navLayout]);
  const closeNav = React.useCallback(() => setNavOpenIn(null), []);
  React.useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- Reset navigation when the active profile panel changes.
    setNavOpenIn(null);
  }, [navLayout]);
  const pickedPage = React.useRef<string | null>(null);
  const selectPage = React.useCallback(
    (next: string) => {
      pickedPage.current = next;
      onValueChange?.(next);
      closeNav();
    },
    [onValueChange, closeNav],
  );
  React.useEffect(() => {
    const trigger = navTriggerRef.current;
    const picked = pickedPage.current === value;
    pickedPage.current = null;
    const focusLost = trigger?.ownerDocument.activeElement === trigger?.ownerDocument.body;
    if (picked && focusLost) {
      trigger?.focus();
    }
  }, [value]);
  const search = useProfileSearch({ value, selectPage, pageTitleRef });
  const context = React.useMemo(
    () => ({
      titleId,
      renderBranding,
      compact,
      navLayout,
      navOpen,
      openNav,
      closeNav,
      value,
      selectPage,
      navItems,
      setNavItems,
      pageTitleId,
      pageTitleRef,
      navTriggerRef,
      inline,
      dismiss,
      search,
    }),
    [
      titleId,
      renderBranding,
      compact,
      navLayout,
      navOpen,
      openNav,
      closeNav,
      value,
      selectPage,
      navItems,
      pageTitleId,
      inline,
      dismiss,
      search,
    ],
  );
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('profile', { elevation: inline ? 'flush' : 'card' }),
        stylex.props(
          reset.base,
          styles.root,
          isInDialog(dialog) && styles.rootInDialog,
          fullscreen && styles.rootFullscreen,
          xstyle,
        ),
        rest,
      ),
      children: (
        <>
          <span
            aria-hidden
            ref={setSentinel}
            {...mergeStyleProps(themeProps('profile-sentinel'), stylex.props(reset.base, styles.sentinel))}
          />
          {/* First in the DOM so it takes the dialog's opening focus, as in `Card.Root`. */}
          {dismiss === 'corner' ? <Dialog.CloseButton /> : null}
          <div
            {...mergeStyleProps(
              themeProps('profile-layout'),
              stylex.props(
                reset.base,
                styles.layout,
                inline && styles.layoutInline,
                dialog !== null && !inline && styles.layoutInDialog,
                fullscreen && styles.layoutFullscreen,
              ),
            )}
          >
            {children}
          </div>
        </>
      ),
    },
  });

  return (
    <ProfileContext.Provider value={context}>
      <Tabs.Root
        value={value}
        onValueChange={selectPage}
        orientation={orientation}
        // Arrowing through the sheet's list must not switch the page behind it.
        activationMode={navLayout === 'sheet' ? 'manual' : activationMode}
      >
        {element}
      </Tabs.Root>
    </ProfileContext.Provider>
  );
});

export type ProfileTitleProps = MosaicComponentProps<'h2'>;

const Title = React.forwardRef<HTMLHeadingElement, ProfileTitleProps>(function ProfileTitle(
  { render, xstyle, ...rest },
  ref,
) {
  const { titleId } = useProfileContext('Profile.Title');
  const Tag = `h${useHeadingLevel()}` as const;
  return (
    <VisuallyHidden
      ref={ref}
      render={render ?? <Tag />}
      {...mergeStyleProps(themeProps('profile-title'), stylex.props(xstyle), rest)}
      id={titleId}
    />
  );
});

export interface ProfileNavProps extends MosaicComponentProps<'nav'> {
  /** The pages the search lists. Their sections come from the `SearchTarget`s each page renders. Without it the nav has no search. */
  search?: readonly ProfileSearchPage[];
}

type NavItemMode = 'tab' | 'select';

// `Profile.Nav` children render again as the select's options.
const NavItemModeContext = React.createContext<NavItemMode>('tab');

const NavGroupLabelContext = React.createContext<string | undefined>(undefined);

function BackButton() {
  const m = useMessages('profile');
  return (
    <Dialog.Close
      {...mergeStyleProps(
        themeProps('profile-back-button'),
        stylex.props(reset.base, styles.navItem, focusOutline.visible, styles.backItem),
      )}
    >
      <span
        aria-hidden
        {...mergeStyleProps(themeProps('profile-back-button-icon'), stylex.props(reset.base, styles.navItemIcon))}
      >
        <Icon
          glyph={ArrowLeft}
          xstyle={rtl.mirror}
        />
      </span>
      <span {...mergeStyleProps(themeProps('profile-back-button-label'), stylex.props(styles.navItemLabel))}>
        {m.backToApp}
      </span>
    </Dialog.Close>
  );
}

function NavBranding() {
  return (
    <div {...mergeStyleProps(themeProps('profile-branding'), stylex.props(reset.base, styles.branding))}>
      <Branding />
    </div>
  );
}

/**
 * Children are `Profile.NavItem`s, or `Profile.NavGroup`s of them. Wide, they render as a tablist; compact, as the options of
 * the page title's select, or a tablist in a sheet on a phone.
 */
const Nav = React.forwardRef<HTMLElement, ProfileNavProps>(function ProfileNav(
  { search: searchPages, children, render, xstyle, ...rest },
  ref,
) {
  const {
    titleId,
    renderBranding,
    compact,
    navLayout,
    navOpen,
    closeNav,
    setNavItems,
    navTriggerRef,
    inline,
    dismiss,
    search,
  } = useProfileContext('Profile.Nav');
  const searchable = Boolean(searchPages) && navLayout === 'column';
  const searching = searchable && search.query.trim() !== '';
  useSafeLayoutEffect(() => {
    setNavItems(children);
  }, [children, setNavItems]);
  useSafeLayoutEffect(() => () => setNavItems(null), [setNavItems]);
  const element = useRender({
    defaultTagName: 'nav',
    render,
    ref,
    props: {
      'aria-labelledby': titleId,
      ...mergeStyleProps(
        themeProps('profile-nav', { compact }),
        stylex.props(reset.base, styles.nav, (inline || compact) && styles.navFlush, xstyle),
        rest,
      ),
      children: (
        <>
          {dismiss === 'back' ? <BackButton /> : null}
          {searchable && searchPages ? (
            <ProfileSearch
              pages={searchPages}
              search={search}
            />
          ) : null}
          <Tabs.List
            hidden={searching}
            {...mergeStyleProps(
              themeProps('profile-nav-list'),
              stylex.props(reset.base, styles.navList, searching && styles.navListHidden),
            )}
          >
            {children}
          </Tabs.List>
          {renderBranding && !compact && !inline ? <NavBranding /> : null}
        </>
      ),
    },
  });

  if (navLayout === 'column') {
    return element;
  }
  if (navLayout === 'select') {
    return null;
  }
  return (
    <Drawer.Root
      open={navOpen}
      onOpenChange={open => {
        if (!open) {
          closeNav();
        }
      }}
    >
      <Drawer.Popup
        aria-labelledby={titleId}
        // The sheet has no trigger of its own to return focus to.
        finalFocus={navTriggerRef}
        xstyle={styles.navSheet}
      >
        {element}
      </Drawer.Popup>
    </Drawer.Root>
  );
});

export interface ProfileNavGroupProps extends MosaicComponentProps<'div'> {
  /** Names the group above its items. */
  label: React.ReactNode;
}

/**
 * A labelled run of `Profile.NavItem`s. As tabs, the label describes each item; as options, it names
 * a listbox group.
 */
const NavGroup = React.forwardRef<HTMLDivElement, ProfileNavGroupProps>(function ProfileNavGroup(
  { label, children, xstyle, ...rest },
  ref,
) {
  const mode = React.useContext(NavItemModeContext);
  const groupProps = mergeStyleProps(
    themeProps('profile-nav-group'),
    stylex.props(reset.base, styles.navGroup, xstyle),
    rest,
  );
  const labelProps = mergeStyleProps(
    themeProps('profile-nav-group-label'),
    stylex.props(reset.base, styles.navGroupLabel),
  );
  if (mode === 'select') {
    return (
      <SelectPrimitive.Group
        ref={ref}
        {...groupProps}
      >
        <SelectPrimitive.GroupLabel {...labelProps}>{label}</SelectPrimitive.GroupLabel>
        {children}
      </SelectPrimitive.Group>
    );
  }
  return (
    <TabsNavGroup
      ref={ref}
      label={label}
      labelProps={labelProps}
      {...groupProps}
    >
      {children}
    </TabsNavGroup>
  );
});

interface TabsNavGroupProps extends Omit<ProfileNavGroupProps, 'xstyle'> {
  labelProps: React.ComponentProps<'div'>;
}

const TabsNavGroup = React.forwardRef<HTMLDivElement, TabsNavGroupProps>(function TabsNavGroup(
  { label, labelProps, children, render, ...rest },
  ref,
) {
  const labelId = React.useId();
  return (
    <NavGroupLabelContext.Provider value={labelId}>
      {useRender({
        defaultTagName: 'div',
        render,
        ref,
        props: {
          ...rest,
          children: (
            <>
              <div
                id={labelId}
                aria-hidden
                {...labelProps}
              >
                {label}
              </div>
              {children}
            </>
          ),
        },
      })}
    </NavGroupLabelContext.Provider>
  );
});

export interface ProfileNavItemProps extends MosaicComponentProps<'button'> {
  value: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

const navItemBadgeDefaults = { color: 'neutral' } as const;

const NavItem = React.forwardRef<HTMLButtonElement, ProfileNavItemProps>(function ProfileNavItem(
  { value, icon, badge, disabled, children, render, xstyle, onClick, ...rest },
  ref,
) {
  const { compact, closeNav } = useProfileContext('Profile.NavItem');
  const mode = React.useContext(NavItemModeContext);
  const groupLabelId = React.useContext(NavGroupLabelContext);
  const styleProps = mergeStyleProps(
    themeProps('profile-nav-item'),
    stylex.props(reset.base, styles.navItem, focusOutline.visible, mode === 'select' && styles.navItemSelect, xstyle),
    rest,
  );
  const content = (
    <>
      {icon ? (
        <span
          aria-hidden
          {...mergeStyleProps(themeProps('profile-nav-item-icon'), stylex.props(reset.base, styles.navItemIcon))}
        >
          {icon}
        </span>
      ) : null}
      <span
        {...mergeStyleProps(
          themeProps('profile-nav-item-label'),
          stylex.props(truncationStyles.singleLine, styles.navItemLabel),
        )}
      >
        {children}
      </span>
      {badge != null ? (
        <span {...mergeStyleProps(themeProps('profile-nav-item-badge'), stylex.props(reset.base, styles.navItemBadge))}>
          <BadgeContext.Provider value={navItemBadgeDefaults}>{badge}</BadgeContext.Provider>
        </span>
      ) : null}
    </>
  );
  if (mode === 'select') {
    return (
      <SelectPrimitive.Item
        value={value}
        label={typeof children === 'string' ? children : undefined}
        disabled={disabled}
        render={render}
        // An explicit `undefined` would replace the option's own click handler.
        {...(onClick ? { onClick } : null)}
        {...styleProps}
      >
        {content}
      </SelectPrimitive.Item>
    );
  }
  return (
    <Tabs.Tab
      ref={ref}
      value={value}
      disabled={disabled}
      aria-describedby={groupLabelId}
      render={render}
      onClick={event => {
        onClick?.(event);
        if (compact && !event.defaultPrevented && !disabled) {
          closeNav();
        }
      }}
      {...styleProps}
    >
      {content}
    </Tabs.Tab>
  );
});

function PageTitle({
  title,
  claim,
  plain,
  titleRef,
}: {
  title: React.ReactNode;
  claim: boolean;
  plain: boolean;
  titleRef: React.Ref<HTMLElement> | undefined;
}) {
  const {
    navLayout,
    navOpen,
    openNav,
    closeNav,
    value,
    selectPage,
    navItems,
    pageTitleId,
    pageTitleRef,
    navTriggerRef,
  } = useProfileContext('Profile.Content');
  const level = useHeadingLevel();
  const focusRef = useFlowAutoFocus<HTMLHeadingElement>();
  const headingRef = useMergeRefs([claim ? pageTitleRef : undefined, titleRef, focusRef]);
  const label = <span id={claim ? `${pageTitleId}-label` : undefined}>{title}</span>;
  const triggerProps = mergeStyleProps(
    themeProps('profile-nav-trigger'),
    stylex.props(reset.base, styles.navTrigger, focusOutline.visible),
  );
  const triggerContent = (
    <>
      {label}
      <Icon
        glyph={ChevronDown}
        {...mergeStyleProps(themeProps('profile-nav-trigger-caret'), stylex.props(styles.caret))}
      />
    </>
  );
  const heading = (children: React.ReactNode) => (
    <Heading
      ref={headingRef}
      id={claim ? pageTitleId : undefined}
      level={level}
      size='2xl'
      tabIndex={-1}
      {...themeProps('profile-page-title')}
    >
      {children}
    </Heading>
  );

  if (plain || navLayout === 'column') {
    return heading(label);
  }
  if (navLayout === 'sheet') {
    return heading(
      <button
        ref={claim ? navTriggerRef : undefined}
        type='button'
        aria-haspopup='dialog'
        aria-expanded={navOpen}
        onClick={() => (navOpen ? closeNav() : openNav())}
        {...triggerProps}
      >
        {triggerContent}
      </button>,
    );
  }
  return (
    // A page title is not a form field: the list drops below it rather than covering it.
    <SelectPrimitive.Root
      value={value}
      onValueChange={selectPage}
      alignItemWithTrigger={false}
    >
      {heading(
        <SelectPrimitive.Trigger
          ref={claim ? navTriggerRef : undefined}
          // A combobox takes no name from its content.
          aria-labelledby={`${pageTitleId}-label`}
          {...triggerProps}
        >
          {triggerContent}
        </SelectPrimitive.Trigger>,
      )}
      <SelectPopup xstyle={styles.navPopup}>
        <NavItemModeContext.Provider value='select'>{navItems}</NavItemModeContext.Provider>
      </SelectPopup>
    </SelectPrimitive.Root>
  );
}

export type ProfileContentProps = MosaicComponentProps<'div'>;

// A plain `div`, not `main`: the profile often renders inside the host's `main` or a dialog.
const Content = React.forwardRef<HTMLDivElement, ProfileContentProps>(function ProfileContent(
  { children, render, xstyle, ...rest },
  ref,
) {
  const { inline, compact, renderBranding } = useProfileContext('Profile.Content');
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('profile-content', { inline }),
        stylex.props(reset.base, styles.content, inline ? styles.contentInline : contentScroll, xstyle),
        rest,
      ),
      children: (
        <>
          {children}
          {inline && renderBranding && !compact ? (
            <div
              {...mergeStyleProps(
                themeProps('profile-branding'),
                stylex.props(reset.base, styles.branding, styles.contentBranding),
              )}
            >
              <Branding />
            </div>
          ) : null}
        </>
      ),
    },
  });
});

export type ProfileContentPanelProps = MosaicComponentProps<'div'> & {
  value: string;
};

const ContentPanel = React.forwardRef<HTMLDivElement, ProfileContentPanelProps>(function ProfileContentPanel(
  { value, children, xstyle, ...rest },
  ref,
) {
  const { compact, inline, pageTitleId, value: selected } = useProfileContext('Profile.ContentPanel');
  const active = value === selected;
  const host = React.useMemo(
    (): PanelHostValue => ({
      active,
      renderTitle: (title, { claim, plain, ref }) => (
        <PageTitle
          title={title}
          claim={claim}
          plain={plain}
          titleRef={ref}
        />
      ),
      body: {
        theme: themeProps('profile-content-viewport'),
        style: [styles.contentViewport, ...(inline ? [styles.contentViewportInline] : contentViewportScroll)],
      },
      bodyContent: { theme: themeProps('profile-content-body'), style: styles.contentBody },
      footer: {
        theme: themeProps('profile-footer', { inline }),
        style: [styles.footer, inline && styles.footerInline],
      },
      footerContent: { theme: themeProps('profile-footer-body'), style: styles.footerBody },
      steps: inline ? null : styles.steps,
      step: inline ? null : styles.step,
    }),
    [active, inline],
  );
  const [panel, setPanel] = React.useState<HTMLDivElement | null>(null);
  const panelRef = useMergeRefs([ref, setPanel]);
  useAccessibleNameWarning(active ? panel : null, {
    part: `Profile.ContentPanel value="${value}"`,
    roles: ['tabpanel', 'group'],
    title: 'Panel.Title',
  });
  return (
    <SearchPageContext.Provider value={value}>
      <PanelHostContext.Provider value={host}>
        <HeadingLevelProvider>
          <Tabs.Panel
            ref={panelRef}
            value={value}
            aria-labelledby={`${pageTitleId}-label`}
            // Compact, no tablist is showing, so the page is a plain group rather than an orphan tabpanel.
            {...(compact ? { role: 'group', tabIndex: undefined } : null)}
            {...mergeStyleProps(
              themeProps('profile-content-panel', { value }),
              stylex.props(styles.contentPanel, xstyle),
              rest,
            )}
          >
            {children}
          </Tabs.Panel>
        </HeadingLevelProvider>
      </PanelHostContext.Provider>
      <SearchIndexPage value={value}>{children}</SearchIndexPage>
    </SearchPageContext.Provider>
  );
});

export {
  Root as ProfileRoot,
  Title as ProfileTitle,
  Nav as ProfileNav,
  NavGroup as ProfileNavGroup,
  NavItem as ProfileNavItem,
  Content as ProfileContent,
  ContentPanel as ProfileContentPanel,
};
