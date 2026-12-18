'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useAccessibleDescriptionWarning } from '../../hooks/use-accessible-description-warning';
import { useAccessibleNameWarning } from '../../hooks/use-accessible-name-warning';
import { X } from '../../icons/glyphs/x';
import type {
  DialogFocusTarget,
  DialogHandle,
  DialogProps as HeadlessDialogProps,
  DialogRole,
} from '../../primitives/dialog';
import { Dialog as Primitive } from '../../primitives/dialog';
import { DialogContext as HeadlessDialogContext } from '../../primitives/dialog/dialog-context';
import type { TriggerPayloadRequirement } from '../../primitives/dialog/dialog-trigger';
import { DrawerCssVars, registerDrawerCssVars } from '../../primitives/drawer/css-vars';
import { useDrawerDrag } from '../../primitives/drawer/use-drawer-drag';
import { acquireKeyboardInset, guardKeyboardFocus, guardKeyboardTouch } from '../../primitives/utils';
import { Provider, useRequiredContext } from '../../primitives/utils/context';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { AvatarContext, InternalAvatarStylesContext } from '../avatar/avatar.context';
import { Button } from '../button';
import { ButtonContext, InternalButtonContext } from '../button/button.context';
import { CardContext } from '../card/card.context';
import { Icon } from '../icon';
import { InputContext } from '../input';
import { InputGroupContext, InternalInputGroupContext } from '../input-group/input-group.context';
import { TextContext } from '../text/text';
import { ToastProvider } from '../toast/toast';
import {
  backdropMotion,
  closeInsets,
  compactPlacements,
  popupMotion,
  sheetQuery,
  styles,
  trackCompactPlacements,
  trackVariants,
  variants,
  viewportCompactPlacements,
  viewportVariants,
} from './dialog.styles';

/**
 * Which surface the dialog holds, and so the geometry it is given: `card` is a `Card` at the
 * card's width, `profile` a `Profile` filling the height, `fullscreen` a `Profile` filling the
 * viewport. Not a `size`, because these are different surfaces rather than one surface at two
 * widths — a second card width would be a size of the `card` variant.
 */
export type DialogVariant = keyof typeof variants;

const performanceNow = () => performance.now();

function holdsProfile(variant: DialogVariant): boolean {
  return variant !== 'card';
}

/**
 * Where the surface sits in the compact band — a window under `40rem`. `center`
 * everywhere above it: there is no edge close enough for anchoring to mean anything at those
 * widths.
 */
export type DialogCompactPlacement = keyof typeof compactPlacements;

/**
 * The dialog surface a part is rendered inside, or `null` when there is none.
 *
 * The general answer to "am I in a dialog": a part reads it to take an id, or to adapt to the
 * surface, without branching on where it was rendered. `Card.Title` is the first consumer — it
 * takes `labelId` and so names the dialog, and carries no id at all outside one.
 *
 * Distinct from the headless `DialogContext`, which `Dialog.Root` provides. `Root` also spans the
 * trigger, so a part reading that one reports a dialog while sitting outside the popup, and would
 * claim ids that belong to the surface. This is published by the popup, which is the real boundary.
 *
 * It is also how a dialog learns about the one it renders inside: `Dialog.Popup` reads it before
 * publishing its own, and that is what decides whether two dialogs form a STACK — successive
 * cards — or a nested dialog over a `profile`. The two want opposite backdrops.
 */
export interface DialogContextValue {
  /** Id the popup points `aria-labelledby` at. The part that names the dialog takes it. */
  labelId: string;
  /** Id the popup points `aria-describedby` at. The part that describes the dialog takes it. */
  descriptionId: string;
  /** Which surface this is, and so the geometry it takes — see `DialogVariant`. */
  variant: DialogVariant;
  /**
   * The popup's ARIA role, for a surface that has to adapt to being an interruption: `Card.Header`
   * reads it and withholds its dismiss inside an `alertdialog`, where leaving without answering is
   * the one way out an alert must not offer.
   */
  role: DialogRole;
  /** Whether `Card.Root` renders its dismiss. From `showCloseButton` on the root. */
  showCloseButton: boolean;
  fixedHeight: boolean;
}

