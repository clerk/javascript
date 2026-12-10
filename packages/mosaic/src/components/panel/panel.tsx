'use client';

import { useMergeRefs } from '@floating-ui/react';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { ArrowLeft } from '../../icons/glyphs/arrow-left';
import { fill, useMessages } from '../../localization';
import { Flow, type FlowDirection } from '../../primitives/flow';
import { useFlowAutoFocus, useFlowStepActive } from '../../primitives/flow/flow-step-context';
import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { rtl } from '../../styles/rtl.styles';
import { Button } from '../button';
import { Heading, HeadingLevelProvider, useHeadingLevel } from '../heading';
import { Icon } from '../icon';
import type { PanelHostValue } from './panel.context';
import { PanelHostContext } from './panel.context';
import { styles } from './panel.styles';

export interface PanelBack {
  /** The page it goes back to, shown on the button and in its name. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface PanelRootProps extends MosaicComponentProps<'div'> {
  /** Puts a back button above `Panel.Title`. */
  back?: PanelBack;
}
export type PanelTitleProps = MosaicComponentProps<'div'>;
export type PanelBodyProps = MosaicComponentProps<'div'>;
export type PanelFooterProps = MosaicComponentProps<'div'>;
export type PanelSectionsProps = MosaicComponentProps<'div'>;

export interface PanelStepsProps extends Omit<MosaicComponentProps<'div'>, 'children'> {
  /** The open step. Matches a `Panel.Step` id. */
  value: string;
  /** Direction of travel between steps. */
  direction?: FlowDirection;
  children: React.ReactNode;
}

export interface PanelStepProps extends Omit<MosaicComponentProps<'div'>, 'id'> {
  ids: readonly string[];
}

interface PanelContextValue {
  titleRef: React.RefObject<HTMLElement | null>;
  back: PanelBack | undefined;
  registerBody: () => void;
}

const PanelContext = React.createContext<PanelContextValue | null>(null);

export function usePanelTitle(): () => HTMLElement | null {
  const panel = React.useContext(PanelContext);
  return () => panel?.titleRef.current ?? null;
}

const Root = React.forwardRef<HTMLDivElement, PanelRootProps>(function PanelRoot(
  { back, render, xstyle, ...rest },
  ref,
) {
  const host = React.useContext(PanelHostContext);
  const titleRef = React.useRef<HTMLElement>(null);
  const hasBody = React.useRef(false);
  const registerBody = React.useCallback(() => {
    hasBody.current = true;
  }, []);
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && host && !hasBody.current) {
      console.warn('[Clerk] <Panel.Root> in a profile page has no <Panel.Body>. Render its content inside one.');
    }
  }, [host]);
  const context = React.useMemo(() => ({ titleRef, back, registerBody }), [back, registerBody]);
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeStyleProps(
      themeProps('panel'),
      stylex.props(reset.base, styles.root, host && styles.rootInHost, xstyle),
      rest,
    ),
  });
  return <PanelContext.Provider value={context}>{element}</PanelContext.Provider>;
});

// Inside a profile page, the title takes the page title's id, ref and compact menu trigger, but only
// while its page is open and its step is not leaving, so one title at a time owns them.
const Title = React.forwardRef<HTMLDivElement, PanelTitleProps>(function PanelTitle(
  { children, render, xstyle, ...rest },
  ref,
) {
  const host = React.useContext(PanelHostContext);
  const panel = React.useContext(PanelContext);
  const back = panel?.back;
  const headingRef = useMergeRefs<HTMLElement>(back ? [panel?.titleRef] : [ref, panel?.titleRef]);
  const heading = (
    <TitleHeading
      host={host}
      back={back}
      titleRef={headingRef}
    >
      {children}
    </TitleHeading>
  );
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, host ? undefined : panel?.titleRef],
    enabled: !host || back !== undefined,
    props: mergeStyleProps(
      themeProps('panel-title'),
      stylex.props(reset.base, styles.title, back && styles.backTitle, xstyle),
      {
        tabIndex: host || back ? undefined : -1,
        ...rest,
        children: back ? (
          <>
            <BackButton back={back} />
            {heading}
          </>
        ) : (
          heading
        ),
      },
    ),
  });
  return host && !back ? heading : element;
});

