import * as stylex from '@stylexjs/stylex';
import React from 'react';

import type { IconComponent } from '../../icons/glyph';
import { Checkmark } from '../../icons/glyphs/checkmark';
import { CheckmarkCircle } from '../../icons/glyphs/checkmark-circle';
import { ExclamationCircle } from '../../icons/glyphs/exclamation-circle';
import { useMessages } from '../../localization';
import type { ToastObject } from '../../primitives/toast';
import { Toast as Primitive } from '../../primitives/toast';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { iconAlign } from '../../styles/icon-align.styles';
import { reset } from '../../styles/reset.styles';
import { tooltipSurface } from '../../styles/tooltip-surface.styles';
import { Icon } from '../icon';
import { Spinner } from '../spinner';
import { iconColors, styles } from './toast.styles';

export type ToastType = 'success' | 'error' | 'loading';

const TOAST_TYPES: readonly ToastType[] = ['success', 'error', 'loading'];

function toToastType(type: string | undefined): ToastType | undefined {
  return TOAST_TYPES.find(t => t === type);
}

type Indicator = {
  icons: Record<Exclude<ToastType, 'loading'>, IconComponent>;
  iconSize: 'sm' | 'md';
  spinnerSize: 'sm' | 'md';
};

const DEFAULT_INDICATOR: Indicator = {
  icons: { success: CheckmarkCircle, error: ExclamationCircle },
  iconSize: 'md',
  spinnerSize: 'md',
};

const ANCHORED_INDICATOR: Indicator = {
  icons: { success: Checkmark, error: ExclamationCircle },
  iconSize: 'sm',
  spinnerSize: 'sm',
};

function ToastIndicator(props: { type: ToastType; indicator: Indicator }) {
  const { type, indicator } = props;
  return type === 'loading' ? (
    <Spinner size={indicator.spinnerSize} />
  ) : (
    <Icon
      glyph={indicator.icons[type]}
      size={indicator.iconSize}
    />
  );
}

function StackedToast(props: { toast: ToastObject; zIndex: number }) {
  const { toast, zIndex } = props;
  const type = toToastType(toast.type);

  return (
    <Primitive.Root
      toast={toast}
      {...mergeStyleProps(
        themeProps('toast-root'),
        stylex.props(reset.base, styles.root, styles.stackOrder(zIndex), focusOutline.visible),
      )}
    >
      <Primitive.Content {...mergeStyleProps(themeProps('toast-item'), stylex.props(reset.base, styles.item))}>
        {type ? (
          <span
            aria-hidden='true'
            {...mergeStyleProps(
              themeProps('toast-icon', { type }),
              stylex.props(styles.icon, iconAlign.text, iconColors[type]),
            )}
          >
            <ToastIndicator
              type={type}
              indicator={DEFAULT_INDICATOR}
            />
          </span>
        ) : null}
        <div {...mergeStyleProps(themeProps('toast-content'), stylex.props(reset.base, styles.content))}>
          <Primitive.Title {...mergeStyleProps(themeProps('toast-label'), stylex.props(reset.base, styles.label))} />
          <Primitive.Description
            {...mergeStyleProps(themeProps('toast-description'), stylex.props(reset.base, styles.description))}
          />
        </div>
      </Primitive.Content>
    </Primitive.Root>
  );
}

function AnchoredToast(props: { toast: ToastObject }) {
  const { toast } = props;
  const type = toToastType(toast.type);

  return (
    <Primitive.Positioner
      toast={toast}
      sideOffset={4}
      {...mergeStyleProps(themeProps('toast-anchored-positioner'), stylex.props(reset.base, styles.anchoredPositioner))}
    >
      <Primitive.Root
        toast={toast}
        {...mergeStyleProps(
          themeProps('toast-anchored-root'),
          stylex.props(reset.base, tooltipSurface.base, styles.anchoredRoot, focusOutline.visible),
        )}
      >
        <Primitive.Title {...mergeStyleProps(themeProps('toast-label'), stylex.props(reset.base))} />
        <Primitive.Description {...mergeStyleProps(themeProps('toast-description'), stylex.props(reset.base))} />
        {type ? (
          <span
            aria-hidden='true'
            {...mergeStyleProps(themeProps('toast-icon', { type }), stylex.props(styles.anchoredIcon))}
          >
            <ToastIndicator
              type={type}
              indicator={ANCHORED_INDICATOR}
            />
          </span>
        ) : null}
      </Primitive.Root>
    </Primitive.Positioner>
  );
}

function ToastViewport() {
  const m = useMessages('toast');
  const { toasts } = Primitive.useToastManager();
  const stacked = toasts.filter(toast => !Primitive.isAnchored(toast));
  const anchored = toasts.filter(Primitive.isAnchored);

  return (
    <Primitive.Portal>
      <Primitive.Viewport
        aria-label={m.label}
        {...mergeStyleProps(themeProps('toast-viewport'), stylex.props(reset.base, styles.viewport))}
      >
        {stacked.map((toast, index) => (
          <StackedToast
            key={toast.id}
            toast={toast}
            zIndex={stacked.length - index}
          />
        ))}
      </Primitive.Viewport>
      {anchored.map(toast => (
        <AnchoredToast
          key={toast.id}
          toast={toast}
        />
      ))}
    </Primitive.Portal>
  );
}

export function ToastProvider(props: { children: React.ReactNode }): React.ReactElement {
  return (
    <Primitive.Provider>
      {props.children}
      <ToastViewport />
    </Primitive.Provider>
  );
}