export const DialogContext = React.createContext<DialogContextValue | null>(null);

const ShowCloseButtonContext = React.createContext(true);

/**
 * In a dialog, as opposed to standalone. A surface that can be rendered either way — `Card`,
 * `Profile` — reads this to take the dialog's dismiss and its overlay treatment, without knowing
 * where it was rendered.
 */
export function isInDialog(dialog: DialogContextValue | null): dialog is DialogContextValue {
  return dialog !== null;
}

/**
 * The headless parts type their props (and the `render` callback's argument) against
 * the raw tag props, which carry the non-standard HTML `color` attribute typed
 * `string`. Re-typing them through `MosaicComponentProps` drops it, so a `render`
 * callback can spread straight into a Mosaic component whose own `color` is a narrow
 * variant union.
 */
export type DialogTriggerProps<Payload = unknown> = MosaicComponentProps<'button'> & {
  /**
   * Connects this trigger to a root rendered elsewhere in the tree. Create with
   * `Dialog.createDialogHandle()` and pass the same handle to the `Dialog.Root`.
   */
  handle?: DialogHandle<Payload>;
  /**
   * Delivered to the root when this trigger opens it, for per-trigger content: the root's
   * children-as-function receives it as `{ payload }`.
   */
  payload?: Payload;
} & TriggerPayloadRequirement<Payload>;
export type DialogCloseProps = MosaicComponentProps<'button'>;
export interface DialogCloseButtonProps extends MosaicComponentProps<'button'> {
  /**
   * Names the button for assistive technology. Defaults to English; pass a localized string
   * once one is available — no other change is needed when localization lands.
   */
  'aria-label'?: string;
}
export interface DialogPopupProps extends MosaicComponentProps<'div'> {
  /** Which surface the dialog holds, and so the geometry it takes. @default 'card' */
  variant?: DialogVariant;
  height?: number | string;
  /**
   * Where the surface sits in the compact band — a window under `40rem`. `sheet` bottom-anchors it
   * flush to the sides and bottom edge and slides it up, so the answer sits within thumb's reach;
   * `center` keeps it centered, for a dialog that only shows something. `card` only.
   * @default 'sheet'
   */
  compactPlacement?: DialogCompactPlacement;
  /**
   * Where focus moves when the dialog opens. Default: the first tabbable element inside it. A ref to a
   * text field is focused within the opening tap, so on iOS the keyboard opens with the dialog.
   */
  initialFocus?: DialogFocusTarget;
  /** Where focus returns when the dialog closes. Default: the trigger. */
  finalFocus?: DialogFocusTarget;
}

type DialogRootBaseProps<Payload> = Omit<HeadlessDialogProps<Payload>, 'role' | 'closedBy'>;

/**
 * `role` decides how the dialog announces itself; `shouldCloseOnInteractOutside` decides whether
 * an outside press closes it; `showCloseButton` decides whether the surface renders its dismiss.
 * Escape always closes.
 *
 * - `alertdialog` announces as an interruption rather than as a surface the user navigated to, and
 *   never closes on an outside press. A dialog asking a question it needs an answer to must not be
 *   answerable by clicking next to it. Escape is the keyboard's equivalent of the cancel button
 *   that is always present;
 * - `dialog` closes on an outside press unless `shouldCloseOnInteractOutside` is `false`, for a
 *   task an accidental press would throw away, such as entering a verification code.
 *
 * It says nothing about the variant: an alert is a `Card` like every other dialog.
 */
