/**
 * A page of content. `Panel.Sections` sit one heading level below `Panel.Title`.
 *
 * ```tsx
 * <Panel.Root>
 *   <Panel.Body>
 *     <Panel.Title>Account</Panel.Title>
 *     <Panel.Sections>
 *       <Section.Root>…</Section.Root>
 *     </Panel.Sections>
 *   </Panel.Body>
 * </Panel.Root>
 * ```
 */
export * as Panel from './panel.parts';
export type {
  PanelBack,
  PanelBodyProps,
  PanelFooterProps,
  PanelRootProps,
  PanelSectionsProps,
  PanelStepProps,
  PanelStepsProps,
  PanelTitleProps,
} from './panel';
export { PanelContext } from './panel';
