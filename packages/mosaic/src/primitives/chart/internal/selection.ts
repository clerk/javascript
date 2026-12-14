import type {
  ChartActive,
  ChartCategory,
  ChartMessages,
  ChartPoint,
  ChartSelection,
  ChartTooltipAnchor,
} from '../types';

export const DEFAULT_CHART_MESSAGES = {
  navigate: 'Use Left and Right to choose a period, or Home and End to jump to the first or last.',
  activate: 'Press Enter or Space to open the selected period.',
  dismiss: 'Press Escape to dismiss.',
  noValues: 'No values for this period',
} as const satisfies ChartMessages;

export type VerticalMove = 'up' | 'down';

/** The category the user points at or lands on. `selection` is null when it has nothing to select. */
export type CategoryHit<TSelection> = Readonly<{ category: string; selection: TSelection | null }>;

/**
 * A chart type's selection rules. A chart-type hook builds one per layout, closing over its
 * categories and data, and the selection engine asks it everything that is not shared.
 */
export type SelectionModel<
  TSelection extends ChartSelection,
  TActive extends ChartActive,
  TCategory extends ChartCategory = ChartCategory,
> = Readonly<{
  /**
   * The category under a pointer and what it selects there, or null when the pointer is off every
   * category. `current` lets a model hold its pick near a boundary.
   */
  hitTest: (point: ChartPoint, current: TSelection | null) => CategoryHit<TSelection> | null;
  /**
   * Where the keyboard lands on `category`. Up and Down pass `move`; otherwise the model keeps what it
   * can of `current`. Null when the category has nothing to select.
   */
  land: (category: TCategory, move: VerticalMove | undefined, current: TSelection | null) => TSelection | null;
  /** The selection read against the current data, or null when the data no longer has it. */
  resolve: (selection: TSelection, category: TCategory) => TActive | null;
  /** Follows the category name in an announcement: the selected values, such as `Sign-ups 20`. */
  describe: (active: TActive) => string;
  /** The sentence about Up and Down in the keyboard instructions. */
  verticalInstructions: string;
  /** The span a tooltip for the selection sits beside: the selected marks as drawn. */
  anchor: (selection: TSelection, category: TCategory) => ChartTooltipAnchor;
  /** State the interaction surface carries for styling, such as `data-active-section`. */
  surfaceAttributes: (selection: TSelection | null) => Readonly<Record<`data-${string}`, string | undefined>>;
}>;

export type Selected<TSelection> = Readonly<{
  status: 'selected';
  /** `external` is a selection set through `selection` or `select`. */
  source: 'pointer' | 'keyboard' | 'external';
  category: string;
  /** Null when the category has nothing to select. */
  selection: TSelection | null;
}>;

/**
 * `dismissed` is the state after Escape: the period is remembered, so Enter reselects it instead of
 * activating it.
 */
export type SelectionState<TSelection> =
  | Readonly<{ status: 'none' }>
  | Readonly<{ status: 'dismissed' }>
  | Selected<TSelection>;

export type SelectionAction<TSelection> =
  | Readonly<{ type: 'pointer'; hit: CategoryHit<TSelection> | null }>
  | Readonly<{ type: 'keyboard'; hit: CategoryHit<TSelection> | null }>
  | Readonly<{ type: 'select'; selection: TSelection }>
  | Readonly<{ type: 'clear' }>
  | Readonly<{ type: 'dismiss' }>;

export const NO_SELECTION = { status: 'none' } as const satisfies SelectionState<never>;

export function selectionReducer<TSelection extends ChartSelection>(
  state: SelectionState<TSelection>,
  action: SelectionAction<TSelection>,
): SelectionState<TSelection> {
  switch (action.type) {
    case 'pointer':
      if (!action.hit) {
        return NO_SELECTION;
      }
      if (
        state.status === 'selected' &&
        state.source === 'pointer' &&
        state.category === action.hit.category &&
        sameSelection(state.selection, action.hit.selection)
      ) {
        return state;
      }
      return { status: 'selected', source: 'pointer', ...action.hit };
    case 'select':
      return {
        status: 'selected',
        source: 'external',
        category: action.selection.category,
        selection: action.selection,
      };
    case 'clear':
      return state.status === 'dismissed' ? state : NO_SELECTION;
    case 'dismiss':
      return { status: 'dismissed' };
    case 'keyboard':
      return action.hit ? { status: 'selected', source: 'keyboard', ...action.hit } : NO_SELECTION;
  }
}