export type DialogRootProps<Payload = unknown> = DialogRootBaseProps<Payload> &
  (
    | {
        /** The popup's ARIA role. @default 'dialog' */
        role?: 'dialog';
        /** Whether an outside press closes the dialog. @default true */
        shouldCloseOnInteractOutside?: boolean;
        /** Whether the surface renders its dismiss. @default true */
        showCloseButton?: boolean;
      }
    | {
        role: 'alertdialog';
        shouldCloseOnInteractOutside?: false;
        /** Whether the surface renders its dismiss, for a step past the question. @default false */
        showCloseButton?: boolean;
      }
  );

/** Owns the open state and the decisions — role, dismissal — every part reads. */
function Root<Payload = unknown>({
  role = 'dialog',
  shouldCloseOnInteractOutside = role === 'dialog',
  showCloseButton = role === 'dialog',
  children,
  ...rest
}: DialogRootProps<Payload>) {
  return (
    <ShowCloseButtonContext.Provider value={showCloseButton}>
      <Primitive.Root<Payload>
        {...rest}
        role={role}
        closedBy={shouldCloseOnInteractOutside ? 'any' : 'closerequest'}
      >
        {children}
      </Primitive.Root>
    </ShowCloseButtonContext.Provider>
  );
}

/** Opens the dialog. Renders a `<button>`; `render` swaps in another element. */
// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper preserves the component signature at this polymorphic boundary.
const Trigger = React.forwardRef<HTMLButtonElement, DialogTriggerProps>(function DialogTrigger(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.Trigger
      ref={ref}
      {...mergeStyleProps(stylex.props(xstyle), rest)}
    />
  );
}) as <Payload = unknown>(
  props: DialogTriggerProps<Payload> & { ref?: React.Ref<HTMLButtonElement> },
) => React.ReactElement;

/** Dismisses the dialog. Renders a `<button>`; `render` swaps in another element. */
const Close = React.forwardRef<HTMLButtonElement, DialogCloseProps>(function DialogClose({ xstyle, ...rest }, ref) {
  return (
    <Primitive.Close
      ref={ref}
      {...mergeStyleProps(stylex.props(xstyle), rest)}
    />
  );
});

/**
 * Warns when the corner dismiss is rendered inside an alert dialog that has not opted in with
 * `showCloseButton`, where a corner X is a way out without answering the question.
 */
function useCloseButtonWarning(isAlert: boolean) {
  React.useEffect(() => {
    if (process.env.NODE_ENV === 'production' || !isAlert) {
      return;
    }
    console.warn(
      '[Clerk] <Dialog.CloseButton> is rendered inside an alert dialog. A corner X is a way out without answering; the cancel action in the surface is the way out.',
    );
  }, [isAlert]);
}

/**
 * The corner dismiss affordance: a ghost circular button holding the close glyph, anchored to
 * the popup's top-inline-end corner.
 *
 * A part rather than a `closeButton` flag on the popup, because where it sits in the DOM decides
 * where it sits in the TAB ORDER — and rendering it first makes it the first tabbable element,
 * which is the focus every dialog opens on until `initialFocus` exists. A boolean would take that
 * choice away from the consumer.
 */
const CloseButton = React.forwardRef<HTMLButtonElement, DialogCloseButtonProps>(function DialogCloseButton(
  // eslint-disable-next-line mosaic/no-unlocalized-jsx -- Standalone English fallback; features supply localized copy through props.
  { 'aria-label': ariaLabel = 'Close', xstyle, ...rest },
  ref,
) {
  const surface = React.useContext(DialogContext);
  const showCloseButton = React.useContext(ShowCloseButtonContext);
  const { role } = useRequiredContext(HeadlessDialogContext, 'Dialog.Root');
  const variant = surface?.variant ?? 'card';
  useCloseButtonWarning(role === 'alertdialog' && !showCloseButton);
  return (
    <span {...stylex.props(styles.closeButton, closeInsets[variant])}>
      <Primitive.Close
        ref={ref}
        aria-label={ariaLabel}
        render={props => (
          <Button
            color='neutral'
            variant='ghost'
            shape='circle'
            size='sm'
            {...props}
          />
        )}
        {...mergeStyleProps(themeProps('dialog-close-button'), stylex.props(xstyle), rest)}
      >
        <Icon glyph={X} />
      </Primitive.Close>
    </span>
  );
});

