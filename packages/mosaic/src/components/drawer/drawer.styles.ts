import * as stylex from '@stylexjs/stylex';

import { colorVars, durationVars, easingVars, radiusVars, shadowVars, space } from '../../tokens.stylex';

// The dialog's scrim, and the nested value a dialog paints over a `profile` or a `card` — see
// `dialog.styles.ts` for the composite arithmetic. A sheet opening from inside a profile dialog is
// the same relationship as a prompt opening there, and takes the same scrim.
// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing sheet scrim and exit curve; changing them requires separate visual motion review.
const BASE_SCRIM = 'color-mix(in oklab, oklch(0 0 0) 40%, transparent)';
// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing sheet scrim and exit curve; changing them requires separate visual motion review.
const NESTED_SCRIM = 'color-mix(in oklab, oklch(0 0 0) 46.67%, transparent)';
// Safari 26 samples the bar color once, at mount, and skips layers under ~0.15 opacity.
const SCRIM_ENTER_OPACITY = 0.2;

/** The live drag delta and the resting snap offset the headless layer writes; the sheet rides both. */
const SWIPE = 'var(--cl-drawer-swipe-movement-y, 0px)';
const SNAP = 'var(--cl-drawer-snap-point-offset, 0px)';
/** 0..1 dismiss progress of a drag; the scrim thins with it. */
const PROGRESS = 'var(--cl-drawer-swipe-progress, 0)';
/** 0.1..1 from release velocity; a flick leaves faster than a slow drag. */
const STRENGTH = 'var(--cl-drawer-swipe-strength, 1)';
/**
 * How far the sheet extends below the screen. A drag past the open position rubber-bands the sheet
 * upward, and without this the scrim would show beneath its bottom edge. The extra is padding,
 * pulled back off-screen by the matching negative margin, so the content still ends its usual
 * distance above the visible edge.
 */
const BLEED = space['24'];
// Safari 26 colors the address bar from whatever sits on the bottom edge at mount.
const SHEET_ENTER_PEEK = space['2'];

