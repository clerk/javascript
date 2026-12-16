import * as stylex from '@stylexjs/stylex';

import { colorVars, durationVars, easingVars, radiusVars, shadowVars, space } from '../../tokens.stylex';

// How far the contents of a surface beneath a stacked dialog are veiled toward its own background.
// Declared up here rather than beside `STACK_SCALE` further down because `variants` reads it, and
// StyleX requires a referenced constant to be declared before the `create()` call that reads it.
const STACK_VEIL_OPACITY = 0.4;

// The scrim over the bare page. A black wash over `transparent` rather than a percentage of a
// neutral token: it composites over whatever the host app renders, so the same value reads
// consistently on any page.
// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the fixed scrim contrast over arbitrary host content; neutral tokens invert with the theme.
const BASE_SCRIM = 'color-mix(in oklab, oklch(0 0 0) 40%, transparent)';

// Safari 26 samples the bar color once, at mount, and skips layers under ~0.15 opacity.
const SCRIM_ENTER_OPACITY = 0.2;

/**
 * The width bands, queried against the VIEWPORT ELEMENT rather than the window — it is a
 * `container-type: inline-size` named `cl-dialog`, and every `@container` below reads it.
 *
 * The viewport is `position: fixed; inset: 0`, so today its width IS the window's and the bands
 * resolve exactly as media queries would. They stay container queries because the thing being
 * measured is the box the dialog is laid out in, which is the honest question to ask and the one
 * that keeps answering correctly if that box ever stops being the window. Content inside a dialog
 * may query the same name for its own layout.
 *
 * The two bands are deliberately NON-OVERLAPPING. Overlapping `min-width` bands would leave the
 * winner to source order, which `@stylexjs/sort-keys` reorders on autofix — and its string sort
 * would put a future `100rem` band BEFORE `48rem`, silently inverting the ladder.
 *
 * `prefers-reduced-motion` and `forced-colors` stay `@media`: they are preferences, not widths.
 */
// `48rem` is also the Profile's compact band (`compact` in `profile.styles.ts`); the two must agree.
const PHONE = '@container cl-dialog (width < 48rem)';
const ABOVE_PHONE = '@container cl-dialog (width >= 48rem)';
const DESK = '@container cl-dialog (48rem <= width < 90rem)';
const WIDE = '@container cl-dialog (width >= 90rem)';
// Narrower than `PHONE` so a portrait small tablet keeps the centered card. A media query, so the
// overlay's scrollbar cannot split the viewport and the popup across it. `card.styles.ts` repeats it.
const SHEET = '@media (width < 40rem)';
const SHEET_BLEED = space['6'];
export const sheetQuery = SHEET.slice('@media '.length);