/**
 * The scrim behind the dialog. Owns no scroll lock or positioning — that is the viewport.
 * Rendered by `Dialog.Popup`, which is also what decides the two things it varies on.
 */
function Backdrop({
  variant,
  stacked,
  swiping,
  backdropRef,
}: {
  variant: DialogVariant;
  stacked: boolean;
  swiping: boolean;
  backdropRef: React.Ref<HTMLDivElement>;
}) {
  return (
    <Primitive.Backdrop
      ref={backdropRef}
      {...mergeStyleProps(
        themeProps('dialog-backdrop', { swiping }),
        // All in one `stylex.props` call so a later `backgroundColor` replaces the one in
        // `backdrop` outright — across two calls both would emit and the cascade would decide.
        stylex.props(reset.base, styles.backdrop, stacked && styles.backdropStacked, backdropMotion[variant]),
      )}
    />
  );
}

/**
 * The box the popup is sized against and the query container its bands read, holding the track
 * that centers the popup and carries the inset. Two elements because a container cannot query
 * itself: the width-dependent rules have to sit one level inside the element that is the
 * container. The viewport also locks body scroll and — because the track is what owns the inset —
 * publishes the on-screen keyboard's share of the viewport for the track's bottom padding to
 * consume. See `primitives/utils/keyboard-inset.ts`.
 */
function Viewport({
  variant,
  compactPlacement,
  stacked,
  fixedHeight,
  children,
}: {
  variant: DialogVariant;
  compactPlacement: DialogCompactPlacement;
  stacked: boolean;
  fixedHeight: boolean;
  children: (swiping: boolean) => React.ReactNode;
}) {
  const { open, setOpen, popupRef, closedBy, stackedChildCount, role } = useRequiredContext(
    HeadlessDialogContext,
    'Dialog.Root',
  );
  const trackRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => acquireKeyboardInset(), []);
  React.useEffect(() => (trackRef.current ? guardKeyboardTouch(trackRef.current) : undefined), []);
  React.useEffect(() => (trackRef.current ? guardKeyboardFocus(trackRef.current) : undefined), []);
  const canSwipe = compactPlacement === 'sheet' && role === 'dialog' && closedBy === 'any' && stackedChildCount === 0;
  const backdropRef = React.useRef<HTMLDivElement>(null);
  const curSwipe = React.useRef(0);
  const press = React.useRef<PointerEvent | undefined>(undefined);
  const drag = useDrawerDrag({
    popupRef,
    open: open && canSwipe,
    dismissible: canSwipe,
    handleOnly: false,
    snap: null,
    now: performanceNow,
    curSwipe,
    setSwipe(px) {
      curSwipe.current = px;
      popupRef.current?.style.setProperty(DrawerCssVars.swipeY, `${px}px`);
    },
    setVar(name, value) {
      if (name === DrawerCssVars.swipeProgress) {
        backdropRef.current?.style.setProperty(name, value);
      }
    },
    close() {
      curSwipe.current = 0;
      if (canSwipe && window.matchMedia(sheetQuery).matches) {
        setOpen(false, press.current);
      }
    },
  });

  const startSwipe = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch' || !event.isPrimary || !window.matchMedia(sheetQuery).matches) {
      return;
    }
    if (
      !(event.target instanceof Element) ||
      !popupRef.current?.contains(event.target) ||
      event.target.closest('input, textarea, select, button, a, [contenteditable], [role="button"]')
    ) {
      return;
    }
    registerDrawerCssVars();
    press.current = event.nativeEvent;
    drag.onPointerDown(event);
  };

  return (
    <Primitive.Viewport
      overlay
      lockScroll
      {...mergeStyleProps(
        themeProps('dialog-viewport', { variant }),
        stylex.props(
          reset.base,
          styles.viewport,
          viewportVariants[variant],
          fixedHeight ? viewportVariants.profile : viewportCompactPlacements[compactPlacement],
        ),
      )}
    >
      <div
        {...mergeStyleProps(
          themeProps('dialog-track', { variant }),
          stylex.props(
            reset.base,
            styles.track,
            trackVariants[variant],
            trackCompactPlacements[compactPlacement],
            fixedHeight && styles.fixedTrack,
          ),
        )}
        ref={trackRef}
        onPointerDown={canSwipe ? startSwipe : undefined}
        onPointerMove={canSwipe ? drag.onPointerMove : undefined}
        onPointerUp={canSwipe ? drag.onPointerUp : undefined}
        onPointerCancel={canSwipe ? drag.onPointerCancel : undefined}
      >
        <Backdrop
          backdropRef={backdropRef}
          swiping={drag.isDragging}
          variant={variant}
          stacked={stacked}
        />
        {children(drag.isDragging)}
      </div>
    </Primitive.Viewport>
  );
}

