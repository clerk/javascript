'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { FlowStepContext } from '../../primitives/flow/flow-step-context';
import { useTransition } from '../../primitives/hooks';
import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { hasMessage, useHeldMessage } from '../../utils/feedback';
import type { BannerRootProps } from '../banner';
import { Banner } from '../banner';
import { Branding } from '../branding';
import { ButtonContext } from '../button/button.context';
import type { DialogContextValue } from '../dialog';
import { Dialog } from '../dialog';
import { DialogContext, isInDialog } from '../dialog/dialog';
import { InputContext } from '../input';
import { ProviderButtonGroupContext } from '../provider-button/provider-button-group.context';
import type { TextProps } from '../text';
import { TextContext } from '../text';
import { cardMediaMarker } from './card.markers.stylex';
import * as slots from './card.styles';

type CardElevation = 'card' | 'flush' | 'overlay';

export type CardSize = keyof typeof slots.sizes;

export type CardDensity = keyof typeof slots.density;

export type CardAlign = keyof typeof slots.headerAlign;

export type CardActionsLayout = keyof typeof slots.actionsLayout;

const DEFAULT_ELEVATION: CardElevation = 'card';
const FOOTER_TEXT_DEFAULTS: Partial<TextProps> = { size: 'xs', color: 'foreground-secondary' };
const CONTROL_DEFAULTS: Record<CardDensity, { size?: 'lg' }> = { default: {}, relaxed: { size: 'lg' } };
const FOOTER_BUTTON_DEFAULTS: Record<CardDensity, { size?: 'lg'; fullWidth: true }> = {
  default: { fullWidth: true },
  relaxed: { size: 'lg', fullWidth: true },
};

// The enclosing card and the dialog it was rendered in. Context crosses portals, so a card in a
// dialog opened from inside another card is still the dialog's outermost one.
const CardContext = React.createContext<{
  elevation: CardElevation;
  align: CardAlign;
  density: CardDensity;
  size: CardSize;
  dialog: DialogContextValue | null;
  hasCloseButton: boolean;
} | null>(null);

function CardBranding({ flush }: { flush: boolean }) {
  return (
    <div {...stylex.props(reset.base, slots.branding.base)}>
      <div {...stylex.props(reset.base, slots.branding.mark, flush && slots.branding.flush)}>
        <Branding />
      </div>
    </div>
  );
}

export interface CardProps extends MosaicComponentProps<'div'> {
  /** Surface treatment applied to the card. @default 'overlay' inside a dialog, otherwise 'card' */
  elevation?: CardElevation;
  /** The card's width. `lg` is for forms that need the room, like a tag input, and lays out `Card.Actions` at `row-end` by default. @default 'md' */
  size?: CardSize;
  /** The space around the card's parts. `relaxed` is for a card that is the whole page, like sign-in. It centers every `Card.Header` and `Card.Footer` whatever `align` says, enlarges the title, makes inputs and buttons inside `lg`, and stacks `Card.Actions` in a `column` by default. @default 'default' */
  density?: CardDensity;
  /** Aligns the content of every `Card.Header` and `Card.Footer` in the card. A `relaxed` card is always `center`. @default 'start' */
  align?: CardAlign;
  /**
   * Signs the foot of the card with "Secured by Clerk". An instance that has paid the branding off
   * carries none of it, so a connected surface passes `displayConfig.branded` here.
   *
   * @default true
   */
  renderBranding?: boolean;
}