export const styles = stylex.create({
  // The scrim. Black in both schemes. A grey veil was tried for dark mode — lightening a dark page rather
  // than darkening it — and it read as haze over the page rather than as a surface lifting off it.
  //
  // A dialog opened over a `profile` or a `card` paints its OWN scrim, lighter than the base because
  // the two COMPOSITE: alpha over alpha is `1 − (1 − a)(1 − b)`, so the nested value is solved for
  // the intended total rather than picked by eye — `1 − 0.32/0.6 = 0.4667` lands two levels on
  // 0.68. That is what separates a surface from the one it was opened from.
  //
  // A STACK is the other case and wants the opposite — see `backdropStacked`.
  backdrop: {
    inset: 0,
    backgroundColor: {
      default: BASE_SCRIM,
      // eslint-disable-next-line mosaic/use-style-tokens -- Preserve the fixed scrim contrast over arbitrary host content; neutral tokens invert with the theme.
      ':where([data-nested])': 'color-mix(in oklab, oklch(0 0 0) 46.67%, transparent)',
    },
    position: 'fixed',
  },

  /**
   * A card stacked on a card paints NO scrim — one serves the whole stack.
   *
   * The two cases are different relationships, not one at two strengths. A card opened over a
   * profile is a new surface over a page-like one, and a scrim of its own is what says so. A card
   * over a card is the same conversation continuing one step further in, and darkening the page
   * again for it makes depth a function of stack count: the composite compounds, so the
   * three-deep `profile -> card -> alert` this exists for would land on 0.83 against the 0.68 the
   * nested value above was solved for. The stack reads through the surface beneath receding and
   * dimming instead.
   *
   * Applied by `Dialog.Backdrop` rather than keyed on `data-stacked`, because whether this is a
   * stack depends on the size of the dialog beneath — which the headless layer has no notion of.
   * It rides in the same `stylex.props` call as `backdrop`, so this `backgroundColor` replaces
   * that one outright rather than the two both emitting.
   */
  backdropStacked: {
    backgroundColor: 'transparent',
  },

  /**
   * The headless viewport element, inside the `FloatingOverlay` that owns the fixed positioning
   * and the scroll lock. Two jobs: it is the query container every band reads — see `PHONE` and
   * friends above — and it is the box each variant is measured against. Whether that box is a
   * fixed height or grows with its content is the whole outside-scroll question, and it differs
   * per variant — see `viewportVariants` below.
   *
   * It carries NO band of its own, and cannot: an element is never its own query container, so a
   * `@container cl-dialog` rule on this element would resolve against some OUTER dialog's viewport
   * — or nothing. Everything width-dependent lives on `track`, the padded grid inside it.
   *
   * `inline-size` rather than `size`: block-size containment would stop the box growing with its
   * content, which is exactly what the outside-scroll variants need it to do, and no band queries
   * height. A grid so the track fills it: an `auto` row stretches to the container's used height,
   * `min-height` included, which is what hands the track a definite box to center within.
   */
  viewport: {
    containerName: 'cl-dialog',
    containerType: 'inline-size',
    display: 'grid',
    width: '100%',
  },

  /**
   * The centering track: the inset, and the grid the popup is centered in. The gap between a
   * dialog and the edge of the screen is a FIXED INSET, not a percentage. A percentage margin is
   * asymmetric between the axes and the asymmetry tracks the viewport's aspect ratio: at 90vw/90dvh
   * a 1920x1080 screen leaves 96px at the sides and 54px top and bottom, an ultrawide closer to
   * 172 against 72, and a phone inverts it — 20px at the sides against 42px. One inset is even on
   * all four sides everywhere, and steps up with available room rather than with aspect ratio.
   *
   * Published as a var so the two edges can be driven from one ladder and so anything inside can
   * read it without plumbing — custom properties inherit. The popup needs no width math of its
   * own: it fits its surface within this padding, so the inset is already subtracted.
   *
   * Square everywhere except the phone band, where the sides come in to `1rem` and the block edges
   * stay at `1.25rem`. On a phone the horizontal inset is the expensive one — it is subtracted from
   * a content box only ~380px wide, so every pixel there costs line length in a way the same pixel
   * costs nothing vertically. The vertical edges are doing the opposite job: separating the surface
   * from the browser's own chrome, which is closer on a phone than on any desktop.
   */
  track: {
    '--_cl-dialog-inset': {
      [DESK]: space['8'],
      [WIDE]: space['12'],
      default: space['5'],
    },
    padding: 'var(--_cl-dialog-inset)',
    // Narrower sides under the phone band only. A longhand beside the `padding` shorthand above is
    // safe in either order — StyleX ranks a longhand higher regardless — which is the same reason
    // `paddingBlockEnd` below works. Above the phone band this resolves back to the ladder, so
    // there is exactly one place to retune each band.
    paddingInline: { [ABOVE_PHONE]: 'var(--_cl-dialog-inset)', default: space['4'] },
    // `safe center` rather than plain `center`, and it is what makes an over-tall popup reachable.
    // Centering an item TALLER than its box overflows it equally in both directions, leaving the
    // top half above the scroll origin and unreachable; `safe` falls back to start alignment in
    // exactly that case, so the popup overflows downward only and scrolls from its top.
    placeItems: 'safe center',
    display: 'grid',
    // One column that never grows past the track. An `auto` column would widen to the surface's
    // fixed width, since that width is also its minimum, and the dialog would overflow the screen.
    gridTemplateColumns: 'minmax(0, 1fr)',
    // The keyboard's share of the viewport, added to the inset on the bottom edge only. A longhand
    // beside the `padding` shorthand above is deliberate — StyleX ranks a longhand higher
    // regardless of order, so this wins without depending on argument order. Falls back to `0px`,
    // so it is inert until `acquireKeyboardInset` has something to report.
    paddingBlockEnd: 'calc(var(--_cl-dialog-inset) + var(--_cl-keyboard-inset, 0px))',
    paddingBlockStart: 'calc(var(--_cl-dialog-inset) + var(--_cl-keyboard-offset, 0px))',
    // A grid item's automatic minimum would otherwise hold this to its content and defeat the
    // definite row `viewportVariants.profile` pins.
    minHeight: 0,
    width: '100%',
  },

  fixedTrack: { gridTemplateRows: 'minmax(0, 1fr)' },
  fixedPopup: (height: string) => ({
    '--_cl-dialog-height': height,
    alignSelf: { [SHEET]: 'stretch', default: null },
    height: { [SHEET]: 'auto', default: 'var(--_cl-dialog-height)' },
    maxHeight: { [SHEET]: null, default: '100%' },
    minHeight: 0,
  }),

  // The dialog box. It does NOT paint: every surface a dialog can hold brings its own — a `Card`
  // for a card, a `Profile` for a profile — so the popup contributes geometry, motion and the
  // stacking veil only. The radius and the forced-colors border are the exceptions, and both
  // exist to trace a surface the popup does not draw: see `::after` and the border trio below.
  popup: {
    /**
     * The other half of the recede: while a dialog is stacked on this surface, its contents dim
     * toward the surface's own background, so the layer beneath reads as further back rather than
     * merely smaller.
     *
     * A veil rather than `opacity` on the popup, because those are different effects. Fading the
     * popup fades the SURFACE — its background and its shadow — and the scrim shows through, which
     * reads as the dialog dissolving. Painting the background colour back over the contents leaves
     * the surface at full strength and dims only what sits on it.
     *
     * Driven by a private custom property rather than by a state branch on the pseudo-element:
     * a `:where()` nested inside a `::after` block would describe the pseudo-element's own state,
     * not the popup's. Setting the variable on the popup — where the state actually lives — and
     * reading it here is the only shape that says what is meant.
     *
     * `zIndex` so it also covers `Dialog.CloseButton`, which is positioned and would otherwise
     * paint over it and stay undimmed. Never interactive: the whole subtree is inert while a
     * stacked dialog holds focus, and `pointer-events: none` keeps it that way regardless.
     *
     * The variable itself is set per variant — only `card` sets it, in `variants` below — so this
     * reads `0` on a `profile`, which gets a scrim of its own between it and what it hosts and
     * would otherwise dim as well as darken.
     */
    // Forced-colors mode discards the surface's `box-shadow` outright, and that ring is the only
    // thing separating a card from the page — so in HCM the dialog would float edgeless over its
    // own scrim (which is also discarded). A real border is the one edge the mode keeps, and it
    // sits here rather than on `Card` because it is the dialog's presentation over a page that
    // creates the need. Set only inside the query so it costs nothing elsewhere, and
    // `box-sizing: border-box` from `reset` means adding it moves nothing.
    //
    // Not an `outline`: the popup clears its outline on purpose (`FloatingFocusManager` focuses
    // the popup itself when it holds no tabbable content), and reintroducing one here would put
    // the edge and the focus ring on the same property.
    borderColor: { default: null, '@media (forced-colors: active)': 'CanvasText' },
    // No paint of its own, but the radius is what the HCM border above and the veil below trace,
    // and both are standing in for a surface. Matches `Card`'s own radius, which is what they
    // trace in practice; `variants.profile` nulls it, since a profile owns its corners at every band.
    borderRadius: radiusVars['--cl-radius-xl'],
    borderStyle: { default: null, '@media (forced-colors: active)': 'solid' },
    borderWidth: { default: null, '@media (forced-colors: active)': '1px' },
    // Cleared because `FloatingFocusManager` focuses the popup itself when it holds no
    // tabbable content, which would otherwise draw a ring around the whole surface.
    outline: 'none',
    display: 'flex',
    flexDirection: 'column',
    // A dialog holds prose it did not author — an email address, an org slug, an API key — and a
    // long unbroken string would otherwise push past the size's width clamp. Same reasoning as
    // `Popover`, which is narrower and hit it first.
    overflowWrap: 'anywhere',
    // The containing block for `Dialog.CloseButton`.
    position: 'relative',
    // Shrinks to the surface, so the surface decides the dialog's width and a press beside it lands
    // outside the popup. `maxWidth` because a surface's fixed width is also its minimum, which
    // `fit-content` never goes below.
    maxWidth: '100%',
    width: 'fit-content',
    '::after': {
      inset: 0,
      // Follows the popup's own radius.
      borderRadius: 'inherit',
      backgroundColor: colorVars['--cl-color-surface'],
      content: '""',
      opacity: 'var(--_cl-stack-veil, 0)',
      pointerEvents: 'none',
      position: 'absolute',
      // Tracks the recede it accompanies rather than standing on its own: the two are halves of
      // one gesture, and the phone band runs the transform at `slow`. Pinning the veil at `base`
      // there finishes the dim 100ms before the surface stops moving, in both directions.
      transitionDuration: {
        [SHEET]: durationVars['--cl-duration-slow'],
        default: durationVars['--cl-duration-base'],
      },
      transitionProperty: 'opacity',
      transitionTimingFunction: easingVars['--cl-ease-enter'],
      zIndex: 1,
    },
  },

  /**
   * Anchored to the popup's top-inline-end corner rather than placed in flow, so it never
   * participates in the column's `gap` and a consumer can render it anywhere in the children
   * without the layout moving.
   *
   * It stays put on a `profile` because the popup itself never scrolls — see `variants.profile`. An
   * absolutely positioned child of a scroll container scrolls away with the content, so the
   * scroll region has to live in the profile's children, not on the popup.
   *
   * Carried by a wrapper rather than by the button itself: `Button`'s touch target sets
   * `position` inside a media query, which compiles to a class the button's own `stylex.props`
   * call would have to dedupe against — unreachable from out here.
   */
  closeButton: {
    display: 'flex',
    position: 'absolute',
    zIndex: 1,
  },

  // The response row of an alert dialog. Grid, not flex: an even split needs `flex: 1` on each
  // CHILD, and StyleX has no child selector to set it from the container. Keep DOM order visual
  // order — the cancel is first so it is the first tabbable element, which is what opens it
  // focused without any `initialFocus` plumbing.
  actions: {
    gap: space['3'],
    display: 'grid',
    gridAutoColumns: '1fr',
    gridAutoFlow: 'column',
    // On top of the popup's own `gap`, so the response separates from the question it answers
    // rather than reading as a third paragraph.
    marginBlockStart: space['2'],
  },
});