/**
 * Warns when a `profile` opens inside another dialog.
 *
 * A `profile` is a root-level surface: it hosts what opens over it and is never the thing that
 * opens. Inside a dialog it takes a geometry that assumes it owns the viewport, over a surface it
 * was meant to replace. A `card` — a confirmation, say — is what opens over a profile, and that is
 * fine.
 */
function useNestedVariantWarning(isNestedInDialog: boolean, variant: DialogVariant) {
  React.useEffect(() => {
    if (process.env.NODE_ENV === 'production' || !isNestedInDialog || !holdsProfile(variant)) {
      return;
    }
    console.warn(
      `[Clerk] a variant="${variant}" Dialog opened inside another Dialog. A profile is a root-level surface that hosts what opens over it; open a card instead.`,
    );
  }, [isNestedInDialog, variant]);
}

/**
 * Warns when a compact placement is asked of a `profile`, which ignores it.
 *
 * A profile already fills the compact band — it is the page there, not a surface over one — so
 * there is no room for it to be anchored anywhere else.
 */
function useCompactPlacementWarning(variant: DialogVariant, placement: DialogCompactPlacement | undefined) {
  React.useEffect(() => {
    if (
      process.env.NODE_ENV === 'production' ||
      !holdsProfile(variant) ||
      placement === undefined ||
      placement === 'center'
    ) {
      return;
    }
    console.warn(
      `[Clerk] <Dialog.Popup variant="${variant}" compactPlacement="${placement}"> — a profile fills the compact band and takes no placement. It was ignored.`,
    );
  }, [variant, placement]);
}

/**
 * The dialog box: `role="dialog"` (or `alertdialog`, from the root), focus-trapped — and the whole
 * floating tree around it, which is a portal, a scrim and a centering viewport. None of those is a
 * part a consumer composes, so they stay out of the public API.
 */