export function selectedState<TSelection>(state: SelectionState<TSelection>): Selected<TSelection> | null {
  return state.status === 'selected' ? state : null;
}

/** The public value of a selection state: the selection, or null. */
export function toPublicSelection<TSelection>(state: SelectionState<TSelection>): TSelection | null {
  return state.status === 'selected' ? state.selection : null;
}

/** Selections are flat records of primitives, so two with the same fields name the same thing. */
export function sameSelection(a: ChartSelection | null, b: ChartSelection | null) {
  if (!a || !b) {
    return a === b;
  }
  const aEntries = Object.entries(a);
  const bValues = new Map(Object.entries(b));
  return aEntries.length === bValues.size && aEntries.every(([key, value]) => bValues.get(key) === value);
}

/**
 * Applies a controlled value to the stored state. The stored state is kept while its public value
 * matches, so a dismissed period and a pointer or keyboard on an empty period survive a controlled
 * `null`; otherwise the controlled value wins.
 */
export function reconcileSelection<TSelection extends ChartSelection>(
  state: SelectionState<TSelection>,
  value: TSelection | null,
): SelectionState<TSelection> {
  if (sameSelection(toPublicSelection(state), value)) {
    return state;
  }
  return value ? { status: 'selected', source: 'external', category: value.category, selection: value } : NO_SELECTION;
}

/** Index of the category whose center is nearest `x`, the later one on a tie. -1 when there is none. */
export function nearestCategory(categories: readonly Pick<ChartCategory, 'center'>[], x: number) {
  let low = 0;
  let high = categories.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const left = categories[middle]?.center ?? 0;
    const right = categories[middle + 1]?.center ?? 0;
    if (x - left >= right - x) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return high;
}

export type KeyIntent =
  | Readonly<{ type: 'dismiss' }>
  | Readonly<{ type: 'select'; index: number; move: VerticalMove | undefined; activate: boolean }>;

export function getKeyIntent(key: string, index: number, lastIndex: number, canActivate: boolean): KeyIntent | null {
  switch (key) {
    case 'Escape':
      return { type: 'dismiss' };
    case 'ArrowUp':
      return { type: 'select', index, move: 'up', activate: false };
    case 'ArrowDown':
      return { type: 'select', index, move: 'down', activate: false };
    case 'ArrowLeft':
      return { type: 'select', index: index - 1, move: undefined, activate: false };
    case 'ArrowRight':
      return { type: 'select', index: index + 1, move: undefined, activate: false };
    case 'Home':
      return { type: 'select', index: 0, move: undefined, activate: false };
    case 'End':
      return { type: 'select', index: lastIndex, move: undefined, activate: false };
    case 'Enter':
    case ' ':
      return canActivate ? { type: 'select', index, move: undefined, activate: true } : null;
    default:
      return null;
  }
}

export function getKeyboardAnnouncement<
  TSelection extends ChartSelection,
  TActive extends ChartActive,
  TCategory extends ChartCategory,
>(
  selected: Selected<TSelection> | null,
  active: TActive | null,
  category: TCategory | undefined,
  model: Pick<SelectionModel<TSelection, TActive, TCategory>, 'describe' | 'land'>,
  formatCategory: (category: string) => string | null,
  messages: ChartMessages,
) {
  if (selected?.source !== 'keyboard') {
    return '';
  }
  const label = formatCategory(selected.category) ?? selected.category;
  if (active) {
    return [label, model.describe(active)].filter(Boolean).join(', ');
  }
  const hasValues = !!category && model.land(category, undefined, null) !== null;
  return hasValues ? '' : `${label}, ${messages.noValues}`;
}

export function getKeyboardInstructions(messages: ChartMessages, verticalInstructions: string, canActivate: boolean) {
  return [messages.navigate, verticalInstructions, canActivate ? messages.activate : '', messages.dismiss]
    .filter(Boolean)
    .join(' ');
}