const profileCloseInset = { insetBlockStart: space['3'], insetInlineEnd: space['3'] };

/**
 * Positions the ICON the surface's inset from the corner, not the button box: the `sm` circle
 * carries `(space[7] - space[4]) / 2` = `space[1.5]` of its own padding around the glyph, so each
 * inset runs that much shy of the distance the eye should read (`4` for a card, `4.5` for a
 * profile). The hit target hangs past the icon toward the corner, which only helps.
 */
export const closeInsets = stylex.create({
  card: { insetBlockStart: space['2.5'], insetInlineEnd: space['2.5'] },
  profile: profileCloseInset,
  fullscreen: profileCloseInset,
});

const profileViewport = {
  // A definite container height is NOT enough on its own: an `auto` grid row still sizes to its
  // content and happily exceeds the container, which is how a profile of rows measured 2208px
  // inside a 1251px overlay. `minmax(0, 1fr)` pins the single row to the content box, so the row
  // is what an item stretches to and what its overflow is measured against.
  //
  // Deliberately NOT applied to the scrolling variants: it would clamp the row there too, which is
  // exactly what has to stop happening for the popup to grow past the fold.
  gridTemplateRows: 'minmax(0, 1fr)',
  // A DEFINITE height, taken from the overlay (`position: fixed; inset: 0`), which makes the
  // single grid row definite too. That is what lets `variants.profile` fill the content box with
  // `align-self: stretch` alone — no `dvh` arithmetic, so nothing can disagree with the box a
  // bottom-anchored sheet aligns to. They genuinely do diverge: on an emulated iPhone the
  // overlay measures 1251px while `100dvh` reports 844.
  height: '100%',
};

