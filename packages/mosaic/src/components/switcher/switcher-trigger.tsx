'use client';

import * as stylex from '@stylexjs/stylex';
import type { ReactElement, ReactNode } from 'react';
import React from 'react';

import { ChevronDown } from '../../icons/glyphs/chevron-down';
import type { MosaicElementProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { Badge } from '../badge';
import { Icon } from '../icon';
import { Popover } from '../popover';
import { useInSwitcherRoot, useSlot } from './switcher.context';
import { styles } from './switcher-trigger.styles';

function triggerStyles(showLabel: boolean, shape: 'circle' | 'square', ringsAvatar: boolean) {
  return [
    ringsAvatar ? styles.triggerRinglessAvatar : focusOutline.visible,
    styles.trigger,
    showLabel ? styles.triggerLabelled : styles.triggerAvatarOnly,
    !showLabel && shape === 'circle' ? styles.triggerRound : null,
  ];
}

function SwitcherTriggerContent({
  avatar,
  showLabel,
  name,
  description,
  badge,
  badgeId,
}: {
  avatar: ReactNode;
  showLabel: boolean;
  name?: string;
  description?: string;
  badge?: string;
  badgeId?: string;
}): ReactElement {
  const slot = useSlot();
  const label = (
    <span
      {...mergeStyleProps(
        themeProps(slot('trigger-label')),
        stylex.props(styles.triggerLabel, truncationStyles.singleLine),
      )}
    >
      {name}
    </span>
  );
  return (
    <>
      {avatar}
      {showLabel ? (
        <>
          {description ? (
            <span {...mergeStyleProps(themeProps(slot('trigger-content')), stylex.props(styles.triggerContent))}>
              {label}
              <span
                {...mergeStyleProps(
                  themeProps(slot('trigger-description')),
                  stylex.props(styles.triggerDescription, truncationStyles.singleLine),
                )}
              >
                {description}
              </span>
            </span>
          ) : (
            label
          )}
          {typeof badge === 'string' ? (
            <Badge
              color='neutral'
              data-badge-id={badgeId}
            >
              {badge}
            </Badge>
          ) : null}
          <Icon
            glyph={ChevronDown}
            xstyle={styles.triggerCaret}
          />
        </>
      ) : null}
    </>
  );
}

export interface SwitcherTriggerProps extends Omit<MosaicElementProps<'button'>, 'children'> {
  /** The lead's mark, such as a `Switcher.BadgedAvatar`. */
  avatar: ReactNode;
  /** The lead's name. Leave it out for the avatar-only trigger. */
  name?: string;
  /** A second line under the name, such as the organization the account is on. Needs `name`. */
  description?: string;
  /** A plan or status label beside the name. */
  badge?: string;
  /** Set as `data-badge-id` on the badge. */
  badgeId?: string;
  /** Rounds the avatar-only trigger to match a circular avatar. */
  shape?: 'circle' | 'square';
  /**
   * Which mark the trigger carries, set as `data-variant`: `full` for a `Switcher.BadgedAvatar`,
   * `condensed` for a `Switcher.Avatar`.
   *
   * @default 'condensed'
   */
  variant?: SwitcherTriggerVariant;
  /**
   * The avatar draws the keyboard focus ring, as a `Switcher.BadgedAvatar` with `focusRing` does,
   * so the trigger leaves its own off.
   *
   * @default false
   */
  ringsAvatar?: boolean;
}

export type SwitcherTriggerVariant = 'full' | 'condensed';

/** Opens the popup. */
export const SwitcherTrigger = React.forwardRef<HTMLButtonElement, SwitcherTriggerProps>(function SwitcherTrigger(
  {
    avatar,
    name,
    description,
    badge,
    badgeId,
    shape = 'square',
    variant = 'condensed',
    ringsAvatar = false,
    xstyle,
    ...rest
  },
  ref,
) {
  const slot = useSlot();
  const inRoot = useInSwitcherRoot();
  const showLabel = name !== undefined;
  const content = (
    <SwitcherTriggerContent
      avatar={avatar}
      showLabel={showLabel}
      name={name}
      description={description}
      badge={badge}
      badgeId={badgeId}
    />
  );

  if (inRoot) {
    return (
      <Popover.Trigger
        ref={ref}
        {...themeProps(slot('trigger'), { variant })}
        xstyle={[...triggerStyles(showLabel, shape, ringsAvatar), xstyle]}
        {...rest}
      >
        {content}
      </Popover.Trigger>
    );
  }

  // Outside a `Switcher.Root` there is no popover to wire up, so render the same look, slots and
  // data attributes on a plain button rather than throw. This lets the trigger render on its own.
  return (
    <button
      ref={ref}
      type='button'
      {...mergeStyleProps(
        themeProps(slot('trigger'), { variant }),
        stylex.props(...triggerStyles(showLabel, shape, ringsAvatar), xstyle),
        rest,
      )}
    >
      {content}
    </button>
  );
});