const Root = React.forwardRef<HTMLDivElement, CardProps>(function CardRoot(
  {
    elevation: elevationProp,
    size = 'md',
    density = 'default',
    align: alignProp = 'start',
    renderBranding = true,
    render,
    xstyle,
    children,
    ...rest
  },
  ref,
) {
  const align = density === 'relaxed' ? 'center' : alignProp;
  const dialog = React.useContext(DialogContext);
  const elevation = elevationProp ?? (isInDialog(dialog) ? 'overlay' : DEFAULT_ELEVATION);
  const enclosing = React.useContext(CardContext);
  const isOutermostInDialog = enclosing === null || enclosing.dialog !== dialog;
  const isSurface = isOutermostInDialog && elevation !== 'flush';
  const hasCloseButton = isOutermostInDialog && isInDialog(dialog) && dialog.showCloseButton;
  const context = React.useMemo(
    () => ({ elevation, align, density, size, dialog, hasCloseButton }),
    [elevation, align, density, size, dialog, hasCloseButton],
  );
  const controlDefaults = CONTROL_DEFAULTS[density];
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-root', { elevation, size, density, align }),
        stylex.props(
          reset.base,
          slots.root.base,
          slots.root[elevation],
          slots.sizes[size],
          slots.density[density],
          slots.rootAlign[align],
          elevation === 'flush' && slots.flushInset.root,
          !renderBranding && slots.root.end,
          isSurface && slots.surface.root,
          xstyle,
        ),
        rest,
      ),
      children: (
        <>
          {hasCloseButton ? <Dialog.CloseButton /> : null}
          {children}
          {renderBranding ? <CardBranding flush={elevation === 'flush'} /> : null}
        </>
      ),
    },
  });

  return (
    <CardContext.Provider value={context}>
      <InputContext.Provider value={controlDefaults}>
        <ButtonContext.Provider value={controlDefaults}>
          <ProviderButtonGroupContext.Provider value={controlDefaults}>{element}</ProviderButtonGroupContext.Provider>
        </ButtonContext.Provider>
      </InputContext.Provider>
    </CardContext.Provider>
  );
});

const Header = React.forwardRef<HTMLDivElement, MosaicComponentProps<'div'>>(function CardHeader(
  { render, xstyle, children, ...rest },
  ref,
) {
  const card = React.useContext(CardContext);
  const align = card?.align ?? 'start';
  const besideCloseButton = card?.hasCloseButton ?? false;
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-header'),
        stylex.props(
          reset.base,
          slots.header.base,
          besideCloseButton && slots.header.besideCloseButton,
          besideCloseButton && align === 'center' && slots.header.centeredBesideCloseButton,
          xstyle,
        ),
        rest,
      ),
      children: (
        <div
          {...mergeStyleProps(
            themeProps('card-header-content'),
            stylex.props(reset.base, slots.header.content, slots.headerAlign[align]),
          )}
        >
          {children}
        </div>
      ),
    },
  });
});

const Media = React.forwardRef<HTMLDivElement, MosaicComponentProps<'div'>>(function CardMedia(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-media'),
        stylex.props(reset.base, cardMediaMarker, slots.media.base, xstyle),
        rest,
      ),
    },
  });
});

/**
 * Names the card. Renders an `<h2>`, and inside a dialog takes the id the popup points
 * `aria-labelledby` at, so the card names the dialog without knowing it is in one.
 */
const Title = React.forwardRef<HTMLHeadingElement, MosaicComponentProps<'h2'>>(function CardTitle(
  { render, xstyle, ...rest },
  ref,
) {
  const density = React.useContext(CardContext)?.density ?? 'default';
  const dialog = React.useContext(DialogContext);
  const stepActive = React.useContext(FlowStepContext).active;
  return useRender({
    defaultTagName: 'h2',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-title'),
        stylex.props(reset.base, focusOutline.programmatic, slots.header.title, slots.titleDensity[density], xstyle),
        rest,
      ),
      // The popup points `aria-labelledby` at this id, so the surface outranks the caller: an id
      // that displaced it would leave the dialog with no accessible name.
      ...(dialog && stepActive && { id: dialog.labelId }),
    },
  });
});

/** Describes the card. The `aria-describedby` counterpart to {@link Title}. */
const Description = React.forwardRef<HTMLParagraphElement, MosaicComponentProps<'p'>>(function CardDescription(
  { render, xstyle, ...rest },
  ref,
) {
  const dialog = React.useContext(DialogContext);
  const stepActive = React.useContext(FlowStepContext).active;
  return useRender({
    defaultTagName: 'p',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-description'),
        stylex.props(reset.base, slots.header.description, xstyle),
        rest,
      ),
      ...(dialog && stepActive && { id: dialog.descriptionId }),
    },
  });
});