/**
 * Named for what the surface IS rather than for a t-shirt step, because these are different
 * surfaces rather than one surface at two scales — the names stay honest if they later diverge
 * on mobile treatment or footer.
 *
 * `card` is the everyday dialog: a `Card` over the page, whether that holds a sign-in flow, a
 * confirmation, or a single-field form like "add an email address". `profile` is the
 * account-profile and settings surface, which you navigate.
 *
 * `card` takes its width from the `Card` inside it, and its height is whatever the content needs. Where it sits in the compact band is a separate axis — see `compactPlacements`.
 *
 * `profile` fixes the height. Its content NAVIGATES — a settings surface switches sections in
 * place — and a content-driven height would resize the window on every section change, in both
 * directions at once since the viewport centers it. Above the phone band it is capped at 50rem
 * tall and 64rem wide, and shrinks to fit a smaller window.
 */
/**
 * How the viewport behaves when the popup is taller than the screen — the "inside scroll" vs
 * "outside scroll" split, decided by size rather than by a prop because it follows from what each
 * surface already is.
 *
 * A `profile` is a fixed-height window you navigate inside, so it scrolls INSIDE: the viewport stays
 * pinned to the overlay and the surface scrolls its own region. A `card` takes its height from its
 * content and has no obvious region to scroll, so it scrolls OUTSIDE: the whole dialog moves
 * within the overlay.
 *
 * The mechanism is one property. Pinned at `height: 100%` the viewport cannot grow, so an over-tall
 * popup spills past its padding box — the scrollable overflow reaches the overlay, but the track's
 * `padding-block-end` stays behind at the fold, and the popup runs flush into the bottom edge with
 * none of the inset that surrounds it everywhere else. `min-height: 100%` lets the box grow
 * instead: the padding travels with the content, and short dialogs still fill the overlay so the
 * track has something to center against.
 */
export const viewportVariants = stylex.create({
  card: { minHeight: '100%' },
  profile: profileViewport,
  fullscreen: profileViewport,
});

/** Pins the box for a sheet, so `compactPlacements.sheet` can cap the popup at the overlay's own height. */
export const viewportCompactPlacements = stylex.create({
  center: {},
  sheet: {
    gridTemplateRows: { [SHEET]: 'minmax(0, 1fr)', default: null },
    height: { [SHEET]: '100%', default: null },
  },
});

/** The per-size half of `styles.track` — the rules that need the band, and so must sit inside the container. */
export const trackVariants = stylex.create({
  card: {},
  profile: {
    // Under the phone band a profile takes the whole screen: it is the page there, not a surface
    // over one, and the frame it would float in is the surface's own. Both the var and the one
    // longhand that reads it are restated in full — StyleX replaces a property's declaration
    // wholesale, so the ladder from `styles.track` cannot be extended, only rewritten.
    '--_cl-dialog-inset': {
      [DESK]: space['8'],
      [PHONE]: '0px',
      [WIDE]: space['12'],
      default: space['5'],
    },
    paddingInline: { [ABOVE_PHONE]: 'var(--_cl-dialog-inset)', [PHONE]: 0, default: space['4'] },
    // Same definite row as the viewport's, one level down, so the popup's `stretch` lands on it.
    gridTemplateRows: 'minmax(0, 1fr)',
  },
  fullscreen: {
    '--_cl-dialog-inset': '0px',
    paddingInline: 0,
    gridTemplateRows: 'minmax(0, 1fr)',
  },
});

const profileSurface = {
  borderColor: null,
  borderRadius: null,
  borderStyle: null,
  borderWidth: null,
  // The profile does NOT scroll itself, and that is the whole design. A fixed-height surface
  // needs somewhere for overflow to go, but putting the scroll on the POPUP takes everything
  // anchored to it along for the ride — the close button most obviously. So the popup clips,
  // and the scroll region is the surface's own: `Profile` scrolls its content column.
  // Deliberately a flex column with no `align-items` override, so the surface inside grows to
  // the popup's height.
  //
  // `clip` rather than `hidden` for the same reason as the viewport: `hidden` would make the
  // profile a scroll container, and focusing anything inside it that sits outside its box would
  // scroll the profile itself.
  overflow: 'clip',
  // Fills the viewport's content box rather than computing a height from `dvh`. The grid row
  // is definite (see `styles.viewport`), so `stretch` lands the profile's edges on exactly the
  // lines a bottom-anchored sheet reaches with `align-self: end`, and clamps to them.
  alignSelf: 'stretch',
};