const Popup = React.forwardRef<HTMLDivElement, DialogPopupProps>(function DialogPopup(
  { variant = 'card', height, compactPlacement: compactPlacementProp, initialFocus, finalFocus, xstyle, ...rest },
  ref,
) {
  // The dialog this one renders inside, read before this popup publishes its own.
  const host = React.useContext(DialogContext);
  // The headless flag, not the stack check below — the variant rule is about opening a dialog inside
  // ANY dialog, which is broader than the card-on-card case the stacking styles cover.
  const {
    role,
    isStacked: isNestedInDialog,
    labelId,
    descriptionId,
  } = useRequiredContext(HeadlessDialogContext, 'Dialog.Root');
  const showCloseButton = React.useContext(ShowCloseButtonContext);
  const isAlert = role === 'alertdialog';
  // A profile has its own compact-band treatment and takes no placement; the warning says so.
  const compactPlacement: DialogCompactPlacement = holdsProfile(variant) ? 'center' : (compactPlacementProp ?? 'sheet');
  useCompactPlacementWarning(variant, compactPlacementProp);
  useNestedVariantWarning(isNestedInDialog, variant);

  const fixedHeight = variant === 'card' && height !== undefined;
  const surface = React.useMemo(
    () => ({ labelId, descriptionId, variant, role, showCloseButton, fixedHeight }),
    [labelId, descriptionId, variant, role, showCloseButton, fixedHeight],
  );
  // Observed through state rather than a plain ref, because the warnings have to re-run when the
  // node arrives and a ref mutation does not re-render.
  const [node, setNode] = React.useState<HTMLDivElement | null>(null);
  useAccessibleNameWarning(node, {
    part: 'Dialog.Popup',
    roles: ['dialog', 'alertdialog'],
    // eslint-disable-next-line mosaic/no-unlocalized-jsx -- These component names are developer diagnostics, not interface copy.
    title: holdsProfile(variant) ? 'Profile.Title' : 'Card.Title',
  });
  // A name alone is enough for an ordinary dialog; an alert is announced as an interruption and
  // its description is what says which decision is being asked for.
  useAccessibleDescriptionWarning(isAlert ? node : null, 'Dialog', 'Card.Description');

  const mergedRef = React.useCallback(
    (element: HTMLDivElement | null) => {
      setNode(element);
      if (typeof ref === 'function') {
        ref(element);
      } else if (ref) {
        ref.current = element;
      }
    },
    [ref],
  );

  const popup = (swiping: boolean) => (
    <DialogContext.Provider value={surface}>
      <Primitive.Popup
        ref={mergedRef}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        {...mergeStyleProps(
          themeProps('dialog-popup', { variant, swiping, fixedHeight }),
          stylex.props(
            reset.base,
            styles.popup,
            variants[variant],
            compactPlacements[compactPlacement],
            fixedHeight && styles.fixedPopup(typeof height === 'number' ? `${height}px` : height),
            // One cell per (variant, placement) that exists, selected rather than layered: StyleX
            // dedupes by PROPERTY across a `stylex.props` call, so a thin "sheet only" atom would
            // replace the centered cell's `transform` wholesale and take the desktop scale with it.
            compactPlacement === 'sheet' ? popupMotion.cardSheet : popupMotion[variant],
            xstyle,
          ),
          rest,
        )}
        // After the spread on purpose: `mergeProps` lets consumer props win, so a `role` passed
        // here would otherwise downgrade the alert back to a plain dialog.
        {...(isAlert ? { role: 'alertdialog' } : null)}
      />
    </DialogContext.Provider>
  );

  const viewport = (
    <Viewport
      variant={variant}
      compactPlacement={compactPlacement}
      stacked={isNestedInDialog && host?.variant === 'card'}
      fixedHeight={fixedHeight}
    >
      {popup}
    </Viewport>
  );

  return (
    <Primitive.Portal>
      <Provider
        values={[
          [InputContext, null],
          [InternalInputGroupContext, null],
          [InputGroupContext, null],
          [ButtonContext, null],
          [CardContext, null],
          [InternalButtonContext, null],
          [AvatarContext, null],
          [InternalAvatarStylesContext, null],
          [TextContext, null],
        ]}
      >
        {holdsProfile(variant) ? <ToastProvider>{viewport}</ToastProvider> : viewport}
      </Provider>
    </Primitive.Portal>
  );
});

/** Creates a handle linking detached `Dialog.Trigger`s to a `Dialog.Root` anywhere in the tree. */
const createDialogHandle = Primitive.createDialogHandle;
export {
  Root as DialogRoot,
  Trigger as DialogTrigger,
  Popup as DialogPopup,
  Close as DialogClose,
  CloseButton as DialogCloseButton,
  createDialogHandle,
};