export interface CardBannerProps extends MosaicComponentProps<'div'> {
  /** Semantic color of the banner. @default 'neutral' */
  color?: BannerRootProps['color'];
}

const CardBanner = React.forwardRef<HTMLDivElement, CardBannerProps>(function CardBanner(
  { color, render, xstyle, children, ...rest },
  ref,
) {
  const open = hasMessage(children);
  const element = React.useRef<HTMLElement | null>(null);
  const { mounted, transitionProps } = useTransition({ open, ref: element });
  const message = useHeldMessage(children, open);
  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, element],
    props: {
      ...mergeStyleProps(
        themeProps('card-banner'),
        stylex.props(reset.base, slots.banner.collapse, xstyle),
        { ...transitionProps },
        rest,
      ),
      children: (
        <div {...stylex.props(reset.base, slots.banner.clip)}>
          {mounted ? (
            <Banner.Root
              color={color}
              xstyle={slots.banner.surface}
              aria-hidden={open ? undefined : true}
              {...transitionProps}
            >
              <Banner.Label>{message}</Banner.Label>
            </Banner.Root>
          ) : null}
        </div>
      ),
    },
  });
});

const Content = React.forwardRef<HTMLDivElement, MosaicComponentProps<'div'>>(function CardContent(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(themeProps('card-content'), stylex.props(reset.base, slots.content.base, xstyle), rest),
    },
  });
});

export interface CardActionsProps extends MosaicComponentProps<'div'> {
  /**
   * How the buttons lay out. `column` and `row` make them full width; `row-end` keeps their own
   * width and aligns them to the end.
   *
   * @default 'row', 'column' in a `relaxed` card, or 'row-end' in a `lg` card
   */
  layout?: CardActionsLayout;
}

/**
 * The layout `Card.Actions` takes when it has no `layout` prop. A block rendered in cards of more
 * than one kind reads it to order its buttons: primary first in a `column`, last in a row.
 */
export function useCardActionsLayout(): CardActionsLayout {
  const card = React.useContext(CardContext);
  if (card?.size === 'lg') {
    return 'row-end';
  }
  return card?.density === 'relaxed' ? 'column' : 'row';
}

const Actions = React.forwardRef<HTMLDivElement, CardActionsProps>(function CardActions(
  { layout: layoutProp, render, xstyle, ...rest },
  ref,
) {
  const density = React.useContext(CardContext)?.density ?? 'default';
  const defaultLayout = useCardActionsLayout();
  const layout = layoutProp ?? defaultLayout;
  const fullWidth = layout !== 'row-end';
  const buttonDefaults = React.useMemo(() => ({ ...CONTROL_DEFAULTS[density], fullWidth }), [density, fullWidth]);
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-actions', { layout }),
        stylex.props(reset.base, slots.actions.base, slots.actionsLayout[layout], xstyle),
        rest,
      ),
    },
  });

  return <ButtonContext.Provider value={buttonDefaults}>{element}</ButtonContext.Provider>;
});

const Footer = React.forwardRef<HTMLDivElement, MosaicComponentProps<'div'>>(function CardFooter(
  { render, xstyle, ...rest },
  ref,
) {
  const card = React.useContext(CardContext);
  const elevation = card?.elevation ?? DEFAULT_ELEVATION;
  const align = card?.align ?? 'start';
  const buttonDefaults = FOOTER_BUTTON_DEFAULTS[card?.density ?? 'default'];
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('card-footer', { elevation }),
        stylex.props(reset.base, slots.footer.base, slots.footerAlign[align], xstyle),
        rest,
      ),
    },
  });

  return (
    <ButtonContext.Provider value={buttonDefaults}>
      <TextContext.Provider value={FOOTER_TEXT_DEFAULTS}>{element}</TextContext.Provider>
    </ButtonContext.Provider>
  );
});

export {
  Root as CardRoot,
  Header as CardHeader,
  Media as CardMedia,
  Title as CardTitle,
  Description as CardDescription,
  CardBanner,
  Content as CardContent,
  Actions as CardActions,
  Footer as CardFooter,
};