export const variants = stylex.create({
  // The surface is a `Card` — so it comes from `Card`'s own `elevations.overlay`, and the popup
  // contributes geometry and motion. Compose it by rendering the card INSIDE the popup:
  //
  //   <Dialog.Popup><Card.Root>…</Card.Root></Dialog.Popup>
  //
  // The card reads `DialogContext` from there: `Card.Title` names the dialog and `Card.Header`
  // carries its dismiss, so the surface stays self-contained. The popup is a transparent box that
  // scales, and the card's painted corners scale with it — see `ENTER_SCALE`.
  //
  // Consequence worth knowing: a dialog with no surface inside renders an unpainted box.
  card: {
    // Read by the veil on `styles.popup`. Set here rather than there so it applies to `card`
    // alone: a `profile` hosting a dialog gets a scrim between the two instead, and would
    // otherwise dim as well as darken.
    '--_cl-stack-veil': { default: 0, ':where([data-stack-base])': STACK_VEIL_OPACITY },
  },
  /**
   * Like `card`, a profile brings its own surface. It is the account-profile and settings surface,
   * which is a `Profile` — so the frame comes from `Profile.Root`'s own styles and the popup
   * contributes geometry and motion only. Compose it by rendering the profile INSIDE the popup:
   *
   *   <Dialog.Popup variant='profile'><UserProfileView … /></Dialog.Popup>
   *
   * The profile reads `DialogContext` from there — it names the dialog, carries its dismiss, and
   * fills the popup's height. Rendered with no dialog around it at all, the same surface is the
   * page's own content: it paints itself the same way and only the placement differs.
   *
   * The `null`s remove the popup's own atoms outright: within one `stylex.props` call a later
   * `null` REMOVES the earlier atom, so the popup emits no class for that property at all — the
   * profile's own corners and its forced-colors edge apply unopposed. Competing values would
   * instead put two atoms for one property on the element, and StyleX cannot dedupe across
   * separate `stylex.props` calls, so the winner would fall to stylesheet order.
   *
   * Consequence worth knowing: `variant="profile"` with no surface inside renders an unpainted box.
   */
  profile: {
    ...profileSurface,
    alignSelf: { [ABOVE_PHONE]: 'center', default: 'stretch' },
    height: { [ABOVE_PHONE]: 'min(100%, 50rem)', default: null },
    width: { [ABOVE_PHONE]: 'min(100%, 64rem)', default: 'fit-content' },
  },
  fullscreen: profileSurface,
});

/**
 * Where the surface sits in the COMPACT band, which is an axis of its own rather than a property
 * of the size: the same `card` is a centered dialog in one place and a bottom sheet in another, and
 * the size is what it IS rather than where it is presented.
 *
 * Only that band differs. Above it a sheet is a centered dialog like any other — there is no screen
 * edge close enough for anchoring to mean anything — so `center` is genuinely empty and `sheet`
 * resolves back to the same geometry. The band is `SHEET`, a window under `40rem`: narrower than the
 * `48rem` `PHONE` band the track and `Profile` step on, so between the two a sheet still renders as a
 * centered card, with the phone band's tighter side inset.
 *
 * Applied for `card` alone (see `Dialog.Popup`): a profile has its own compact treatment and never
 * takes a placement.
 */
export const compactPlacements = stylex.create({
  center: {},
  // A `default` restates the base value where `null` would drop it: within one `stylex.props` call
  // a later `null` removes the earlier atom outright.
  sheet: {
    '--_cl-surface-min-width': { [SHEET]: '100%', default: null },
    '--_cl-surface-shadow': { [SHEET]: 'none', default: null },
    borderRadius: {
      [SHEET]: `${radiusVars['--cl-radius-2xl']} ${radiusVars['--cl-radius-2xl']} 0 0`,
      default: radiusVars['--cl-radius-xl'],
    },
    overscrollBehavior: { [SHEET]: 'contain', default: null },
    // `align-self` on the grid item, not `align-items` on the viewport, because the viewport is
    // shared: bottom-aligning there would drag a centered dialog down with it.
    alignSelf: { [SHEET]: 'end', default: null },
    // The sheet's surface, so it runs on through the keyboard padding below; the card only fills it.
    backgroundColor: { [SHEET]: colorVars['--cl-color-surface'], default: null },
    // No drop shadow on the screen edge, only the hairline ring, as on `Drawer`. The card inside
    // reads the two variables and drops its own shadow and fixed width.
    boxShadow: { [SHEET]: shadowVars['--cl-shadow-sm'], default: null },
    // Scrolls itself rather than the overlay, so the keyboard's padding never makes the page scroll.
    // A block box, not the flex column: WebKit leaves a flex container's end padding out of its
    // scroll range, which would strand the bottom of a tall sheet under the keyboard.
    display: { [SHEET]: 'block', default: 'flex' },
    marginBlockEnd: { [SHEET]: `calc(-1 * ${SHEET_BLEED})`, default: null },
    // Tops the card rows' `space['4']` block padding up to their `space['5']` inline padding. The
    // keyboard inset carries the sheet down to the keyboard, address bar included.
    paddingBlockEnd: {
      [SHEET]: `calc(${SHEET_BLEED} + ${space['1']} + max(env(safe-area-inset-bottom, 0px), var(--_cl-keyboard-inset, 0px)))`,
      default: null,
    },
    paddingBlockStart: { [SHEET]: space['1'], default: null },
    maxHeight: { [SHEET]: `calc(100% + ${SHEET_BLEED})`, default: null },
    overflowY: { [SHEET]: 'auto', default: null },
    width: { [SHEET]: '100%', default: 'fit-content' },
  },
});