function TitleHeading({
  host,
  back,
  titleRef,
  children,
}: {
  host: PanelHostValue | null;
  back: PanelBack | undefined;
  titleRef: React.Ref<HTMLElement> | undefined;
  children: React.ReactNode;
}) {
  const stepActive = useFlowStepActive();
  const level = useHeadingLevel();
  const focusRef = useFlowAutoFocus<HTMLHeadingElement>();
  if (host) {
    const claim = host.active && stepActive;
    return host.renderTitle(children, { claim, plain: back !== undefined, ref: claim ? titleRef : undefined });
  }
  return (
    <Heading
      ref={focusRef}
      level={level}
      size='2xl'
      tabIndex={-1}
    >
      {children}
    </Heading>
  );
}

function BackButton({ back }: { back: PanelBack }) {
  const m = useMessages('profile');
  return (
    <Button
      color='neutral'
      variant='ghost'
      size='sm'
      disabled={back.disabled}
      onClick={back.onClick}
      aria-label={fill(m.backTo, { page: back.label })}
      xstyle={styles.back}
      {...themeProps('panel-back')}
    >
      <Icon
        glyph={ArrowLeft}
        xstyle={rtl.mirror}
      />
      {back.label}
    </Button>
  );
}

const Body = React.forwardRef<HTMLDivElement, PanelBodyProps>(function PanelBody(
  { children, render, xstyle, ...rest },
  ref,
) {
  const host = React.useContext(PanelHostContext);
  const registerBody = React.useContext(PanelContext)?.registerBody;
  React.useEffect(() => registerBody?.(), [registerBody]);
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: host
      ? {
          ...mergeStyleProps(
            themeProps('panel-body'),
            host.body.theme,
            stylex.props(reset.base, host.body.style, xstyle),
            rest,
          ),
          children: (
            <div
              {...mergeStyleProps(
                host.bodyContent.theme,
                stylex.props(reset.base, host.bodyContent.style, styles.body),
              )}
            >
              {children}
            </div>
          ),
        }
      : mergeStyleProps(themeProps('panel-body'), stylex.props(reset.base, styles.body, xstyle), {
          ...rest,
          children,
        }),
  });
});

const Footer = React.forwardRef<HTMLDivElement, PanelFooterProps>(function PanelFooter(
  { children, render, xstyle, ...rest },
  ref,
) {
  const host = React.useContext(PanelHostContext);
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: host
      ? {
          ...mergeStyleProps(
            themeProps('panel-footer'),
            host.footer.theme,
            stylex.props(reset.base, host.footer.style, xstyle),
            rest,
          ),
          children: (
            <div {...mergeStyleProps(host.footerContent.theme, stylex.props(reset.base, host.footerContent.style))}>
              {children}
            </div>
          ),
        }
      : mergeStyleProps(themeProps('panel-footer'), stylex.props(reset.base, styles.footer, xstyle), {
          ...rest,
          children,
        }),
  });
});

const Sections = React.forwardRef<HTMLDivElement, PanelSectionsProps>(function PanelSections(
  { render, xstyle, ...rest },
  ref,
) {
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeStyleProps(themeProps('panel-sections'), stylex.props(reset.base, styles.sections, xstyle), rest),
  });
  return <HeadingLevelProvider>{element}</HeadingLevelProvider>;
});

const Steps = React.forwardRef<HTMLDivElement, PanelStepsProps>(function PanelSteps(
  { value, direction, children, xstyle, ...rest },
  ref,
) {
  const host = React.useContext(PanelHostContext);
  return (
    <Flow.Root
      {...mergeStyleProps(
        themeProps('panel-steps', { value }),
        stylex.props(reset.base, styles.steps, host?.steps, xstyle),
        rest,
      )}
      ref={ref}
      value={value}
      direction={direction}
    >
      {children}
    </Flow.Root>
  );
});

const Step = React.forwardRef<HTMLDivElement, PanelStepProps>(function PanelStep(
  { ids, xstyle, children, ...rest },
  ref,
) {
  const host = React.useContext(PanelHostContext);
  return (
    <Flow.Step
      {...mergeStyleProps(
        themeProps('panel-step', { step: ids[0] }),
        stylex.props(reset.base, styles.step, host?.step, xstyle),
        rest,
      )}
      ref={ref}
      ids={ids}
    >
      {children}
    </Flow.Step>
  );
});

export {
  Root as PanelRoot,
  Title as PanelTitle,
  Body as PanelBody,
  Footer as PanelFooter,
  Sections as PanelSections,
  Steps as PanelSteps,
  Step as PanelStep,
};
