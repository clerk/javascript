'use client';

import {
  autoUpdate,
  FloatingFocusManager,
  getOverflowAncestors,
  hide,
  limitShift,
  offset,
  shift,
  useFloating,
  useMergeRefs,
} from '@floating-ui/react';
import { activeElement, contains, getDocument, getTarget, useLatestRef } from '@floating-ui/react/utils';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { X } from '../../icons/glyphs/x';
import {
  CompositeItemsContext,
  useAnimationsFinished,
  useComposite,
  useCompositeItem,
  useCompositeItems,
  useTransitionStatus,
} from '../../primitives/hooks';
import { Portal } from '../../primitives/portal';
import { isElement, mergeProps, useRender } from '../../primitives/utils';
import { getComputedStyle } from '../../primitives/utils/dom';
import type { MosaicComponentProps, XStyle } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { tabularNumbersStyle } from '../../styles/typography.styles';
import { useHeldMessage } from '../../utils/feedback';
import type { SubmitButtonProps } from '../button';
import { SubmitButton } from '../button';
import { Icon } from '../icon';
import { VisuallyHidden } from '../visually-hidden';
import { styles } from './action-bar.styles';

const EDGE_GAP = 16;

const ActionBarContext = React.createContext<{ countId: string } | null>(null);

function scrollingAncestors(element: Element): Element[] {
  return getOverflowAncestors(element).filter(
    (node): node is Element =>
      node instanceof Element &&
      node.scrollHeight > node.clientHeight &&
      /auto|scroll|overlay/.test(getComputedStyle(node).overflowY),
  );
}

export interface ActionBarRootProps extends MosaicComponentProps<'div'> {
  /** Whether the bar is shown. */
  open: boolean;
  /** The table the bar rests on. */
  anchor: React.RefObject<HTMLElement | null>;
  /** Where the bar is portalled. Inside a modal dialog, pass its popup. */
  portalRoot?: HTMLElement | null;
  /** Where focus goes when the bar closes while holding it: an element ref, or a function returning one. */
  finalFocus?: React.RefObject<HTMLElement | null> | (() => HTMLElement | null);
  /** Announced when the selection changes while the bar is open, e.g. `3 selected`. */
  announcement?: string;
  /** Announced when the bar opens, e.g. `1 selected, bulk actions follow the table`. Defaults to `announcement`. */
  openAnnouncement?: string;
  positionerXstyle?: XStyle;
}

const Root = React.forwardRef<HTMLDivElement, ActionBarRootProps>(function ActionBarRoot(
  {
    open,
    anchor,
    portalRoot,
    finalFocus,
    announcement,
    openAnnouncement,
    render,
    xstyle,
    positionerXstyle,
    children,
    ...rest
  },
  ref,
) {
  const barRef = React.useRef<HTMLDivElement | null>(null);
  const [bar, setBar] = React.useState<HTMLDivElement | null>(null);
  const items = useCompositeItems();
  const composite = useComposite(bar, {
    getItems: items.getItems,
    orientation: 'horizontal',
    homeEnd: false,
    getNextItem: (event, target, defaultNext) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      const reachable = items.getItems().filter(item => item === target || !item.matches(':disabled'));
      const index = reachable.indexOf(target);
      if (step === 0 || index === -1) {
        return defaultNext();
      }
      return reachable.at((index + step) % reachable.length) ?? null;
    },
  });
  const countId = React.useId();
  const context = React.useMemo(() => ({ countId }), [countId]);
  const heldChildren = useHeldMessage(children, open);

  const wasOpenRef = React.useRef(false);
  const [status, setStatus] = React.useState('');
  React.useLayoutEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- The live region must commit empty before its text arrives, or a bar mounted open is never announced.
      setStatus('');
    } else if (!wasOpen) {
      setStatus(openAnnouncement ?? announcement ?? '');
    } else {
      setStatus(announcement ?? '');
    }
  }, [open, announcement, openAnnouncement]);

  const {
    refs,
    floatingStyles,
    middlewareData,
    context: floatingContext,
  } = useFloating({
    open,
    placement: 'bottom',
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(({ rects }) => -rects.floating.height / 4),
      {
        name: 'shiftIntoScrollport',
        fn: state =>
          shift({
            mainAxis: false,
            crossAxis: true,
            boundary: isElement(state.elements.reference)
              ? scrollingAncestors(state.elements.reference)
              : 'clippingAncestors',
            padding: EDGE_GAP,
            limiter: limitShift({ mainAxis: false, crossAxis: true }),
          }).fn(state),
      },
      hide(),
    ],
  });

  React.useLayoutEffect(() => {
    refs.setReference(anchor.current);
  });

  const { mounted, transitionStatus, setMounted } = useTransitionStatus({ open });
  const runOnAnimationsFinished = useAnimationsFinished(barRef, open);

  const focusWithinRef = React.useRef(false);
  const finalFocusRef = useLatestRef(finalFocus);

  React.useEffect(() => {
    if (transitionStatus !== 'ending') {
      return;
    }
    const moveFocus = () => {
      const target = finalFocusRef.current;
      (typeof target === 'function' ? target() : target?.current)?.focus();
    };
    const bar = barRef.current;
    if (bar && contains(bar, activeElement(getDocument(bar)))) {
      moveFocus();
    }
    return runOnAnimationsFinished(() => {
      if (focusWithinRef.current) {
        moveFocus();
      }
      setMounted(false);
    });
  }, [transitionStatus, runOnAnimationsFinished, finalFocusRef, setMounted]);

  const guardPortalledKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const bar = barRef.current;
    const target = getTarget(event.nativeEvent);
    if (!bar || !isElement(target) || !contains(bar, target)) {
      event.stopPropagation();
    }
  };

  const floatingRef = useMergeRefs([refs.setFloating, ref]);

  return (
    <ActionBarContext.Provider value={context}>
      <VisuallyHidden
        role='status'
        aria-live='polite'
        aria-atomic
      >
        {status}
      </VisuallyHidden>
      {mounted ? (
        <Portal root={portalRoot}>
          <FloatingFocusManager
            context={floatingContext}
            modal={false}
            initialFocus={-1}
            returnFocus={false}
            closeOnFocusOut={false}
          >
            <div
              ref={floatingRef}
              style={{
                ...floatingStyles,
                visibility: middlewareData.hide?.referenceHidden ? 'hidden' : undefined,
              }}
              {...mergeStyleProps(
                themeProps('action-bar-positioner'),
                stylex.props(reset.base, styles.positioner, positionerXstyle),
              )}
            >
              <Bar
                render={render}
                barRefs={[barRef, setBar]}
                onCompositeKeyDown={composite.handleKeyDown}
                transitionStatus={transitionStatus}
                open={open}
                onFocusWithinChange={within => {
                  focusWithinRef.current = within;
                }}
                {...mergeStyleProps(
                  themeProps('action-bar', { open }),
                  stylex.props(reset.base, styles.bar, xstyle),
                  rest,
                )}
                aria-describedby={countId}
              >
                <div
                  role='presentation'
                  onKeyDown={guardPortalledKeys}
                  {...stylex.props(styles.items)}
                >
                  <CompositeItemsContext.Provider value={items}>{heldChildren}</CompositeItemsContext.Provider>
                </div>
              </Bar>
            </div>
          </FloatingFocusManager>
        </Portal>
      ) : null}
    </ActionBarContext.Provider>
  );
});