/** The per-placement half of `styles.track` — the rules that need the band. See `trackVariants`. */
export const trackCompactPlacements = stylex.create({
  center: {},
  sheet: {
    // Clips the sheet while it is outside the box, and ONLY for the placement that translates. A
    // sheet enters from `translate: 0 100%` — a full height BELOW its resting place — and the
    // `FloatingOverlay` wrapping this is `overflow: auto`, so without clipping it treats that as
    // scrollable content and paints a scrollbar for the length of the animation.
    //
    // `clip`, NOT `hidden`, and the difference is the whole point. `hidden` makes this a scroll
    // CONTAINER — scrollable programmatically even with no scrollbar — and `FloatingFocusManager`
    // focuses the popup the moment it mounts, at which point the browser scrolls it into view. On
    // the entering frame the sheet sits a full height below the box, so that scroll jumped ~136px
    // and dragged the sheet part-way up the screen, then unwound as the translate resolved:
    // measured as `scrollTop` 0 -> 136 -> 50 -> 8 -> 0. It read as the sheet flying too far up and
    // snapping back, the unwind stacking extra bounces on the real overshoot. `clip` never becomes
    // scrollable, so focus has nothing to scroll. A sheet taller than the box scrolls inside its
    // popup instead, so the clip never hides any of it.
    overflow: { [SHEET]: 'clip', default: null },
    // Flush to the sides and the bottom edge; the popup pads itself for the keyboard.
    paddingInline: { [ABOVE_PHONE]: 'var(--_cl-dialog-inset)', [SHEET]: 0, default: space['4'] },
    gridTemplateRows: { [SHEET]: 'minmax(0, 1fr)', default: null },
    paddingBlockEnd: {
      [SHEET]: 0,
      default: 'calc(var(--_cl-dialog-inset) + var(--_cl-keyboard-inset, 0px))',
    },
  },
});

const profileBackdropMotion = {
  opacity: {
    default: 1,
    ':where([data-ending-style])': 0,
    ':where([data-starting-style])': SCRIM_ENTER_OPACITY,
  },
  transitionDuration: {
    default: durationVars['--cl-duration-fast'],
    ':where([data-ending-style])': durationVars['--cl-duration-fast'],
  },
  transitionProperty: 'opacity',
  transitionTimingFunction: 'linear',
};

/**
 * Enter/exit motion, keyed by size, because the two surfaces want opposite things.
 *
 * `card` scales from its center. `profile` fades without scaling — it is most of the
 * viewport, and the larger a surface is the worse a scale reads on it: the absolute travel
 * is `(1 − scale) ×` its own dimensions, so the same 2% that is a few pixels on a card is
 * tens of pixels on a profile, and it arrives as a zoom rather than an emergence.
 *
 * Both maps are keyed by SIZE rather than by a shared "animated" cell. StyleX dedupes by
 * PROPERTY across a `stylex.props` call, so a thin "mobile only" atom declaring `transform` would
 * replace a shared cell's wholesale and take the desktop scale with it. Each cell is therefore
 * self-contained and reads straight against the design matrix.
 *
 * The backdrop's timing is bound to the popup's rather than chosen independently. The
 * headless transition watches the POPUP's animations to decide when to unmount, and the
 * whole subtree goes at once — so a backdrop that outlives its popup gets cut off
 * mid-fade. Every size therefore fades its scrim over the same duration its popup runs for,
 * `profile` included — which is why `popupMotion.profile` fades rather than being left inert.
 */
export const backdropMotion = stylex.create({
  card: {
    opacity: {
      default: 1,
      ':where([data-ending-style])': 0,
      ':where([data-starting-style])': SCRIM_ENTER_OPACITY,
      ':where([data-swiping])': 'calc(1 - var(--cl-drawer-swipe-progress, 0))',
    },
    // One step below the popup's own entrance, so the dim lands first and the surface arrives
    // into an already-darkened page rather than alongside the darkening. Symmetric in and out:
    // the scrim is only ever the answer to the gesture, so there is nothing for a longer
    // entrance to sell. No reduced-motion gate — nothing here moves.
    //
    // Deliberately NOT stretched to match a sheet's slide, which runs far longer. An earlier
    // version did, on the theory that the room should darken as the sheet rises — but the scrim is
    // the answer to the tap, and making it wait for a surface that travels its own height just
    // delays the feedback. It lands first, and the sheet arrives into an already-dimmed page.
    transitionDuration: {
      default: durationVars['--cl-duration-fast'],
      ':where([data-ending-style])': durationVars['--cl-duration-fast'],
      ':where([data-swiping])': durationVars['--cl-duration-instant'],
    },
    transitionProperty: 'opacity',
    transitionTimingFunction: 'linear',
  },

  /** Identical to `card` — the popup it accompanies fades on the same clock, it just does not scale. */
  profile: profileBackdropMotion,
  fullscreen: profileBackdropMotion,
});

// The plain CSS `ease-out` — `cubic-bezier(0, 0, 0.58, 1)` — used ONLY for the sheet's slide out.
//
// `--cl-ease-exit` (In Quad) is right for a small delta: over ~11px its slow start is imperceptible
// and the acceleration reads as dismissal. Over a sheet's full height it reads as lag instead. But
// the obvious mirror, Out Quad `(0.25, 0.46, 0.45, 0.94)`, over-corrects: it covers 65% of the
// travel in the first 35% of the time, then spends the remaining two thirds on the last third,
// which is a slow crawl on something that has already visually left. `ease-out` is at 50% by the
// same point and spreads the rest far more evenly.
//
// Not a token: it exists because this one transition moves an order of magnitude further than any
// other in Mosaic. If a second large-travel exit appears, it should graduate to one.
const SHEET_EXIT_EASE = 'ease-out';

// The entering/exiting scale. `transform: scale()` scales the RENDERED border-radius along with
// everything else, so a surface at 0.94 draws its corners at 94% of their value for the length of
// the transition — about 0.77px on a 12px radius. An earlier version cancelled that by dividing
// the popup's radius by the same factor, which only reaches corners the POPUP paints: since a
// `card` and a `profile` are painted by the surface inside, the correction had stopped reaching the
// corners that matter and was dropped rather than pushed into every surface's API. If it comes
// back, it should come back self-contained — the popup publishing its current scale as a custom
// property a surface can read to counter its own radius — not as a composition rule.
const ENTER_SCALE = 0.94;

