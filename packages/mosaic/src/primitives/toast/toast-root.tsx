'use client';

import { inertProps } from '@clerk/shared/inert';
import React, {
  type AnimationEvent,
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useTransition } from '../hooks/use-transition';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { autoUpdate, getDimensions } from '../utils/dom';
import { ToastRootContext, type ToastRootContextValue, ToastContext } from './toast-context';
import { isAnchored, type ToastObject } from './toast-manager';
import { useRequiredContext } from '../../utils/context';

export interface ToastRootProps extends ComponentProps<'div'> {
  toast: ToastObject;
}

const visuallyHidden: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: 0,
};

function ToastAnnouncer(props: { toast: ToastObject }) {
  const { toast } = props;
  const limited = toast.limited === true;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (limited) {
      return;
    }
    const id = setTimeout(() => setReady(true), 50);
    return () => clearTimeout(id);
  }, [limited]);

  const assertive = toast.priority === 'high';

  return (
    <div
      role={assertive ? 'alert' : 'status'}
      aria-live={assertive ? 'assertive' : 'polite'}
      aria-atomic='true'
      style={visuallyHidden}
    >
      {ready ? (
        <>
          {toast.title}
          {toast.title != null && toast.description != null ? ' ' : null}
          {toast.description}
        </>
      ) : null}
    </div>
  );
}

export const ToastRoot = React.forwardRef<HTMLDivElement, ToastRootProps>(function ToastRoot(props, ref) {
  const { render, toast, children, ...otherProps } = props;
  const {
    toasts,
    close,
    remove,
    timeout: defaultTimeout,
    paused,
    expanded,
    frontmost,
    setHeight,
    registerRoot,
  } = useRequiredContext(ToastContext, 'Toast.Provider');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const rootId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  const [descriptionId, setDescriptionId] = useState<string | undefined>(undefined);

  const open = toast.transitionStatus !== 'ending';
  const { mounted, transitionProps } = useTransition({ open, ref: rootRef, animateOnMount: true });

  useEffect(() => {
    if (!mounted) {
      remove(toast.id);
    }
  }, [mounted, remove, toast.id]);

  const timeout = toast.timeout ?? defaultTimeout;
  const timerStopped = paused || !open || timeout <= 0;
  const remainingRef = useRef(timeout);
  const repeatCount = toast.repeatCount ?? 0;
  const [repeated, setRepeated] = useState(false);

  useEffect(() => {
    remainingRef.current = timeout;
  }, [timeout, repeatCount]);

  useEffect(() => {
    if (repeatCount === 0) {
      return;
    }
    // eslint-disable-next-line react/set-state-in-effect -- Reset the repeat indicator when the toast changes.
    setRepeated(false);
    const frame = requestAnimationFrame(() => setRepeated(true));
    return () => cancelAnimationFrame(frame);
  }, [repeatCount]);

  useEffect(() => {
    if (timerStopped) {
      return;
    }
    const start = Date.now();
    const timeoutId = setTimeout(() => close(toast.id), remainingRef.current);
    return () => {
      clearTimeout(timeoutId);
      remainingRef.current -= Date.now() - start;
    };
  }, [timerStopped, timeout, repeatCount, close, toast.id]);

  useLayoutEffect(() => {
    const element = rootRef.current;
    if (!element) {
      return;
    }
    const unregister = registerRoot(toast.id, element);
    const cleanup = autoUpdate(element, () => {
      const previousHeight = element.style.height;
      element.style.height = 'auto';
      const { height } = getDimensions(element);
      element.style.height = previousHeight;
      setHeight(toast.id, height);
    });
    return () => {
      cleanup();
      unregister();
    };
  }, [toast.id, registerRoot, setHeight]);

  const peers = toasts.filter(t => isAnchored(t) === isAnchored(toast));
  const index = peers.indexOf(toast);
  const offsetY = peers.slice(0, Math.max(index, 0)).reduce((sum, t) => sum + (t.limited ? 0 : (t.height ?? 0)), 0);

  const frontmostIndex = frontmost === undefined ? -1 : peers.indexOf(frontmost);
  const behind = frontmostIndex !== -1 && index > frontmostIndex;

  const contextValue = useMemo<ToastRootContextValue>(
    () => ({ toast, behind, rootId, titleId, descriptionId, setTitleId, setDescriptionId }),
    [toast, behind, rootId, titleId, descriptionId],
  );

  const style: CSSProperties & Record<`--${string}`, string | number> = {
    ...transitionProps.style,
    '--toast-index': index,
    '--toast-offset-y': `${offsetY}px`,
    '--toast-height': `${toast.height ?? 0}px`,
    '--toast-frontmost-height': `${frontmost?.height ?? 0}px`,
  };

  const transitionAttrs: Record<`data-${string}`, string> = {};
  if (transitionProps['data-starting-style'] !== undefined) {
    transitionAttrs['data-starting-style'] = '';
  }
  if (transitionProps['data-ending-style'] !== undefined) {
    transitionAttrs['data-ending-style'] = '';
  }

  const defaultProps = {
    role: 'dialog',
    'aria-modal': false,
    'aria-labelledby': titleId,
    'aria-describedby': descriptionId,
    tabIndex: 0,
    ...inertProps(toast.limited === true),
    ...transitionAttrs,
    onAnimationEnd: (event: AnimationEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        setRepeated(false);
      }
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        close(toast.id);
      }
    },
    style,
    children: (
      <>
        <ToastAnnouncer toast={toast} />
        {children}
      </>
    ),
  } satisfies DefaultProps<'div'>;

  return (
    <ToastRootContext.Provider value={contextValue}>
      {useRender({
        defaultTagName: 'div',
        render,
        enabled: mounted,
        ref: [rootRef, ref],
        state: { type: toast.type, expanded, limited: toast.limited === true, repeated },
        stateAttributesMapping: {
          type: v => (v ? { 'data-type': v } : null),
          expanded: v => (v ? { 'data-expanded': '' } : null),
          limited: v => (v ? { 'data-limited': '' } : null),
          repeated: v => (v ? { 'data-repeated': '' } : null),
        },
        props: mergeProps<'div'>(defaultProps, otherProps),
      })}
    </ToastRootContext.Provider>
  );
});