interface BarProps extends MosaicComponentProps<'div'> {
  barRefs: React.Ref<HTMLDivElement>[];
  onCompositeKeyDown: React.KeyboardEventHandler<HTMLDivElement>;
  open: boolean;
  transitionStatus: ReturnType<typeof useTransitionStatus>['transitionStatus'];
  onFocusWithinChange: (within: boolean) => void;
}

function Bar({ render, barRefs, onCompositeKeyDown, open, transitionStatus, onFocusWithinChange, ...props }: BarProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref: barRefs,
    props: {
      ...mergeProps<'div'>(props, {
        onKeyDown: onCompositeKeyDown,
        onFocus: () => onFocusWithinChange(true),
        onBlur: () => onFocusWithinChange(false),
      }),
      ...(transitionStatus === 'starting' ? { 'data-starting-style': '', style: { transition: 'none' } } : null),
      ...(transitionStatus === 'ending' ? { 'data-ending-style': '' } : null),
      'data-open': open,
      role: 'toolbar',
      'aria-orientation': 'horizontal',
    },
  });
}

export type ActionBarActionProps = SubmitButtonProps;

const Action = React.forwardRef<HTMLButtonElement, ActionBarActionProps>(function ActionBarAction(
  { color, xstyle, ...rest },
  ref,
) {
  const compositeItem = useCompositeItem();
  const mergedRef = useMergeRefs([compositeItem, ref]);
  return (
    <SubmitButton
      type='button'
      variant='ghost'
      size='md'
      {...rest}
      color={color}
      ref={mergedRef}
      xstyle={[styles.action, color === 'negative' && styles.destructive, xstyle]}
    />
  );
});

export type ActionBarCountProps = Omit<MosaicComponentProps<'div'>, 'id'>;

const Count = React.forwardRef<HTMLDivElement, ActionBarCountProps>(function ActionBarCount(
  { render, xstyle, ...rest },
  ref,
) {
  const countId = React.useContext(ActionBarContext)?.countId;
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('action-bar-count'),
        stylex.props(reset.base, styles.count, tabularNumbersStyle.enabled, xstyle),
        rest,
      ),
      id: countId,
    },
  });
});

export type ActionBarSeparatorProps = MosaicComponentProps<'div'>;

const Separator = React.forwardRef<HTMLDivElement, ActionBarSeparatorProps>(function ActionBarSeparator(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(themeProps('action-bar-separator'), stylex.props(reset.base, styles.separator, xstyle), rest),
      role: 'separator',
      'aria-orientation': 'vertical',
    },
  });
});

export type ActionBarDismissProps = Omit<ActionBarActionProps, 'children'>;

const Dismiss = React.forwardRef<HTMLButtonElement, ActionBarDismissProps>(function ActionBarDismiss(
  { 'aria-label': ariaLabel, ...rest },
  ref,
) {
  return (
    <Action
      ref={ref}
      shape='square'
      color='neutral'
      // eslint-disable-next-line mosaic/no-unlocalized-jsx -- Standalone English fallback; features supply localized copy through props.
      aria-label={ariaLabel ?? 'Clear selection'}
      {...mergeStyleProps(themeProps('action-bar-dismiss'), rest)}
    >
      <Icon glyph={X} />
    </Action>
  );
});

export {
  Root as ActionBarRoot,
  Action as ActionBarAction,
  Count as ActionBarCount,
  Separator as ActionBarSeparator,
  Dismiss as ActionBarDismiss,
};