// How far a surface recedes while another dialog is stacked on it.
//
// Shallower than the entrance scale on purpose: the entrance is a surface arriving from nowhere,
// while this is a surface that stays legible the whole time and only has to read as further back.
// The lift (`STACK_LIFT`) is what separates it from the entrance rather than the depth of the
// scale — a surface that only shrinks reads as being pushed away, one that shrinks and rises reads
// as being layered over, which is the relationship this actually is.
//
// A single step rather than a `--cl-stack-index` formula: the headless layer counts DIRECT
// children, so a third level would report the same 1 as the second and every level below the top
// would recede identically anyway. The formula and the cumulative count belong in the same change,
// whenever a stack deep enough to need them turns up.
const STACK_SCALE = 0.96;
const STACK_LIFT = '-0.5rem';

const profilePopupMotion = {
  opacity: {
    default: 1,
    ':where([data-starting-style], [data-ending-style])': 0,
  },
  transitionDuration: {
    default: durationVars['--cl-duration-fast'],
    ':where([data-ending-style])': durationVars['--cl-duration-fast'],
  },
  transitionProperty: 'opacity',
  transitionTimingFunction: {
    default: easingVars['--cl-ease-enter'],
    ':where([data-ending-style])': easingVars['--cl-ease-exit'],
  },
};