export const styles = stylex.create({
  backdrop: {
    inset: 0,
    backgroundColor: BASE_SCRIM,
    opacity: {
      default: 1,
      ':where([data-ending-style])': 0,
      ':where([data-starting-style])': SCRIM_ENTER_OPACITY,
      ':where([data-swiping])': `calc(1 - ${PROGRESS})`,
    },
    position: 'fixed',
    // The scrim answers the tap: it lands first, and the sheet arrives into a dimmed page. While a
    // drag is in progress it follows the finger instead, with no easing in the way.
    transitionDuration: {
      default: durationVars['--cl-duration-fast'],
      ':where([data-swiping])': '0s',
    },
    transitionProperty: 'opacity',
    transitionTimingFunction: 'linear',
  },

  backdropNested: {
    backgroundColor: NESTED_SCRIM,
  },

  /**
   * The fixed box the sheet is aligned in: bottom edge, full width. The headless viewport is the
   * `FloatingOverlay` that owns the scroll lock; this only lays the popup out inside it.
   */
  viewport: {
    inset: 0,
    // The sheet bleeds below the box and enters from below it; neither may make the box scroll.
    overflow: 'clip',
    alignItems: 'end',
    display: 'grid',
    justifyItems: 'stretch',
    position: 'fixed',
  },

  /** With `repositionInputs`, the box starts where iOS has panned the visible band to. */
  viewportKeyboard: {
    paddingBlockStart: 'var(--_cl-keyboard-offset, 0px)',
  },

  /**
   * The sheet. The prompt's surface — same background, shadow ring and padding — flush with the
   * sides and the bottom, rounded at the top only, and never wider than the screen.
   *
   * It moves on `translate`, composed from what the headless layer writes: the resting snap offset
   * plus the live drag delta. Closed, it sits a full height below the box — completely out of view
   * — and slides up on open. During a drag the transition is off so it follows the finger 1:1; on
   * release the exit is scaled by the flick's strength, so a decisive swipe leaves faster than a
   * slow drag past the threshold.
   */
  popup: {
    borderColor: { default: null, '@media (forced-colors: active)': 'CanvasText' },
    borderStyle: { default: null, '@media (forced-colors: active)': 'solid' },
    borderWidth: { default: null, '@media (forced-colors: active)': '1px' },
    outline: 'none',
    overscrollBehavior: 'contain',
    backgroundColor: colorVars['--cl-color-surface'],
    borderStartEndRadius: radiusVars['--cl-radius-2xl'],
    borderStartStartRadius: radiusVars['--cl-radius-2xl'],
    // No drop shadow — the sheet sits on the screen edge, so there is nothing for it to float over.
    // The hairline ring stays: a faint dark edge in light, and the light edge that separates a dark
    // sheet from a dark page.
    boxShadow: shadowVars['--cl-shadow-sm'],
    color: colorVars['--cl-color-foreground'],
    display: 'flex',
    flexDirection: 'column',
    marginBlockEnd: `calc(-1 * ${BLEED})`,
    // Tall content scrolls inside the sheet; the drag engine yields to inner scroll away from the
    // top, so the two do not fight over the same gesture.
    maxBlockSize: `calc(100% - ${space['12']} + ${BLEED})`,
    // At least two thirds of the screen; the bleed sits below it and is not part of what shows.
    minBlockSize: `calc(66% + ${BLEED})`,
    overflowWrap: 'anywhere',
    // The bottom keeps clear of the home indicator, and carries the bleed. Inline padding belongs to
    // `content`, so the grip can span the sheet's own width.
    paddingBlockEnd: `calc(env(safe-area-inset-bottom, 0px) + ${BLEED})`,
    transitionDuration: {
      default: durationVars['--cl-duration-slow'],
      ':where([data-ending-style])': `max(${durationVars['--cl-duration-base']}, calc(${durationVars['--cl-duration-slow']} * ${STRENGTH}))`,
      ':where([data-swiping])': '0s',
    },
    transitionProperty: {
      default: 'translate',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    // A surface this size should land rather than settle on the way in; on the way out the plain
    // `ease-out` the prompt's sheet uses, for the same reason — over a full height, the exit
    // curve's slow start reads as lag.
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      // eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing sheet scrim and exit curve; changing them requires separate visual motion review.
      ':where([data-ending-style])': 'ease-out',
    },
    // Never above the bleed: whatever the drag engine hands over, the scrim cannot show beneath.
    translate: {
      default: `0 max(calc(${SNAP} + ${SWIPE}), calc(-1 * ${BLEED}))`,
      ':where([data-ending-style])': '0 100%',
      ':where([data-starting-style])': `0 calc(100% - ${BLEED} - ${SHEET_ENTER_PEEK})`,
      '@media (prefers-reduced-motion: reduce)': {
        default: `0 max(calc(${SNAP} + ${SWIPE}), calc(-1 * ${BLEED}))`,
        ':where([data-ending-style])': '0 100%',
        ':where([data-starting-style])': `0 max(calc(${SNAP} + ${SWIPE}), calc(-1 * ${BLEED}))`,
      },
    },
    // A mouse drag that crosses text would otherwise select it, and the engine will not start a
    // drag while a selection stands inside the sheet — every pull after that would feel dead until
    // a click cleared it. `data-swiping` lands on pointerdown, before the first move.
    userSelect: {
      default: null,
      ':where([data-swiping])': 'none',
    },
    overflowY: 'auto',
  },

  /** With `repositionInputs`, the sheet pads by the keyboard so its content reaches down to it. */
  popupKeyboard: {
    paddingBlockEnd: `calc(max(env(safe-area-inset-bottom, 0px), var(--_cl-keyboard-inset, 0px)) + ${BLEED})`,
  },

  /** The drag affordance: a short pill, centered, with a hit area taller than it looks. */
  handle: {
    // The grip deepens the instant the handle is pressed, and stays so for as long as it is held —
    // the pointer is captured on it, so `:active` survives the drag. A press elsewhere in the sheet
    // is not a press on the handle, and leaves it alone.
    '--_cl-grip-color': {
      default: colorVars['--cl-color-border-subtle'],
      ':active': `color-mix(in oklab, ${colorVars['--cl-color-border-subtle']}, ${colorVars['--cl-color-foreground-secondary']} 35%)`,
    },
    '--_cl-grip-duration': {
      default: durationVars['--cl-duration-base'],
      ':active': durationVars['--cl-duration-instant'],
    },
    placeItems: 'center',
    display: 'grid',
    flexShrink: 0,
    paddingBlockEnd: space['2.5'],
    paddingBlockStart: space['3'],
    userSelect: 'none',
  },
  grip: {
    borderRadius: radiusVars['--cl-radius-full'],
    backgroundColor: 'var(--_cl-grip-color)',
    blockSize: space['1.5'],
    inlineSize: space['11.5'],
    transitionDuration: 'var(--_cl-grip-duration)',
    transitionProperty: 'background-color',
    transitionTimingFunction: 'linear',
  },

  /** The sheet's content, under the grip. */
  content: {
    padding: space['4'],
    gap: space['3'],
    display: 'flex',
    flexDirection: 'column',
  },
});
