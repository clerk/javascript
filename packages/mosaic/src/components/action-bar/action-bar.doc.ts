import type { ComponentDoc } from '../../docs-schema';
import type {
  ActionBarActionProps,
  ActionBarCountProps,
  ActionBarDismissProps,
  ActionBarRootProps,
  ActionBarSeparatorProps,
} from './action-bar';

export default {
  name: 'ActionBar',
  description:
    'A floating `role="toolbar"` that rests on the bottom edge of the content it acts on: a table while rows are selected, or a settings section while it has unsaved changes. Portals, is fixed to the viewport so no ancestor clips it, follows its anchor, moves focus between actions with the arrow keys and announces its state in a live region.',
  useFor: [
    'bulk actions for selected table rows',
    'a selection toolbar with a count and a clear button',
    'announcing how many rows are selected',
    'saving or discarding unsaved changes in a settings section',
  ],
  keywords: [
    'action bar',
    'bulk actions',
    'selection',
    'toolbar',
    'table',
    'multi-select',
    'unsaved changes',
    'save bar',
  ],
  practices: [
    { do: true, text: 'Pass `finalFocus` so focus has somewhere to go when the bar closes while it holds focus.' },
    { do: true, text: "Inside a modal dialog, pass the dialog's popup as `portalRoot`." },
    {
      do: true,
      text: 'Pass localized `announcement` and `openAnnouncement` strings, a localized `aria-label` on `ActionBar.Dismiss`, and a localized `pendingLabel` on a pending `ActionBar.Action`.',
    },
    { do: false, text: 'Unmount the bar to hide it. Set `open={false}` so it can animate out and return focus.' },
  ],
  parts: {
    'ActionBar.Root': {
      description:
        'Positions the bar under `anchor`, kept inside the scrolling ancestor, and hides it when the anchor scrolls out of view. Stays mounted until the exit animation ends. Carries `data-open`, `data-starting-style` and `data-ending-style`.',
      slot: 'cl-action-bar',
      props: {
        open: { type: 'boolean', doc: 'Shows the bar.' },
        anchor: {
          type: 'React.RefObject<HTMLElement | null>',
          doc: 'The content the bar rests on, such as a table or a section.',
        },
        portalRoot: { type: 'HTMLElement | null', doc: 'Where the bar is portalled.' },
        finalFocus: {
          type: 'React.RefObject<HTMLElement | null> | (() => HTMLElement | null)',
          doc: 'Where focus goes when the bar closes while holding it: an element ref, or a function returning one.',
        },
        announcement: {
          type: 'string',
          doc: 'Announced when what the bar acts on changes while it is open, such as `3 selected`.',
        },
        openAnnouncement: { type: 'string', doc: 'Announced when the bar opens.', default: '`announcement`' },
        positionerXstyle: {
          type: 'XStyle',
          doc: 'StyleX for the positioner around the bar, which carries `cl-action-bar-positioner`.',
        },
      },
    },
    'ActionBar.Action': {
      description:
        'A `SubmitButton` in the arrow-key group. Takes every `SubmitButton` prop; defaults to `type="button"`, `ghost` and `md`. `color="negative"` gets the destructive style. While `isPending`, it stays focusable and keeps its place in the group, ignores presses and is marked `aria-busy`.',
      slot: 'cl-button',
      props: {
        isPending: {
          type: 'boolean',
          doc: 'Marks the action as running: it ignores presses, is marked `aria-busy`, and shows a spinner once the action outlasts `spinDelay`.',
          default: 'false',
        },
        pendingLabel: {
          type: 'string',
          doc: 'Accessible name of the spinner. Pass a localized string.',
          default: "'pending'",
        },
        spinDelay: {
          type: 'SpinDelayOptions',
          doc: '`delay` before the spinner shows (default `150`) and `minDuration` it stays (default `400`).',
        },
      },
    },
    'ActionBar.Count': {
      description: 'The selection count. The bar is described by it through `aria-describedby`, so it owns its `id`.',
      slot: 'cl-action-bar-count',
    },
    'ActionBar.Separator': {
      description: 'A vertical `role="separator"` between groups of actions.',
      slot: 'cl-action-bar-separator',
    },
    'ActionBar.Dismiss': {
      description:
        'A square icon `ActionBar.Action` with an X glyph, for clearing the selection or discarding changes.',
      slot: 'cl-action-bar-dismiss',
      props: {
        'aria-label': {
          type: 'string',
          doc: 'Accessible name. Pass a localized string.',
          default: "'Clear selection'",
        },
        color: {
          type: "'primary' | 'neutral' | 'negative'",
          doc: 'Color of the X.',
          default: "'neutral'",
        },
      },
    },
  },
  examples: [
    {
      title: 'Bulk actions on a table',
      code: `
<ActionBar.Root
  open={selected.length > 0}
  anchor={tableRef}
  finalFocus={tableRef}
  announcement={fill(m.selected, { count: selected.length })}
>
  <ActionBar.Count>{fill(m.selected, { count: selected.length })}</ActionBar.Count>
  <ActionBar.Separator />
  <ActionBar.Action color='negative' onClick={onRemove}>
    {m.remove}
  </ActionBar.Action>
  <ActionBar.Dismiss aria-label={m.clearSelection} onClick={onClear} />
</ActionBar.Root>
`,
    },
    {
      title: 'Unsaved changes in a section',
      code: `
<ActionBar.Root
  open={isDirty || isSaving}
  anchor={sectionRef}
  finalFocus={lastChangedRef}
  aria-label={m.unsavedChanges}
  announcement={m.unsavedChanges}
>
  <ActionBar.Count>{m.unsavedChanges}</ActionBar.Count>
  <ActionBar.Action isPending={isSaving} pendingLabel={m.saving} onClick={onSave}>
    {m.save}
  </ActionBar.Action>
  <ActionBar.Separator />
  <ActionBar.Dismiss aria-label={m.discardChanges} disabled={isSaving} onClick={onDiscard} />
</ActionBar.Root>
`,
    },
  ],
  related: ['Table', 'Section', 'Button'],
} satisfies ComponentDoc<{
  'ActionBar.Root': ActionBarRootProps;
  'ActionBar.Action': ActionBarActionProps;
  'ActionBar.Count': ActionBarCountProps;
  'ActionBar.Separator': ActionBarSeparatorProps;
  'ActionBar.Dismiss': ActionBarDismissProps;
}>;