export const popupMotion = stylex.create({
  /**
   * `compactPlacement='sheet'`: a card that scales from its center above the compact band, and slides up
   * from the bottom edge as a sheet below it. Written as its own cell rather than as an overlay on
   * top of `card`: StyleX dedupes by PROPERTY across a `stylex.props` call, so a thin "mobile
   * only" atom declaring `transform` would replace `card`'s wholesale and take the desktop scale
   * with it. Each cell is therefore self-contained and reads straight against the design matrix.
   */
  cardSheet: {
    // One fade at every width, including the sheet. An earlier version pinned the sheet at
    // opacity 1 on the theory that a pure slide reads more like a native sheet — compared
    // side by side it did not; the fade gives the travel somewhere to resolve into rather than
    // washing it out, provided it runs the length of the slide rather than finishing early.
    // That is why the duration below is `slow` and not `fast`: a fade that lands while the
    // surface is still moving reads as a flash, which is what the original objection was
    // actually describing.
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    transform: {
      [SHEET]: {
        default: 'scale(1)',
        ':where([data-stack-base])': `scale(${STACK_SCALE}) translateY(${STACK_LIFT})`,
        ':where([data-starting-style], [data-ending-style])': 'scale(1)',
      },
      default: 'scale(1)',
      /**
       * The recede: what a sheet does while another dialog is stacked on it. There is no second
       * scrim, so this and the stacked surface's own shadow are the entire depth cue.
       *
       * Kept ON the phone band, where the entrance scale is pinned flat. Those are different
       * gestures and the reasoning does not carry over: the entrance pin exists because stacking a
       * shrink on top of a full-height slide makes the sheet arrive small and settle. A sheet
       * receding under another sheet is the familiar one — it is what vaul does — and on a phone,
       * where a stacked sheet covers most of what is beneath it, dropping the recede would leave
       * the level below with no depth cue at all.
       *
       * `@stylexjs/sort-keys` puts this branch before the entrance one, so an exit that somehow
       * begins while a child is still open renders the exit scale rather than the recede. Nothing
       * ordinary reaches that state — floating-ui blocks the parent's own dismissal while a child
       * is open — and the exit scale is the better of the two to see if anything ever does.
       */
      ':where([data-stack-base])': `scale(${STACK_SCALE}) translateY(${STACK_LIFT})`,
      ':where([data-starting-style], [data-ending-style])': `scale(${ENTER_SCALE})`,
      // The recede is NOT dropped here, unlike the entrance scale. `reduce` asks for no
      // ANIMATION, not for no distinction: `transitionProperty` below narrows to `opacity` in
      // this mode, so the recede lands in one frame with nothing interpolating. Dropping it
      // outright leaves a stacked sheet sitting on an identical sheet with no scrim between
      // them, which reads as a rendering fault rather than as a preference being honoured.
      '@media (prefers-reduced-motion: reduce)': {
        default: 'scale(1)',
        ':where([data-stack-base])': `scale(${STACK_SCALE}) translateY(${STACK_LIFT})`,
        ':where([data-starting-style], [data-ending-style])': 'scale(1)',
      },
    },
    // The sheet travels its OWN HEIGHT rather than the ~11px a scale does, so it runs longer than
    // anything else here: `slow` in, `base` out, a 1.67:1 ratio in line with the rest of Mosaic.
    // The dead-frame concern that caps long durations elsewhere does not apply — the delta is
    // hundreds of pixels, so every frame moves far more than the visible threshold.
    //
    // The FIRST slot tracks the fourth on the phone branch rather than staying at `fast`: opacity
    // and the slide are one gesture there, and a fade that finishes while the surface is still
    // travelling reads as a flash rather than as an arrival. Above the phone band the fade keeps
    // `fast` and lands with the scrim, since the scale it accompanies barely moves. The list is
    // positional against `transitionProperty` below.
    //
    // EXCEPT for a sheet arriving over another dialog, which takes the desktop `fast` fade back.
    // The long fade earns itself on the first sheet, where it gives the travel somewhere to
    // resolve into against the page. Over an opaque surface it does the opposite: for a quarter of
    // a second the dialog underneath shows through the one arriving, and two stacked surfaces
    // read as one muddy one. There is already a surface there, so the fade has nothing left to do
    // and the slide can carry the arrival alone.
    //
    // Keyed on `data-stacked` — over any open dialog, profile included — rather than on the narrower
    // card-on-card stack the backdrop cares about. What makes the long fade wrong here is arriving
    // over something opaque, and a profile is as opaque as a card.
    //
    // The combined exiting branch restates `base` because `@stylexjs/sort-keys` puts it after the
    // plain `data-stacked` one, which would otherwise hand a stacked sheet the three-value entrance
    // list on its way out and slow its exit slide.
    transitionDuration: {
      [SHEET]: {
        default: `${durationVars['--cl-duration-slow']}, ${durationVars['--cl-duration-slow']}, ${durationVars['--cl-duration-slow']}`,
        ':where([data-ending-style])': durationVars['--cl-duration-base'],
        ':where([data-stacked])': `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-slow']}, ${durationVars['--cl-duration-slow']}`,
        ':where([data-stacked][data-ending-style])': durationVars['--cl-duration-base'],
        ':where([data-swiping])': durationVars['--cl-duration-instant'],
      },
      default: `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-base']}, ${durationVars['--cl-duration-base']}`,
      ':where([data-ending-style])': durationVars['--cl-duration-fast'],
    },
    transitionProperty: {
      default: 'opacity, transform, translate',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
    // Unchanged by the sheet: a translate is still something that moves, so it wants the arrival
    // curve in and the departure curve out exactly as the scale does. `--cl-ease-enter` rather than
    // `--cl-ease-default` because a surface this size should land rather than settle — Swift Out's
    // ~2% overshoot reads as the sheet arriving past its inset and correcting.
    transitionTimingFunction: {
      default: `${easingVars['--cl-ease-enter']}, ${easingVars['--cl-ease-enter']}, ${easingVars['--cl-ease-enter']}`,
      // Positional against `transitionProperty`, so the third slot is `translate` — the sheet's
      // slide, and the only one that departs from `--cl-ease-exit`. Set on the PLAIN
      // `[data-ending-style]` branch rather than behind a media query on purpose: `translate` is
      // unset above the phone band, so the slot is inert there, and a media-scoped branch would
      // have to out-rank a plain sibling on the same property.
      ':where([data-ending-style])': `${easingVars['--cl-ease-exit']}, ${easingVars['--cl-ease-exit']}, ${SHEET_EXIT_EASE}`,
    },
    translate: {
      [SHEET]: {
        default: null,
        '@media (prefers-reduced-motion: no-preference)': {
          default: null,
          ':where([data-starting-style], [data-ending-style])': '0 100%',
          ':where([data-swiping])': `0 max(calc(-1 * ${SHEET_BLEED}), var(--cl-drawer-swipe-movement-y, 0px))`,
        },
      },
      default: null,
    },
  },

  /** The default placement: centered and center-scaled at every width. */
  card: {
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    transform: {
      default: 'scale(1)',
      /**
       * The recede: what a card does while another dialog is stacked on it. There is no second
       * scrim over a stack, so this and the stacked surface's own shadow are the entire depth cue.
       *
       * `@stylexjs/sort-keys` puts this branch before the entrance one, so an exit that somehow
       * begins while a child is still open renders the exit scale rather than the recede. Nothing
       * ordinary reaches that state — floating-ui blocks the parent's own dismissal while a child
       * is open — and the exit scale is the better of the two to see if anything ever does.
       */
      ':where([data-stack-base])': `scale(${STACK_SCALE}) translateY(${STACK_LIFT})`,
      ':where([data-starting-style], [data-ending-style])': `scale(${ENTER_SCALE})`,
      // The recede is NOT dropped under `reduce`, unlike the entrance scale: `reduce` asks for no
      // ANIMATION, not for no distinction. `transitionProperty` below narrows to `opacity` in this
      // mode, so the recede lands in one frame with nothing interpolating. Dropping it outright
      // leaves a stacked dialog sitting on an identical one with no scrim between them, which
      // reads as a rendering fault rather than as a preference being honoured.
      '@media (prefers-reduced-motion: reduce)': {
        default: 'scale(1)',
        ':where([data-stack-base])': `scale(${STACK_SCALE}) translateY(${STACK_LIFT})`,
        ':where([data-starting-style], [data-ending-style])': 'scale(1)',
      },
    },
    transitionDuration: {
      default: `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-base']}`,
      ':where([data-ending-style])': durationVars['--cl-duration-fast'],
    },
    transitionProperty: {
      default: 'opacity, transform',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
    transitionTimingFunction: {
      default: `${easingVars['--cl-ease-enter']}, ${easingVars['--cl-ease-enter']}`,
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
  },

  /**
   * Fade only, no scale — see the note above this map for why a surface this size should not
   * scale. The fade is not optional the way an inert cell would be: the headless transition
   * watches the POPUP to decide when to unmount, so with nothing running here the whole subtree,
   * scrim included, is pulled on close before `backdropMotion.profile` can fade.
   *
   * No reduced-motion branch, matching `card` — under `reduce` the two shed their transform and
   * are left with exactly this, so there is nothing here to drop.
   */
  profile: profilePopupMotion,
  fullscreen: profilePopupMotion,
});
